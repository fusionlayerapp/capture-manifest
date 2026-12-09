# Capture-Manifest

[![CI](https://github.com/fusionlayerapp/capture-manifest/actions/workflows/ci.yml/badge.svg)](https://github.com/fusionlayerapp/capture-manifest/actions/workflows/ci.yml)

**AI capture provenance protocol** — a machine-readable record of where an AI conversation artifact came from, who captured it, when, under what consent, and what was redacted.

Spun out of [UACP](https://github.com/hn2/uacp) per ADR 0038. Sibling protocols: [AAP](https://github.com/hn2/aap) (operator/action descriptions), [UACP](https://github.com/hn2/uacp) (context payloads).

## Problem

When an AI-generated artifact (a chat transcript, a code diff, a generated document) moves between tools, its provenance and capture context can be lost. Capture-Manifest records the source, capture agent, timestamp, declared consent basis, and redactions in a JSON record that travels with or references the artifact. These fields support auditing; a manifest alone does not establish legal compliance or prove the declared consent.

## Spec

- [`spec/v0.2/CAPTURE-MANIFEST.md`](spec/v0.2/CAPTURE-MANIFEST.md) — normative specification (v0.2; previous [`v0.1`](spec/v0.1/CAPTURE-MANIFEST.md))
- [`schema/v0.2/capture-manifest.schema.json`](schema/v0.2/capture-manifest.schema.json) — JSON Schema (v0.2; previous [`v0.1`](schema/capture-manifest.schema.json))

## Create and check a manifest

Start from [`examples/minimal.json`](examples/minimal.json) (required fields only) or [`examples/full.json`](examples/full.json), fill in your artifact hash and source details following the schema, then check the result:

```bash
# Run from this repository; the validator is not published as an npm package.
node tools/validate/index.js manifest.json
```

## Validate a manifest

```bash
node tools/validate/index.js path/to/manifest.json
```

Programmatic validation from the repository root (throws on invalid):

```js
const fs = require('node:fs')
const { validateManifest } = require('./tools/validate/index.js')
try {
  validateManifest(JSON.parse(fs.readFileSync('manifest.json', 'utf8')))
  console.log('valid')
} catch (err) {
  console.error('invalid:', err.message)
}
```

Exit code 0 = valid. Exit code 1 = validation error or bad file. Exit code 2 = missing argument.

## Worked example

[`examples/minimal.json`](examples/minimal.json) is a valid manifest for an artifact captured from a Continue.dev session:

```json
{
  "manifest_version": "0.2",
  "id": "mfst-00000000-0000-0000-0000-000000000001",
  "artifact_id": "art-00000000-0000-0000-0000-000000000001",
  "artifact_hash": "sha256:19a5b2e0dc16158a300b803721273460d9970dfabe58c2066a7613070b07a4fc",
  "source": { "vendor": "continue", "kind": "ide" },
  "agent": { "name": "fusionlayer-daemon", "version": "1.0.0" },
  "captured_at": "2026-05-21T10:00:01Z",
  "consent": { "basis": "explicit_consent" },
  "manifest_signature": "sha256:ec14ef47f42083e8e6b5de201b8affc02feab775612876592131de1537257819"
}
```

`artifact_hash` identifies the artifact by a SHA-256 digest. The consuming application must recompute and compare that digest; the manifest validator does not read or verify the referenced artifact. `consent.basis` records the declared basis for capture. [`examples/full.json`](examples/full.json) shows redaction and permission-grant fields. Validate either with `node tools/validate/index.js examples/minimal.json`.

## Run tests

```bash
npm test   # 50 tests (manifest validator + permission-grant validator + create tool)
```

## Key concepts

A Capture-Manifest answers: *where did this artifact come from, who captured it, when, under what consent, and what was stripped?*

It is designed to be regulator-legible (GDPR Article 13/14, CCPA §1798.100, EU AI Act).

The manifest references a UACP artifact by `artifact_id` and binds to it via `artifact_hash` (SHA-256 of the artifact's canonical JSON). Multiple manifests can chain via `prev_manifest_id`.

### Spec coverage (v0.2)

- §1–9: Core fields, signing, consent, redactions, GDPR/CCPA mapping
- §10: Permission model (IPC / REST / filesystem grant mechanisms, `CaptureMisPermissionsGrant`)
- §11: Privacy semantics (`redaction_level`: `none` | `balanced` | `strict`)
- §12: Delivery modes (batch polling default 30s, real-time IPC event-stream)
- §13: UACP compatibility (nesting in UACP metadata, artifact hash verification)

## License

Apache 2.0
