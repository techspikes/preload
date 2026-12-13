# Changelog

## [Unreleased]

### Added

- Allow `use` to return `undefined` for an unregistered key with `optional: true`.
- Support declaration merging to associate keys with value types in TypeScript.

### Changed

- Register values directly and return them unchanged from `use`.

## [0.1.0] - 2026-12-13

### Added

- Register values under string or symbol keys and retrieve them on demand.
- Remove registrations to allow values to be replaced.
- Support selecting environment-specific behavior through Node.js preload modules.
- Provide TypeScript declarations for the public API.
