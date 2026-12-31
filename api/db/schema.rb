# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[8.1].define(version: 2026_12_31_230300) do
  # These are extensions that must be enabled in order to support this database
  enable_extension "btree_gist"
  enable_extension "pg_catalog.plpgsql"

  create_table "audit_entries", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "property_id", null: false
    t.uuid "membership_id"
    t.string "action", null: false
    t.string "subject_type", null: false
    t.uuid "subject_id", null: false
    t.string "reference"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["membership_id"], name: "index_audit_entries_on_membership_id"
    t.index ["property_id", "created_at"], name: "index_audit_entries_on_property_id_and_created_at"
    t.index ["property_id"], name: "index_audit_entries_on_property_id"
  end

  create_table "bookings", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "property_id", null: false
    t.uuid "room_id", null: false
    t.uuid "guest_id", null: false
    t.string "reference", null: false
    t.date "check_in", null: false
    t.date "check_out", null: false
    t.integer "party_size", null: false
    t.string "status", default: "held", null: false
    t.datetime "expires_at", null: false
    t.datetime "arrived_at"
    t.datetime "departed_at"
    t.jsonb "nights", null: false
    t.integer "total_cents", null: false
    t.integer "deposit_cents", null: false
    t.string "currency", limit: 3, default: "USD", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["expires_at"], name: "index_bookings_on_expires_at", where: "((status)::text = 'held'::text)"
    t.index ["property_id", "check_in"], name: "index_bookings_on_property_id_and_check_in"
    t.index ["property_id", "guest_id"], name: "index_bookings_on_property_id_and_guest_id"
    t.index ["property_id", "id"], name: "index_bookings_on_property_id_and_id", unique: true
    t.index ["property_id"], name: "index_bookings_on_property_id"
    t.index ["reference"], name: "index_bookings_on_reference", unique: true
    t.check_constraint "(check_out - check_in) >= 1 AND (check_out - check_in) <= 30", name: "stay_length"
    t.check_constraint "arrived_at IS NULL OR status::text = 'confirmed'::text", name: "arrival_requires_confirmation"
    t.check_constraint "currency::text = 'USD'::text AND total_cents > 0 AND deposit_cents >= 1 AND deposit_cents <= total_cents", name: "booking_price"
    t.check_constraint "departed_at IS NULL OR arrived_at IS NOT NULL AND departed_at >= arrived_at", name: "departure_after_arrival"
    t.check_constraint "jsonb_typeof(nights) = 'array'::text AND jsonb_array_length(nights) = (check_out - check_in)", name: "night_count"
    t.check_constraint "party_size >= 1 AND party_size <= 24", name: "party_size"
    t.check_constraint "status::text = ANY (ARRAY['held'::character varying, 'confirmed'::character varying, 'cancelled'::character varying, 'expired'::character varying]::text[])", name: "booking_state"
    t.exclusion_constraint "property_id WITH =, room_id WITH =, daterange(check_in, check_out, '[)'::text) WITH &&", where: "(status)::text = ANY ((ARRAY['held'::character varying, 'confirmed'::character varying])::text[])", using: :gist, name: "no_overlap"
  end

  create_table "commands", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "membership_id", null: false
    t.string "key", limit: 100, null: false
    t.string "fingerprint", null: false
    t.jsonb "result", default: {}, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["membership_id", "key"], name: "command_once", unique: true
    t.index ["membership_id"], name: "index_commands_on_membership_id"
  end

  create_table "guests", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "property_id", null: false
    t.string "name", limit: 90, null: false
    t.string "email", limit: 200, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["property_id", "email"], name: "index_guests_on_property_id_and_email", unique: true
    t.index ["property_id", "id"], name: "index_guests_on_property_id_and_id", unique: true
    t.index ["property_id"], name: "index_guests_on_property_id"
  end

  create_table "login_sessions", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "membership_id", null: false
    t.datetime "expires_at", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["expires_at"], name: "index_login_sessions_on_expires_at"
    t.index ["membership_id"], name: "index_login_sessions_on_membership_id"
  end

  create_table "memberships", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "user_id", null: false
    t.uuid "property_id", null: false
    t.string "role", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["property_id", "user_id"], name: "index_memberships_on_property_id_and_user_id", unique: true
    t.index ["property_id"], name: "index_memberships_on_property_id"
    t.index ["user_id"], name: "index_memberships_on_user_id"
    t.check_constraint "role::text = ANY (ARRAY['manager'::character varying, 'desk'::character varying]::text[])", name: "membership_role"
  end

  create_table "nightly_rates", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "room_id", null: false
    t.date "night", null: false
    t.integer "amount_cents", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["room_id", "night"], name: "index_nightly_rates_on_room_id_and_night", unique: true
    t.index ["room_id"], name: "index_nightly_rates_on_room_id"
    t.check_constraint "amount_cents >= 100 AND amount_cents <= 10000000", name: "override_price"
  end

  create_table "payments", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "property_id", null: false
    t.uuid "booking_id", null: false
    t.string "purpose", null: false
    t.string "provider", null: false
    t.string "state", null: false
    t.integer "amount_cents", null: false
    t.string "currency", limit: 3, default: "USD", null: false
    t.string "checkout_id"
    t.string "provider_reference"
    t.datetime "paid_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["booking_id", "purpose"], name: "one_active_payment_per_purpose", unique: true, where: "((state)::text <> 'failed'::text)"
    t.index ["checkout_id"], name: "index_payments_on_checkout_id", unique: true
    t.index ["property_id", "id"], name: "index_payments_on_property_id_and_id", unique: true
    t.index ["property_id"], name: "index_payments_on_property_id"
    t.index ["provider_reference"], name: "index_payments_on_provider_reference", unique: true
    t.check_constraint "(state::text = ANY (ARRAY['paid'::character varying, 'review'::character varying]::text[])) = (paid_at IS NOT NULL)", name: "payment_timestamp"
    t.check_constraint "currency::text = 'USD'::text AND amount_cents > 0", name: "payment_price"
    t.check_constraint "provider::text = ANY (ARRAY['simulator'::character varying, 'stripe_test'::character varying]::text[])", name: "payment_provider"
    t.check_constraint "purpose::text = ANY (ARRAY['deposit'::character varying, 'balance'::character varying]::text[])", name: "payment_purpose"
    t.check_constraint "state::text = ANY (ARRAY['pending'::character varying, 'paid'::character varying, 'review'::character varying, 'failed'::character varying]::text[])", name: "payment_state"
  end

  create_table "properties", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.string "name", limit: 90, null: false
    t.string "code", null: false
    t.string "time_zone", default: "America/Guayaquil", null: false
    t.string "currency", limit: 3, default: "USD", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["code"], name: "index_properties_on_code", unique: true
    t.check_constraint "currency::text = 'USD'::text", name: "property_usd"
  end

  create_table "refunds", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "property_id", null: false
    t.uuid "payment_id", null: false
    t.string "provider_reference"
    t.string "state", default: "pending", null: false
    t.integer "amount_cents", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["payment_id"], name: "index_refunds_on_payment_id", unique: true
    t.index ["property_id"], name: "index_refunds_on_property_id"
    t.index ["provider_reference"], name: "index_refunds_on_provider_reference", unique: true
    t.check_constraint "amount_cents > 0", name: "positive_refund"
    t.check_constraint "state::text = ANY (ARRAY['pending'::character varying, 'succeeded'::character varying, 'review'::character varying]::text[])", name: "refund_state"
  end

  create_table "rooms", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.uuid "property_id", null: false
    t.string "name", limit: 60, null: false
    t.string "code", limit: 16, null: false
    t.string "kind", null: false
    t.integer "capacity", null: false
    t.integer "nightly_cents", null: false
    t.boolean "active", default: true, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["property_id", "code"], name: "index_rooms_on_property_id_and_code", unique: true
    t.index ["property_id", "id"], name: "index_rooms_on_property_id_and_id", unique: true
    t.index ["property_id"], name: "index_rooms_on_property_id"
    t.check_constraint "capacity >= 1 AND capacity <= 24", name: "lodging_capacity"
    t.check_constraint "kind::text = ANY (ARRAY['room'::character varying, 'cabin'::character varying, 'pitch'::character varying]::text[])", name: "lodging_kind"
    t.check_constraint "nightly_cents >= 100 AND nightly_cents <= 10000000", name: "nightly_price"
  end

  create_table "users", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.string "name", null: false
    t.string "email", null: false
    t.string "password_digest", null: false
    t.boolean "demo", default: false, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["email"], name: "index_users_on_email", unique: true
  end

  create_table "webhook_events", id: :uuid, default: -> { "gen_random_uuid()" }, force: :cascade do |t|
    t.string "event_id", null: false
    t.string "event_type", null: false
    t.string "state", null: false
    t.string "reason"
    t.uuid "payment_id"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["event_id"], name: "index_webhook_events_on_event_id", unique: true
    t.index ["payment_id"], name: "index_webhook_events_on_payment_id"
    t.check_constraint "state::text = ANY (ARRAY['received'::character varying, 'processed'::character varying, 'ignored'::character varying, 'rejected'::character varying]::text[])", name: "webhook_state"
  end

  add_foreign_key "audit_entries", "memberships"
  add_foreign_key "audit_entries", "properties"
  add_foreign_key "bookings", "guests", column: ["property_id", "guest_id"], primary_key: ["property_id", "id"]
  add_foreign_key "bookings", "properties"
  add_foreign_key "bookings", "rooms", column: ["property_id", "room_id"], primary_key: ["property_id", "id"]
  add_foreign_key "commands", "memberships"
  add_foreign_key "guests", "properties"
  add_foreign_key "login_sessions", "memberships"
  add_foreign_key "memberships", "properties"
  add_foreign_key "memberships", "users"
  add_foreign_key "nightly_rates", "rooms"
  add_foreign_key "payments", "bookings", column: ["property_id", "booking_id"], primary_key: ["property_id", "id"]
  add_foreign_key "payments", "properties"
  add_foreign_key "refunds", "payments", column: ["property_id", "payment_id"], primary_key: ["property_id", "id"]
  add_foreign_key "refunds", "properties"
  add_foreign_key "rooms", "properties"
  add_foreign_key "webhook_events", "payments"
end
