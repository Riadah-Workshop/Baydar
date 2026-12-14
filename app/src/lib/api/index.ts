import { config } from '../config';
import type { Backend } from './backend';
import { createDemoBackend } from './demoBackend';
import { createSupabaseBackend } from './supabaseBackend';

import { withOffline, type OfflineStatus } from './offline';

const real = config.demoMode ? null : withOffline(createSupabaseBackend());
/** The trial keeps everything on the phone already, so it needs no offline layer. */
export const api: Backend = real ? real.backend : createDemoBackend();
const always: OfflineStatus = { online: true, pending: 0, failed: [], syncing: false };
export const offline = real ? real.offline : {
  status: () => always, subscribe: (cb: (s: OfflineStatus) => void) => { cb(always); return () => {}; }, sync: async () => {}, clearFailed: () => {},
};
export type { OfflineStatus };
export * from './types';
