require_relative "boot"
require "rails"
require "active_model/railtie"
require "active_job/railtie"
require "active_record/railtie"
require "action_controller/railtie"
require "action_view/railtie"
require "rails/test_unit/railtie"

Bundler.require(*Rails.groups)

module StayPilot
  class Application < Rails::Application
    config.load_defaults 8.1
    config.time_zone = "UTC"
    config.active_record.schema_format = :ruby
    config.action_controller.wrap_parameters_by_default = false
    config.action_controller.allow_forgery_protection = true
    config.action_controller.forgery_protection_origin_check = true
    config.session_store :cookie_store, key: "_staypilot", httponly: true,
      same_site: :lax, secure: ENV["REQUIRE_HTTPS"] == "1"
    config.filter_parameters += %i[password secret email phone token api_key signature guest_name]
    config.public_file_server.enabled = true
    config.action_dispatch.default_headers.merge!(
      "Referrer-Policy" => "no-referrer",
      "Permissions-Policy" => "camera=(), microphone=(), geolocation=()",
      "Content-Security-Policy" => "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; style-src 'self' 'unsafe-inline'; form-action 'self'; img-src 'self' data:"
    )
    config.active_job.queue_adapter = :async
    config.x.demo = ENV.fetch("DEMO_MODE", Rails.env.production? ? "0" : "1") == "1"
    config.x.billing = ENV.fetch("BILLING_MODE", "simulator")
    config.x.checkout_origin = ENV.fetch("APP_ORIGIN", "http://127.0.0.1:6211")
    config.x.hold_minutes = 15
  end
end
