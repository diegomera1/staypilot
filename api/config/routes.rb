Rails.application.routes.draw do
  get "/up", to: "rails/health#show", as: :rails_health_check
  namespace :api do
    namespace :v1 do
      resource :session, only: %i[show create destroy]
      resources :rooms, only: %i[index create update]
      resources :guests, only: %i[index create]
      get "availability", to: "quotes#index"
      resources :quotes, only: :create
      resources :bookings, only: %i[index show create] do
        member do
          post :cancel
          post :check_in
          post :check_out
          post :deposits
          post :balances
          get :receipt
        end
      end
      resources :payments, only: :index do
        post :refunds, on: :member
      end
      resources :activity, only: :index
      post "webhooks/stripe", to: "stripe_events#create"
    end
  end
end
