-- Minimal logic for layout calculations
-- No JSON module required for simple output

local input = arg[1] or "0"
local value = tonumber(input) or 0

-- Simple layout logic: calculate a "minimal" padding based on input
local padding = math.max(20, value * 0.1)

-- Format the JSON manually for simplicity
local result = string.format('{"status": "ok", "input": %d, "padding": %.2f, "algorithm": "Minimal-A"}', value, padding)
print(result)
