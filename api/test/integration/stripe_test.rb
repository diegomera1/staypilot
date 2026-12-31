require "test_helper"

class StripeTest < ActionDispatch::IntegrationTest
  ENDPOINT = "/api/v1/webhooks/stripe"

  setup do
    @old_mode = Rails.configuration.x.billing
    @old_secret = ENV["STRIPE_WEBHOOK_SECRET"]
    @old_key = ENV["STRIPE_SECRET_KEY"]
    ENV["STRIPE_WEBHOOK_SECRET"] = @secret = "whsec_#{SecureRandom.hex(24)}"
    ENV["STRIPE_SECRET_KEY"] = "sk_test_#{SecureRandom.hex(10)}"
    Rails.configuration.x.billing = "stripe_test"
    @booking = hold
    @payment = deposit(@booking)
    @payment.update!(checkout_id: "cs_test_#{SecureRandom.hex(10)}")
  end

  teardown do
    Rails.configuration.x.billing = @old_mode
    ENV["STRIPE_WEBHOOK_SECRET"] = @old_secret
    ENV["STRIPE_SECRET_KEY"] = @old_key
  end

  def envelope(type: "checkout.session.completed", id: "evt_#{SecureRandom.hex(8)}", changes: {})
    {
      object: "event", id: id, type: type, livemode: false,
      data: { object: {
        object: "checkout.session", id: @payment.checkout_id, client_reference_id: @payment.id,
        amount_total: @payment.amount_cents, currency: "usd",
        payment_status: "paid", payment_intent: "pi_#{@payment.id}"
      }.merge(changes) }
    }
  end

  def deliver(event, secret: @secret, at: Time.current, suffix: "")
    body = JSON.generate(event)
    signature = Stripe::Webhook::Signature.compute_signature(at, body, secret)
    header = Stripe::Webhook::Signature.generate_header(at, signature)
    post ENDPOINT, params: body + suffix,
      headers: { "Content-Type" => "application/json", "Stripe-Signature" => header }
    response.parsed_body
  end

  test "disabled endpoint and incorrect, altered, expired or live events leave no trace" do
    with_billing("simulator") do
      deliver(envelope)
      assert_response :not_found
      assert_problem("sandbox_disabled") { Billing::Sandbox.new }
    end
    deliver(envelope, secret: "wrong")
    assert_response :bad_request
    deliver(envelope, suffix: " ")
    assert_response :bad_request
    deliver(envelope, at: 10.minutes.ago)
    assert_response :bad_request
    deliver(envelope.merge(livemode: true))
    assert_response :bad_request
    deliver(envelope(changes: { livemode: true }))
    assert_response :bad_request
    assert_empty WebhookEvent.all
    assert_equal "held", @booking.reload.status
  end

  test "signature, event deduplication and payment deduplication are independent" do
    event = envelope
    2.times { assert_equal "processed", deliver(event)["state"] }
    assert_equal 1, WebhookEvent.count
    assert_equal "ignored", deliver(envelope)["state"]
    assert_equal "ignored", deliver(envelope(type: "checkout.session.expired"))["state"]
    assert_equal 3, WebhookEvent.count
    assert_equal 1, AuditEntry.where(action: "payment.paid").count
    assert_equal 1, Payment.count
    assert_equal 4500, @booking.reload.paid_cents
    assert_equal "confirmed", @booking.status
  end

  test "invalid amount, wrong currency and session, and unpaid checkout cannot confirm" do
    [ { amount_total: 1 }, { currency: "eur" }, { id: "cs_test_other" }, { client_reference_id: SecureRandom.uuid } ].each do |change|
      assert_equal "rejected", deliver(envelope(changes: change))["state"]
    end
    assert_equal "ignored", deliver(envelope(changes: { payment_status: "unpaid" }))["state"]
    assert_equal "held", @booking.reload.status
    assert_equal 0, @booking.paid_cents
  end

  test "delivery before the checkout is linked can be retried" do
    event = envelope
    id = @payment.checkout_id
    @payment.update!(checkout_id: nil)
    deliver(event)
    assert_response :service_unavailable
    assert_empty WebhookEvent.all
    @payment.update!(checkout_id: id)
    assert_equal "processed", deliver(event)["state"]
  end

  test "late capture is flagged without taking the replacement booking" do
    travel_to(@booking.expires_at + 1.second) do
      replacement = hold
      assert_equal "processed", deliver(envelope)["state"]
      assert_equal "review", @payment.reload.state
      assert_equal "expired", @booking.reload.status
      assert_equal 4500, @booking.refund_due_cents
      assert_equal "held", replacement.reload.status
      assert_equal 1, Booking.blocking.count
    end
  end

  test "full refunds are idempotent even if responses arrive out of order" do
    deliver(envelope)
    Bookings::Transition.call(@manager, @booking.id, :cancel)
    refund = Billing::Collect.refund(@manager, @payment.id)
    changes = { object: "refund", id: "re_#{refund.id}", metadata: { refund_id: refund.id },
      status: "succeeded", amount: refund.amount_cents }
    assert_equal "rejected", deliver(envelope(type: "refund.created", changes: changes.merge(amount: 3)))["state"]
    assert_equal "processed", deliver(envelope(type: "refund.updated", changes: changes))["state"]
    assert_equal "ignored", deliver(envelope(type: "refund.created", changes: changes.merge(status: "pending")))["state"]
    assert_equal "succeeded", refund.reload.state
    assert_equal 0, @booking.reload.refund_due_cents
    assert_equal 1, AuditEntry.where(action: "refund.succeeded").count
  end

  test "outbound adapter uses stable payment IDs, rejects other hosts, and handles network errors" do
    @payment.update!(checkout_id: nil)
    checkout = Struct.new(:id, :livemode, :client_reference_id, :url).new(
      "cs_test_fixture", false, @payment.id, "https://checkout.stripe.com/c/pay/fixture"
    )
    transport = Object.new
    api = Struct.new(:checkout).new(Struct.new(:sessions).new(transport))
    client = Struct.new(:v1).new(api)
    gateway = Billing::Sandbox.new(client: client)
    calls = []
    transport.define_singleton_method(:create) do |params, opts|
      calls << [ params, opts ]
      checkout
    end
    transport.define_singleton_method(:retrieve) { |_id| checkout }
    assert_equal checkout.url, gateway.checkout(@payment)
    assert_equal checkout.url, gateway.checkout(@payment.reload)
    assert_equal 1, calls.size
    assert_equal 4500, calls.first[0].dig(:line_items, 0, :price_data, :unit_amount)
    assert_equal "staypilot-checkout-#{@payment.id}", calls.first[1][:idempotency_key]
    checkout.url = "https://example.invalid/other"
    assert_problem("invalid_checkout") { gateway.checkout(@payment) }
    transport.define_singleton_method(:retrieve) { |_id| raise Stripe::APIConnectionError, "fixture" }
    assert_problem("provider_unavailable") { gateway.checkout(@payment) }
    assert_equal "held", @booking.reload.status
    assert_equal "pending", @payment.reload.state
  end
end
