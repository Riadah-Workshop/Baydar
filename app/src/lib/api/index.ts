import { config } from '../config';
import type { Backend } from './backend';
import { createDemoBackend } from './demoBackend';
import { createSupabaseBackend } from './supabaseBackend';

export const api: Backend = config.demoMode ? createDemoBackend() : createSupabaseBackend();
export * from './types';
