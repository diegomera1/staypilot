namespace :bookings do
  desc "Release elapsed holds and record an audit entry per transition"
  task expire: :environment do
    Booking.expire_due!
    LoginSession.where(expires_at: ..Time.current).delete_all
  end
end
