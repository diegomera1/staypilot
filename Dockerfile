FROM node:24.22.3-bookworm-slim@sha256:873f586f3794f52281bd039bf02c048a0be08fde619338f9941bad1eb6b34530 AS browser
WORKDIR /web
COPY web/package*.json ./
RUN npm ci --ignore-scripts --no-fund --no-audit
COPY web/ ./
RUN npm run build

FROM ruby:3.4.13-slim-bookworm@sha256:1485de241ece6ca3bab3b2c89c5ada167037b49c2e0ffa69e444bd2edba9c97c AS base
ENV RAILS_ENV=production BUNDLE_DEPLOYMENT=1 BUNDLE_WITHOUT=development:test BUNDLE_PATH=/usr/local/bundle \
    BIND_ADDRESS=0.0.0.0 PORT=3000
WORKDIR /app
RUN apt-get update -qq && apt-get install --no-install-recommends -y libpq5 ca-certificates \
    && rm -rf /var/lib/apt/lists/*

FROM base AS dependencies
RUN apt-get update -qq && apt-get install --no-install-recommends -y build-essential libpq-dev libyaml-dev pkg-config \
    && rm -rf /var/lib/apt/lists/*
COPY api/Gemfile api/Gemfile.lock ./
RUN bundle install --jobs=3 && rm -rf /usr/local/bundle/ruby/*/cache

FROM base AS runtime
RUN useradd --uid 10001 --create-home --shell /usr/sbin/nologin desk
COPY --from=dependencies /usr/local/bundle /usr/local/bundle
COPY --chown=desk:desk api/ ./
COPY --from=browser --chown=desk:desk /web/dist ./public
RUN mkdir -p tmp/pids log && chown -R desk:desk /app/tmp /app/log
USER desk
EXPOSE 3000
ENTRYPOINT ["./bin/container"]
CMD ["bundle", "exec", "puma", "-C", "config/puma.rb"]
