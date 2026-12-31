module Api
  module V1
    class QuotesController < ApplicationController
      def index
        stay = Stay.new(property, params)
        rooms = stay.available_rooms.map do |room|
          { room: room.snapshot, quote: stay.quote(room) }
        end
        render json: { available: rooms }
      end

      def create
        fields = input(:room_id, :check_in, :check_out, :party_size)
        stay = Stay.new(property, fields)
        room = property.rooms.find(Fields.id(fields[:room_id]))
        price = stay.quote(room)
        render json: { quote: price, available: !room.bookings.blocking.overlapping(stay.from, stay.to).exists? }
      end
    end
  end
end
