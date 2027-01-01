# This opt-in disposable database is never shared with the interactive demo.
db = ActiveRecord::Base.connection
safe = Rails.env.test? && ENV["STAYPILOT_BROWSER_TESTS"] == "1" &&
  db.select_value("SELECT current_database()") == "staypilot_browser_test"
abort "Refusing to reset anything except the browser-test database" unless safe

db.execute("TRUNCATE properties, users, webhook_events CASCADE")
Rails.application.load_seed
