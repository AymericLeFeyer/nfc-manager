// Accès à l'API de NFC Manager (même origine) et types des données.
import { useQuery } from '@tanstack/react-query';

export type FieldType = 'text' | 'number' | 'select' | 'checkbox' | 'textarea' | 'json';
export interface Field {
  key: string; label: string; type: FieldType; options?: [string, string][]; default?: unknown; placeholder?: string; required?: boolean;
}
export interface ActionDef { type: string; label: string; icon: string; integration: string | null; fields: Field[] }
export interface Catalog { actions: ActionDef[]; integrations: Record<string, string> }

export interface Action { id?: string; type: string; enabled: boolean; params: Record<string, unknown>; summary?: string }
export interface Tag {
  id: string; name: string; emoji: string; description: string; location: string; enabled: boolean; cooldown: number;
  actions: Action[]; createdAt?: number; updatedAt?: number; scanCount?: number; lastScanAt?: number;
  url: string; fireUrl: string; history?: HistoryEntry[];
}
export type FireStatus = 'ok' | 'partial' | 'error' | 'skipped' | 'disabled' | 'empty';
export interface Result { actionId?: string; type: string; icon?: string; summary: string; ok: boolean; message: string; ms?: number }
export interface HistoryEntry {
  id: string; tagId: string; tagName: string; emoji?: string; source: 'nfc' | 'shortcut' | 'test' | string; at: number;
  status: FireStatus; message?: string; results: Result[];
}
export interface Setting { key: string; label: string; secret: boolean; locked: boolean; env: string; value: string }
export interface Info { name: string; version: string; baseUrl: string }

export type IntegrationKey = 'move' | 'ha' | 'mealie' | 'http';
export interface Integration {
  key: IntegrationKey; label: string; configured: boolean; tags: string[];
  lastOk: number | null; lastError: { at: number; message: string; tag: string } | null;
  lastTest: { at: number; ok: boolean; message: string } | null;
  calls30: number; ok30: number;
}
export interface Status { now: number; integrations: Record<IntegrationKey, Integration>; historySize: number }

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export async function api<T = unknown>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((data as { error?: string }).error || `HTTP ${res.status}`, res.status);
  return data as T;
}

const enc = encodeURIComponent;
export const useTags = () => useQuery({ queryKey: ['tags'], queryFn: () => api<Tag[]>('/tags'), refetchInterval: 30_000 });
export const useTag = (id: string | undefined) => useQuery({ queryKey: ['tag', id], queryFn: () => api<Tag>(`/tags/${enc(id!)}`), enabled: !!id, retry: false });
export const useCatalog = () => useQuery({ queryKey: ['catalog'], queryFn: () => api<Catalog>('/catalog'), staleTime: Infinity });
export const useInfo = () => useQuery({ queryKey: ['info'], queryFn: () => api<Info>('/info'), staleTime: Infinity });
export const useHistory = (limit = 500) => useQuery({ queryKey: ['history', limit], queryFn: () => api<HistoryEntry[]>(`/history?limit=${limit}`), refetchInterval: 30_000 });
export const useStatus = () => useQuery({ queryKey: ['status'], queryFn: () => api<Status>('/status'), refetchInterval: 30_000 });
export const useSettings = () => useQuery({ queryKey: ['settings'], queryFn: () => api<Setting[]>('/settings') });

export const fireTest = (id: string) => api<HistoryEntry>(`/tags/${enc(id)}/fire`, 'POST', { source: 'test' });

/** Copie dans le presse-papiers ; à défaut (page en http sur le téléphone), une boîte de dialogue pour copier à la main. */
export async function copy(text: string, done: () => void) {
  try { await navigator.clipboard.writeText(text); done(); } catch { window.prompt('Copier :', text); }
}
