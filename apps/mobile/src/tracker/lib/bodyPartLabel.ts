import { MUSCLE_LABEL, type Muscle } from '../catalog/muscles';

/** The body-part tag of an exercise: its main muscle by name, else its plain group ("quads" -> "Quads"). */
export function bodyPartLabel(main: Muscle | null | undefined, group: string): string {
  if (main && MUSCLE_LABEL[main]) return MUSCLE_LABEL[main];
  return group.length === 0 ? group : group.charAt(0).toUpperCase() + group.slice(1);
}
