'use client';
import { ONLINE } from './config';
import { createLocalBackend } from './local';
import { createOnlineBackend } from './online';
import type { Backend } from './types';

let backend: Backend | null = null;

/** Backend unique de la page : en ligne si Supabase est relié, sinon mode démo. */
export function getBackend(): Backend {
  backend ??= ONLINE ? createOnlineBackend() : createLocalBackend();
  return backend;
}

export type { Backend, HostSession, PlayerSession } from './types';
