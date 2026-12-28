// node film.mjs <work folder> <part> <parts> <keys or all> <male,female>   (cloud only, exercise-clips.yml mode films3d)
// The work folder holds these files, set/ (the 3D set at the commit of source.json) and node_modules. Of the set only the player code runs, inside the browser.
import { build } from 'esbuild'
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const [work, part, parts, keys, change] = process.argv.slice(2)
const bodies = change.split(',').filter((s) => s !== 'stills' && s !== 'sides'), only = change.split(',').includes('stills') // "male,stills" = only the start and end picture
const sides = change.split(',').includes('sides') // "male,sides" = start and end seen from 8 sides on one sheet, to choose a turn for views.json
const SIDE = 960, SHARP = 1.5   // points, pixels for each point

await build({ entryPoints: [join(HERE, 'page.ts')], bundle: true, format: 'esm', outfile: join(work, 'page.js'), logLevel: 'warning' })
const all = JSON.parse(readFileSync(join(work, 'set/data/catalog.json'), 'utf8'))
const views = JSON.parse(readFileSync(join(HERE, 'views.json'), 'utf8')) // turns of the camera chosen by a person: { "their id": degrees }
const ends = JSON.parse(readFileSync(join(HERE, 'stills.json'), 'utf8')) // start and end moment chosen by a person: { "their id": [0, 0.5] }
const want = keys === 'all' ? all : keys.split(',').map((k) => all.find((e) => e.id === k.trim()) ?? (() => { throw new Error('not in the set: ' + k) })())
const jobs = want.flatMap((e) => bodies.map((sex) => ({ e, sex }))).filter((_, i) => i % Number(parts) === Number(part))

const HTML = `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#fff}canvas{display:block;width:${SIDE}px;height:${SIDE}px}</style><canvas id="c"></canvas><script type="module" src="/page.js"></script>`
const server = createServer((q, r) => {
  const path = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replaceAll('\\', '/')
  try {
    if (path === '/') return r.writeHead(200, { 'content-type': 'text/html' }).end(HTML)
    if (path === '/page.js') return r.writeHead(200, { 'content-type': 'text/javascript' }).end(readFileSync(join(work, 'page.js')))
    if (!path.startsWith('/data/')) throw new Error('no')
    r.writeHead(200, { 'content-type': path.endsWith('.json') ? 'application/json' : path.endsWith('.jpg') ? 'image/jpeg' : 'application/octet-stream' }).end(readFileSync(join(work, 'set', path)))
  } catch { r.writeHead(404).end() }
}).listen(0, '127.0.0.1')
await new Promise((ok) => server.once('listening', ok))

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
let bad = 0
const queue = [...jobs]
async function worker(n) {
  const page = await browser.newPage({ viewport: { width: SIDE, height: SIDE }, deviceScaleFactor: SHARP, reducedMotion: 'reduce' })
  page.on('pageerror', (e) => console.log('PAGE', e.message))
  page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text()))
  await page.goto(`http://127.0.0.1:${server.address().port}/`)
  await page.waitForFunction(() => window.film && document.getElementById('c').width > 1000)
  for (let job; (job = queue.shift()); ) {
    const { e, sex } = job, name = `${e.id}.${sex}`, dir = join(work, 'frames', name), t0 = Date.now()
    try {
      mkdirSync(dir, { recursive: true })
      const info = await page.evaluate(([id, s, share, turn]) => window.film.open(id, s, share, turn), [e.id, sex, e.muscles.map((m) => m.share), sides ? 0 : views[e.id] ?? null])
      if (sides) {
        mkdirSync(join(work, 'out'), { recursive: true })
        writeFileSync(join(work, 'out', `${e.id}.sides.jpg`), Buffer.from(await page.evaluate(() => window.film.sides()), 'base64'))
        console.log(name, 'sides', ((Date.now() - t0) / 1000).toFixed(0), 's')
        continue
      }
      const pick = ends[e.id] ? ends[e.id].map((s) => Math.round(s * (info.frames - 1))) : [0, await page.evaluate(() => window.film.far())]
      for (const [n, i] of pick.entries()) writeFileSync(join(dir, `s${n}.png`), Buffer.from(await page.evaluate((k) => window.film.still(k), i), 'base64'))
      console.log(execFileSync('python3', [join(HERE, 'still.py'), dir, join(work, 'out'), name], { encoding: 'utf8' }).trim(), 'frames', pick.join(' '), 'of', info.frames)
      if (only) continue
      for (let i = 0; i < info.frames; i++) writeFileSync(join(dir, `f${String(i).padStart(4, '0')}.png`), Buffer.from(await page.evaluate((k) => window.film.shot(k), i), 'base64'))
      const t1 = Date.now()
      writeFileSync(join(dir, 'info.json'), JSON.stringify({ id: e.id, name: e.name, sex, muscles: e.muscles, ...info }))
      console.log(execFileSync('python3', [join(HERE, 'pack.py'), dir, join(work, 'out')], { encoding: 'utf8' }).trim(), `| film ${((t1 - t0) / 1000).toFixed(0)} s, pack ${((Date.now() - t1) / 1000).toFixed(0)} s, worker ${n}`)
    } catch (err) { bad++; console.log('FAILED', name, String(err).slice(0, 400)) }
    finally { rmSync(dir, { recursive: true, force: true }) }
  }
  await page.close()
}
await Promise.all([worker(1), worker(2)])
await browser.close()
server.close()
console.log(`${jobs.length - bad} of ${jobs.length} films`)
process.exit(bad ? 1 : 0)
