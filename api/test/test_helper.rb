ENV["RAILS_ENV"] ||= "test"
require_relative "../config/environment"
require "rails/test_help"
require "timeout"

abort "Run tests only against staypilot_test" unless Rails.env.test? && ActiveRecord::Base.connection_db_config.database == "staypilot_test"

class ActiveSupport::TestCase
  # Separate database connections must see the fixtures in the race tests.
  self.use_transactional_tests = false

  setup do
    ActiveRecord::Base.connection.execute("TRUNCATE properties, users, webhook_events CASCADE")
    Rails.cache.clear
    @property = Property.create!(name: "Example lodge", code: "LODGE")
    @other = Property.create!(name: "Other example", code: "OTHER")
    @manager = operator(@property, "manager")
    @desk = operator(@property, "desk")
    @outsider = operator(@other, "manager")
    @room = room(@property)
    @guest = guest(@property)
    @other_room = room(@other)
    @other_guest = guest(@other)
  end

  def operator(property, role)
    name = "#{role}-#{property.code}"
    user = User.create!(name: name, email: "#{name}@example.invalid", password: SecureRandom.hex(16), demo: true)
    property.memberships.create!(user: user, role: role)
  end

  def room(property, code: "A1", price: 5000)
    property.rooms.create!(code: code, name: "Garden suite", kind: "room", capacity: 3, nightly_cents: price)
  end

  def guest(property)
    property.guests.create!(name: "Sample guest", email: "demo@example.invalid")
  end

  def stay_fields(from: @property.today, length: 3, **overrides)
    { guest_id: @guest.id, room_id: @room.id, party_size: 2,
      check_in: from.iso8601, check_out: (from + length).iso8601 }.merge(overrides)
  end

  def hold(**overrides)
    Bookings::Create.call(@manager, stay_fields(**overrides))
  end

  def deposit(booking)
    Billing::Collect.call(@manager, booking.id, "deposit")
  end

  def assert_problem(code, &block)
    assert_equal code, assert_raises(DomainError, &block).code
  end

  def with_billing(mode)
    old = Rails.configuration.x.billing
    Rails.configuration.x.billing = mode
    yield
  ensure
    Rails.configuration.x.billing = old
  end
end
