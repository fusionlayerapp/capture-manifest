'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const Ajv = require('ajv')
const addFormats = require('ajv-formats')
const { validateManifest } = require('../index.js')

const ROOT = path.resolve(__dirname, '../../..')
const SCHEMA = JSON.parse(fs.readFileSync(path.join(ROOT, 'schema/capture-manifest.schema.json'), 'utf8'))
const EXAMPLES_DIR = path.join(ROOT, 'examples')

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

test('schema compiles', () => {
  const ajv = new Ajv({ allErrors: true, strict: false })
  addFormats(ajv)
  const check = ajv.compile(SCHEMA)
  assert.equal(typeof check, 'function')
})

test('every valid example validates', () => {
  const ajv = new Ajv({ allErrors: true, strict: false })
  addFormats(ajv)
  const check = ajv.compile(SCHEMA)
  const { valid } = exampleFiles(EXAMPLES_DIR)
  assert.ok(valid.length > 0)
  for (const file of valid) {
    const doc = JSON.parse(fs.readFileSync(file, 'utf8'))
    assert.equal(check(doc), true, `${file}: ${JSON.stringify(check.errors)}`)
    assert.doesNotThrow(() => validateManifest(doc))
  }
})

test('every invalid example is rejected', () => {
  const ajv = new Ajv({ allErrors: true, strict: false })
  addFormats(ajv)
  const check = ajv.compile(SCHEMA)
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
