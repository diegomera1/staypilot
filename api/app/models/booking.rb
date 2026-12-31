class Booking < ApplicationRecord
  belongs_to :property
  belongs_to :room
  belongs_to :guest
  has_many :payments

  validates :status, inclusion: { in: %w[held confirmed cancelled expired] }
  before_validation :assign_reference, on: :create

  scope :overlapping, ->(from, to) { where("check_in < ? AND check_out > ?", to, from) }
  scope :blocking, -> {
    where("status = 'confirmed' OR (status = 'held' AND expires_at > ?)", Time.current)
  }

  def current_status
    status == "held" && expires_at <= Time.current ? "expired" : status
  end

  def expire_if_due!
    return unless status == "held" && current_status == "expired"

    update!(status: "expired")
    AuditEntry.record!("booking.expired", self)
  end

  def self.expire_due!(scope = all)
    ids = scope.where(status: "held", expires_at: ..Time.current).order(:id).pluck(:id)
    ids.each do |id|
      transaction { lock.find(id).expire_if_due! }
    end
  end

  def paid_cents
    payments.select(&:captured?).sum(&:amount_cents)
  end

  def refunded_cents
    payments.sum { |p| p.refund&.state == "succeeded" ? p.refund.amount_cents : 0 }
  end

  def due_cents
    return 0 if %w[expired cancelled].include?(current_status)

    [ total_cents - paid_cents, 0 ].max
  end

  def refund_due_cents
    %w[expired cancelled].include?(current_status) ? paid_cents - refunded_cents : 0
  end

  def snapshot
    slice(:id, :reference, :room_id, :guest_id, :check_in, :check_out, :party_size, :expires_at,
      :arrived_at, :departed_at, :total_cents, :deposit_cents, :currency, :created_at).merge(
        "status" => current_status,
        "room_name" => room.name, "room_code" => room.code, "guest_name" => guest.name,
        "paid_cents" => paid_cents, "refunded_cents" => refunded_cents,
        "due_cents" => due_cents, "refund_due_cents" => refund_due_cents
      )
  end

  def detail
    snapshot.merge("nights" => nights, "payments" => payments.sort_by(&:created_at).map(&:snapshot))
  end

  private

  def assign_reference
    self.reference ||= "SP-#{SecureRandom.hex(5).upcase}"
  end
end
