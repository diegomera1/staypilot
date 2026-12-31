class RecordFinancialEvents < ActiveRecord::Migration[8.1]
  def change
    create_table :payments, id: :uuid do |t|
      t.references :property, null: false, type: :uuid, foreign_key: true
      t.uuid :booking_id, null: false
      t.string :purpose, null: false
      t.string :provider, null: false
      t.string :state, null: false
      t.integer :amount_cents, null: false
      t.string :currency, null: false, default: "USD", limit: 3
      t.string :checkout_id, index: { unique: true }
      t.string :provider_reference, index: { unique: true }
      t.datetime :paid_at
      t.timestamps
      t.index %i[booking_id purpose], unique: true, where: "state <> 'failed'", name: "one_active_payment_per_purpose"
      t.check_constraint "purpose IN ('deposit','balance')", name: :payment_purpose
      t.check_constraint "provider IN ('simulator','stripe_test')", name: :payment_provider
      t.check_constraint "state IN ('pending','paid','review','failed')", name: :payment_state
      t.check_constraint "currency = 'USD' AND amount_cents > 0", name: :payment_price
      t.check_constraint "(state IN ('paid','review')) = (paid_at IS NOT NULL)", name: :payment_timestamp
      t.index %i[property_id id], unique: true
    end
    add_foreign_key :payments, :bookings, column: %i[property_id booking_id], primary_key: %i[property_id id]

    create_table :refunds, id: :uuid do |t|
      t.references :property, null: false, type: :uuid, foreign_key: true
      t.uuid :payment_id, null: false, index: { unique: true }
      t.string :provider_reference, index: { unique: true }
      t.string :state, null: false, default: "pending"
      t.integer :amount_cents, null: false
      t.timestamps
      t.check_constraint "amount_cents > 0", name: :positive_refund
      t.check_constraint "state IN ('pending','succeeded','review')", name: :refund_state
    end
    add_foreign_key :refunds, :payments, column: %i[property_id payment_id], primary_key: %i[property_id id]

    create_table :webhook_events, id: :uuid do |t|
      t.string :event_id, null: false, index: { unique: true }
      t.string :event_type, null: false
      t.string :state, null: false
      t.string :reason
      t.references :payment, type: :uuid, foreign_key: true
      t.timestamps
      t.check_constraint "state IN ('received','processed','ignored','rejected')", name: :webhook_state
    end

    create_table :commands, id: :uuid do |t|
      t.references :membership, type: :uuid, null: false, foreign_key: true
      t.string :key, limit: 100, null: false
      t.string :fingerprint, null: false
      t.jsonb :result, null: false, default: {}
      t.timestamps
      t.index %i[membership_id key], unique: true, name: :command_once
    end

    create_table :audit_entries, id: :uuid do |t|
      t.references :property, null: false, type: :uuid, foreign_key: true
      t.references :membership, type: :uuid, foreign_key: true
      t.string :action, null: false
      t.string :subject_type, null: false
      t.uuid :subject_id, null: false
      t.string :reference
      t.timestamps
      t.index %i[property_id created_at]
    end
  end
end
