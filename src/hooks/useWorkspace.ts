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
        setSaveState('error');
        setSyncError('Saved to browser storage, but writing to local JSON file failed.');
      }
    }, 350);
  }, []);

  const updateWorkspace = useCallback(
    (
      updater: (prev: WorkspaceData) => WorkspaceData,
      activity?: Omit<ActivityItem, 'id' | 'timestamp'>
    ) => {
      setWorkspace((prev) => {
        const now = new Date().toISOString();
        const updated = updater(prev);
        const nextActivities = activity
          ? [
              {
                id: uid('act'),
                timestamp: now,
                ...activity,
              },
              ...updated.activities,
            ].slice(0, 80)
          : updated.activities;

        const next: WorkspaceData = {
          ...updated,
          updatedAt: now,
          activities: nextActivities,
        };
        if (hasLoadedServerRef.current) {
          persistWorkspace(next);
        }
        return next;
      });
    },
    [persistWorkspace]
  );

  const replaceWorkspace = useCallback(
    async (next: WorkspaceData) => {
      const normalized: WorkspaceData = {
        ...next,
        version: next.version || 1,
        updatedAt: new Date().toISOString(),
      };
      setWorkspace(normalized);
      persistWorkspace(normalized);
    },
    [persistWorkspace]
  );

  const resetWorkspace = useCallback(async (mode: 'seed' | 'empty') => {
    try {
      const res = await fetch('/api/workspace/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode }),
      });
      if (!res.ok) throw new Error('Reset failed');
      const fresh = (await res.json()) as WorkspaceData;
      setWorkspace(fresh);
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(fresh));
      setLastSavedAt(fresh.updatedAt);
      setSaveState('saved');
      setSyncError(null);
    } catch {
      setSyncError('Unable to reset workspace on server.');
    }
  }, []);

  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current) {
        window.clearTimeout(saveTimeoutRef.current);
      }
    };
  }, []);

  return {
    workspace,
    isLoading,
    saveState,
    lastSavedAt,
    syncError,
    updateWorkspace,
    replaceWorkspace,
    resetWorkspace,
  };
}
