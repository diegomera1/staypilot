require "test_helper"

class BookingTest < ActiveSupport::TestCase
  test "price is calculated in integer cents, per local night and frozen at booking" do
    travel_to Time.zone.parse("2030-02-28 23:00:00 UTC") do
      assert_equal "2030-02-28", @property.today.iso8601
      booking = hold
      assert_equal [ 15_000, 4500 ], [ booking.total_cents, booking.deposit_cents ]
      @room.update!(nightly_cents: 8001)
      @room.nightly_rates.create!(night: @property.today + 1, amount_cents: 9003)
      changed = Stay.new(@property, stay_fields).quote(@room)
      assert_equal [ 8001, 9003, 8001 ], changed[:nights].map { |i| i[:amount_cents] }
      assert_equal 7502, changed[:deposit_cents]
      assert_equal 15_000, booking.reload.total_cents
      assert_problem("rate_changed") { hold(expected_total_cents: 15_000) }
    end
  end

  test "rejects invalid dates, zero nights, fractions and capacity violations" do
    assert_problem("invalid_date") { hold(check_in: "2030-02-29") }
    assert_problem("invalid_date") { hold(check_in: "2030-4-1") }
    assert_problem("past_arrival") { hold(from: @property.today - 1) }
    [ -1, 0, 31 ].each { |length| assert_problem("invalid_stay") { hold(length: length) } }
    [ "2.7", 1.2, true, nil, 0 ].each { |value| assert_problem("invalid_party_size") { hold(party_size: value) } }
    assert_problem("capacity_exceeded") { hold(party_size: 4) }
    @room.update!(active: false)
    assert_problem("room_inactive") { hold }
    assert_empty Booking.all
  end

  test "the same turnover day is available but an overlapping guest cannot be saved" do
    booking = hold
    assert_empty Stay.new(@property, stay_fields).available_rooms
    assert_problem("room_unavailable") { hold(from: booking.check_out - 1) }
    next_one = hold(from: booking.check_out)
    another = hold(room_id: room(@property, code: "A2").id)
    assert_equal 3, Booking.count
    assert_equal booking.check_out, next_one.check_in
    assert_equal booking.check_in, another.check_in
  end

  test "the database refuses a guest or unit from another property even without the service" do
    booking = hold
    assert_raises(ActiveRecord::InvalidForeignKey) { booking.update_columns(guest_id: @other_guest.id) }
    assert_raises(ActiveRecord::InvalidForeignKey) { booking.reload.update_columns(room_id: @other_room.id) }
    assert_equal @guest.id, booking.reload.guest_id
    assert_raises(ActiveRecord::RecordNotFound) { hold(guest_id: @other_guest.id) }
  end

  test "a timed out hold can be reused without waiting for the sweeper" do
    first = hold
    travel_to(first.expires_at + 1.second) do
      assert_equal [ @room.id ], Stay.new(@property, stay_fields).available_rooms.ids
      assert_problem("not_held") { deposit(first) }
      assert_equal "held", hold.status
      assert_equal "expired", first.reload.status
      Booking.expire_due!
      assert_equal 1, AuditEntry.where(action: "booking.expired").count
    end
  end

  test "deposit, cancellation, manager refund, and reopening conserve money" do
    booking = hold
    payment = deposit(booking)
    assert_equal 10_500, booking.reload.due_cents
    assert_problem("not_held") { deposit(booking) }
    assert_problem("not_refundable") { Billing::Collect.refund(@manager, payment.id) }
    Bookings::Transition.call(@desk, booking.id, :cancel)
    assert_equal 4500, booking.reload.refund_due_cents
    assert_problem("manager_required") { Billing::Collect.refund(@desk, payment.id) }
    assert_raises(ActiveRecord::RecordNotFound) { Billing::Collect.refund(@outsider, payment.id) }
    assert_equal 4500, Billing::Collect.refund(@manager, payment.id).amount_cents
    assert_problem("already_refunded") { Billing::Collect.refund(@manager, payment.id) }
    assert_equal 0, booking.reload.refund_due_cents
    assert_equal 0, booking.due_cents
    assert_equal "held", hold.status
    assert_equal 1, Refund.count
  end

  test "arrival and departure require valid state and settlement" do
    booking = hold
    assert_problem("cannot_check_in") { Bookings::Transition.call(@desk, booking.id, :check_in) }
    deposit(booking)
    Bookings::Transition.call(@desk, booking.id, :check_in)
    assert_problem("cannot_cancel") { Bookings::Transition.call(@manager, booking.id, :cancel) }
    assert_problem("balance_due") { Bookings::Transition.call(@desk, booking.id, :check_out) }
    assert_equal 10_500, Billing::Collect.call(@desk, booking.id, "balance").amount_cents
    assert_problem("nothing_due") { Billing::Collect.call(@manager, booking.id, "balance") }
    assert Bookings::Transition.call(@desk, booking.id, :check_out).departed_at.present?
  end

  test "a command replay returns the original business result without repeating the operation" do
    input = stay_fields
    opts = { actor: @manager, key: SecureRandom.uuid, route: "bookings" }
    original = Command.run!(**opts, input: input) { hold.snapshot }
    repeat = Command.run!(**opts, input: input.to_a.reverse.to_h) { flunk }
    assert_equal original, repeat
    assert_problem("key_reused") { Command.run!(**opts, input: input.merge(party_size: 3)) { flunk } }
    assert_equal 1, Booking.count
  end
end
