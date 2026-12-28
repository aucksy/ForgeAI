// The page that is filmed: only a white square with their player, muscles in our orange. film.mjs asks for one picture after the other.
import { ExercisePlayer } from './set/web/src/player/index'

const canvas = document.getElementById('c') as HTMLCanvasElement
const p: any = new ExercisePlayer(canvas, { data: '/data', accent: 0xff7a1a, background: 0xffffff })
p.pause()
p.wake = () => {} // only shot() and look() draw; their own loop would draw each picture a second time

const side = canvas.clientWidth
const little = document.createElement('canvas')
little.width = little.height = 160
const pen = little.getContext('2d', { willReadFrequently: true })!
const pixels = (frame: number) => {
  p.seek(frame)
  p.renderer.render(p.scene, p.camera)
  pen.drawImage(canvas, 0, 0, 160, 160)
  return pen.getImageData(0, 0, 160, 160).data
}
const paint = (share: number[]) => {
  // the main muscle in full orange, the helpers less than half: the difference must be seen at 120 px in a list
  const top = 0.95 * Math.max(...share) // some lists of the set begin at 0.9: the first muscle is the main one all the same
  p.opacity = share.map((s) => (s >= top ? 0.8 : 0.36 * s))
  p.repaint()
  p.paint.most.value = 0.95
}
/** their own best view, turned around the exercise by some degrees */
const turned = (degrees: number) => {
  const from = p.home.from.clone(), a = (degrees * Math.PI) / 180
  const { x, z } = from
  from.x = x * Math.cos(a) + z * Math.sin(a)
  from.z = z * Math.cos(a) - x * Math.sin(a)
  return { ...p.home, from }
}
/** how much of the picture is the main muscle, in 4 moments */
const seen = (frames: number) => {
  let n = 0
  for (let k = 0; k < 4; k++) {
    const d = pixels(Math.round((k * frames) / 4))
    for (let i = 0; i < d.length; i += 4) if (d[i] - d[i + 2] > 70) n++
  }
  return n / (4 * 160 * 160)
}
/** true when nothing touches the edge of the picture, in 12 moments */
const whole = (frames: number) => {
  for (let n = 0; n < 12; n++) {
    const d = pixels(Math.round((n * frames) / 12))
    for (let k = 0; k < 160; k++) for (const q of [k, 159 * 160 + k, k * 160, k * 160 + 159]) if (Math.min(d[4 * q], d[4 * q + 1], d[4 * q + 2]) < 240) return false
  }
  return true
}

;(window as any).film = {
  async open(id: string, sex: string, share: number[], fixed: number | null) {
    const load = async (body: string) => {
      if (!(await p.load(id, body, share))) throw new Error('not loaded: ' + id)
      p.controls.autoRotate = false
    }
    // their view stays, except when the main muscle is almost hidden and a small turn shows at least 4 times as much of it (2.5 times when next to nothing is seen);
    // the man's body decides for both, so that man and woman are seen from the same side
    await load('male')
    p.renderer.setSize(240, 240, false) // the questions about the view need only small pictures
    paint(share.map((s) => (s >= 0.95 * Math.max(...share) ? 1 : 0)))
    const score = new Map<number, number>()
    const look = (t: number) => { p.look(turned(t)); score.set(t, seen(p.frames)) }
    look(0)
    let turn = 0
    if (fixed !== null) look((turn = fixed)) // chosen by a person, views.json
    else if (score.get(0)! < 0.0025) {
      const others = [25, -25, 50, -50]
      others.forEach(look)
      const best = Math.max(...score.values())
      if (best >= (score.get(0)! < 0.0012 ? 2.5 : 4) * score.get(0)! && best > 0.0015) turn = others.find((t) => score.get(t)! >= 0.8 * best)!
    }
    if (sex !== 'male') await load(sex)
    paint(share)
    // a little further away than their view (pack.py cuts the air off again), and further when something touches the edge
    let back = 1.12
    for (let go = 0; go < 5; go++, back *= 1.15) {
      const view = turned(turn)
      p.look({ ...view, distance: view.distance * back })
      if (whole(p.frames)) break
    }
    // where the body itself is, without bench and machine: for the list picture
    const { group, body } = p.loaded
    const hidden = group.children.filter((o: any) => o.geometry !== body && o.visible)
    hidden.forEach((o: any) => (o.visible = false))
    let [x0, y0, x1, y1] = [160, 160, 0, 0]
    for (let n = 0; n < 12; n++) {
      const d = pixels(Math.round((n * p.frames) / 12))
      for (let k = 0; k < 160 * 160; k++) if (Math.min(d[4 * k], d[4 * k + 1], d[4 * k + 2]) < 235) {
        const x = k % 160, y = (k - x) / 160
        x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1)
      }
    }
    hidden.forEach((o: any) => (o.visible = true))
    p.renderer.setSize(side, side, false)
    return { frames: p.frames, fps: p.fps, body: [x0, y0, x1, y1].map((v) => v / 160), turn, main_seen: +score.get(turn)!.toFixed(4), main_seen_their_view: +score.get(0)!.toFixed(4) }
  },
  /** the frame where the body is furthest from how it starts: the end of the movement */
  far() {
    const { skin } = p.loaded
    p.seek(0)
    const a = Float32Array.from(skin.points)
    let best = 0, most = 0
    for (let n = 1; n < 60; n++) {
      const f = Math.round((n * p.frames) / 60)
      p.seek(f)
      let sum = 0
      for (let i = 0; i < a.length; i += 3) sum += Math.hypot(skin.points[i] - a[i], skin.points[i + 1] - a[i + 1], skin.points[i + 2] - a[i + 2])
      if (sum > most * 1.004) { most = sum; best = f }
    }
    return best
  },
  /** start (above) and end (below) seen from 8 sides: 0, 45 ... 315 degrees from left to right */
  sides() {
    const c = document.createElement('canvas'), end = this.far(), q = 240
    c.width = 8 * q; c.height = 2 * q
    const g = c.getContext('2d')!
    p.renderer.setSize(q, q, false)
    for (let k = 0; k < 8; k++) {
      const view = turned(45 * k)
      p.look({ ...view, distance: view.distance * 1.2 })
      for (const [row, i] of [0, end].entries()) {
        p.seek(i)
        p.renderer.render(p.scene, p.camera)
        g.drawImage(canvas, k * q, row * q, q, q)
      }
    }
    p.renderer.setSize(side, side, false)
    return c.toDataURL('image/jpeg', 0.88).slice(23)
  },
  /** one picture with a clear background */
  still(i: number) {
    const white = p.scene.background
    p.scene.background = null
    p.seek(i)
    p.renderer.render(p.scene, p.camera)
    const url = canvas.toDataURL('image/png').slice(22)
    p.scene.background = white
    return url
  },
  shot(i: number) {
    p.seek(i)
    p.renderer.render(p.scene, p.camera)
    return canvas.toDataURL('image/png').slice(22)
  },
}
