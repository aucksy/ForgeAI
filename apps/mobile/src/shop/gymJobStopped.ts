/** R-1132: how a gym job ends when it may write nothing more (gymJob.ts). In a file of its own: no native imports. */
export class GymJobStopped extends Error {
  constructor() {
    super('the phone, the account or the gym changed while this was still running; nothing more was written');
    this.name = 'GymJobStopped';
  }
}
