module Bookings
  class Transition
    def self.call(actor, booking_id, action)
      booking = actor.property.bookings.find(booking_id)
      booking.with_lock do
        today = actor.property.today
        status = booking.current_status
        case action
        when :cancel
          valid = %w[held confirmed].include?(status) && booking.arrived_at.nil? && today <= booking.check_in
          raise DomainError.new("cannot_cancel", status: 409) unless valid

          booking.update!(status: "cancelled")
        when :check_in
          valid = status == "confirmed" && !booking.arrived_at && (booking.check_in...booking.check_out).cover?(today)
          raise DomainError.new("cannot_check_in", status: 409) unless valid

          booking.update!(arrived_at: Time.current)
        when :check_out
          valid = status == "confirmed" && booking.arrived_at && !booking.departed_at
          raise DomainError.new("cannot_check_out", status: 409) unless valid
          raise DomainError.new("balance_due", status: 409) unless booking.due_cents.zero?

          booking.update!(departed_at: Time.current)
        else
          raise ArgumentError, "Unknown transition"
        end
        AuditEntry.record!("booking.#{action}", booking, actor)
        booking
      end
    end
  end
end
