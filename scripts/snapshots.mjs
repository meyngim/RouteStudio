#!/usr/bin/env node
// Render regression harness.
//   node scripts/snapshots.mjs --baseline   # write reference PNGs to scripts/.snapshots/baseline
//   node scripts/snapshots.mjs              # render again and compare with the baseline
// Requires a running dev server (npm run dev) and Google Chrome.
// Options: --url=http://127.0.0.1:5173  --only=<fixture substring>  --threshold=0.002
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'

const args = Object.fromEntries(process.argv.slice(2).map(arg => {
  const [key, value] = arg.replace(/^--/, '').split('=')
  return [key, value ?? true]
}))
const base = args.url ?? 'http://127.0.0.1:5173'
const threshold = Number(args.threshold ?? 0.002)
const root = resolve('scripts')
const fixtures = readdirSync(join(root, 'fixtures')).filter(name => name.endsWith('.route.json'))
  .filter(name => !args.only || name.includes(args.only))
const frames = args.frames ?? '0,90,mid,last'
const outDir = join(root, '.snapshots', args.baseline ? 'baseline' : 'current')
const chromePath = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

const profile = join(tmpdir(), 'route-studio-snapshots-' + process.pid)
const port = 9300 + Math.floor(Math.random() * 500)
const chrome = spawn(chromePath, [
  '--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + profile,
  '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio',
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=1920,1920', 'about:blank',
], { stdio: 'ignore' })

const sleep = ms => new Promise(done => setTimeout(done, ms))

async function connect() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
      const page = targets.find(target => target.type === 'page')
      if (page) return page.webSocketDebuggerUrl
    } catch { /* not up yet */ }
    await sleep(150)
  }
  throw new Error('Chrome did not start')
}

function client(url) {
  const socket = new WebSocket(url)
  let id = 0
  const pending = new Map()
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data)
    if (message.id && pending.has(message.id)) {
      const { resolve: done, reject } = pending.get(message.id)
      pending.delete(message.id)
      if (message.error) reject(new Error(message.error.message))
      else done(message.result)
    }
  })
  const ready = new Promise((done, reject) => {
    socket.addEventListener('open', done)
    socket.addEventListener('error', reject)
  })
  return {
    ready,
    send: (method, params = {}) => new Promise((done, reject) => {
      const messageId = ++id
      pending.set(messageId, { resolve: done, reject })
      socket.send(JSON.stringify({ id: messageId, method, params }))
    }),
    close: () => socket.close(),
  }
}

async function evaluate(cdp, expression) {
  const { result, exceptionDetails } = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  if (exceptionDetails) throw new Error(exceptionDetails.text + ' ' + (exceptionDetails.exception?.description ?? ''))
  return result.value
}

let failures = 0
try {
  const cdp = client(await connect())
  await cdp.ready
  await cdp.send('Runtime.enable')
  mkdirSync(outDir, { recursive: true })
  for (const fixture of fixtures) {
    const name = fixture.replace('.route.json', '')
    const url = `${base}/snapshot.html?project=/scripts/fixtures/${fixture}&frames=${frames}`
    await cdp.send('Page.navigate', { url })
    let result
    const deadline = Date.now() + 180_000
    while (Date.now() < deadline) {
      await sleep(400)
      result = await evaluate(cdp, 'window.__snapshot ?? null').catch(() => null)
      if (result) break
    }
    if (!result) { console.log(`✗ ${name}: timed out`); failures += 1; continue }
    if (result.error) { console.log(`✗ ${name}: ${result.error}`); failures += 1; continue }
    for (const [frame, data] of Object.entries(result.frames)) {
      const file = join(outDir, `${name}@${frame}.png`)
      writeFileSync(file, Buffer.from(data.split(',')[1], 'base64'))
      if (args.baseline) continue
      const reference = join(root, '.snapshots', 'baseline', `${name}@${frame}.png`)
      if (!existsSync(reference)) { console.log(`? ${name}@${frame}: no baseline`); continue }
      const before = 'data:image/png;base64,' + readFileSync(reference).toString('base64')
      const diff = await evaluate(cdp, `window.__compare(${JSON.stringify(before)}, ${JSON.stringify(data)})`)
      const ok = diff <= threshold
      if (!ok) failures += 1
      console.log(`${ok ? '✓' : '✗'} ${name}@${frame}: ${(diff * 100).toFixed(3)}% pixels changed`)
    }
    if (args.baseline) console.log(`• ${name}: ${Object.keys(result.frames).length} frames saved`)
  }
  cdp.close()
} finally {
  chrome.kill()
  await sleep(300)
  rmSync(profile, { recursive: true, force: true })
}
if (failures) {
  console.log(`\n${failures} snapshot check(s) failed`)
  process.exit(1)
}
console.log('\nAll snapshot checks passed')
