module Api
  module V1
    class RoomsController < ApplicationController
      before_action :manager!, except: :index

      def index
        render json: { rooms: property.rooms.order(:code).map(&:snapshot) }
      end

      def create
        fields = input(:name, :code, :kind, :capacity, :nightly_cents)
        data = command(fields) do
          room = property.rooms.create!(**room_values(fields), code: Fields.text(fields[:code], max: 16),
            kind: Fields.text(fields[:kind]))
          AuditEntry.record!("room.created", room, actor)
          { room: room.snapshot }
        end
        render json: data, status: 201
      end

      def update
        fields = input(:name, :capacity, :nightly_cents, :active)
        data = command(fields) do
          room = property.rooms.lock.find(params[:id])
          room.assign_attributes(room_values(fields))
          if fields.key?(:active)
            raise DomainError, "invalid_record" unless [ true, false ].include?(fields[:active])

            room.active = fields[:active]
          end
          future = room.bookings.blocking.where("check_out > ?", property.today)
          capacity = future.maximum(:party_size)
          if capacity && (!room.active? || room.capacity < capacity)
            raise DomainError.new("room_in_use", status: 409)
          end

          room.save!
          AuditEntry.record!("room.updated", room, actor)
          { room: room.snapshot }
        end
        render json: data
      end

      private

      def room_values(fields)
        {
          name: Fields.text(fields[:name], max: 60),
          capacity: Fields.integer(fields[:capacity], range: 1..24, code: "invalid_capacity"),
          nightly_cents: Fields.integer(fields[:nightly_cents], range: 100..10_000_000, code: "invalid_price")
        }
      end
    end
  end
end
