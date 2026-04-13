## ADDED Requirements

### Requirement: Runtime binds only to 127.0.0.1

The Vite dev server SHALL bind to `127.0.0.1` only, never `0.0.0.0`,
never a public interface, never IPv6 `::`. This is configured in
`runtime/vite.config.js` via `server.host: '127.0.0.1'` and is
enforced at the OS level at bind time.

#### Scenario: Binding is localhost-only
- **GIVEN** the runtime is running via `pnpm dev` (or `npm run dev` / `bun run dev`)
- **WHEN** `lsof -iTCP:5173 -sTCP:LISTEN` is run
- **THEN** the output shows the listen address as `127.0.0.1:5173`
- **AND** the address is NOT `*:5173`, `0.0.0.0:5173`, or `[::]:5173`

#### Scenario: External interface is unreachable
- **GIVEN** the runtime is running on the user's Mac
- **WHEN** another device on the same LAN attempts to connect to `http://<mac-ip>:5173/`
- **THEN** the connection is refused at the TCP level
- **AND** the runtime process logs no record of the connection attempt

### Requirement: Runtime enforces CSP at the document level

`runtime/index.html` SHALL declare a Content-Security-Policy via
`<meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'self'; script-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'">`.
The `style-src 'unsafe-inline'` allowance is permitted solely because
Vite HMR injects inline styles during development. The `img-src`
allowance for `data:` and `blob:` is permitted for locally-generated
content only. All other directives SHALL remain strict.

#### Scenario: CSP blocks third-party origins
- **GIVEN** the runtime is loaded in a browser
- **WHEN** a patch attempts `fetch("https://example.com/data")`
- **THEN** the browser blocks the request with `Refused to connect ... violates CSP directive "connect-src 'self'"`
- **AND** the runtime logs the violation to console

#### Scenario: No third-party script or style tags
- **WHEN** `runtime/index.html` is inspected
- **THEN** no `<script src="https://...">` tags are present
- **AND** no `<link rel="stylesheet" href="https://...">` tags are present
- **AND** no `<link rel="preconnect" href="https://...">` tags are present
- **AND** no `<link href="https://...">` font imports are present

### Requirement: Runtime loads sketch by URL query parameter

The runtime SHALL read the sketch name from the URL query parameter
`sketch` (e.g. `/?sketch=drag-snap-text`) and fetch
`/prototypes/<name>/sketch.json` relative to the document root. If the
parameter is missing, the runtime SHALL display a chooser listing all
sketches found under `prototypes/`.

#### Scenario: Sketch parameter loads the correct sketch
- **GIVEN** `prototypes/drag-snap-text/sketch.json` exists
- **WHEN** the browser navigates to `http://127.0.0.1:5173/?sketch=drag-snap-text`
- **THEN** the runtime fetches `/prototypes/drag-snap-text/sketch.json`
- **AND** renders the layers, patches, and wiring declared there
- **AND** binds the declared gestures to their targets

#### Scenario: Missing sketch parameter shows chooser
- **WHEN** the browser navigates to `http://127.0.0.1:5173/`
- **THEN** the runtime displays a list of all sketch folder names under `prototypes/`
- **AND** each entry links to `/?sketch=<name>`

#### Scenario: Unknown sketch name shows error
- **GIVEN** no folder `prototypes/no-such-sketch/` exists
- **WHEN** the browser navigates to `http://127.0.0.1:5173/?sketch=no-such-sketch`
- **THEN** the runtime fetches `prototypes/no-such-sketch/sketch.json`, receives 404
- **AND** renders an error banner `sketch not found: no-such-sketch`
- **AND** no patches are evaluated

### Requirement: Patch evaluation runs in a requestAnimationFrame loop

The runtime SHALL call each patch's
`evaluate(inputs, outputs, state, feel)` function once per animation
frame via `requestAnimationFrame`. Patch outputs SHALL be propagated
to wired destinations (other patches' inputs or layer transform
fields) before the next frame's evaluations begin. Patches SHALL be
evaluated in topological order based on the `wiring` array so that
producers run before consumers within a single frame.

#### Scenario: Single patch per frame
- **GIVEN** a sketch with one patch wired to a layer's `x` position
- **WHEN** the browser raises an animation frame
- **THEN** `patch.evaluate` is called exactly once for that frame
- **AND** the returned output value is written to `layer.style.transform`
- **AND** the next frame evaluates the patch again with updated inputs

#### Scenario: Topologically-ordered evaluation
- **GIVEN** two patches A and B where B's input is wired to A's output
- **WHEN** the runtime evaluates a frame
- **THEN** A's `evaluate` is called first
- **AND** A's output value is propagated to B's input before B's `evaluate` is called
- **AND** B's `evaluate` sees A's output as an input value

### Requirement: Runtime imports feel math from runtime/feel/

The runtime SHALL import `SpringCallback`, `TransitionFunction`, and
`LayerHookup` from `runtime/feel/` and make them available to patch
bodies via a `feel` parameter on `evaluate`. The feel math files SHALL
be unmodified copies of their upstream counterparts at
`~/Desktop/origami/Origami Plugin/Code Export/` as of 2016-10-27 and
SHALL NOT be modified after copy.

#### Scenario: Feel math functions are callable from patches
- **GIVEN** a patch's `evaluate` function calls `feel.spring(currentValue, targetValue, 200, 20, dt)`
- **WHEN** the runtime evaluates the patch
- **THEN** the call dispatches to `SpringCallback.js`
- **AND** returns the same numeric result the upstream implementation would produce for the same inputs

#### Scenario: Attribution file exists and preserves upstream license
- **WHEN** `runtime/feel/ATTRIBUTION.md` is read
- **THEN** it attributes `SpringCallback.js`, `TransitionFunction.js`, and `LayerHookup.js` to Facebook's archived `facebookarchive/origami` repository
- **AND** reproduces the upstream MIT LICENSE notice
- **AND** links to `https://github.com/facebookarchive/origami`
- **AND** notes the exact commit or date of the copy

### Requirement: Gesture binding covers the v1 gesture set

The runtime SHALL bind browser pointer / touch / wheel events to patch
inputs according to the `gestures` array in `sketch.json`. Supported
gesture types in v1 are `pan`, `pinch`, `rotate`, `tap`, `long-press`,
and `wheel`. Each gesture SHALL produce a structured event object that
the runtime writes to wired patch inputs.

#### Scenario: Pan gesture drives a patch input
- **GIVEN** a sketch with `gestures: [{"id": "drag", "type": "pan", "target": "textLayer"}]` and wiring `{"from": "drag", "to": "element-drag.inputs.touch"}`
- **WHEN** the user presses and moves the pointer on `textLayer`
- **THEN** the runtime sets `element-drag.inputs.touch = {x, y, active: true, phase: "move"}`
- **AND** the patch's `evaluate` sees the live pointer position each frame
- **WHEN** the user releases the pointer
- **THEN** the runtime sets `element-drag.inputs.touch = {x, y, active: false, phase: "end"}` for exactly one frame, then `{active: false, phase: "idle"}` thereafter

#### Scenario: Two-finger rotate on macOS trackpad
- **GIVEN** a sketch with `gestures: [{"id": "rot", "type": "rotate", "target": "root"}]`
- **WHEN** the user performs a two-finger rotate gesture on the macOS trackpad
- **THEN** the runtime receives a `wheel` event with `ctrlKey: true` (macOS convention for rotation)
- **AND** converts it to a rotation delta in radians
- **AND** writes `{deltaRad, active: true}` to the wired patch input
