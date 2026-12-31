module Api
  module V1
    class GuestsController < ApplicationController
      def index
        render json: { guests: property.guests.order(:name, :id).map(&:snapshot) }
      end

      def create
        fields = input(:name, :email)
        result = command(fields) do
          email = Fields.text(fields[:email], max: 200).downcase
          if actor.user.demo && !email.end_with?(".invalid", "@example.com", "@example.org", "@example.net")
            raise DomainError, "demo_email_required"
          end

          guest = property.guests.create!(name: Fields.text(fields[:name], max: 90), email: email)
          AuditEntry.record!("guest.created", guest, actor)
          { guest: guest.snapshot }
        end
        render json: result, status: 201
      end
    end
  end
end
