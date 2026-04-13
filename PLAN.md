# Instagram Story Builder Prototype: IA Writer Style

## Goal
Build a minimal, high-fidelity Instagram Story Builder prototype in Origami Studio, featuring custom fonts (IA Writer style) and "custom features" powered by a multi-language backend (Ruby, Python, Lua, Go).

## Architecture

### 1. Frontend: Origami Studio (`story_builder.origami`)
- **Canvas:** 9:16 aspect ratio workspace for story composition.
- **UI Components:**
  - **Canvas Layer:** Main area for text, images, and stickers.
  - **Toolbar:** Minimalist controls for tools (Text, Typeface, Filters, Stickers).
  - **IA Writer Mode:** A toggle for a distraction-free, typographic-focused design.
- **Interactions:**
  - **Text Entry:** Interactive text boxes with real-time typography updates.
  - **Font Selector:** Switch between iA Writer Quattro, Mono, and Serif fonts.
  - **Backend Bridge:** JavaScript patches in Origami that make network calls to the Local Backend.

### 2. Backend: Multi-Language Core
A unified local server that provides advanced features to the Origami prototype.

- **Go (Core Hub):**
  - **Role:** Main API server (e.g., using Fiber or Gin).
  - **Function:** Orchestrates requests between Origami and other language modules. Provides high-speed data handling.
- **Python (AI Engine):**
  - **Role:** Text and Image AI.
  - **Function:** Uses LLMs (via API or local models) for caption suggestions, "IA Writer" style text refinement, and image analysis.
- **Ruby (Asset Service):**
  - **Role:** Asset management and generation.
  - **Function:** Generates dynamic stickers, SVG overlays, or processes image assets.
- **Lua (Logic Module):**
  - **Role:** Embedded logic.
  - **Function:** Executes lightweight, high-performance logic scripts for things like layout calculations or custom physics.

### 3. Design System: IA Writer Aesthetic
- **Typography:** Focused on clean, monochromatic typography.
- **Palette:** High contrast (Black/White), minimal icons.
- **Spacing:** Generous whitespace, focus on readability.

## Implementation Steps

1. **Setup Backend:**
   - [ ] Initialize Go API server.
   - [ ] Create Python AI bridge (e.g., using FastAPI or a simple script).
   - [ ] Create Ruby asset processor.
   - [ ] Integrate Lua logic engine.
2. **Develop Origami Prototype:**
   - [ ] Draft the `.origami` file structure (JSON).
   - [ ] Implement the Canvas and Toolbar UI.
   - [ ] Set up "IA Writer" font styles.
   - [ ] Create the Bridge patches for network communication.
3. **Integration:**
   - [ ] Connect Origami "Text Suggestion" to the Python AI engine.
   - [ ] Connect Origami "Sticker Library" to the Ruby asset service.
   - [ ] Verify real-time interactions and performance.
4. **Finalization:**
   - [ ] Package for opening in Origami Studio.
   - [ ] Add instructions for running the multi-language backend.

## Success Criteria
- [ ] Valid `.origami` file that can be opened and interacted with.
- [ ] Minimal "IA Writer" aesthetic achieved.
- [ ] Functional backend bridge utilizing all four requested languages.
