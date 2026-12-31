class Command < ApplicationRecord
  belongs_to :membership

  # The insert and the business effect commit together. A concurrent retry
  # either proceeds after a rollback or reads the winner after a commit.
  def self.run!(actor:, key:, route:, input:)
    unless key.is_a?(String) && key.match?(/\A[a-zA-Z0-9:._-]{8,100}\z/)
      raise DomainError.new("idempotency_key_required", status: 400)
    end

    fingerprint = Digest::SHA256.hexdigest(JSON.generate([ route, canonical(input) ]))
    transaction(requires_new: true) do
      command = create!(membership: actor, key: key, fingerprint: fingerprint)
      data = yield.as_json.deep_stringify_keys
      command.update!(result: data)
      data
    end
  rescue ActiveRecord::RecordNotUnique => error
    raise unless error.cause.is_a?(PG::UniqueViolation) &&
      error.cause.result.error_field(PG::Result::PG_DIAG_CONSTRAINT_NAME) == "command_once"

    command = find_by!(membership: actor, key: key)
    raise DomainError.new("key_reused", status: 409) unless command.fingerprint == fingerprint

    command.result
  end

  def self.canonical(input)
    case input
    when Hash
      input.stringify_keys.sort.to_h.transform_values { |value| canonical(value) }
    when Array
      input.map { |value| canonical(value) }
    else
      input
    end
  end
  private_class_method :canonical
end
