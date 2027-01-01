Rails.application.configure do
  config.enable_reloading = false
  config.eager_load = ENV["CI"].present?
  config.consider_all_requests_local = true
  config.log_level = :warn
  config.cache_store = :memory_store
  if ENV["STAYPILOT_BROWSER_TESTS"] == "1"
    config.paths["public"] = Rails.root.join("../web/dist").to_s
    config.public_file_server.enabled = true
  end
  config.action_dispatch.show_exceptions = :rescuable
  config.active_job.queue_adapter = :test
  config.active_support.deprecation = :stderr
end
