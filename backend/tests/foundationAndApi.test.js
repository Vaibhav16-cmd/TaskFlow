import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import mongoose from 'mongoose'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { describeSafeMongoTarget } from '../src/config/db.js'
import { loadEnvConfig } from '../src/config/env.js'
import {
  requireBodyFields,
  validateObjectIdParams,
} from '../src/middleware/validateRequest.js'
import AppError from '../src/utils/AppError.js'

describe(
  'Phase 8 Backend Environment, Express Foundation & Error Handling Suite',
  { timeout: 15000 },
  () => {
  it('1. validates required environment variables and rejects missing or placeholder secrets', () => {
    const validEnv = loadEnvConfig({
      NODE_ENV: 'development',
      PORT: '5050',
      MONGODB_URI: 'mongodb+srv://appuser:validpass@cluster0.example.mongodb.net/taskflow',
      JWT_SECRET: 'a_very_strong_non_placeholder_jwt_secret_key_2026',
      JWT_EXPIRES_IN: '12h',
      CLIENT_URL: 'http://localhost:5173, https://taskflow.vercel.app/',
    })

    assert.equal(validEnv.nodeEnv, 'development')
    assert.equal(validEnv.port, 5050)
    assert.deepEqual(validEnv.clientOrigins, [
      'http://localhost:5173',
      'https://taskflow.vercel.app',
    ])

    // Missing MONGODB_URI rejected when requireDatabase is true
    assert.throws(
      () =>
        loadEnvConfig({
          NODE_ENV: 'development',
          JWT_SECRET: 'a_very_strong_non_placeholder_jwt_secret_key_2026',
        }),
      /MONGODB_URI is required/i,
    )

    // Placeholder MONGODB_URI from .env.example rejected
    assert.throws(
      () =>
        loadEnvConfig({
          NODE_ENV: 'development',
          MONGODB_URI:
            'mongodb+srv://<db_username>:<db_password>@<cluster-host>/taskflow',
          JWT_SECRET: 'a_very_strong_non_placeholder_jwt_secret_key_2026',
        }),
      /placeholder values/i,
    )

    // Placeholder or short JWT_SECRET rejected
    assert.throws(
      () =>
        loadEnvConfig({
          NODE_ENV: 'development',
          MONGODB_URI: 'mongodb://127.0.0.1:27017/taskflow',
          JWT_SECRET: 'replace_with_a_secure_random_32_plus_character_secret',
        }),
      /JWT_SECRET must be a non-placeholder secret/i,
    )

    // Invalid PORT rejected
    assert.throws(
      () =>
        loadEnvConfig(
          { NODE_ENV: 'development', PORT: '99999' },
          { requireDatabase: false, requireJwt: false },
        ),
      /PORT must be a valid integer/i,
    )
  })

  it('requires exact frontend origins for production and honors the platform port', async () => {
    const production = { NODE_ENV: 'production', PORT: '10000' }
    const options = { requireDatabase: false, requireJwt: false }
    for (const CLIENT_URL of [undefined, '', ' , ']) {
      assert.throws(
        () => loadEnvConfig({ ...production, CLIENT_URL }, options),
        /CLIENT_URL is required in production/,
      )
    }
    for (const CLIENT_URL of ['*', 'https://*.vercel.app', 'https://taskflow.vercel.app/projects']) {
      assert.throws(
        () => loadEnvConfig({ ...production, CLIENT_URL }, options),
        /exact HTTP or HTTPS origins/,
      )
    }

    const origin = 'https://taskflow.vercel.app'
    const config = loadEnvConfig({ ...production, CLIENT_URL: origin + '/' }, options)
    assert.equal(config.port, 10000)
    assert.deepEqual(config.clientOrigins, [origin])
    const app = createApp({ clientOrigins: config.clientOrigins })
    const allowed = await request(app).get('/api/health').set('Origin', origin).expect(200)
    assert.equal(allowed.headers['access-control-allow-origin'], origin)
    await request(app).get('/api/health').set('Origin', 'http://localhost:5173').expect(403)
  })

  it('2. redacts MongoDB credentials and query strings in safe connection target descriptions', () => {
    const target = describeSafeMongoTarget(
      'mongodb+srv://adminUser:MyTopSecretPassword99!@cluster0.xyz12.mongodb.net/taskflow_prod?retryWrites=true&w=majority',
    )

    assert.equal(target.host, 'cluster0.xyz12.mongodb.net')
    assert.equal(target.database, 'taskflow_prod')
    const serialized = JSON.stringify(target)
    assert.ok(!serialized.includes('adminUser'))
    assert.ok(!serialized.includes('MyTopSecretPassword99!'))
    assert.ok(!serialized.includes('retryWrites'))
  })

  it('3. serves GET /api/health with security headers and zero leaked secrets, and handles readiness probes', async () => {
    const app = createApp({ clientOrigins: ['http://localhost:5173'] })

    const res = await request(app).get('/api/health')
    assert.equal(res.status, 200)
    assert.equal(res.body.success, true)
    assert.equal(res.body.service, 'taskflow-api')
    assert.equal(typeof res.body.timestamp, 'string')
    assert.equal(typeof res.body.uptimeSeconds, 'number')
    assert.equal(typeof res.body.database.isConnected, 'boolean')
    assert.equal(res.headers['x-content-type-options'], 'nosniff')
    assert.equal(res.headers['x-powered-by'], undefined)

    const bodyText = JSON.stringify(res.body)
    assert.ok(!bodyText.includes('mongodb'))
    assert.ok(!bodyText.includes('JWT_SECRET'))

    // Readiness probe returns 503 when Mongoose is disconnected
    if (mongoose.connection.readyState !== 1) {
      const readyRes = await request(app).get('/api/health?ready=true')
      assert.equal(readyRes.status, 503)
      assert.equal(readyRes.body.status, 'degraded')
    }
  })

  it('4. returns structured 404 JSON for unknown routes and enforces restricted CORS origins', async () => {
    const app = createApp({ clientOrigins: ['http://localhost:5173'] })

    const notFoundRes = await request(app).get('/api/does-not-exist')
    assert.equal(notFoundRes.status, 404)
    assert.equal(notFoundRes.body.success, false)
    assert.equal(notFoundRes.body.error.code, 'ROUTE_NOT_FOUND')
    assert.match(notFoundRes.body.message, /Route not found/i)

    // Allowed CORS origin
    const allowedCors = await request(app)
      .get('/api/health')
      .set('Origin', 'http://localhost:5173')
    assert.equal(allowedCors.status, 200)
    assert.equal(
      allowedCors.headers['access-control-allow-origin'],
      'http://localhost:5173',
    )

    // Disallowed CORS origin rejected with 403
    const blockedCors = await request(app)
      .get('/api/health')
      .set('Origin', 'https://malicious.example.org')
    assert.equal(blockedCors.status, 403)
    assert.equal(blockedCors.body.error.code, 'CORS_NOT_ALLOWED')
  })

  it('5. normalizes malformed JSON, duplicate key errors, validation errors, ObjectId params, and redacts URIs in errors', async () => {
    const app = createApp({
      clientOrigins: ['http://localhost:5173'],
      registerTestRoutes(expressApp) {
        expressApp.post(
          '/api/test/echo',
          requireBodyFields('title'),
          (req, res) => {
            res.json({ success: true, title: req.body.title })
          },
        )

        expressApp.get(
          '/api/test/items/:itemId',
          validateObjectIdParams('itemId'),
          (req, res) => {
            res.json({ success: true, itemId: req.params.itemId })
          },
        )

        expressApp.get('/api/test/dup-error', (_req, _res, next) => {
          const dupErr = new Error('E11000 duplicate key error')
          dupErr.code = 11000
          dupErr.keyPattern = { email: 1 }
          next(dupErr)
        })

        expressApp.get('/api/test/uri-leak-error', (_req, _res, next) => {
          next(
            new AppError(
              'Failed connecting to mongodb+srv://user:secret@cluster.mongodb.net/taskflow',
              503,
              'DB_DOWN',
            ),
          )
        })
      },
    })

    // Malformed JSON payload -> 400 INVALID_JSON
    const badJson = await request(app)
      .post('/api/test/echo')
      .set('Content-Type', 'application/json')
      .send('{"title": "unclosed')
    assert.equal(badJson.status, 400)
    assert.equal(badJson.body.error.code, 'INVALID_JSON')

    // Missing required body field -> 400 VALIDATION_ERROR
    const missingField = await request(app)
      .post('/api/test/echo')
      .send({ title: '   ' })
    assert.equal(missingField.status, 400)
    assert.equal(missingField.body.error.code, 'VALIDATION_ERROR')

    // Invalid MongoDB ObjectId param -> 400 INVALID_IDENTIFIER
    const badId = await request(app).get('/api/test/items/not-an-object-id')
    assert.equal(badId.status, 400)
    assert.equal(badId.body.error.code, 'INVALID_IDENTIFIER')

    // MongoDB 11000 duplicate key -> 409 DUPLICATE_RESOURCE
    const dupRes = await request(app).get('/api/test/dup-error')
    assert.equal(dupRes.status, 409)
    assert.equal(dupRes.body.error.code, 'DUPLICATE_RESOURCE')
    assert.match(dupRes.body.message, /email already exists/i)

    // Accidental URI inside error message is scrubbed
    const scrubbedRes = await request(app).get('/api/test/uri-leak-error')
    assert.equal(scrubbedRes.status, 503)
    assert.ok(!scrubbedRes.body.message.includes('secret'))
    assert.ok(scrubbedRes.body.message.includes('[REDACTED_URI]'))
  })
},
)
