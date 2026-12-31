module Billing
  class Collect
    def self.call(actor, booking_id, purpose)
      booking = actor.property.bookings.find(booking_id)
      booking.with_lock do
        amount = case purpose
        when "deposit"
          raise DomainError.new("not_held", status: 409) unless booking.current_status == "held"

          booking.deposit_cents
        when "balance"
          raise DomainError.new("not_confirmed", status: 409) unless booking.current_status == "confirmed"

          booking.due_cents
        else
          raise ArgumentError, "Unknown purpose"
        end
        raise DomainError.new("nothing_due", status: 409) unless amount.positive?

        mode = Rails.configuration.x.billing
        existing = booking.payments.find { |p| p.purpose == purpose && p.state == "pending" }
        if existing
          raise DomainError.new("provider_changed", status: 409) unless existing.provider == mode

          return existing
        end

        payment = booking.payments.create!(property: booking.property, purpose: purpose, provider: mode,
          currency: booking.currency, amount_cents: amount, state: "pending")
        if mode == "simulator"
          payment.update!(state: "paid", paid_at: Time.current, provider_reference: "sim_#{payment.id}")
          booking.update!(status: "confirmed") if purpose == "deposit"
        end
        AuditEntry.record!("payment.#{payment.state}", payment, actor)
        payment
      end
    end

    def self.refund(actor, payment_id)
      raise DomainError.new("manager_required", status: 403) unless actor.manager?

      payment = actor.property.payments.find(payment_id)
      booking = payment.booking
      booking.with_lock do
        payment.lock!
        if payment.refund
          raise DomainError.new("already_refunded", status: 409) if payment.refund.state == "succeeded"

          return payment.refund
        end
        unless payment.captured? && %w[cancelled expired].include?(booking.current_status)
          raise DomainError.new("not_refundable", status: 409)
        end
        raise DomainError.new("provider_changed", status: 409) unless payment.provider == Rails.configuration.x.billing

        simulated = payment.provider == "simulator"
        refund = payment.create_refund!(property: actor.property, amount_cents: payment.amount_cents,
          state: simulated ? "succeeded" : "pending",
          provider_reference: simulated ? "sim_refund_#{payment.id}" : nil)
        AuditEntry.record!("refund.#{refund.state}", refund, actor)
        refund
      end
    end
  end
end
