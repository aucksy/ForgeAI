// The page that is filmed: only a white square with their player, muscles in our orange. film.mjs asks for one picture after the other.
import { ExercisePlayer } from './set/web/src/player/index'

const canvas = document.getElementById('c') as HTMLCanvasElement
const p: any = new ExercisePlayer(canvas, { data: '/data', accent: 0xff7a1a, background: 0xffffff })
p.pause()
;(window as any).film = {
  /** their own best view, a little further away: pack.py cuts the air off again */
  async open(id: string, sex: string, share: number[], back: number) {
    if (!(await p.load(id, sex, share))) throw new Error('not loaded: ' + id)
    p.controls.autoRotate = false
    p.look({ ...p.home, distance: p.home.distance * back })
    return { frames: p.frames, fps: p.fps, depth: Array.from(p.loaded.skin.clip.floats('depth') as Float32Array) }
  },
  shot(i: number) {
    p.seek(i)
    p.renderer.render(p.scene, p.camera)
    return canvas.toDataURL('image/png').slice(22)
  },
}
