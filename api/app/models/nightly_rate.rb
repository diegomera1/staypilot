class NightlyRate < ApplicationRecord
  belongs_to :room
  validates :night, presence: true
  validates :amount_cents, inclusion: { in: 100..10_000_000 }
end
