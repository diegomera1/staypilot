module Billing
  class Sandbox
    def initialize(client: nil)
      raise DomainError.new("sandbox_disabled", status: 409) unless Rails.configuration.x.billing == "stripe_test"

      key = ENV["STRIPE_SECRET_KEY"]
      raise DomainError.new("sandbox_disabled", status: 409) unless key&.start_with?("sk_test_")

      @api = (client || Stripe::StripeClient.new(key)).v1
    end

    def checkout(payment)
      raise DomainError.new("invalid_payment", status: 409) unless payment.provider == "stripe_test"

      booking = payment.booking
      valid = booking.current_status == (payment.purpose == "deposit" ? "held" : "confirmed")
      raise DomainError.new("stay_changed", status: 409) unless valid

      # A lost response can be retried. Never hold a PostgreSQL lock across HTTPS.
      sessions = @api.checkout.sessions
      session = if payment.checkout_id
        sessions.retrieve(payment.checkout_id)
      else
        sessions.create(params_for(payment), { idempotency_key: "staypilot-checkout-#{payment.id}" })
      end
      url = URI.parse(session.url.to_s)
      consistent = session.livemode == false && session.client_reference_id == payment.id &&
        session.id.to_s.start_with?("cs_test_") && url.is_a?(URI::HTTPS) && url.host == "checkout.stripe.com" && !url.userinfo
      raise DomainError.new("invalid_checkout", status: 502) unless consistent

      payment.with_lock do
        raise DomainError.new("stay_changed", status: 409) unless payment.state == "pending"
        raise DomainError.new("invalid_checkout", status: 502) if payment.checkout_id && payment.checkout_id != session.id

        payment.update!(checkout_id: session.id) unless payment.checkout_id
      end
      url.to_s
    rescue Stripe::StripeError, URI::InvalidURIError
      raise DomainError.new("provider_unavailable", status: 503)
    end

    def refund(refund)
      payment = refund.payment
      raise DomainError.new("invalid_payment", status: 409) unless payment.provider == "stripe_test" && payment.captured?
      return if refund.provider_reference

      result = @api.refunds.create({
        payment_intent: payment.provider_reference, amount: refund.amount_cents,
        metadata: { refund_id: refund.id }
      }, { idempotency_key: "staypilot-refund-#{refund.id}" })
      refund.with_lock do
        unless result.payment_intent == payment.provider_reference && result.amount == refund.amount_cents &&
            result.currency == payment.currency.downcase && result.id.to_s.start_with?("re_")
          raise DomainError.new("invalid_refund", status: 502)
        end

        return if refund.state == "succeeded"

        state = Billing.refund_state(result.status)
        refund.update!(provider_reference: result.id, state: state)
        AuditEntry.record!("refund.#{state}", refund) if state != "pending"
      end
    rescue Stripe::StripeError
      raise DomainError.new("provider_unavailable", status: 503)
    end

    private

    def params_for(payment)
      base = Rails.configuration.x.checkout_origin
      booking = payment.booking
      {
        mode: "payment", client_reference_id: payment.id,
        success_url: "#{base}/?booking=#{booking.id}", cancel_url: "#{base}/?booking=#{booking.id}",
        payment_method_types: [ "card" ],
        line_items: [ {
          quantity: 1,
          price_data: {
            currency: payment.currency.downcase, unit_amount: payment.amount_cents,
            product_data: { name: "StayPilot TEST · #{booking.reference} · #{payment.purpose}" }
          }
        } ]
      }
    end
  end
end
