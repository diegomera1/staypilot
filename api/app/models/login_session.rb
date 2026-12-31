class LoginSession < ApplicationRecord
  belongs_to :membership
  scope :active, -> { where("expires_at > ?", Time.current) }
end
