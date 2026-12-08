#!/usr/bin/env node
/**
 * MIR Plugin Market index validator (zero external dependencies, Node.js >=20).
 * Validates market.schema.json + market.json structure, required fields,
 * ID uniqueness, semver format, capabilities enum, URL/path formats, etc.
 */

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const ROOT_DIR = resolve(import.meta.dirname, '..')
const MARKET_PATH = resolve(ROOT_DIR, 'market.json')
const SCHEMA_PATH = resolve(ROOT_DIR, 'market.schema.json')

const PLUGIN_ID_RE = /^(?:[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)+|[a-z][a-z0-9]*(?:-[a-z0-9]+)*)$/
const SEMVER_RE = /^v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/
const STRICT_SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/
const HTTP_URL_RE = /^https?:\/\/[^\s/$.?#].[^\s]*$/i
const GIT_URL_RE = /^(?:(?:git\+)?https?:\/\/\S+|ssh:\/\/\S+|git@[A-Za-z0-9._-]+:\S+)$/i

const ALLOWED_CAPABILITIES = new Set([
  'mcpServers',
  'skills',
  'rules',
  'globalPanel',
  'rightPanel',
  'tab',
  'mainProcess'
])

const ALLOWED_PLUGIN_KEYS = new Set([
  'id',
  'name',
  'version',
  'description',
  'author',
  'homepage',
  'tags',
  'capabilities',
  'engines',
  'gitUrl',
  'subPath',
  'branch',
  'dirPath',
  'intranetOnly',
  'icon',
  'license'
])

const errors = []
const warnings = []

function fail(msg) {
  errors.push(msg)
}

function warn(msg) {
  warnings.push(msg)
}

function isPlainObject(val) {
  return typeof val === 'object' && val !== null && !Array.isArray(val)
}

function isNonEmptyString(val) {
  return typeof val === 'string' && val.trim().length > 0
}

function validateJsonFile(filePath, label) {
  let raw
  try {
    raw = readFileSync(filePath, 'utf-8')
  } catch (err) {
    fail(`Cannot read ${label} (${filePath}): ${err.message}`)
    return null
  }
  try {
    return JSON.parse(raw)
  } catch (err) {
    fail(`Invalid JSON in ${label} (${filePath}): ${err.message}`)
    return null
  }
}

const schema = validateJsonFile(SCHEMA_PATH, 'market.schema.json')
const market = validateJsonFile(MARKET_PATH, 'market.json')

if (schema) {
  if (!isPlainObject(schema)) {
    fail('market.schema.json must be a JSON object')
  } else {
    if (!isNonEmptyString(schema.$schema)) {
      fail('market.schema.json missing "$schema"')
    }
    if (schema.type !== 'object' || !isPlainObject(schema.properties) || !isPlainObject(schema.$defs)) {
      fail('market.schema.json must define "type": "object", "properties", and "$defs"')
    }
  }
}

if (market) {
  if (!isPlainObject(market)) {
    fail('market.json root must be a JSON object')
  } else {
    // Top-level required fields
    if (!isNonEmptyString(market.version)) {
      fail('market.json: "version" is required and must be a non-empty string')
    } else if (!STRICT_SEMVER_RE.test(market.version.trim())) {
      fail(`market.json: "version" must be valid semver (got "${market.version}")`)
    }

    if (market.schemaVersion !== undefined) {
      if (!isNonEmptyString(market.schemaVersion) || !STRICT_SEMVER_RE.test(market.schemaVersion.trim())) {
        fail(`market.json: "schemaVersion" must be valid semver (got "${market.schemaVersion}")`)
      }
    } else {
      warn('market.json: recommended field "schemaVersion" is missing')
    }

    if (!isNonEmptyString(market.name)) {
      fail('market.json: "name" is required and must be a non-empty string')
    }

    if (market.description !== undefined && typeof market.description !== 'string') {
      fail('market.json: "description" must be a string')
    }

    if (market.homepage !== undefined) {
      if (!isNonEmptyString(market.homepage) || !HTTP_URL_RE.test(market.homepage.trim())) {
        fail(`market.json: "homepage" must be a valid http(s) URL (got "${market.homepage}")`)
      }
    }

    if (market.updatedAt !== undefined) {
      if (!isNonEmptyString(market.updatedAt) || Number.isNaN(Date.parse(market.updatedAt))) {
        fail(`market.json: "updatedAt" must be a valid ISO 8601 date-time string (got "${market.updatedAt}")`)
      }
    }

    if (!Array.isArray(market.plugins)) {
      fail('market.json: "plugins" is required and must be an array')
    } else {
      if (market.plugins.length === 0) {
        warn('market.json: "plugins" array is empty')
      }

      const seenIds = new Set()

      market.plugins.forEach((entry, index) => {
        const prefix = `plugins[${index}]`
        if (!isPlainObject(entry)) {
          fail(`${prefix}: entry must be a JSON object`)
          return
        }

        // Unknown keys check (matches schema additionalProperties: false)
        for (const key of Object.keys(entry)) {
          if (!ALLOWED_PLUGIN_KEYS.has(key)) {
            fail(`${prefix}: unexpected property "${key}"`)
          }
        }

        // id
        const id = entry.id
        if (!isNonEmptyString(id)) {
          fail(`${prefix}: "id" is required and must be a non-empty string`)
        } else {
          if (!PLUGIN_ID_RE.test(id)) {
            fail(`${prefix} (${id}): "id" must be kebab-case (e.g. mir-mail) or reverse-domain (e.g. com.mir.agent-manager)`)
          }
          if (id.length < 2 || id.length > 128) {
            fail(`${prefix} (${id}): "id" length must be between 2 and 128 characters`)
          }
          if (seenIds.has(id)) {
            fail(`${prefix} (${id}): duplicate plugin id "${id}"`)
          }
          seenIds.add(id)
        }

        const label = isNonEmptyString(id) ? `${prefix} (${id})` : prefix

        // name
        if (!isNonEmptyString(entry.name)) {
          fail(`${label}: "name" is required and must be a non-empty string`)
        }

        // version
        if (!isNonEmptyString(entry.version)) {
          fail(`${label}: "version" is required and must be a non-empty string`)
        } else if (!SEMVER_RE.test(entry.version.trim())) {
          fail(`${label}: "version" must be valid semver (got "${entry.version}")`)
        }

        // gitUrl or dirPath
        const hasGitUrl = entry.gitUrl !== undefined
        const hasDirPath = entry.dirPath !== undefined
        if (!hasGitUrl && !hasDirPath) {
          fail(`${label}: must provide at least one of "gitUrl" or "dirPath"`)
        }

        if (hasGitUrl) {
          if (!isNonEmptyString(entry.gitUrl) || !GIT_URL_RE.test(entry.gitUrl.trim())) {
            fail(`${label}: "gitUrl" must be a valid Git URL (http(s)://, git+https://, ssh://, or git@host:path), got "${entry.gitUrl}"`)
          }
        }

        if (hasDirPath && !isNonEmptyString(entry.dirPath)) {
          fail(`${label}: "dirPath" must be a non-empty string`)
        }

        // Optional string fields
        for (const field of ['description', 'author', 'branch', 'icon', 'license']) {
          if (entry[field] !== undefined && !isNonEmptyString(entry[field])) {
            fail(`${label}: "${field}" must be a non-empty string when provided`)
          }
        }

        if (entry.subPath !== undefined) {
          if (typeof entry.subPath !== 'string') {
            fail(`${label}: "subPath" must be a string`)
          } else if (entry.subPath.startsWith('/') || entry.subPath.includes('..')) {
            fail(`${label}: "subPath" must be a safe relative path without leading "/" or ".." (got "${entry.subPath}")`)
          }
        }

        if (entry.homepage !== undefined) {
          if (!isNonEmptyString(entry.homepage) || !HTTP_URL_RE.test(entry.homepage.trim())) {
            fail(`${label}: "homepage" must be a valid http(s) URL (got "${entry.homepage}")`)
          }
        }

        if (entry.intranetOnly !== undefined && typeof entry.intranetOnly !== 'boolean') {
          fail(`${label}: "intranetOnly" must be a boolean`)
        }

        // tags
        if (entry.tags !== undefined) {
          if (!Array.isArray(entry.tags)) {
            fail(`${label}: "tags" must be an array of strings`)
          } else {
            const seenTags = new Set()
            for (const tag of entry.tags) {
              if (!isNonEmptyString(tag)) {
                fail(`${label}: every tag in "tags" must be a non-empty string`)
                break
              }
              if (seenTags.has(tag)) {
                fail(`${label}: duplicate tag "${tag}" in "tags"`)
              }
              seenTags.add(tag)
            }
          }
        }

        // capabilities
        if (entry.capabilities !== undefined) {
          if (!Array.isArray(entry.capabilities)) {
            fail(`${label}: "capabilities" must be an array`)
          } else {
            const seenCaps = new Set()
            for (const cap of entry.capabilities) {
              if (typeof cap !== 'string' || !ALLOWED_CAPABILITIES.has(cap)) {
                fail(`${label}: invalid capability "${cap}" (allowed: ${Array.from(ALLOWED_CAPABILITIES).join(', ')})`)
              } else if (seenCaps.has(cap)) {
                fail(`${label}: duplicate capability "${cap}"`)
              } else {
                seenCaps.add(cap)
              }
            }
          }
        }

        // engines
        if (entry.engines !== undefined) {
          if (!isPlainObject(entry.engines)) {
            fail(`${label}: "engines" must be an object`)
          } else {
            for (const key of Object.keys(entry.engines)) {
              if (key !== 'mir') {
                fail(`${label}: unexpected key "${key}" in "engines" (only "mir" is allowed)`)
              }
            }
            if (entry.engines.mir !== undefined && !isNonEmptyString(entry.engines.mir)) {
              fail(`${label}: "engines.mir" must be a non-empty string`)
            }
          }
        }
      })
    }
  }
}

for (const w of warnings) {
  console.warn(`WARN: ${w}`)
}

if (errors.length > 0) {
  console.error(`\nValidation failed with ${errors.length} error(s):`)
  for (const err of errors) {
    console.error(`  - ${err}`)
  }
  process.exit(1)
}

const count = Array.isArray(market?.plugins) ? market.plugins.length : 0
console.log(`OK: market.schema.json & market.json are valid (${count} plugin${count === 1 ? '' : 's'} verified).`)
