import type { Diagnosis } from './api/types';

// The result screen opens instantly with the answer just received (and its local photo).
let last: Diagnosis | null = null;
export const setLastDiagnosis = (d: Diagnosis) => { last = d; };
export const lastDiagnosis = (id: string) => (last?.id === id ? last : null);
