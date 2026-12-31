module Fields
  module_function

  def date(value)
    raise DomainError, "invalid_date" unless value.is_a?(String) && value.match?(/\A\d{4}-\d{2}-\d{2}\z/)

    Date.iso8601(value)
  rescue Date::Error
    raise DomainError, "invalid_date"
  end

  def integer(value, range:, code:)
    unless (value.is_a?(Integer) || value.is_a?(String)) &&
        value.to_s.match?(/\A\d{1,9}\z/) && range.include?(value.to_i)
      raise DomainError, code
    end
    value.to_i
  end

  def text(value, max: 100)
    raise DomainError, "invalid_text" unless value.is_a?(String) && value.squish.present? && value.size <= max

    value.squish
  end

  def id(value)
    raise DomainError, "invalid_id" unless value.is_a?(String) && value.match?(/\A[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\z/i)

    value
  end
end
