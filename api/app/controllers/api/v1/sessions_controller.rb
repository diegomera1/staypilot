module Api
  module V1
    class SessionsController < ApplicationController
      skip_before_action :require_login!, only: %i[show create]
      rate_limit to: 12, within: 1.minute, only: :create, with: -> { problem("slow_down", 429) }

      def show
        render json: response_body_for_client
      end

      def create
        selected = credentials
        raise DomainError.new("invalid_credentials", status: 401) unless selected

        login&.destroy!
        reset_session
        @login = selected.login_sessions.create!(expires_at: 8.hours.from_now)
        session[:login_id] = @login.id
        render json: response_body_for_client
      end

      def destroy
        login.destroy!
        reset_session
        @login = nil
        render json: response_body_for_client
      end

      private

      def credentials
        fields = input(:demo_id, :email, :password, :property_code)
        if fields[:demo_id]
          return unless Rails.configuration.x.demo

          return demo_memberships.find_by(id: Fields.id(fields[:demo_id]))
        end

        email = Fields.text(fields[:email], max: 200)
        pass = fields[:password]
        return unless pass.is_a?(String) && pass.bytesize.between?(1, 72)

        user = User.authenticate_by(email: email, password: pass)
        return if !user || user.demo

        user.memberships.joins(:property).find_by(properties: { code: Fields.text(fields[:property_code]) })
      end

      def demo_memberships
        Membership.joins(:user, :property).where(users: { demo: true }).includes(:user, :property).order("properties.code", :role)
      end

      def response_body_for_client
        options = if Rails.configuration.x.demo
          demo_memberships.map do |entry|
            { id: entry.id, name: entry.user.name, role: entry.role, property: entry.property.name }
          end
        else
          []
        end
        {
          csrf: form_authenticity_token,
          demo_accounts: options,
          billing_mode: Rails.configuration.x.billing,
          hold_minutes: Rails.configuration.x.hold_minutes,
          actor: login && { id: actor.id, name: actor.user.name, role: actor.role },
          property: login && property.slice(:name, :code, :time_zone, :currency).merge(today: property.today),
          now: Time.current
        }
      end
    end
  end
end
