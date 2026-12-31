Rails.application.configure do
  config.enable_reloading = false
  config.eager_load = true
  config.consider_all_requests_local = false
  config.force_ssl = ENV["REQUIRE_HTTPS"] == "1"
  config.hosts = [ "localhost", "127.0.0.1", URI.parse(config.x.checkout_origin).host ].compact.uniq
  config.logger = ActiveSupport::TaggedLogging.logger($stdout)
  config.log_tags = [ :request_id ]
  config.log_level = :info
  config.active_record.dump_schema_after_migration = false
  config.secret_key_base = ENV.fetch("SECRET_KEY_BASE")
  config.cache_store = :memory_store
end
