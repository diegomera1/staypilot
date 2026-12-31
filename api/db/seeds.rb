# A single, atomic, non-destructive first-run dataset. Every identity is synthetic.
if Rails.configuration.x.demo && Rails.configuration.x.billing == "simulator"
  require_relative "seeds/example_property"
  ExampleProperty.new("BRUMA", "Casa Bruma", "Elena Torres", "Noah Ortiz").populate
  ExampleProperty.new("RIO", "Río Claro Camp", "Amara León", "Eva Mena").populate
else
  puts "Skipping demo accounts outside the local simulator."
end
