module Api
  module V1
    class ActivityController < ApplicationController
      def index
        manager!
        entries = property.audit_entries.includes(membership: :user).order(created_at: :desc).limit(200)
        render json: { activity: entries.map(&:snapshot) }
      end
    end
  end
end
