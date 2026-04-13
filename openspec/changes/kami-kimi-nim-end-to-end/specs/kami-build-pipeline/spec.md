## ADDED Requirements

### Requirement: Kami builds from a fresh clone via a documented xcodebuild invocation

The change SHALL document a single canonical xcodebuild command that builds
`~/Desktop/kami` on `feat/nim-inference` from a clean DerivedData state
without hitting the `KeyboardShortcuts_KeyboardShortcuts.bundle` SPM
resource-bundle failure observed when target-based builds are used. The
command MUST use `-scheme Kami` (not `-target Kami`) so SPM package
dependencies resolve correctly, and MUST use an isolated `-derivedDataPath`
under the project's own `build/` so subsequent CLI runs do not collide with
Xcode GUI builds.

#### Scenario: Fresh clone, fresh DerivedData
- **WHEN** `~/Library/Developer/Xcode/DerivedData/Kami-*` and
  `~/Desktop/kami/build` are both deleted
- **AND** `xcodebuild -resolvePackageDependencies -project Kami.xcodeproj` is run
- **AND** `xcodebuild -project Kami.xcodeproj -scheme Kami -configuration Debug
  -derivedDataPath ./build/dd CODE_SIGN_IDENTITY="-" CODE_SIGNING_REQUIRED=NO
  CODE_SIGNING_ALLOWED=NO build` is run
- **THEN** `** BUILD SUCCEEDED **` is printed
- **AND** `./build/dd/Build/Products/Debug/Kami.app` exists as a valid bundle

#### Scenario: Re-running the same command is idempotent
- **WHEN** the canonical command is run twice in a row with no source changes
- **THEN** both runs succeed and the second is faster due to incremental
  compilation against the isolated DerivedData

### Requirement: Flowdeck config pins the Kami project so subsequent flowdeck builds work locally

The change SHALL save a flowdeck project configuration via `flowdeck config
set` so that running `flowdeck build` from `~/Desktop/kami` invokes the same
scheme + configuration + Mac target without re-prompting. The configuration
SHALL pin the project to `Kami.xcodeproj`, scheme to `Kami`, target to
`My Mac`, and configuration to `Debug`. Documentation SHALL note that
`flowdeck build` may still fail on a fresh clone because Kami's project file
references an Apple Team ID (`34UPX6P7YC`) the local user does not own — the
canonical xcodebuild command remains the unblocked path until that signing
issue is addressed in a separate change.

#### Scenario: Saving the flowdeck config
- **WHEN** `flowdeck config set -w Kami.xcodeproj -s Kami -D "My Mac"
  -C Debug -f` is run from `~/Desktop/kami`
- **THEN** flowdeck reports `Project configuration saved` with the four
  fields populated
- **AND** `flowdeck context --json` no longer reports `mode: discovery`

#### Scenario: Documenting the signing-block follow-up
- **WHEN** a contributor reads the change's tasks.md
- **THEN** they find a "follow-up" section noting the signing failure
- **AND** they find the canonical xcodebuild command as the unblocked
  fallback until signing is resolved
