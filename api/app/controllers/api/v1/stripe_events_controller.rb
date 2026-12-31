module Api
  module V1
    # Authentication here is Stripe's signature on the original request
    # bytes. No operator cookies, client-supplied role or browser redirect.
    class StripeEventsController < ActionController::API
      wrap_parameters false

      def create
        result = Billing::ReceiveEvent.new(request.raw_post, request.headers["Stripe-Signature"]).call
        render json: { state: result }
      rescue DomainError => error
        render json: { error: { code: error.code } }, status: error.status
      end
    end
  end
end
