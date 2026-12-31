module Billing
  class ReceiveEvent
    CAPTURES = %w[checkout.session.completed checkout.session.async_payment_succeeded].freeze
    REFUNDS = %w[refund.created refund.updated refund.failed].freeze

    def initialize(payload, signature)
      raise DomainError.new("not_found", status: 404) unless Rails.configuration.x.billing == "stripe_test"
      raise DomainError.new("payload_too_large", status: 413) if payload.bytesize > 256.kilobytes
      raise DomainError.new("invalid_signature", status: 400) if signature.blank?

      event = Stripe::Webhook.construct_event(payload, signature, ENV.fetch("STRIPE_WEBHOOK_SECRET"), tolerance: 300)
      @event = event.to_hash.deep_stringify_keys
      @data = @event.dig("data", "object")
      valid = @event["object"] == "event" && @event["id"].to_s.start_with?("evt_") &&
        @event["type"].is_a?(String) && @data.is_a?(Hash)
      raise DomainError.new("invalid_event", status: 400) unless valid
      unless @event["livemode"] == false && !@event["account"] && !@data["livemode"]
        raise DomainError.new("live_or_connected_event", status: 400)
      end
    rescue Stripe::SignatureVerificationError, JSON::ParserError, ArgumentError, TypeError
      raise DomainError.new("invalid_signature", status: 400)
    end

    def call
      event_id = @event.fetch("id")
      type = @event.fetch("type")
      WebhookEvent.transaction do
        # Deduplicate delivery IDs. Row locks below also protect against
        # distinct events for one payment.
        @entry = WebhookEvent.create_or_find_by!(event_id: event_id) do |row|
          row.event_type = type
          row.state = "received"
        end
        @entry.lock!
        if @entry.state == "received"
          case type
          when *CAPTURES then capture
          when *REFUNDS then apply_refund
          when "checkout.session.expired" then timeout
          else finish("ignored", "unhandled_type")
          end
        end
        @entry.state
      end
    end

    private

    def finish(state, reason = nil)
      @entry.update!(state: state, reason: reason)
    end

    def with_checkout
      payment = Payment.find_by(id: @data["client_reference_id"], provider: "stripe_test")
      return finish("rejected", "payment_unknown") unless payment

      booking = payment.booking.lock!
      payment.lock!
      # A delivery may beat persistence of the Stripe checkout ID. Return
      # non-2xx and roll back the inbox record so a retry can be processed.
      raise DomainError.new("checkout_not_linked", status: 503) unless payment.checkout_id

      @entry.payment = payment
      valid = @data["object"] == "checkout.session" && @data["id"] == payment.checkout_id &&
        @data["amount_total"] == payment.amount_cents && @data["currency"] == payment.currency.downcase
      return finish("rejected", "checkout_mismatch") unless valid

      yield payment, booking
    end

    def capture
      with_checkout do |payment, booking|
        intent = @data["payment_intent"]
        return finish("ignored", "unpaid") unless @data["payment_status"] == "paid"
        return finish("rejected", "missing_intent") unless intent.is_a?(String) && intent.start_with?("pi_")
        if payment.captured?
          return finish("rejected", "intent_mismatch") if payment.provider_reference != intent

          return finish("ignored", "already_applied")
        end
        return finish("rejected", "terminal_payment") unless payment.state == "pending"

        booking.expire_if_due!
        expected_status = payment.purpose == "deposit" ? "held" : "confirmed"
        late = booking.status != expected_status
        payment.update!(state: late ? "review" : "paid", paid_at: Time.current, provider_reference: intent)
        booking.update!(status: "confirmed") if payment.purpose == "deposit" && !late
        AuditEntry.record!("payment.#{payment.state}", payment)
        finish("processed", late ? "late_capture" : nil)
      end
    end

    def timeout
      with_checkout do |payment, _booking|
        return finish("ignored", "terminal_payment") unless payment.state == "pending"

        payment.update!(state: "failed")
        AuditEntry.record!("payment.failed", payment)
        finish("processed")
      end
    end

    def apply_refund
      record = Refund.lock.find_by(id: @data.dig("metadata", "refund_id"))
      return finish("rejected", "refund_unknown") unless record

      payment = record.payment
      @entry.payment = payment
      valid = payment.provider == "stripe_test" && @data["object"] == "refund" &&
        @data["id"].to_s.start_with?("re_") && payment.provider_reference == @data["payment_intent"] &&
        @data["amount"] == record.amount_cents && @data["currency"] == payment.currency.downcase &&
        (!record.provider_reference || @data["id"] == record.provider_reference)
      return finish("rejected", "refund_mismatch") unless valid
      return finish("ignored", "already_applied") if record.state == "succeeded"

      state = Billing.refund_state(@data["status"])
      return finish("ignored", "stale_refund") if record.state == "review" && state == "pending"

      prior = record.state
      record.update!(provider_reference: @data["id"], state: state)
      AuditEntry.record!("refund.#{state}", record) if state != prior
      finish("processed")
    end
  end
end
