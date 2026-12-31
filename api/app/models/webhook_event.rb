class WebhookEvent < ApplicationRecord
  belongs_to :payment, optional: true
end
