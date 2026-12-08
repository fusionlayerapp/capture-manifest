'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const Ajv = require('ajv')
const addFormats = require('ajv-formats')
const { canonicalJson, sha256Hex, validateManifest, validatePermissionGrant } = require('../index.js')

const ROOT = path.resolve(__dirname, '../../..')
const V0_1_ID_BASE = 'https://github.com/hn2/capture-manifest/spec/v0.1/'
const V0_2_ID_BASE = 'https://github.com/fusionlayerapp/capture-manifest/spec/v0.2/'
const SCHEMA_V0_1 = JSON.parse(fs.readFileSync(path.join(ROOT, 'schema/capture-manifest.schema.json'), 'utf8'))
const GRANT_SCHEMA_V0_1 = JSON.parse(fs.readFileSync(path.join(ROOT, 'schema/permission-grant.schema.json'), 'utf8'))
const SCHEMA_V0_2_DIR = path.join(ROOT, 'schema/v0.2')
const SCHEMA_V0_2 = JSON.parse(fs.readFileSync(path.join(SCHEMA_V0_2_DIR, 'capture-manifest.schema.json'), 'utf8'))
const GRANT_SCHEMA_V0_2 = JSON.parse(fs.readFileSync(path.join(SCHEMA_V0_2_DIR, 'permission-grant.schema.json'), 'utf8'))
const EXAMPLES_DIR = path.join(ROOT, 'examples')

function collectRefs(node, out = []) {
  if (Array.isArray(node)) {
    for (const item of node) collectRefs(item, out)
  } else if (node && typeof node === 'object') {
    if (typeof node.$ref === 'string') out.push(node.$ref)
    for (const val of Object.values(node)) collectRefs(val, out)
  }
  return out
}

function exampleFiles(dir) {
  const valid = []
  const invalid = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      const sub = exampleFiles(full)
      if (/invalid/i.test(entry.name)) invalid.push(...sub.valid, ...sub.invalid)
      else { valid.push(...sub.valid); invalid.push(...sub.invalid) }
    } else if (entry.name.endsWith('.json')) {
      valid.push(full)
    }
  }
  return { valid, invalid }
}

test('every schema $id of the new version starts with the new base', () => {
  const files = fs.readdirSync(SCHEMA_V0_2_DIR).filter((f) => f.endsWith('.schema.json'))
  assert.ok(files.length > 0)
  for (const file of files) {
    const schema = JSON.parse(fs.readFileSync(path.join(SCHEMA_V0_2_DIR, file), 'utf8'))
    assert.equal(typeof schema.$id, 'string', `${file} must have $id`)
    assert.ok(schema.$id.startsWith(V0_2_ID_BASE), `${file} $id must start with ${V0_2_ID_BASE}, got ${schema.$id}`)
    assert.equal(schema.$id.includes('hn2'), false, `${file} $id must not contain hn2`)
    for (const ref of collectRefs(schema)) {
      if (/^https?:\/\//.test(ref)) {
        assert.ok(ref.startsWith(V0_2_ID_BASE), `${file} absolute $ref must start with ${V0_2_ID_BASE}, got ${ref}`)
      }
      assert.equal(ref.includes('hn2'), false, `${file} $ref must not contain hn2`)
    }
  }
})

test('v0.1 and v0.2 schemas compile', () => {
  assert.ok(SCHEMA_V0_1.$id.startsWith(V0_1_ID_BASE))
  assert.ok(GRANT_SCHEMA_V0_1.$id.startsWith(V0_1_ID_BASE))
  for (const schema of [SCHEMA_V0_1, GRANT_SCHEMA_V0_1, SCHEMA_V0_2, GRANT_SCHEMA_V0_2]) {
    const ajv = new Ajv({ allErrors: true, strict: false })
    addFormats(ajv)
    const check = ajv.compile(schema)
    assert.equal(typeof check, 'function')
  }
})

test('every valid example validates', () => {
  const ajv = new Ajv({ allErrors: true, strict: false })
  addFormats(ajv)
  const check = ajv.compile(SCHEMA_V0_2)
  const { valid } = exampleFiles(EXAMPLES_DIR)
  assert.ok(valid.length > 0)
  for (const file of valid) {
    const doc = JSON.parse(fs.readFileSync(file, 'utf8'))
    assert.equal(check(doc), true, `${file}: ${JSON.stringify(check.errors)}`)
    assert.doesNotThrow(() => validateManifest(doc))
  }
})

test('v0.1 schemas validate v0.1 manifest and permission grant', () => {
  const ajv = new Ajv({ allErrors: true, strict: false })
  addFormats(ajv)
  const checkManifestV01 = ajv.compile(SCHEMA_V0_1)
  const checkGrantV01 = ajv.compile(GRANT_SCHEMA_V0_1)
  const checkManifestV02 = ajv.compile(SCHEMA_V0_2)

  const m = {
    manifest_version: '0.1',
    id: 'mfst-v01-0001',
    artifact_id: 'art-v01-0001',
    artifact_hash: 'sha256:' + 'a'.repeat(64),
    source: { vendor: 'continue', kind: 'ide' },
    agent: { name: 'fusionlayer-daemon', version: '1.0.0' },
    captured_at: '2026-05-21T10:00:01Z',
    consent: { basis: 'explicit_consent' },
  }
  m.manifest_signature = 'sha256:' + sha256Hex(canonicalJson(m))

  assert.equal(checkManifestV01(m), true, JSON.stringify(checkManifestV01.errors))
  assert.equal(checkManifestV02(m), false)
  assert.doesNotThrow(() => validateManifest(m))

  const g = {
    capture_manifest_version: '0.1',
    vendor: 'cursor',
    agent_key_id: 'sha256:' + 'b'.repeat(64),
    granted_at: '2026-05-21T10:00:00Z',
    allowed_kinds: ['conversation', 'metadata'],
  }
  assert.equal(checkGrantV01(g), true, JSON.stringify(checkGrantV01.errors))
  assert.doesNotThrow(() => validatePermissionGrant(g))
})

test('v0.2 permission-grant schema validates v0.2 grant and rejects invalid', () => {
  const ajv = new Ajv({ allErrors: true, strict: false })
  addFormats(ajv)
  const checkGrantV02 = ajv.compile(GRANT_SCHEMA_V0_2)

  const g = {
    capture_manifest_version: '0.2',
    vendor: 'cursor',
    agent_key_id: 'sha256:' + 'b'.repeat(64),
    granted_at: '2026-12-08T10:00:00Z',
    allowed_kinds: ['conversation', 'metadata'],
  }
  assert.equal(checkGrantV02(g), true, JSON.stringify(checkGrantV02.errors))
  assert.doesNotThrow(() => validatePermissionGrant(g))

  assert.equal(checkGrantV02({ ...g, capture_manifest_version: '0.1' }), false)
  assert.equal(checkGrantV02({ ...g, revoked: true }), false)
})

test('every invalid example is rejected', () => {
  const ajv = new Ajv({ allErrors: true, strict: false })
  addFormats(ajv)
  const check = ajv.compile(SCHEMA_V0_2)
  const { invalid, valid } = exampleFiles(EXAMPLES_DIR)
  for (const file of invalid) {
    const doc = JSON.parse(fs.readFileSync(file, 'utf8'))
    let ok = check(doc)
    if (ok) {
      try { validateManifest(doc); ok = true } catch { ok = false }
    }
    assert.equal(ok, false, `Expected invalid: ${file}`)
  }
  const base = JSON.parse(fs.readFileSync(valid[0], 'utf8'))
  const missingReq = { ...base }
  delete missingReq.manifest_signature
  assert.equal(check(missingReq), false)
  assert.throws(() => validateManifest(missingReq))
})
