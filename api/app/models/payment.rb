class Payment < ApplicationRecord
  belongs_to :property
  belongs_to :booking
  has_one :refund

  def captured?
    %w[paid review].include?(state)
  end

  def snapshot
    slice(:id, :booking_id, :purpose, :state, :provider, :currency, :amount_cents, :paid_at, :created_at).merge(
      "refund" => refund&.slice(:id, :state, :amount_cents, :created_at)
    )
  end
end
