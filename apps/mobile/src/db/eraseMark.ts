/**
 * R-1132: how often this phone was emptied since the app started ("Start over", "Erase and start fresh", loading the
 * demo). A slow job (a copy that is still reading, a restore that still unpacks photos, a weight read, a gym plan that
 * comes in) takes the mark when it begins and looks at it again INSIDE its queued write: when the phone was emptied
 * meanwhile, it writes nothing. The wipe moves the mark in its own queued job, so the two can never overlap.
 * In memory on purpose: a restart ends every such job.
 */
let erases = 0;

export function eraseMark(): number {
  return erases;
}

/** Only for the job that emptied the database, after its commit and still inside the write queue. */
export function noteErased(): void {
  erases++;
}

export class PhoneErasedError extends Error {
  constructor() {
    super('the phone was erased while this was still running; nothing was written');
    this.name = 'PhoneErasedError';
  }
}

/** Inside a queued job, before its first write. Throws when the phone was emptied since `mark` was taken. */
export function stopIfErased(mark: number): void {
  if (mark !== erases) throw new PhoneErasedError();
}
