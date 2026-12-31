module Api
  module V1
    class PaymentsController < ApplicationController
      def index
        payments = property.payments.includes(:refund, booking: :guest).order(created_at: :desc)
        ledger = payments.map do |payment|
          booking = payment.booking
          payment.snapshot.merge(reference: booking.reference, guest_name: booking.guest.name,
            booking_status: booking.current_status)
        end
        render json: { payments: ledger }
      end

      def refunds
        manager!
        data = command(input) { { refund_id: Billing::Collect.refund(actor, params[:id]).id } }
        refund = property.refunds.find(data.fetch("refund_id"))
        Billing::Sandbox.new.refund(refund) if refund.payment.provider == "stripe_test" && refund.state == "pending"
        render json: { refund: refund.reload.slice(:id, :state, :amount_cents) }, status: 201
      end
    end
  end
end
