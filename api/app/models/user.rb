class User < ApplicationRecord
  has_secure_password
  has_many :memberships
  normalizes :email, with: ->(email) { email.strip.downcase }
  validates :email, format: { with: URI::MailTo::EMAIL_REGEXP }
  validates :name, presence: true
  validates :password, length: { minimum: 15 }, allow_nil: true
end
