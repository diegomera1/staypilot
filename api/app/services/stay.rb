class Stay
  attr_reader :property, :from, :to, :party_size

  def initialize(property, fields)
    @property = property
    @from = Fields.date(fields[:check_in])
    @to = Fields.date(fields[:check_out])
    @party_size = Fields.integer(fields[:party_size], range: 1..24, code: "invalid_party_size")
    raise DomainError, "invalid_stay" unless (1..30).include?((to - from).to_i)
    raise DomainError, "past_arrival" if from < property.today
    raise DomainError, "arrival_too_far" if from > property.today + 730
  end

  def available_rooms
    taken = property.bookings.blocking.overlapping(from, to).select(:room_id)
    property.rooms.active.where(capacity: party_size..).where.not(id: taken).order(:code)
  end

  def quote(room)
    raise DomainError, "room_inactive" unless room.active?
    raise DomainError, "capacity_exceeded" if party_size > room.capacity

    overrides = room.nightly_rates.where(night: from...to).pluck(:night, :amount_cents).to_h
    nights = (from...to).map { |day| { date: day, amount_cents: overrides.fetch(day, room.nightly_cents) } }
    total = nights.sum { |night| night[:amount_cents] }
    # USD cents, half up, once per stay to avoid cumulative drift.
    { check_in: from, check_out: to, party_size: party_size, nights: nights,
      total_cents: total, deposit_cents: (total * 30 + 50) / 100, currency: property.currency }
  end
end
