import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Undo2, Redo2, FolderKanban, Save, Check } from 'lucide-react';
import type {
  ColorGrade,
  CompareMode,
  GradePreset,
  MediaAsset,
  PreviewResolution,
  ProjectData,
  ScopeType,
  TimelineClip,
  WorkspaceTab,
} from './types/studio.ts';
import { cloneGrade, createDefaultGrade } from './engine/colorScience.ts';
import { TopBar } from './components/TopBar.tsx';
import { MediaLibrary } from './components/MediaLibrary.tsx';
import { VideoPreview } from './components/VideoPreview.tsx';
import { ColorScopesPanel } from './components/ColorScopesPanel.tsx';
import { GradingControls } from './components/GradingControls.tsx';
import { Timeline } from './components/Timeline.tsx';
import { ExportPanel } from './components/ExportPanel.tsx';
import { ProjectModal } from './components/ProjectModal.tsx';
import { LandingPage } from './components/LandingPage.tsx';

const AUTOSAVE_STORAGE_KEY = 'colorgrade_autosave_v1';
const MAX_HISTORY = 40;

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

function cloneClips(clips: TimelineClip[]): TimelineClip[] {
  return clips.map((c) => ({
    ...c,
    grade: cloneGrade(c.grade),
  }));
}

export default function App() {
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('home');
  const [ffmpegInfo, setFfmpegInfo] = useState({ available: true, version: '' });

  const [media, setMedia] = useState<MediaAsset[]>([]);
  const [mediaLoading, setMediaLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [projectId, setProjectId] = useState<string>('proj_default');
  const [projectName, setProjectName] = useState<string>('Cinema Grading Reel');
  const [clips, setClips] = useState<TimelineClip[]>([]);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [customPresets, setCustomPresets] = useState<GradePreset[]>([]);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [lastSavedLabel, setLastSavedLabel] = useState<string>('Autosave ready');

  const [historyPast, setHistoryPast] = useState<TimelineClip[][]>([]);
  const [historyFuture, setHistoryFuture] = useState<TimelineClip[][]>([]);
  const lastCommittedClipsRef = useRef<TimelineClip[]>([]);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [compareMode, setCompareMode] = useState<CompareMode>('off');
  const [previewResolution, setPreviewResolution] = useState<PreviewResolution>('full');
  const [loop, setLoop] = useState(true);
  const [muted, setMuted] = useState(false);
  const [activeScope, setActiveScope] = useState<ScopeType>('parade');
  const [scopeFrameData, setScopeFrameData] = useState<ImageData | null>(null);
  const [copiedGrade, setCopiedGrade] = useState<ColorGrade | null>(null);

  const mediaMap = useMemo(() => new Map(media.map((m) => [m.id, m])), [media]);

  const selectedClip = useMemo(
    () => clips.find((c) => c.id === selectedClipId) || null,
    [clips, selectedClipId]
  );

  const selectedMedia = useMemo(
    () => (selectedClip ? mediaMap.get(selectedClip.mediaId) || null : null),
    [selectedClip, mediaMap]
  );

  const pushHistory = useCallback((previousClips: TimelineClip[], nextClips: TimelineClip[]) => {
    setHistoryPast((prev) => [...prev.slice(-(MAX_HISTORY - 1)), cloneClips(previousClips)]);
    setHistoryFuture([]);
    lastCommittedClipsRef.current = cloneClips(nextClips);
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [healthRes, mediaRes] = await Promise.all([
          fetch('/api/health'),
          fetch('/api/media'),
        ]);
        if (healthRes.ok) {
          const h = (await healthRes.json()) as {
            ffmpeg: { available: boolean; version: string };
          };
          if (mounted) setFfmpegInfo(h.ffmpeg);
        }
        if (mediaRes.ok) {
          const m = (await mediaRes.json()) as { media: MediaAsset[] };
          if (!mounted) return;
          setMedia(m.media);

          let restored = false;
          try {
            const raw = localStorage.getItem(AUTOSAVE_STORAGE_KEY);
            if (raw) {
              const saved = JSON.parse(raw) as ProjectData;
              const validIds = new Set(m.media.map((a) => a.id));
              const validClips = (saved.clips || []).filter((c) => validIds.has(c.mediaId));
              if (validClips.length > 0) {
                setProjectId(saved.id || 'proj_default');
                setProjectName(saved.name || 'Cinema Grading Reel');
                setClips(validClips);
                lastCommittedClipsRef.current = cloneClips(validClips);
                setSelectedClipId(
                  validClips.some((c) => c.id === saved.selectedClipId)
                    ? saved.selectedClipId
                    : validClips[0].id
                );
                setCustomPresets(saved.customPresets || []);
                setCurrentTime(validClips[0].trimStart);
                restored = true;
              }
            }
          } catch {
            // Fall through to default sample timeline
          }

          if (!restored && m.media.length > 0) {
            const initialClips: TimelineClip[] = m.media.slice(0, 3).map((asset) => ({
              id: makeId('clip'),
              mediaId: asset.id,
              name: asset.name,
              trimStart: 0,
              trimEnd: asset.duration,
              grade: createDefaultGrade(),
              gradeEnabled: true,
            }));
            setClips(initialClips);
            lastCommittedClipsRef.current = cloneClips(initialClips);
            setSelectedClipId(initialClips[0].id);
            setCurrentTime(0);
          }
        }
      } finally {
        if (mounted) setMediaLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const buildCurrentProject = useCallback((): ProjectData => {
    const mediaBins: Record<string, MediaAsset['bin']> = {};
    for (const item of media) mediaBins[item.id] = item.bin;
    return {
      id: projectId,
      name: projectName,
      updatedAt: new Date().toISOString(),
      fps: selectedMedia?.fps || 24,
      resolution: {
        width: selectedMedia?.width || 1280,
        height: selectedMedia?.height || 720,
      },
      clips,
      customPresets,
      selectedClipId,
      mediaBins,
    };
  }, [projectId, projectName, media, selectedMedia, clips, customPresets, selectedClipId]);

  useEffect(() => {
    if (mediaLoading) return;
    const timer = window.setTimeout(async () => {
      const payload = buildCurrentProject();
      try {
        localStorage.setItem(AUTOSAVE_STORAGE_KEY, JSON.stringify(payload));
      } catch {
        // Ignore storage quota if large 3D LUT embedded
      }
      try {
        const res = await fetch('/api/projects', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ project: payload }),
        });
        if (res.ok) {
          setLastSavedLabel(
            `Autosaved ${new Date().toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}`
          );
        }
      } catch {
        // Ignore offline retry
      }
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [buildCurrentProject, mediaLoading]);

  const handleSaveProjectNow = useCallback(async () => {
    const payload = buildCurrentProject();
    localStorage.setItem(AUTOSAVE_STORAGE_KEY, JSON.stringify(payload));
    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project: payload }),
    });
    if (res.ok) {
      setLastSavedLabel(
        `Saved ${new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })}`
      );
    }
  }, [buildCurrentProject]);

  const handleUndo = useCallback(() => {
    setHistoryPast((past) => {
      if (past.length === 0) return past;
      const previous = past[past.length - 1];
      setHistoryFuture((fut) => [cloneClips(clips), ...fut.slice(0, MAX_HISTORY - 1)]);
      setClips(previous);
      lastCommittedClipsRef.current = cloneClips(previous);
      if (previous.length > 0 && !previous.some((c) => c.id === selectedClipId)) {
        setSelectedClipId(previous[0].id);
      }
      return past.slice(0, -1);
    });
  }, [clips, selectedClipId]);

  const handleRedo = useCallback(() => {
    setHistoryFuture((fut) => {
      if (fut.length === 0) return fut;
      const next = fut[0];
      setHistoryPast((past) => [...past.slice(-(MAX_HISTORY - 1)), cloneClips(clips)]);
      setClips(next);
      lastCommittedClipsRef.current = cloneClips(next);
      if (next.length > 0 && !next.some((c) => c.id === selectedClipId)) {
        setSelectedClipId(next[0].id);
      }
      return fut.slice(1);
    });
  }, [clips, selectedClipId]);

  const handleGradeLiveChange = useCallback(
    (nextGrade: ColorGrade) => {
      if (!selectedClipId) return;
      setClips((prev) =>
        prev.map((c) => (c.id === selectedClipId ? { ...c, grade: nextGrade } : c))
      );
    },
    [selectedClipId]
  );

  const handleGradeCommit = useCallback(
    (overrideGrade?: ColorGrade) => {
      if (!selectedClipId) return;
      const committedNext = overrideGrade
        ? clips.map((c) =>
            c.id === selectedClipId ? { ...c, grade: cloneGrade(overrideGrade) } : c
          )
        : clips;
      pushHistory(lastCommittedClipsRef.current, committedNext);
    },
    [selectedClipId, clips, pushHistory]
  );

  const handleUploadFiles = async (fileList: FileList) => {
    setUploading(true);
    setUploadError(null);
    const uploaded: MediaAsset[] = [];

    try {
      for (const file of Array.from(fileList)) {
        const formData = new FormData();
        formData.append('video', file);
        const res = await fetch('/api/media/upload', {
          method: 'POST',
          body: formData,
        });
        const data = (await res.json()) as { media?: MediaAsset; error?: string };
        if (!res.ok || !data.media) {
          throw new Error(data.error || `Failed to import ${file.name}`);
        }
        uploaded.push(data.media);
      }

      if (uploaded.length > 0) {
        setMedia((prev) => [...uploaded, ...prev]);
        const first = uploaded[0];
        const newClip: TimelineClip = {
          id: makeId('clip'),
          mediaId: first.id,
          name: first.name,
          trimStart: 0,
          trimEnd: first.duration,
          grade: createDefaultGrade(),
          gradeEnabled: true,
        };
        const nextClips = [...clips, newClip];
        pushHistory(clips, nextClips);
        setClips(nextClips);
        setSelectedClipId(newClip.id);
        setCurrentTime(0);
        setWorkspaceTab('studio');
      }
    } catch (err) {
      setUploadError((err as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const handleGenerateProxy = async (mediaId: string) => {
    const res = await fetch(`/api/media/${mediaId}/proxy`, { method: 'POST' });
    const data = (await res.json()) as { media?: MediaAsset; error?: string };
    if (res.ok && data.media) {
      setMedia((prev) => prev.map((m) => (m.id === mediaId ? data.media! : m)));
    } else if (data.error) {
      setUploadError(data.error);
    }
  };

  const handleUpdateBin = async (mediaId: string, bin: MediaAsset['bin']) => {
    const res = await fetch(`/api/media/${mediaId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bin }),
    });
    if (res.ok) {
      const data = (await res.json()) as { media: MediaAsset };
      setMedia((prev) => prev.map((m) => (m.id === mediaId ? data.media : m)));
    }
  };

  const handleDeleteMedia = async (mediaId: string) => {
    const res = await fetch(`/api/media/${mediaId}`, { method: 'DELETE' });
    if (!res.ok) return;
    setMedia((prev) => prev.filter((m) => m.id !== mediaId));
    const nextClips = clips.filter((c) => c.mediaId !== mediaId);
    if (nextClips.length !== clips.length) {
      pushHistory(clips, nextClips);
      setClips(nextClips);
      if (selectedClip && selectedClip.mediaId === mediaId) {
        setSelectedClipId(nextClips[0]?.id ?? null);
        setCurrentTime(nextClips[0]?.trimStart ?? 0);
        setIsPlaying(false);
      }
    }
  };

  const handleAddToTimeline = (asset: MediaAsset) => {
    const newClip: TimelineClip = {
      id: makeId('clip'),
      mediaId: asset.id,
      name: asset.name,
      trimStart: 0,
      trimEnd: asset.duration,
      grade: createDefaultGrade(),
      gradeEnabled: true,
    };
    const nextClips = [...clips, newClip];
    pushHistory(clips, nextClips);
    setClips(nextClips);
    setSelectedClipId(newClip.id);
    setCurrentTime(0);
  };

  const handleSelectClip = (clipId: string, jumpToStart = false) => {
    const target = clips.find((c) => c.id === clipId);
    if (!target) return;
    setSelectedClipId(clipId);
    if (jumpToStart || clipId !== selectedClipId) {
      setCurrentTime(target.trimStart);
    }
  };

  const handleSeekTimeline = (clipId: string, sourceTime: number) => {
    setSelectedClipId(clipId);
    setCurrentTime(sourceTime);
  };

  const handleMoveClip = (clipId: string, direction: -1 | 1) => {
    const idx = clips.findIndex((c) => c.id === clipId);
    const nextIdx = idx + direction;
    if (idx === -1 || nextIdx < 0 || nextIdx >= clips.length) return;
    const nextClips = [...clips];
    const [item] = nextClips.splice(idx, 1);
    nextClips.splice(nextIdx, 0, item);
    pushHistory(clips, nextClips);
    setClips(nextClips);
  };

  const handleUpdateTrim = (clipId: string, trimStart: number, trimEnd: number) => {
    const nextClips = clips.map((c) =>
      c.id === clipId ? { ...c, trimStart, trimEnd } : c
    );
    pushHistory(clips, nextClips);
    setClips(nextClips);
    if (clipId === selectedClipId) {
      setCurrentTime((t) => Math.min(trimEnd, Math.max(trimStart, t)));
    }
  };

  const handleRemoveClip = (clipId: string) => {
    const nextClips = clips.filter((c) => c.id !== clipId);
    pushHistory(clips, nextClips);
    setClips(nextClips);
    if (selectedClipId === clipId) {
      setSelectedClipId(nextClips[0]?.id ?? null);
      setCurrentTime(nextClips[0]?.trimStart ?? 0);
      setIsPlaying(false);
    }
  };

  const handleDuplicateClip = (clipId: string) => {
    const idx = clips.findIndex((c) => c.id === clipId);
    if (idx === -1) return;
    const orig = clips[idx];
    const dup: TimelineClip = {
      ...orig,
      id: makeId('clip'),
      name: `${orig.name} (Copy)`,
      grade: cloneGrade(orig.grade),
    };
    const nextClips = [...clips];
    nextClips.splice(idx + 1, 0, dup);
    pushHistory(clips, nextClips);
    setClips(nextClips);
    setSelectedClipId(dup.id);
  };

  const handleCopyGrade = (clipId: string) => {
    const clip = clips.find((c) => c.id === clipId);
    if (clip) setCopiedGrade(cloneGrade(clip.grade));
  };

  const handlePasteGrade = (clipId: string) => {
    if (!copiedGrade) return;
    const nextClips = clips.map((c) =>
      c.id === clipId ? { ...c, grade: cloneGrade(copiedGrade), gradeEnabled: true } : c
    );
    pushHistory(clips, nextClips);
    setClips(nextClips);
  };

  const handleClipEnded = useCallback(() => {
    if (!selectedClipId) {
      setIsPlaying(false);
      return;
    }
    const idx = clips.findIndex((c) => c.id === selectedClipId);
    if (idx !== -1 && idx + 1 < clips.length) {
      const next = clips[idx + 1];
      setSelectedClipId(next.id);
      setCurrentTime(next.trimStart);
    } else {
      setIsPlaying(false);
    }
  }, [clips, selectedClipId]);

  const handleStepFrame = useCallback(
    (delta: number) => {
      if (!selectedClip || !selectedMedia) return;
      setIsPlaying(false);
      const step = 1 / Math.max(1, selectedMedia.fps || 24);
      setCurrentTime((t) =>
        Math.min(selectedClip.trimEnd, Math.max(selectedClip.trimStart, t + delta * step))
      );
    },
    [selectedClip, selectedMedia]
  );

  const handleJumpEdge = useCallback(
    (edge: 'start' | 'end') => {
      if (!selectedClip) return;
      setIsPlaying(false);
      setCurrentTime(edge === 'start' ? selectedClip.trimStart : selectedClip.trimEnd);
    },
    [selectedClip]
  );

  const handleToggleBypass = useCallback(() => {
    if (!selectedClipId) return;
    setClips((prev) =>
      prev.map((c) =>
        c.id === selectedClipId ? { ...c, gradeEnabled: !c.gradeEnabled } : c
      )
    );
  }, [selectedClipId]);

  useEffect(() => {
    if (workspaceTab === 'home') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (selectedMedia) setIsPlaying((p) => !p);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleStepFrame(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleStepFrame(1);
      } else if (e.key.toLowerCase() === 'b') {
        e.preventDefault();
        handleToggleBypass();
      } else if (e.key === 'Home') {
        e.preventDefault();
        handleJumpEdge('start');
      } else if (e.key === 'End') {
        e.preventDefault();
        handleJumpEdge('end');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [workspaceTab, handleUndo, handleRedo, handleStepFrame, handleToggleBypass, handleJumpEdge, selectedMedia]);

  const handleSaveCustomPreset = (name: string, grade: ColorGrade) => {
    const newPreset: GradePreset = {
      id: makeId('preset'),
      name,
      category: 'Custom',
      description: 'Saved custom studio look.',
      grade: cloneGrade(grade),
      isCustom: true,
    };
    setCustomPresets((prev) => [newPreset, ...prev]);
  };

  const handleDeleteCustomPreset = (presetId: string) => {
    setCustomPresets((prev) => prev.filter((p) => p.id !== presetId));
  };

  const handleLoadProject = (proj: ProjectData) => {
    const validIds = new Set(media.map((m) => m.id));
    const validClips = (proj.clips || []).filter((c) => validIds.has(c.mediaId));
    setProjectId(proj.id || makeId('proj'));
    setProjectName(proj.name || 'Imported Project');
    setClips(validClips);
    lastCommittedClipsRef.current = cloneClips(validClips);
    setHistoryPast([]);
    setHistoryFuture([]);
    setCustomPresets(proj.customPresets || []);
    setSelectedClipId(validClips[0]?.id ?? null);
    setCurrentTime(validClips[0]?.trimStart ?? 0);
    setIsPlaying(false);
  };

  const handleNewProject = () => {
    setProjectId(makeId('proj'));
    setProjectName('Untitled Project');
    setClips([]);
    lastCommittedClipsRef.current = [];
    setHistoryPast([]);
    setHistoryFuture([]);
    setSelectedClipId(null);
    setCurrentTime(0);
    setIsPlaying(false);
  };

  const handleExportProjectJson = () => {
    const payload = buildCurrentProject();
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${projectName.replace(/[^a-zA-Z0-9_-]/g, '_') || 'project'}.colorgrade.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleLaunchPresetInStudio = useCallback(
    (preset: GradePreset, sampleIndex: number) => {
      if (clips.length > 0) {
        const targetIdx = Math.min(sampleIndex, clips.length - 1);
        const target = clips[targetIdx];
        const nextClips = clips.map((c) =>
          c.id === target.id
            ? { ...c, grade: cloneGrade(preset.grade), gradeEnabled: true }
            : c
        );
        pushHistory(clips, nextClips);
        setClips(nextClips);
        setSelectedClipId(target.id);
        setCurrentTime(target.trimStart);
      }
      setWorkspaceTab('studio');
    },
    [clips, pushHistory]
  );

  const activeGrade = selectedClip ? selectedClip.grade : createDefaultGrade();
  const isHome = workspaceTab === 'home';

  return (
    <div
      className={
        isHome
          ? 'min-h-screen w-full overflow-x-hidden flex flex-col bg-[#111113] text-[#EDEDEA]'
          : 'h-screen w-full overflow-hidden flex flex-col bg-[#111113] text-[#EDEDEA]'
      }
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".mp4,.mov,.webm,.mkv,.m4v,.avi,video/*"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleUploadFiles(e.target.files);
            e.target.value = '';
          }
        }}
        className="hidden"
      />

      <TopBar
        activeTab={workspaceTab}
        onTabChange={(tab) => {
          if (tab === 'home') setIsPlaying(false);
          setWorkspaceTab(tab);
        }}
        onPrimaryAction={() => setWorkspaceTab(isHome ? 'studio' : 'export')}
      />

      {!isHome && (
        <div className="w-full flex items-center justify-between gap-4 px-4 py-1.5 border-b border-[#222227] bg-[#161619] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setProjectModalOpen(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#EDEDEA] hover:text-[#E8A54B] transition-colors truncate"
            >
              <FolderKanban className="w-3.5 h-3.5 text-[#8E8E89] shrink-0" />
              <span className="truncate">{projectName}</span>
            </button>
            <span className="hidden sm:inline text-[11px] text-[#787873] whitespace-nowrap">
              {lastSavedLabel}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={historyPast.length === 0}
              onClick={handleUndo}
              title="Undo (Ctrl+Z)"
              className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded text-[#A4A49F] hover:text-[#EDEDEA] hover:bg-[#23232A] disabled:opacity-35 transition-colors"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Undo</span>
            </button>
            <button
              type="button"
              disabled={historyFuture.length === 0}
              onClick={handleRedo}
              title="Redo (Ctrl+Shift+Z)"
              className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded text-[#A4A49F] hover:text-[#EDEDEA] hover:bg-[#23232A] disabled:opacity-35 transition-colors"
            >
              <Redo2 className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Redo</span>
            </button>
            <span className="w-px h-4 bg-[#2A2A31] mx-1" aria-hidden="true" />
            <button
              type="button"
              onClick={handleSaveProjectNow}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded bg-[#212127] border border-[#303038] text-[#D8D8D2] hover:text-[#EDEDEA] hover:border-[#42424D] transition-colors whitespace-nowrap"
            >
              {lastSavedLabel.startsWith('Saved ') ? (
                <Check className="w-3.5 h-3.5 text-[#58C46D]" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>Save Project</span>
            </button>
          </div>
        </div>
      )}

      {isHome ? (
        <main className="w-full flex-1 p-0 m-0">
          <LandingPage
            onNavigate={setWorkspaceTab}
            onImportVideo={() => fileInputRef.current?.click()}
            onLaunchPresetInStudio={handleLaunchPresetInStudio}
          />
        </main>
      ) : (
        <main className="flex-1 min-h-0 w-full p-0 flex flex-col gap-0 overflow-hidden">
          {workspaceTab === 'studio' && (
            <>
              <div className="flex-1 min-h-0 w-full grid grid-cols-1 lg:grid-cols-[268px_1fr_368px] xl:grid-cols-[284px_1fr_396px] gap-0 lg:divide-x divide-[#26262B]">
              <div className="min-h-0 hidden lg:block">
                <MediaLibrary
                  media={media}
                  loading={mediaLoading}
                  uploading={uploading}
                  uploadError={uploadError}
                  activeMediaId={selectedMedia?.id ?? null}
                  onUploadFiles={handleUploadFiles}
                  onAddToTimeline={handleAddToTimeline}
                  onDeleteMedia={handleDeleteMedia}
                  onUpdateBin={handleUpdateBin}
                  onGenerateProxy={handleGenerateProxy}
                  fileInputRef={fileInputRef}
                />
              </div>

              <div className="min-h-0 flex flex-col gap-0 divide-y divide-[#26262B]">
                <div className="flex-[1.55] min-h-0">
                  <VideoPreview
                    clip={selectedClip}
                    media={selectedMedia}
                    grade={activeGrade}
                    gradeEnabled={selectedClip?.gradeEnabled ?? true}
                    isPlaying={isPlaying}
                    currentTime={currentTime}
                    compareMode={compareMode}
                    previewResolution={previewResolution}
                    loop={loop}
                    muted={muted}
                    onTogglePlay={() => setIsPlaying((p) => !p)}
                    onTimeUpdate={setCurrentTime}
                    onClipEnded={handleClipEnded}
                    onStepFrame={handleStepFrame}
                    onJumpEdge={handleJumpEdge}
                    onCompareModeChange={setCompareMode}
                    onResolutionChange={setPreviewResolution}
                    onToggleLoop={() => setLoop((l) => !l)}
                    onToggleMute={() => setMuted((m) => !m)}
                    onToggleBypass={handleToggleBypass}
                    onScopeFrame={setScopeFrameData}
                    onGenerateProxy={handleGenerateProxy}
                    onImportClick={() => fileInputRef.current?.click()}
                  />
                </div>
                <div className="flex-1 min-h-[195px] max-h-[250px]">
                  <ColorScopesPanel
                    frameData={scopeFrameData}
                    activeScope={activeScope}
                    onScopeChange={setActiveScope}
                  />
                </div>
              </div>

              <div className="min-h-0">
                <GradingControls
                  grade={activeGrade}
                  clipName={selectedClip?.name || 'Clip'}
                  disabled={!selectedClip}
                  customPresets={customPresets}
                  onChange={handleGradeLiveChange}
                  onCommit={handleGradeCommit}
                  onSaveCustomPreset={handleSaveCustomPreset}
                  onDeleteCustomPreset={handleDeleteCustomPreset}
                />
              </div>
            </div>

            <div className="shrink-0 w-full border-t border-[#26262B]">
              <Timeline
                clips={clips}
                mediaMap={mediaMap}
                selectedClipId={selectedClipId}
                activeClipTime={currentTime}
                copiedGrade={copiedGrade}
                onSelectClip={handleSelectClip}
                onSeekTimeline={handleSeekTimeline}
                onMoveClip={handleMoveClip}
                onUpdateTrim={handleUpdateTrim}
                onRemoveClip={handleRemoveClip}
                onDuplicateClip={handleDuplicateClip}
                onCopyGrade={handleCopyGrade}
                onPasteGrade={handlePasteGrade}
              />
            </div>
          </>
        )}

        {workspaceTab === 'media' && (
          <div className="flex-1 min-h-0 w-full flex flex-col gap-0 divide-y divide-[#26262B]">
            <div className="flex-1 min-h-0 w-full">
              <MediaLibrary
                media={media}
                loading={mediaLoading}
                uploading={uploading}
                uploadError={uploadError}
                activeMediaId={selectedMedia?.id ?? null}
                expanded
                onUploadFiles={handleUploadFiles}
                onAddToTimeline={(asset) => {
                  handleAddToTimeline(asset);
                  setWorkspaceTab('studio');
                }}
                onDeleteMedia={handleDeleteMedia}
                onUpdateBin={handleUpdateBin}
                onGenerateProxy={handleGenerateProxy}
                fileInputRef={fileInputRef}
              />
            </div>
            <div className="shrink-0 w-full">
              <Timeline
                clips={clips}
                mediaMap={mediaMap}
                selectedClipId={selectedClipId}
                activeClipTime={currentTime}
                copiedGrade={copiedGrade}
                onSelectClip={handleSelectClip}
                onSeekTimeline={handleSeekTimeline}
                onMoveClip={handleMoveClip}
                onUpdateTrim={handleUpdateTrim}
                onRemoveClip={handleRemoveClip}
                onDuplicateClip={handleDuplicateClip}
                onCopyGrade={handleCopyGrade}
                onPasteGrade={handlePasteGrade}
              />
            </div>
          </div>
        )}

        {workspaceTab === 'scopes' && (
          <div className="flex-1 min-h-0 w-full grid grid-cols-1 lg:grid-cols-2 gap-0 divide-y lg:divide-y-0 lg:divide-x divide-[#26262B]">
            <div className="min-h-0">
              <VideoPreview
                clip={selectedClip}
                media={selectedMedia}
                grade={activeGrade}
                gradeEnabled={selectedClip?.gradeEnabled ?? true}
                isPlaying={isPlaying}
                currentTime={currentTime}
                compareMode={compareMode}
                previewResolution={previewResolution}
                loop={loop}
                muted={muted}
                onTogglePlay={() => setIsPlaying((p) => !p)}
                onTimeUpdate={setCurrentTime}
                onClipEnded={handleClipEnded}
                onStepFrame={handleStepFrame}
                onJumpEdge={handleJumpEdge}
                onCompareModeChange={setCompareMode}
                onResolutionChange={setPreviewResolution}
                onToggleLoop={() => setLoop((l) => !l)}
                onToggleMute={() => setMuted((m) => !m)}
                onToggleBypass={handleToggleBypass}
                onScopeFrame={setScopeFrameData}
                onGenerateProxy={handleGenerateProxy}
                onImportClick={() => fileInputRef.current?.click()}
              />
            </div>
            <div className="min-h-0">
              <ColorScopesPanel
                frameData={scopeFrameData}
                activeScope="quad"
                onScopeChange={setActiveScope}
                expanded
              />
            </div>
          </div>
        )}

        {workspaceTab === 'export' && (
          <div className="flex-1 min-h-0 w-full">
            <ExportPanel
              projectName={projectName}
              clips={clips}
              selectedClip={selectedClip}
              mediaMap={mediaMap}
              ffmpegInfo={ffmpegInfo}
            />
          </div>
        )}
      </main>
      )}

      <ProjectModal
        open={projectModalOpen}
        currentProject={buildCurrentProject()}
        onClose={() => setProjectModalOpen(false)}
        onRename={setProjectName}
        onSaveToDisk={handleSaveProjectNow}
        onLoadProject={handleLoadProject}
        onNewProject={handleNewProject}
        onExportJson={handleExportProjectJson}
        onImportJson={handleLoadProject}
      />
    </div>
  );
}
