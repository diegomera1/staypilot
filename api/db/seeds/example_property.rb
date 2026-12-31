class ExampleProperty
  UNITS = [
    [ "101", "Cedro", "room", 2, 8400 ], [ "102", "Aliso", "room", 2, 7900 ],
    [ "103", "Laurel", "room", 3, 9800 ], [ "104", "Canela", "room", 2, 8400 ],
    [ "C1", "Refugio", "cabin", 4, 14800 ], [ "C2", "Mirador", "cabin", 4, 15900 ],
    [ "C3", "Nido", "cabin", 2, 12500 ],
    [ "T1", "Pinar", "pitch", 5, 4500 ], [ "T2", "Ribera", "pitch", 6, 5000 ],
    [ "T3", "Loma", "pitch", 4, 4500 ]
  ].freeze
  GUESTS = [
    "Julia Rivera", "Liam Parker", "Maya Chen", "Oliver Hayes",
    "Sofía Moreno", "Leo Martin", "Nina Taylor", "Zoe Campbell",
    "Alex Luna", "Ella Wilson", "Sam Novak", "Lucía Paredes",
    "Diego Sol", "Ana Silva", "Daniel Brooks", "Ava Ellis", "Isla Campos",
    "Luis Torres", "Emil Park", "Vera Novak", "Julian Pérez", "Eva Torres"
  ].freeze

  def initialize(code, title, manager, desk)
    @code = code
    @title = title
    @operators = { "manager" => manager, "desk" => desk }
  end

  def populate
    Property.transaction do
      return if Property.exists?(code: @code)

      @property = Property.create!(name: @title, code: @code)
      @today = @property.today
      @operators.each do |role, name|
        user = User.create!(name: name, email: "#{role}-#{@code}@example.invalid",
          password: SecureRandom.hex(20), demo: true)
        @property.memberships.create!(role: role, user: user)
      end
      @actor = @property.memberships.find_by!(role: "manager")
      @guests = GUESTS.each_with_index.map do |person, i|
        @property.guests.create!(name: person, email: "guest-#{i + 1}-#{@code}@example.invalid")
      end
      @rooms = UNITS.map do |code, name, kind, capacity, nightly|
        @property.rooms.create!(code: code, name: name, kind: kind, capacity: capacity, nightly_cents: nightly)
      end
      @rooms.last.nightly_rates.create!(night: @today + 9, amount_cents: 5500)
      add_itinerary
    end
  end

  private

  def add_itinerary
    if @code == "RIO"
      create_visit(4, 2, 0, 2, :confirmed)
      create_visit(8, 7, 2, 7, :confirmed)
      create_visit(5, 3, -1, 2, :in_house)
      return
    end

    create_visit(0, 0, -2, 2, :in_house)
    create_visit(0, 1, 3, 6, :confirmed)
    create_visit(1, 2, 0, 3, :confirmed)
    create_visit(1, 3, 5, 8, :confirmed)
    create_visit(2, 4, -2, 0, :in_house)
    create_visit(2, 5, 1, 4, :confirmed)
    create_visit(3, 6, 2, 5, :held)
    create_visit(4, 7, -1, 3, :in_house)
    create_visit(4, 8, 4, 7, :confirmed)
    create_visit(5, 9, 0, 2, :confirmed)
    create_visit(5, 10, 2, 6, :confirmed)
    create_visit(6, 11, 3, 5, :confirmed)
    create_visit(7, 12, -1, 1, :in_house)
    create_visit(7, 13, 2, 5, :held)
    create_visit(8, 14, 1, 3, :confirmed)
    create_visit(8, 15, 5, 9, :confirmed)
    create_visit(9, 16, -3, 0, :in_house)
    create_visit(9, 17, 0, 3, :confirmed)
    create_visit(2, 18, 4, 6, :cancelled)
    create_visit(3, 19, 7, 12, :confirmed)
    create_visit(5, 20, 10, 14, :confirmed)
    create_visit(8, 21, 11, 16, :confirmed)
  end

  def create_visit(unit, guest, start_day, end_day, state)
    room = @rooms.fetch(unit)
    start = @today + start_day
    finish = @today + end_day
    entries = (start...finish).map { |date| { date: date, amount_cents: room.nightly_cents } }
    total = entries.sum { |entry| entry[:amount_cents] }
    booking = @property.bookings.create!(room: room, guest: @guests.fetch(guest),
      status: state == :held ? "held" : "confirmed",
      check_in: start, check_out: finish, party_size: [ room.capacity, guest % 3 + 1 ].min,
      nights: entries, total_cents: total, deposit_cents: (total * 30 + 50) / 100,
      expires_at: Rails.configuration.x.hold_minutes.minutes.from_now,
      arrived_at: state == :in_house ? start.in_time_zone(@property.time_zone).change(hour: 15) : nil)
    AuditEntry.record!("booking.held", booking, @actor)
    return if state == :held

    payment = @property.payments.create!(booking: booking, purpose: "deposit",
      provider: "simulator", state: "paid", amount_cents: booking.deposit_cents,
      provider_reference: "sim_#{SecureRandom.uuid}", paid_at: Time.current)
    AuditEntry.record!("payment.paid", payment, @actor)
    Billing::Collect.call(@actor, booking.id, "balance") if state == :in_house && guest.even?
    Bookings::Transition.call(@actor, booking.id, :cancel) if state == :cancelled
  end
end
