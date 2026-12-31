threads_count = Integer(ENV.fetch("RAILS_MAX_THREADS", "8"))
threads threads_count, threads_count
bind "tcp://#{ENV.fetch("BIND_ADDRESS", "127.0.0.1")}:#{ENV.fetch("PORT", "6311")}"
environment ENV.fetch("RAILS_ENV", "development")
workers 0
