class Guest < ApplicationRecord
  belongs_to :property
  has_many :bookings
  normalizes :name, with: ->(name) { name.squish }
  normalizes :email, with: ->(email) { email.strip.downcase }
  validates :name, presence: true, length: { maximum: 90 }
  validates :email, length: { maximum: 200 }, format: { with: URI::MailTo::EMAIL_REGEXP }

  def snapshot
    slice(:id, :name, :email)
  end
end
