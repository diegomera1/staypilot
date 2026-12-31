class CreateLodgingDirectory < ActiveRecord::Migration[8.1]
  def change
    create_table :properties, id: :uuid do |t|
      t.string :name, null: false, limit: 90
      t.string :code, null: false, index: { unique: true }
      t.string :time_zone, null: false, default: "America/Guayaquil"
      t.string :currency, null: false, default: "USD", limit: 3
      t.timestamps
      t.check_constraint "currency = 'USD'", name: :property_usd
    end

    create_table :users, id: :uuid do |t|
      t.string :name, null: false
      t.string :email, null: false, index: { unique: true }
      t.string :password_digest, null: false
      t.boolean :demo, null: false, default: false
      t.timestamps
    end

    create_table :memberships, id: :uuid do |t|
      t.references :user, null: false, type: :uuid, foreign_key: true
      t.references :property, null: false, type: :uuid, foreign_key: true
      t.string :role, null: false
      t.timestamps
      t.index %i[property_id user_id], unique: true
      t.check_constraint "role IN ('manager', 'desk')", name: :membership_role
    end

    create_table :login_sessions, id: :uuid do |t|
      t.references :membership, null: false, type: :uuid, foreign_key: true
      t.datetime :expires_at, null: false, index: true
      t.timestamps
    end

    create_table :guests, id: :uuid do |t|
      t.references :property, null: false, type: :uuid, foreign_key: true
      t.string :name, null: false, limit: 90
      t.string :email, null: false, limit: 200
      t.timestamps
      t.index %i[property_id email], unique: true
      t.index %i[property_id id], unique: true
    end

    create_table :rooms, id: :uuid do |t|
      t.references :property, null: false, type: :uuid, foreign_key: true
      t.string :name, null: false, limit: 60
      t.string :code, null: false, limit: 16
      t.string :kind, null: false
      t.integer :capacity, null: false
      t.integer :nightly_cents, null: false
      t.boolean :active, null: false, default: true
      t.timestamps
      t.index %i[property_id code], unique: true
      t.index %i[property_id id], unique: true
      t.check_constraint "kind IN ('room','cabin','pitch')", name: :lodging_kind
      t.check_constraint "capacity BETWEEN 1 AND 24", name: :lodging_capacity
      t.check_constraint "nightly_cents BETWEEN 100 AND 10000000", name: :nightly_price
    end

    create_table :nightly_rates, id: :uuid do |t|
      t.references :room, type: :uuid, null: false, foreign_key: true
      t.date :night, null: false
      t.integer :amount_cents, null: false
      t.timestamps
      t.index %i[room_id night], unique: true
      t.check_constraint "amount_cents BETWEEN 100 AND 10000000", name: :override_price
    end
  end
end
