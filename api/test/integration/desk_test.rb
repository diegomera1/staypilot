require "test_helper"

class DeskTest < ActionDispatch::IntegrationTest
  API = "/api/v1"

  test "the hold count covers the whole property even outside the selected window" do
    auth = auth_as(@desk)
    hold(from: @property.today + 300)
    auth.first.get "#{API}/bookings", params: { from: @property.today, to: @property.today + 7 }
    assert_empty auth.first.response.parsed_body["bookings"]
    assert_equal({ "count" => 1, "amount_cents" => 4500 }, auth.first.response.parsed_body.fetch("holds"))
  end

  def auth_as(actor)
    client = open_session
    client.get "#{API}/session"
    assert_equal 200, client.response.status
    anon = client.response.parsed_body.fetch("csrf")
    client.post "#{API}/session", params: { demo_id: actor.id }, as: :json, headers: { "X-CSRF-Token" => anon }
    assert_equal 200, client.response.status
    assert_equal actor.id, client.response.parsed_body.dig("actor", "id")
    [ client, client.response.parsed_body.fetch("csrf") ]
  end

  def send_action(as, path, payload = {}, key: SecureRandom.uuid, method: :post)
    client, token = as
    client.public_send(method, API + path, params: payload, as: :json,
      headers: { "X-CSRF-Token" => token, "Idempotency-Key" => key })
    client.response
  end

  test "login cannot be forged and logout revokes the database session" do
    get "#{API}/guests"
    assert_response :unauthorized
    post "#{API}/session", params: { demo_id: @manager.id }, as: :json
    assert_response :forbidden
    auth = auth_as(@manager)
    assert_equal 1, LoginSession.count
    assert_equal 200, send_action(auth, "/session", method: :delete).status
    assert_equal 0, LoginSession.count
    auth.first.get "#{API}/rooms"
    assert_equal 401, auth.first.response.status
  end

  test "disabling demo blocks demo logins and invalidates their active sessions" do
    auth = auth_as(@manager)
    Rails.configuration.x.demo = false
    auth.first.get "#{API}/guests"
    assert_equal 401, auth.first.response.status
    auth.first.get "#{API}/session"
    assert_empty auth.first.response.parsed_body.fetch("demo_accounts")
    assert_equal 401, send_action(auth, "/session", { demo_id: @manager.id }).status
  ensure
    Rails.configuration.x.demo = true
  end

  test "price is server-side, a retry is safe, and a different booking conflicts" do
    auth = auth_as(@desk)
    quote = send_action(auth, "/quotes", stay_fields.except(:guest_id))
    assert_equal 15_000, quote.parsed_body.dig("quote", "total_cents")
    assert_equal 400, send_action(auth, "/bookings", stay_fields.merge(total_cents: 1)).status
    assert_equal 400, send_action(auth, "/bookings", stay_fields, key: "").status
    key = SecureRandom.uuid
    first = send_action(auth, "/bookings", stay_fields, key: key)
    assert_equal 201, first.status
    original = first.parsed_body
    repeat = send_action(auth, "/bookings", stay_fields, key: key)
    assert_equal original, repeat.parsed_body
    changed = send_action(auth, "/bookings", stay_fields(party_size: 3), key: key)
    assert_equal "key_reused", changed.parsed_body.dig("error", "code")
    conflict = send_action(auth, "/bookings", stay_fields)
    assert_equal 409, conflict.status
    assert_equal "room_unavailable", conflict.parsed_body.dig("error", "code")
    assert_equal 1, Booking.count
    assert_equal 1, Command.count
  end

  test "requests can race with independent sessions and write only one reservation" do
    clients = [ auth_as(@desk), auth_as(@manager) ]
    gate = Queue.new
    ready = Queue.new
    input = stay_fields
    results = clients.map do |auth|
      Thread.new do
        ActiveRecord::Base.connection_pool.with_connection do
          ready << true
          gate.pop
          response = send_action(auth, "/bookings", input)
          [ response.status, response.parsed_body.dig("error", "code") ]
        end
      end
    end
    Timeout.timeout(15) do
      2.times { ready.pop }
      2.times { gate << true }
      assert_equal [ [ 201, nil ], [ 409, "room_unavailable" ] ], results.map(&:value).sort
    end
    assert_equal 1, Booking.count
    assert_equal 1, AuditEntry.count
  end

  test "an operator cannot access another property even with valid identifiers" do
    hold_a = hold
    payment = deposit(hold_a)
    auth = auth_as(@outsider)
    paths = [ "/bookings/#{hold_a.id}", "/bookings/#{hold_a.id}/receipt" ]
    paths.each do |path|
      auth.first.get API + path
      assert_equal 404, auth.first.response.status
    end
    assert_equal 404, send_action(auth, "/bookings/#{hold_a.id}/cancel").status
    assert_equal 404, send_action(auth, "/payments/#{payment.id}/refunds").status
    assert_equal 404, send_action(auth, "/bookings", stay_fields).status
    assert_equal 404, send_action(auth, "/bookings", stay_fields(guest_id: @other_guest.id)).status
    %w[guests rooms payments activity].each do |path|
      auth.first.get "#{API}/#{path}"
      assert_equal 200, auth.first.response.status
      [ @room.id, @guest.id, payment.id, hold_a.id ].each { |id| assert_not_includes auth.first.response.body, id }
    end
    assert_equal "confirmed", hold_a.reload.status
  end

  test "a guest, a stay, a deposit, a manager refund and a receipt are traceable" do
    auth = auth_as(@desk)
    assert_equal 422, send_action(auth, "/guests", { name: "Test", email: "test@unapproved.test" }).status
    guest = send_action(auth, "/guests", { name: "Test", email: "test@example.invalid" })
    assert_equal 201, guest.status
    saved = send_action(auth, "/bookings", stay_fields(guest_id: guest.parsed_body.dig("guest", "id")))
    path = "/bookings/#{saved.parsed_body.dig("booking", "id")}"
    key = SecureRandom.uuid
    pay = send_action(auth, path + "/deposits", key: key)
    assert_equal 201, pay.status
    assert_equal pay.parsed_body, send_action(auth, path + "/deposits", key: key).parsed_body
    assert_equal 1, Payment.count
    assert_equal 200, send_action(auth, path + "/cancel").status
    refund_path = "/payments/#{Payment.sole.id}/refunds"
    assert_equal 403, send_action(auth, refund_path).status
    privileged = auth_as(@manager)
    key = SecureRandom.uuid
    2.times { assert_equal 201, send_action(privileged, refund_path, key: key).status }
    assert_equal 1, Refund.count
    auth.first.get API + path + "/receipt"
    receipt = auth.first.response.parsed_body.fetch("receipt")
    assert_equal "DEMO", receipt["type"]
    assert_equal 4500, receipt.dig("booking", "refunded_cents")
    assert_equal 0, receipt.dig("booking", "refund_due_cents")
    assert_equal 0, receipt.dig("booking", "due_cents")
    assert_equal 1, AuditEntry.where(action: "refund.succeeded").count
  end

  test "rooms and audit are managed by authorized users and existing stays remain protected" do
    auth = auth_as(@desk)
    room_data = { name: "Room", code: "D10", capacity: 2, nightly_cents: 7000, kind: "room" }
    assert_equal 403, send_action(auth, "/rooms", room_data).status
    auth.first.get "#{API}/activity"
    assert_equal 403, auth.first.response.status
    auth = auth_as(@manager)
    assert_equal 201, send_action(auth, "/rooms", room_data).status
    assert_equal 409, send_action(auth, "/rooms", room_data).status
    assert_equal 422, send_action(auth, "/rooms", room_data.merge(nightly_cents: "0.001")).status
    hold
    patch = room_data.except(:kind, :code)
    assert_equal 409, send_action(auth, "/rooms/#{@room.id}", patch.merge(active: false), method: :patch).status
    assert_equal 200, send_action(auth, "/rooms/#{@room.id}", patch, method: :patch).status
    assert_equal 15_000, Booking.sole.total_cents
    auth.first.get "#{API}/availability", params: stay_fields.slice(:check_in, :check_out, :party_size)
    assert_equal [ "D10" ], auth.first.response.parsed_body.fetch("available").map { |a| a.dig("room", "code") }
    auth.first.get "#{API}/bookings", params: { from: @property.today, to: @property.today + 2 }
    assert_equal 1, auth.first.response.parsed_body.fetch("bookings").length
  end
end
