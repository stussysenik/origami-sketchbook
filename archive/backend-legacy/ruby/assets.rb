require 'json'
require 'base64'

def generate_sticker(type)
    # Generate a simple SVG sticker as a base64 string
    svg = <<-SVG
<svg width="100" height="100" xmlns="http://www.w3.org/2000/svg">
  <rect width="100" height="100" fill="black" rx="20"/>
  <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="white" font-family="monospace" font-size="12">#{type.upcase}</text>
</svg>
    SVG
    
    encoded = Base64.strict_encode64(svg)
    { status: "ok", type: type, data: "data:image/svg+xml;base64,#{encoded}" }
end

if __FILE__ == $0
    asset_type = ARGV[0] || "sticker"
    result = generate_sticker(asset_type)
    puts JSON.generate(result)
end
