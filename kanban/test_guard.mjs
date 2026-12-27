/* The guard in kanban/guard.mjs, checked without going near the live board.
 *
 * Each case runs the guard in a child process with its own environment. The
 * children get a `fetch` that records and fails, so "before any request" is
 * observed, or a tiny fake board on a free port that answers /datasets.json
 * and counts what reaches it. Nothing here connects to 8765.
 */
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const dir = fileURLToPath(new URL('.', import.meta.url))
const guard = fileURLToPath(new URL('./guard.mjs', import.meta.url))
const checks = []
const check = (name, pass, detail = '') => {
  checks.push(pass)
  console.log(`${pass ? '  ok  ' : ' FAIL '} ${name}${detail ? ` — ${detail}` : ''}`)
}

function run (env, recordFetch) {
  const pre = recordFetch ? `globalThis.fetch = u => { console.log('FETCH ' + u); return Promise.reject(new Error('no network in this case')) };` : ''
  return new Promise(resolve => {
    const t0 = Date.now()
    const child = spawn(process.execPath, ['-e', `${pre} import(${JSON.stringify(guard)})`], { env: { PATH: process.env.PATH, ...env } })
    let out = ''
    child.stdout.on('data', d => (out += d))
    child.stderr.on('data', d => (out += d))
    child.on('exit', code => resolve({ code, out, ms: Date.now() - t0 }))
  })
}

function fakeBoard (current) {
  const hits = []
  const server = createServer((req, res) => {
    hits.push(`${req.method} ${req.url}`)
    res.setHeader('content-type', 'application/json')
    res.end(JSON.stringify({ datasets: [current], current }))
  })
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve({ server, hits, port: server.address().port })))
}

const noFetch = r => !r.out.includes('FETCH ')

let r = await run({ BOARD_TEST_RUNNER: '1' }, true)
check('refuses with BOARD_PORT unset, and asks nothing', r.code === 2 && noFetch(r) && /BOARD_PORT is not set/.test(r.out))

r = await run({ BOARD_PORT: '8765', BOARD_TEST_RUNNER: '1' }, true)
check('refuses 8765 before any request', r.code === 2 && noFetch(r) && /8765/.test(r.out))

r = await run({ BOARD_PORT: '49999' }, true)
check('refuses without the runner\'s marker, before any request', r.code === 2 && noFetch(r) && /BOARD_TEST_RUNNER/.test(r.out))

let b = await fakeBoard('work')
r = await run({ BOARD_PORT: String(b.port), BOARD_TEST_RUNNER: '1' })
check('refuses a server whose list does not start with "_"', r.code === 2 && /not a test list/.test(r.out), r.out.trim().split('\n')[0])
check('and only ever read /datasets.json', b.hits.length === 1 && b.hits[0] === 'GET /datasets.json', b.hits.join(', '))
b.server.close()

r = await run({ BOARD_PORT: '1', BOARD_TEST_RUNNER: '1' })
check('refuses a port nobody answers on, quickly', r.code === 2 && r.ms < 6000, `${r.ms}ms`)

b = await fakeBoard('_test')
r = await run({ BOARD_PORT: String(b.port), BOARD_TEST_RUNNER: '1' })
check('passes for a "_test" list with the marker', r.code === 0, r.out.trim())
check('with one read and nothing else', b.hits.length === 1 && b.hits[0] === 'GET /datasets.json', b.hits.join(', '))
b.server.close()

const loose = readdirSync(dir)
  .filter(f => /^test_.*\.mjs$/.test(f) && f !== 'test_guard.mjs' && f !== 'test_browser.mjs')
  .filter(f => !/from '\.\/(test_browser|guard)\.mjs'|import '\.\/guard\.mjs'/.test(readFileSync(dir + f, 'utf8')))
check('every suite imports the guard, by test_browser.mjs or directly', loose.length === 0, loose.join(', '))

const failed = checks.filter(c => !c).length
console.log(failed ? `\n${failed} failed` : `\nall ${checks.length} checks passed`)
process.exit(failed ? 1 : 0)
