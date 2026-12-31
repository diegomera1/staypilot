class AuditEntry < ApplicationRecord
  belongs_to :property
  belongs_to :membership, optional: true

  def self.record!(action, subject, actor = nil)
    reference = case subject
    when Booking then subject.reference
    when Room then subject.code
    when Payment then subject.booking.reference
    when Refund then subject.payment.booking.reference
    end
    create!(property_id: subject.property_id, membership: actor,
      action: action, reference: reference,
      subject_type: subject.class.name, subject_id: subject.id)
  end

  def snapshot
    slice(:id, :action, :reference, :created_at).merge("by" => membership&.user&.name || "System")
  end
end
