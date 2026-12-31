# No live integration is part of this application.
settings = Rails.configuration.x
unless %w[simulator stripe_test].include?(settings.billing)
  raise "BILLING_MODE must be simulator or stripe_test"
end
if settings.billing == "stripe_test"
  raise "Test secret key required" unless ENV["STRIPE_SECRET_KEY"]&.start_with?("sk_test_")
  raise "Webhook signing secret required" unless ENV["STRIPE_WEBHOOK_SECRET"]&.start_with?("whsec_")

  url = URI.parse(settings.checkout_origin)
  valid_origin = url.is_a?(URI::HTTPS) || (url.is_a?(URI::HTTP) && %w[localhost 127.0.0.1].include?(url.host))
  raise "Invalid checkout origin" unless valid_origin && url.host && !url.userinfo && url.path.blank? && !url.query && !url.fragment
end
