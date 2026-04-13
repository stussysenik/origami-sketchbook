## ADDED Requirements

### Requirement: Runtime binds only to the loopback interface

The Vite dev server SHALL NOT bind to any interface other than
`127.0.0.1`. This requirement is enforced by `runtime/vite.config.js`
via `server.host: '127.0.0.1'`. A violation of this requirement is a
spec breach and SHALL be blocked at code review.

#### Scenario: vite.config.js pins localhost
- **WHEN** `runtime/vite.config.js` is read
- **THEN** the exported config contains `server: { host: '127.0.0.1' }` or an equivalent construct that binds only to loopback
- **AND** the file does NOT contain `host: true`, `host: '0.0.0.0'`, `host: '::'`, or any public-interface binding

#### Scenario: Runtime process binds only to loopback
- **GIVEN** the runtime is running
- **WHEN** `lsof -iTCP -sTCP:LISTEN` is run and filtered for the Vite port
- **THEN** the listening address is `127.0.0.1:<port>` only
- **AND** no `*:<port>`, `0.0.0.0:<port>`, or `[::]:<port>` entries appear

### Requirement: CSP blocks third-party origins

`runtime/index.html` SHALL include a Content-Security-Policy meta tag
(or equivalent HTTP response header) that restricts `default-src`,
`connect-src`, `script-src`, and `font-src` to `'self'`. The
`style-src` directive MAY include `'unsafe-inline'` to accommodate
Vite HMR during development. The `img-src` directive MAY include
`data:` and `blob:` for locally-generated content. All other
directives SHALL remain strict.

#### Scenario: CSP meta tag is present
- **WHEN** `runtime/index.html` is parsed
- **THEN** a `<meta http-equiv="Content-Security-Policy">` tag is present
- **AND** its content attribute contains `default-src 'self'`
- **AND** its content attribute contains `connect-src 'self'`
- **AND** its content attribute contains `script-src 'self'`
- **AND** its content attribute contains `font-src 'self'`

#### Scenario: Outbound fetch from runtime is blocked
- **GIVEN** the runtime is loaded in a browser
- **WHEN** any code attempts `fetch("https://api.example.com/anything")`
- **THEN** the browser console shows a CSP violation error
- **AND** the request does NOT leave the browser

### Requirement: No analytics, telemetry, or crash reporting packages

`runtime/package.json` SHALL NOT declare any dependency whose purpose
is analytics, telemetry, crash reporting, session replay, or user
tracking. Specifically forbidden substring matches in package names:
`sentry`, `posthog`, `mixpanel`, `amplitude`, `datadog`, `logrocket`,
`fullstory`, `heap`, `hotjar`, `segment`, `google-analytics`, `gtag`,
`newrelic`, `bugsnag`, `rollbar`.

#### Scenario: Dependency audit is clean
- **WHEN** the union of `dependencies`, `devDependencies`, and `peerDependencies` in `runtime/package.json` is audited
- **THEN** no package from the forbidden list above is present
- **AND** no package with a substring match on `analytics`, `telemetry`, or `tracking` in its name is present

#### Scenario: No phone-home code in runtime source
- **WHEN** `runtime/runtime.js` and `runtime/index.html` are searched for network-outbound patterns
- **THEN** no `fetch(` call targets an absolute URL with `https://` or `http://` as scheme
- **AND** no `new WebSocket(` call targets a non-localhost URL
- **AND** no `new EventSource(` call targets a non-localhost URL
- **AND** no `navigator.sendBeacon(` call exists
- **AND** all remaining `fetch(` calls use relative paths served by the local Vite server

### Requirement: .gitignore protects session state and private history

The project `.gitignore` SHALL contain at minimum these entries:

```
.mcp-state.json
prototypes/*/history/
```

These entries SHALL be present so that the session-local resume
marker and the full per-sketch snapshot history are not committed to
any remote by default. Individual sketches MAY opt in to committing
their history by creating a `.gitignore` override at the sketch level,
but the default is private.

#### Scenario: .gitignore contains required entries
- **WHEN** the project `.gitignore` is read
- **THEN** the line `.mcp-state.json` is present
- **AND** the line `prototypes/*/history/` is present

#### Scenario: git status does not show ignored files
- **GIVEN** `.mcp-state.json` exists and has been modified
- **AND** `prototypes/drag-snap-text/history/2026-04-13T14-22-00.json` exists
- **WHEN** `git status --short` is run
- **THEN** the output does NOT contain `.mcp-state.json`
- **AND** the output does NOT contain any path under `prototypes/*/history/`

### Requirement: README.md declares the privacy contract

`README.md` SHALL contain a Privacy Contract section (or a section
that explicitly names the contract) listing the invariants above as
non-negotiables, not preferences. This is the documentation-layer
enforcement that keeps future contributors (including future agent
sessions) from drifting.

#### Scenario: README privacy section exists
- **WHEN** `README.md` is read
- **THEN** it contains a heading matching `/privacy contract|privacy|non-negotiable/i`
- **AND** the section explicitly references: localhost-only bind, CSP, no analytics, no telemetry, no phone-home, no public distribution

### Requirement: runtime/package.json is marked private

`runtime/package.json` SHALL declare `"private": true` to prevent any
accidental `npm publish`. It SHALL NOT contain a `"publishConfig"`
section pointing at any registry. It SHALL NOT contain `"scripts.publish"`
or `"scripts.release"` entries.

#### Scenario: package.json is private
- **WHEN** `runtime/package.json` is parsed
- **THEN** `package.private === true`
- **AND** `package.publishConfig` is undefined or empty
- **AND** `package.scripts.publish` is undefined
- **AND** `package.scripts.release` is undefined

### Requirement: No public distribution surface

This change SHALL NOT produce an artifact intended for public
distribution. No published npm package, no hosted dev server, no
docker image, no app store build, no installer, no release tarball
attached to a GitHub release. The tool lives in the user's local
clone of this repository and is used by the user from Claude Code.

#### Scenario: No GitHub release workflow
- **WHEN** `.github/workflows/` is inspected
- **THEN** no workflow file references `release`, `publish`, `dockerhub`, `npm publish`, or equivalent distribution primitives for this tool

#### Scenario: No distribution scripts in shell
- **WHEN** `start_backend.sh` and any other `.sh` files in the repo root are inspected
- **THEN** no script targets `release`, `publish`, or `distribute` flows for the sketchbook tool
