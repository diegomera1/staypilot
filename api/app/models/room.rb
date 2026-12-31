class Room < ApplicationRecord
  belongs_to :property
  has_many :bookings
  has_many :nightly_rates

  normalizes :name, with: ->(name) { name.squish }
  normalizes :code, with: ->(code) { code.strip.upcase }
  validates :code, format: { with: /\A[A-Z0-9-]{1,16}\z/ }
  validates :name, presence: true, length: { maximum: 60 }
  validates :kind, inclusion: { in: %w[room cabin pitch] }
  validates :capacity, inclusion: { in: 1..24 }
  validates :nightly_cents, inclusion: { in: 100..10_000_000 }

  scope :active, -> { where(active: true) }

  def snapshot
    slice(:id, :code, :name, :kind, :capacity, :nightly_cents, :active)
  end
end
