module Api
  module V1
    class BookingsController < ApplicationController
      def index
        from = Fields.date(params[:from])
        to = Fields.date(params[:to])
        raise DomainError, "invalid_window" unless (1..366).include?((to - from).to_i)

        bookings = scope.overlapping(from, to).order(:check_in, :reference)
        # The hold indicator belongs to the property, not to the selected
        # calendar window. A booking made far ahead still needs a deposit.
        outstanding = property.bookings.where(status: "held").where("expires_at > ?", Time.current).pluck(:deposit_cents)
        render json: { bookings: bookings.map(&:snapshot), today: property.today, now: Time.current,
          holds: { count: outstanding.size, amount_cents: outstanding.sum } }
      end

      def show
        render json: { booking: scope.find(params[:id]).detail }
      end

      def create
        fields = input(:room_id, :guest_id, :check_in, :check_out, :party_size, :expected_total_cents)
        saved = command(fields) { { booking: Bookings::Create.call(actor, fields).detail } }
        render json: saved, status: 201
      end

      def cancel
        transition :cancel
      end

      def check_in
        transition :check_in
      end

      def check_out
        transition :check_out
      end

      def deposits
        collect "deposit"
      end

      def balances
        collect "balance"
      end

      def receipt
        booking = scope.find(params[:id])
        render json: {
          receipt: { type: "DEMO", property: property.name, booking: booking.detail,
            notice: "Simulation only. No live payment. Not a tax invoice." }
        }
      end

      private

      def scope
        property.bookings.includes(:room, :guest, payments: :refund)
      end

      def transition(action)
        data = command(input) do
          { booking: Bookings::Transition.call(actor, params[:id], action).detail }
        end
        render json: data
      end

      def collect(purpose)
        # Commit before talking to an external service. Network retries use
        # the same local ID, even if the HTTP caller loses its response.
        data = command(input) { { payment: Billing::Collect.call(actor, params[:id], purpose).snapshot } }
        payment = property.payments.find(data.dig("payment", "id"))
        if payment.provider == "stripe_test" && payment.state == "pending"
          data = data.merge("checkout_url" => Billing::Sandbox.new.checkout(payment))
        end
        render json: data, status: 201
      end
    end
  end
end
