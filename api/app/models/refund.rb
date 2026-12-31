class Refund < ApplicationRecord
  belongs_to :property
  belongs_to :payment
  validates :amount_cents, numericality: { greater_than: 0 }
  validate :matches_payment

  private

  def matches_payment
    return if payment && amount_cents == payment.amount_cents && payment.captured?

    errors.add(:amount_cents, "must equal a captured payment")
  end
end
