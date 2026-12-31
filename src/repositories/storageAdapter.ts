import type { AppStateData } from '../types/domain';

export const STORAGE_KEY = 'leo_toytrack_state_v1';
export const CURRENT_SCHEMA_VERSION = 1;

export interface StateRepository {
  load(): AppStateData | null;
  save(data: AppStateData): void;
  clear(): void;
}

class LocalStorageAdapter implements StateRepository {
  load(): AppStateData | null {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as AppStateData;
      if (!parsed || typeof parsed !== 'object' || parsed.schemaVersion !== CURRENT_SCHEMA_VERSION) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  save(data: AppStateData): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (err) {
      console.error('LEO ToyTrack: failed to persist state to localStorage', err);
    }
  }

  clear(): void {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}

/**
 * Future integration seam: replace `localStorageAdapter` with an API/IndexedDB
 * adapter implementing `StateRepository` without modifying UI pages.
 */
export const stateRepository: StateRepository = new LocalStorageAdapter();
