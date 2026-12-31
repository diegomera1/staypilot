class ApplicationController < ActionController::Base
  protect_from_forgery with: :exception
  before_action :prevent_caching
  before_action :require_login!

  rescue_from DomainError do |error|
    problem(error.code, error.status)
  end
  rescue_from ActiveRecord::RecordNotFound do
    problem("not_found", 404)
  end
  rescue_from ActiveRecord::RecordInvalid do
    problem("invalid_record", 422)
  end
  rescue_from ActiveRecord::RecordNotUnique do
    problem("duplicate_record", 409)
  end
  rescue_from ActionController::InvalidAuthenticityToken do
    problem("invalid_csrf", 403)
  end
  rescue_from ActionController::ParameterMissing, ActionDispatch::Http::Parameters::ParseError do
    problem("invalid_payload", 400)
  end

  private

  def problem(code, status)
    render json: { error: { code: code, request_id: request.request_id } }, status: status
  end

  def prevent_caching
    response.set_header("Cache-Control", "no-store")
    if !request.get? && !request.head? && request.media_type != "application/json"
      raise DomainError.new("json_required", status: 415)
    end
  end

  def login
    return @login if defined?(@login)

    @login = session[:login_id].present? ? LoginSession.active.includes(membership: [ :user, :property ]).find_by(id: session[:login_id]) : nil
    if @login && @login.membership.user.demo && !Rails.configuration.x.demo
      @login = nil
    end
    @login
  end

  def require_login!
    raise DomainError.new("sign_in_required", status: 401) unless login
  end

  def actor
    login.membership
  end

  def property
    actor.property
  end

  def manager!
    raise DomainError.new("manager_required", status: 403) unless actor.manager?
  end

  def input(*keys)
    body = request.request_parameters
    raise DomainError.new("invalid_payload", status: 400) unless body.is_a?(Hash) && (body.keys.map(&:to_s) - keys.map(&:to_s)).empty?

    body.symbolize_keys
  end

  def command(fields, &block)
    Command.run!(actor: actor, key: request.headers["Idempotency-Key"],
      route: "#{request.request_method} #{request.path}", input: fields, &block)
  end
end
