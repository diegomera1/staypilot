module Bookings
  class Create
    def self.call(actor, fields)
      property = actor.property
      stay = Stay.new(property, fields)
      guest = property.guests.find(Fields.id(fields[:guest_id]))
      Booking.transaction(requires_new: true) do
        # Shared locks keep the price stable without serializing independent
        # requests for the same unit. PostgreSQL arbitrates overlapping writes.
        room = property.rooms.lock("FOR SHARE").find(Fields.id(fields[:room_id]))
        Booking.expire_due!(room.bookings)
        price = stay.quote(room)
        if fields.key?(:expected_total_cents) && price[:total_cents] != fields[:expected_total_cents]
          raise DomainError.new("rate_changed", status: 409)
        end

        booking = property.bookings.create!(**price, room: room, guest: guest,
          expires_at: Rails.configuration.x.hold_minutes.minutes.from_now)
        AuditEntry.record!("booking.held", booking, actor)
        booking
      end
    rescue ActiveRecord::StatementInvalid => error
      raise unless error.cause.is_a?(PG::ExclusionViolation) &&
        error.cause.result.error_field(PG::Result::PG_DIAG_CONSTRAINT_NAME) == "no_overlap"

      raise DomainError.new("room_unavailable", status: 409)
    end
  end
end
