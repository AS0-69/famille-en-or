'use client';
import { USE_SUPABASE } from './config';
import { createLocalBackend } from './local';
import { createSupabaseBackend } from './supabase';
import type { Backend } from './types';

let backend: Backend | null = null;

/** Backend unique de la page : Supabase si configuré, sinon mode démo. */
export function getBackend(): Backend {
  backend ??= USE_SUPABASE ? createSupabaseBackend() : createLocalBackend();
  return backend;
}

export type { Backend, HostSession, PlayerSession } from './types';
