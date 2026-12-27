/* The guard every kanban/test_*.mjs runs before it does anything else, by way of
 * test_browser.mjs (or an import of this file, for a suite with no browser).
 *
 * A suite writes: it adds tasks, moves cards and saves. So it may only run
 * against the throwaway server scripts/test-board.sh starts over a temp folder.
 * It exits with 2, before any request to a board that is not that one, when
 *   - BOARD_PORT is unset (the old default was the live board on 8765),
 *   - BOARD_PORT is 8765,
 *   - the runner's marker, BOARD_TEST_RUNNER=1, is missing, or
 *   - the server's current list, read with one GET of /datasets.json, does not
 *     start with "_" (the test list is `_test`; hidden lists start with "_").
 * The one request is a read. Nothing here ever posts.
 */
const port = process.env.BOARD_PORT

function refuse (why) {
  console.error(`Refusing to run: ${why}.\nSuites write to the board they run against. Run them through scripts/test-board.sh, which starts a throwaway server over a temp folder.`)
  process.exit(2)
}

if (!port) refuse('BOARD_PORT is not set')
if (port === '8765') refuse('BOARD_PORT is 8765, the live board')
if (process.env.BOARD_TEST_RUNNER !== '1') refuse('BOARD_TEST_RUNNER=1 is not set, so this is not the test runner')

let current
try {
  const r = await fetch(`http://127.0.0.1:${port}/datasets.json`, { signal: AbortSignal.timeout(5000) })
  current = (await r.json()).current
} catch (e) {
  refuse(`the server on ${port} did not say which list it serves (${e.message})`)
}
if (typeof current !== 'string' || !current.startsWith('_')) refuse(`the server on ${port} serves the list ${JSON.stringify(current)}, not a test list (one starting with "_")`)
