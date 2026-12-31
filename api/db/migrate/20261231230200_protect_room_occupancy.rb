class ProtectRoomOccupancy < ActiveRecord::Migration[8.1]
  def change
    # Keep extension availability independent from a rollback of this table.
    reversible do |direction|
      direction.up { enable_extension "btree_gist" unless extension_enabled?("btree_gist") }
    end

    create_table :bookings, id: :uuid do |t|
      t.references :property, null: false, type: :uuid, foreign_key: true
      t.uuid :room_id, null: false
      t.uuid :guest_id, null: false
      t.string :reference, null: false, index: { unique: true }
      t.date :check_in, null: false
      t.date :check_out, null: false
      t.integer :party_size, null: false
      t.string :status, null: false, default: "held"
      t.datetime :expires_at, null: false
      t.datetime :arrived_at
      t.datetime :departed_at
      t.jsonb :nights, null: false
      t.integer :total_cents, null: false
      t.integer :deposit_cents, null: false
      t.string :currency, null: false, default: "USD", limit: 3
      t.timestamps
      t.index %i[property_id id], unique: true
      t.index %i[property_id check_in]
      t.index %i[property_id guest_id]
      t.index :expires_at, where: "status = 'held'"
      t.check_constraint "check_out - check_in BETWEEN 1 AND 30", name: :stay_length
      t.check_constraint "party_size BETWEEN 1 AND 24", name: :party_size
      t.check_constraint "jsonb_typeof(nights) = 'array' AND jsonb_array_length(nights) = check_out - check_in", name: :night_count
      t.check_constraint "currency = 'USD' AND total_cents > 0 AND deposit_cents BETWEEN 1 AND total_cents", name: :booking_price
      t.check_constraint "status IN ('held','confirmed','cancelled','expired')", name: :booking_state
      t.check_constraint "arrived_at IS NULL OR status = 'confirmed'", name: :arrival_requires_confirmation
      t.check_constraint "departed_at IS NULL OR (arrived_at IS NOT NULL AND departed_at >= arrived_at)", name: :departure_after_arrival
    end

    add_foreign_key :bookings, :rooms, column: %i[property_id room_id], primary_key: %i[property_id id]
    add_foreign_key :bookings, :guests, column: %i[property_id guest_id], primary_key: %i[property_id id]

    # [arrival, departure) lets guests share a changeover day. A preflight
    # availability read cannot protect two concurrent transactions.
    add_exclusion_constraint :bookings,
      "property_id WITH =, room_id WITH =, daterange(check_in, check_out, '[)') WITH &&",
      using: :gist, where: "status IN ('held','confirmed')", name: "no_overlap"
  end
end
