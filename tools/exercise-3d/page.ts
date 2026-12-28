// The page that is filmed: only a white square with their player, muscles in our orange. film.mjs asks for one picture after the other.
import { ExercisePlayer } from './set/web/src/player/index'

const canvas = document.getElementById('c') as HTMLCanvasElement
const p: any = new ExercisePlayer(canvas, { data: '/data', accent: 0xff7a1a, background: 0xffffff })
p.pause()
p.wake = () => {} // only shot() and whole() draw; their own loop would draw each picture a second time
;(window as any).film = {
  /** their own best view, a little further away: pack.py cuts the air off again */
  async open(id: string, sex: string, share: number[], back: number) {
    if (!(await p.load(id, sex, share))) throw new Error('not loaded: ' + id)
    p.controls.autoRotate = false
    // our orange a little stronger than their red: the main muscle must be seen at once on a small phone
    p.opacity = share.map((s) => 0.25 + 0.75 * s)
    p.repaint()
    p.paint.most.value = 0.95
    p.look({ ...p.home, distance: p.home.distance * back })
    return { frames: p.frames, fps: p.fps, depth: Array.from(p.loaded.skin.clip.floats('depth') as Float32Array) }
  },
  /** true when nothing touches the edge of the picture, looked at in 12 moments */
  whole(frames: number) {
    const c = document.createElement('canvas')
    c.width = c.height = 240
    const g = c.getContext('2d', { willReadFrequently: true })!
    for (let n = 0; n < 12; n++) {
      p.seek(Math.round((n * frames) / 12))
      p.renderer.render(p.scene, p.camera)
      g.drawImage(canvas, 0, 0, 240, 240)
      const d = g.getImageData(0, 0, 240, 240).data
      for (let k = 0; k < 240; k++) for (const q of [k, 239 * 240 + k, k * 240, k * 240 + 239]) if (Math.min(d[4 * q], d[4 * q + 1], d[4 * q + 2]) < 240) return false
    }
    return true
  },
  shot(i: number) {
    p.seek(i)
    p.renderer.render(p.scene, p.camera)
    return canvas.toDataURL('image/png').slice(22)
  },
}
