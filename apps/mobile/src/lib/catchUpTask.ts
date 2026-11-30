/**
 * R-764 (D-46) row 8: the Android catch-up job's definition. TaskManager needs a task defined at the top level of a
 * file the app's entry loads (index.js imports this one), so it exists when Android wakes the app with no screen.
 * Kept light and free of the gym code: the work is loaded only when the job runs (catchUpRun.ts). Registered and
 * unregistered by catchUpSync.ts.
 */
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';

import { CATCH_UP_TASK } from './catchUpSync';

TaskManager.defineTask(CATCH_UP_TASK, async () => {
  try {
    const { runCatchUp } = await import('./catchUpRun');
    return (await runCatchUp()) ? BackgroundTask.BackgroundTaskResult.Success : BackgroundTask.BackgroundTaskResult.Failed;
  } catch (e) {
    console.warn('[ForgeErr] catch-up job', e);
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});
