import { useCallback, useEffect, useRef, useState } from 'react';
import { createSeedWorkspace } from '../data/seedData.ts';
import type { ActivityItem, WorkspaceData } from '../types/research.ts';
import { uid } from '../utils/workspaceHelpers.ts';

const LOCAL_STORAGE_KEY = 'researchos_workspace_v1';

export function useWorkspace() {
  const [workspace, setWorkspace] = useState<WorkspaceData>(() => {
    try {
      const cached = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as WorkspaceData;
        if (parsed && Array.isArray(parsed.projects)) {
          return parsed;
        }
      }
    } catch {
      // Fallback to seed workspace until server responds
    }
    return createSeedWorkspace();
  });

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const hasLoadedServerRef = useRef(false);
  const saveTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/workspace');
        if (!res.ok) throw new Error(`Server returned ${res.status}`);
        const serverData = (await res.json()) as WorkspaceData;
        if (active && serverData && Array.isArray(serverData.projects)) {
          setWorkspace(serverData);
          setLastSavedAt(serverData.updatedAt || new Date().toISOString());
          try {
            localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(serverData));
          } catch {
            // Ignore localStorage quota edge case
          }
          setSyncError(null);
        }
      } catch {
        if (active) {
          setSyncError('Using browser local storage fallback; local JSON file sync will retry on next edit.');
        }
      } finally {
        if (active) {
          hasLoadedServerRef.current = true;
          setIsLoading(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const persistWorkspace = useCallback((next: WorkspaceData) => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
    setSaveState('saving');

    if (saveTimeoutRef.current) {
      window.clearTimeout(saveTimeoutRef.current);
    }

    saveTimeoutRef.current = window.setTimeout(async () => {
      try {
        const res = await fetch('/api/workspace', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(next),
        });
        if (!res.ok) throw new Error('Persist failed');
        const payload = (await res.json()) as { updatedAt?: string };
        setSaveState('saved');
        setLastSavedAt(payload.updatedAt || new Date().toISOString());
        setSyncError(null);
      } catch {
