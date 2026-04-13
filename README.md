# Instagram Story Builder Prototype (Minimalist)

This project is a high-fidelity prototype of an Instagram Story Builder, featuring a minimalist aesthetic inspired by IA Writer. It uses a multi-language backend to power advanced features.

## Architecture

- **Frontend:** Origami Studio (`story_builder.origami`).
- **Backend Core (Go):** The central API hub.
- **AI Engine (Python):** Handles text refinement and suggestions.
- **Asset Service (Ruby):** Generates custom stickers and overlays.
- **Logic Module (Lua):** Performs layout and physics calculations.

## Getting Started

### 1. Start the Backend
The backend must be running for the Origami prototype to communicate with it.
```bash
./start_backend.sh
```

### 2. Open in Origami Studio
Open the `story_builder.origami` file in [Origami Studio](https://origami.design/).

## Features

- **Minimal Typography:** Uses a clean, typographic-focused design.
- **AI Text Refinement:** Send text to the Python engine to get a "minimalist" version.
- **Dynamic Stickers:** Generate custom stickers using the Ruby service.
- **Smart Layout:** Use Lua-powered logic for padding and layout calculations.

## Customization
- **Python (`backend/python/ai.py`):** Modify the `refine_text` function to change the AI style.
- **Ruby (`backend/ruby/assets.rb`):** Customize the `generate_sticker` SVG to create new assets.
- **Lua (`backend/lua/logic.lua`):** Adjust the layout algorithms.
- **Go (`backend/go/main.go`):** Add new API endpoints or orchestration logic.
