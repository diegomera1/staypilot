class Property < ApplicationRecord
  has_many :memberships
  has_many :guests
  has_many :rooms
  has_many :bookings
  has_many :payments
  has_many :refunds
  has_many :audit_entries

  validates :name, :code, :time_zone, presence: true
  validates :time_zone, inclusion: { in: TZInfo::Timezone.all_identifiers }

  def today
    Time.current.in_time_zone(time_zone).to_date
  end
end
