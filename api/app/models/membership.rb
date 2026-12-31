class Membership < ApplicationRecord
  belongs_to :user
  belongs_to :property
  has_many :login_sessions

  validates :role, inclusion: { in: %w[desk manager] }

  def manager?
    role == "manager"
  end
end
