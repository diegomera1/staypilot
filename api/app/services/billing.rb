module Billing
  def self.refund_state(status)
    case status
    when "succeeded" then "succeeded"
    when "pending" then "pending"
    else "review"
    end
  end
end
