import { spawn } from 'node:child_process'

const managedServer = !process.env.EGRESS_AUDIT_BASE_URL
const port = Number(process.env.EGRESS_AUDIT_PORT || 3101)
const baseURL = (process.env.EGRESS_AUDIT_BASE_URL || `http://127.0.0.1:${port}`).replace(/\/$/, '')
const token = process.env.EGRESS_AUDIT_TOKEN
const productSlug = process.env.EGRESS_AUDIT_PRODUCT_SLUG
const postSlug = process.env.EGRESS_AUDIT_POST_SLUG

if (!token || !productSlug || !postSlug) {
  throw new Error('EGRESS_AUDIT_TOKEN, EGRESS_AUDIT_PRODUCT_SLUG, and EGRESS_AUDIT_POST_SLUG are required')
}

const routes = [
  ['/', '/'],
  ['/shop', '/shop'],
  ['/brands', '/brands'],
  ['/product/[slug]', `/product/${productSlug}`],
  ['/offer-zone', '/offer-zone'],
  ['/blog', '/blog'],
  ['/blog/[slug]', `/blog/${postSlug}`],
  ['/about', '/about'],
  ['/cart', '/cart'],
  ['/checkout', '/checkout'],
  ['/api/health', '/api/health'],
]

function auditURL() {
  return `${baseURL}/api/internal/egress-audit`
}

async function waitForServer() {
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    try {
      const response = await fetch(auditURL(), {
        headers: { 'x-petzone-egress-audit': token },
        signal: AbortSignal.timeout(2_000),
      })
      if (response.ok) return
    } catch {
      // The standalone process is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  throw new Error('Timed out waiting for the production-like audit server')
}

function startServer() {
  if (!managedServer) return null
  const child = spawn(process.execPath, ['--env-file=.env.local', '.next/standalone/server.js'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NODE_ENV: 'production',
      EGRESS_AUDIT: '1',
      EGRESS_AUDIT_TOKEN: token,
      PORT: String(port),
    },
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  let errorOutput = ''
  child.stderr?.on('data', (chunk) => {
    errorOutput = `${errorOutput}${String(chunk)}`.slice(-2_000)
  })
  child.on('error', (error) => {
    errorOutput = `${errorOutput}${error.message}`.slice(-2_000)
  })
  child.auditErrorOutput = () => errorOutput
  return child
}

async function stopServer(child) {
  if (!child) return
  if (child.exitCode == null) child.kill('SIGTERM')
  await new Promise((resolve) => {
    const timer = setTimeout(resolve, 5_000)
    child.once('close', () => {
      clearTimeout(timer)
      resolve()
    })
  })
}

async function control(action) {
  const response = await fetch(auditURL(), {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-petzone-egress-audit': token,
    },
    body: JSON.stringify({ action }),
    signal: AbortSignal.timeout(30_000),
  })
  if (!response.ok) throw new Error(`audit control returned ${response.status}`)
}

async function snapshot() {
  const response = await fetch(auditURL(), {
    headers: { 'x-petzone-egress-audit': token },
    signal: AbortSignal.timeout(30_000),
  })
  if (!response.ok) throw new Error(`audit snapshot returned ${response.status}`)
  return response.json()
}

async function requestRoute(path) {
  const response = await fetch(`${baseURL}${path}`, {
    redirect: 'manual',
    signal: AbortSignal.timeout(Number(process.env.SMOKE_TIMEOUT_MS || 120_000)),
  })
  await response.arrayBuffer()
  return response.status
}

function operationKey(operation) {
  return [operation.operation, operation.collection, operation.caller, operation.route ?? '', operation.depth ?? '', operation.limit ?? ''].join('|')
}

function summarize(snapshot, status) {
  if (status !== 200) throw new Error(`audit route returned ${status}`)
  return {
    status,
    databaseOperations: snapshot.totalOperations,
    documents: snapshot.totalDocuments,
    serializedApplicationResultBytes: snapshot.totalSerializedApplicationResultBytes,
    duplicateLogicalReads: snapshot.operations.reduce((total, operation) => total + Math.max(0, operation.calls - 1), 0),
    largestResult: snapshot.largestResult
      ? {
          operation: snapshot.largestResult.operation,
          collection: snapshot.largestResult.collection,
      caller: snapshot.largestResult.caller,
      route: snapshot.largestResult.route,
      bytes: snapshot.largestResult.serializedApplicationResultBytes,
        }
      : null,
    operations: snapshot.operations.map((operation) => ({
      key: operationKey(operation),
      route: operation.route,
      calls: operation.calls,
      documents: operation.totalDocuments,
      serializedApplicationResultBytes: operation.totalSerializedApplicationResultBytes,
      cacheStatus: operation.cacheStatus,
    })),
  }
}

function cacheHits(cold, warm) {
  const warmKeys = new Set(warm.operations.map((operation) => operation.key))
  return cold.operations.filter((operation) => !warmKeys.has(operation.key)).map((operation) => operation.key)
}

const results = []
for (const [route, requestPath] of routes) {
  const server = startServer()
  try {
    await waitForServer()
    await control('cold')
    const coldStatus = await requestRoute(requestPath)
    const cold = summarize(await snapshot(), coldStatus)

    await control('warm')
    const warmStatus = await requestRoute(requestPath)
    const warm = summarize(await snapshot(), warmStatus)
    warm.cacheHits = cacheHits(cold, warm)
    results.push({ route, cold, warm })
  } catch (error) {
    const detail = server?.auditErrorOutput?.()
    throw new Error(`${error instanceof Error ? error.message : 'Audit failed'}${detail ? `: ${detail}` : ''}`)
  } finally {
    await stopServer(server)
  }
}

console.log(JSON.stringify({ measuredAt: new Date().toISOString(), baseURL, managedServer, routes: results }))
