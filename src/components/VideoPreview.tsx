import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ChevronLeft,
  ChevronRight,
  Volume2,
  VolumeX,
  Repeat,
  Columns2,
  EyeOff,
  Eye,
  Film,
  AlertTriangle,
  Loader2,
} from 'lucide-react';
import type {
  ColorGrade,
  CompareMode,
  MediaAsset,
  PreviewResolution,
  TimelineClip,
} from '../types/studio.ts';
import { WebGLGrader } from '../engine/webglGrader.ts';
import { formatTimecode } from '../utils/format.ts';

interface VideoPreviewProps {
  clip: TimelineClip | null;
  media: MediaAsset | null;
  grade: ColorGrade;
  gradeEnabled: boolean;
  isPlaying: boolean;
  currentTime: number; // local time inside clip source media
  compareMode: CompareMode;
  previewResolution: PreviewResolution;
  loop: boolean;
  muted: boolean;
  onTogglePlay: () => void;
  onTimeUpdate: (sourceTime: number) => void;
  onClipEnded: () => void;
  onStepFrame: (delta: number) => void;
  onJumpEdge: (edge: 'start' | 'end') => void;
  onCompareModeChange: (mode: CompareMode) => void;
  onResolutionChange: (res: PreviewResolution) => void;
  onToggleLoop: () => void;
  onToggleMute: () => void;
  onToggleBypass: () => void;
  onScopeFrame: (img: ImageData) => void;
  onGenerateProxy: (mediaId: string) => Promise<void>;
  onImportClick: () => void;
}

const RES_SCALE: Record<PreviewResolution, number> = {
  full: 1.0,
  half: 0.5,
  quarter: 0.25,
};

export const VideoPreview: React.FC<VideoPreviewProps> = ({
  clip,
  media,
  grade,
  gradeEnabled,
  isPlaying,
  currentTime,
  compareMode,
  previewResolution,
  loop,
  muted,
  onTogglePlay,
  onTimeUpdate,
  onClipEnded,
  onStepFrame,
  onJumpEdge,
  onCompareModeChange,
  onResolutionChange,
  onToggleLoop,
  onToggleMute,
  onToggleBypass,
  onScopeFrame,
  onGenerateProxy,
  onImportClick,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const graderRef = useRef<WebGLGrader | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number>(0);
  const lastScopeMsRef = useRef<number>(0);

  const [splitPos, setSplitPos] = useState(0.5);
  const [draggingSplit, setDraggingSplit] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [creatingProxy, setCreatingProxy] = useState(false);

  // Store latest mutable render props in ref for smooth 60fps loop without restarting RAF
  const renderParamsRef = useRef({
    grade,
    gradeEnabled,
    compareMode,
    splitPos,
    previewResolution,
    clip,
    isPlaying,
    loop,
  });

  renderParamsRef.current = {
    grade,
    gradeEnabled,
    compareMode,
    splitPos,
    previewResolution,
    clip,
    isPlaying,
    loop,
  };

  // Initialize WebGL Grader once
  useEffect(() => {
    if (!canvasRef.current) return;
    const grader = new WebGLGrader(canvasRef.current);
    graderRef.current = grader;
    grader.updateGrade(grade);
    return () => {
      grader.dispose();
      graderRef.current = null;
    };
  }, []);

  // Re-bake 3D LUT texture whenever grade changes & re-render immediately when paused
  useEffect(() => {
    const grader = graderRef.current;
    const video = videoRef.current;
    if (!grader) return;
    grader.updateGrade(grade);
    if (video && video.readyState >= 2) {
      const img = grader.renderFrame(video, grade, {
        compareMode,
        splitPosition: splitPos,
        bypass: !gradeEnabled,
        resolutionScale: RES_SCALE[previewResolution],
        timeSec: video.currentTime,
      });
      if (img) onScopeFrame(img);
    }
  }, [grade, gradeEnabled, compareMode, splitPos, previewResolution, onScopeFrame]);

  // Sync video source when active media changes
  const activeStreamUrl = media
    ? media.browserPlayable
      ? media.streamUrl
      : media.hasProxy && media.proxyStreamUrl
        ? media.proxyStreamUrl
        : null
    : null;

  useEffect(() => {
    setVideoError(null);
    const video = videoRef.current;
    if (!video || !activeStreamUrl) return;
    if (video.getAttribute('data-src') !== activeStreamUrl) {
      video.setAttribute('data-src', activeStreamUrl);
      video.src = activeStreamUrl;
      video.load();
    }
  }, [activeStreamUrl]);

  // Sync mute state
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = muted;
    }
  }, [muted]);

  // Sync playback state
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !activeStreamUrl) return;
    if (isPlaying) {
      if (clip && (video.currentTime < clip.trimStart || video.currentTime >= clip.trimEnd - 0.04)) {
        video.currentTime = clip.trimStart;
      }
      video.play().catch(() => {
        // Autoplay restriction or decode error handled cleanly
      });
    } else {
      video.pause();
    }
  }, [isPlaying, activeStreamUrl, clip?.id]);

  // Sync external seek (scrubbing / frame step / timeline click)
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !activeStreamUrl) return;
    if (Math.abs(video.currentTime - currentTime) > 0.035) {
      video.currentTime = currentTime;
    }
  }, [currentTime, activeStreamUrl]);

  // Continuous render loop while playing (and on seeked/loadeddata events when paused)
  useEffect(() => {
    const renderCurrent = (forceScope = false) => {
      const video = videoRef.current;
      const grader = graderRef.current;
      const p = renderParamsRef.current;
      if (!video || !grader || video.readyState < 2) return;

      const img = grader.renderFrame(video, p.grade, {
        compareMode: p.compareMode,
        splitPosition: p.splitPos,
        bypass: !p.gradeEnabled,
        resolutionScale: RES_SCALE[p.previewResolution],
        timeSec: video.currentTime,
      });

      const now = performance.now();
      if (img && (forceScope || now - lastScopeMsRef.current > 65)) {
        lastScopeMsRef.current = now;
        onScopeFrame(img);
      }
    };

    const tick = () => {
      const video = videoRef.current;
      const p = renderParamsRef.current;
      if (video && p.isPlaying && !video.paused && p.clip) {
        if (video.currentTime >= p.clip.trimEnd - 0.02) {
          if (p.loop) {
            video.currentTime = p.clip.trimStart;
          } else {
            onClipEnded();
          }
        } else {
          onTimeUpdate(video.currentTime);
        }
        renderCurrent(false);
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    const video = videoRef.current;
    const handleFrameReady = () => renderCurrent(true);
    video?.addEventListener('loadeddata', handleFrameReady);
    video?.addEventListener('seeked', handleFrameReady);

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafRef.current);
      video?.removeEventListener('loadeddata', handleFrameReady);
      video?.removeEventListener('seeked', handleFrameReady);
    };
  }, [onTimeUpdate, onClipEnded, onScopeFrame]);

  // Draggable split screen divider handler
  useEffect(() => {
    if (!draggingSplit) return;
    const handleMove = (e: PointerEvent) => {
      if (!stageRef.current) return;
      const rect = stageRef.current.getBoundingClientRect();
      const ratio = Math.min(0.95, Math.max(0.05, (e.clientX - rect.left) / rect.width));
      setSplitPos(ratio);
    };
    const handleUp = () => setDraggingSplit(false);
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [draggingSplit]);

  const fps = media?.fps || 24;
  const clipStart = clip?.trimStart ?? 0;
  const clipEnd = clip?.trimEnd ?? media?.duration ?? 0;
  const clipDuration = Math.max(0.01, clipEnd - clipStart);
  const clipLocalTime = Math.max(0, Math.min(clipDuration, currentTime - clipStart));

  const handleCreateProxy = async () => {
    if (!media) return;
    setCreatingProxy(true);
    try {
      await onGenerateProxy(media.id);
    } finally {
      setCreatingProxy(false);
    }
  };

  return (
    <section className="flex flex-col h-full w-full bg-[#151518] overflow-hidden">
      {/* Viewer Top Utility Bar */}
      <div className="flex items-center justify-between gap-4 px-4 py-2 border-b border-[#26262B] bg-[#19191D]">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-xs font-medium text-[#EDEDEA] truncate">
            {clip ? clip.name : 'No Clip Selected'}
          </span>
          {media && (
            <span className="hidden xl:inline text-xs text-[#8E8E89] font-mono tabular-nums whitespace-nowrap">
              {media.width}×{media.height} · {media.fps.toFixed(2).replace(/\.00$/, '')} fps · {media.videoCodec.toUpperCase()}
              {!media.browserPlayable && media.hasProxy ? ' · Proxy' : ''}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Before / After Compare Segmented Control */}
          <div
            className="flex items-center bg-[#121215] border border-[#2A2A2F] rounded-md p-0.5"
            role="group"
            aria-label="Before and after comparison"
          >
            {(
              [
                { id: 'off', label: 'Graded' },
                { id: 'split', label: 'Split' },
                { id: 'side-by-side', label: '2-Up' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onCompareModeChange(item.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  compareMode === item.id
                    ? 'bg-[#2B2B32] text-[#EDEDEA]'
                    : 'text-[#8E8E89] hover:text-[#D4D4CE]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Bypass Grade Toggle */}
          <button
            type="button"
            onClick={onToggleBypass}
            title="Bypass color grade (B)"
            className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              !gradeEnabled
                ? 'bg-[#D98A2B]/15 border-[#D98A2B]/50 text-[#E8A54B]'
                : 'bg-[#121215] border-[#2A2A2F] text-[#A4A49F] hover:text-[#EDEDEA]'
            }`}
          >
            {gradeEnabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{gradeEnabled ? 'Grade On' : 'Bypassed'}</span>
          </button>

          {/* Preview Resolution Selector */}
          <select
            aria-label="Preview resolution"
            value={previewResolution}
            onChange={(e) => onResolutionChange(e.target.value as PreviewResolution)}
            className="bg-[#121215] border border-[#2A2A2F] text-xs text-[#C8C8C2] rounded-md px-2 py-1 focus:outline-none focus:border-[#D98A2B] whitespace-nowrap shrink-0"
          >
            <option value="full">Full Res</option>
            <option value="half">Half Res</option>
            <option value="quarter">Quarter Res</option>
          </select>
        </div>
      </div>

      {/* Main Cinema Viewport */}
      <div className="relative flex-1 min-h-[240px] bg-[#0A0A0C] flex items-center justify-center overflow-hidden p-0">
        {/* Hidden native video decoder feeding WebGL */}
        <video
          ref={videoRef}
          playsInline
          preload="auto"
          crossOrigin="anonymous"
          muted={muted}
          onError={() =>
            setVideoError(
              'This video codec cannot be decoded natively by your browser. Generate an H.264 proxy for live preview — FFmpeg export will still use the original file.'
            )
          }
          className="hidden"
        />

        {!media ? (
          <div className="flex flex-col items-center justify-center text-center max-w-sm px-6 py-8">
            <Film className="w-9 h-9 text-[#52525B] mb-3" />
            <p className="text-sm font-medium text-[#D8D8D2] mb-1">No footage in viewer</p>
            <p className="text-xs text-[#8E8E89] mb-4">
              Select a clip on the timeline or import a local MP4, MOV, WebM, or MKV video file to begin grading.
            </p>
            <button
              type="button"
              onClick={onImportClick}
              className="px-4 py-2 text-xs font-semibold rounded-md bg-[#D98A2B] text-[#111113] hover:bg-[#E59A3E] transition-colors whitespace-nowrap"
            >
              Import Video Footage
            </button>
          </div>
        ) : !activeStreamUrl || videoError ? (
          <div className="flex flex-col items-center justify-center text-center max-w-md px-6 py-6 bg-[#17171B] border border-[#2C2C32] rounded-lg">
            <AlertTriangle className="w-7 h-7 text-[#D98A2B] mb-2.5" />
            <p className="text-sm font-medium text-[#EDEDEA] mb-1">
              Browser Preview Codec Limitation
            </p>
            <p className="text-xs text-[#A4A49F] leading-relaxed mb-4">
              {videoError ||
                `Your clip uses ${media.videoCodec.toUpperCase()} (${media.pixelFormat}), which browsers cannot play natively. Generate an H.264 preview proxy via FFmpeg to grade live; final rendering still processes the full-quality source file.`}
            </p>
            <button
              type="button"
              disabled={creatingProxy}
              onClick={handleCreateProxy}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-[#D98A2B] text-[#111113] hover:bg-[#E59A3E] disabled:opacity-60 transition-colors"
            >
              {creatingProxy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{creatingProxy ? 'Transcoding H.264 Proxy...' : 'Generate Browser Proxy'}</span>
            </button>
          </div>
        ) : (
          <div
            ref={stageRef}
            className="relative max-w-full max-h-full aspect-video flex items-center justify-center select-none shadow-[0_12px_36px_rgba(0,0,0,0.65)]"
            style={{ width: '100%', height: '100%' }}
          >
            <canvas
              ref={canvasRef}
              onClick={onTogglePlay}
              className="max-w-full max-h-full w-auto h-auto object-contain cursor-pointer rounded-[2px]"
            />

            {/* Split-Screen Wipe Handle */}
            {compareMode === 'split' && (
              <>
                <div
                  className="absolute top-0 bottom-0 w-px bg-[#D98A2B] pointer-events-none"
                  style={{ left: `${splitPos * 100}%` }}
                />
                <button
                  type="button"
                  aria-label="Drag before and after split line"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setDraggingSplit(true);
                  }}
                  style={{ left: `${splitPos * 100}%` }}
                  className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-[#18181C]/90 border border-[#D98A2B] text-[#EDEDEA] flex items-center justify-center cursor-ew-resize shadow-md hover:bg-[#24242A]"
                >
                  <Columns2 className="w-3.5 h-3.5" />
                </button>
                <div className="absolute bottom-3 left-3 px-2 py-0.5 rounded bg-black/70 text-[11px] font-medium text-[#D4D4CE] pointer-events-none">
                  Original
                </div>
                <div className="absolute bottom-3 right-3 px-2 py-0.5 rounded bg-black/70 text-[11px] font-medium text-[#E8A54B] pointer-events-none">
                  Graded
                </div>
              </>
            )}

            {compareMode === 'side-by-side' && (
              <>
                <div className="absolute top-0 bottom-0 left-1/2 w-px bg-[#2E2E35] pointer-events-none" />
                <div className="absolute bottom-3 left-3 px-2 py-0.5 rounded bg-black/70 text-[11px] font-medium text-[#D4D4CE] pointer-events-none">
                  Original
                </div>
                <div className="absolute bottom-3 right-3 px-2 py-0.5 rounded bg-black/70 text-[11px] font-medium text-[#E8A54B] pointer-events-none">
                  Graded
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Transport & Scrubber Bar */}
      <div className="px-4 py-2.5 border-t border-[#26262B] bg-[#19191D] space-y-2">
        {/* Local Clip Scrubber */}
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs tabular-nums text-[#E8A54B] whitespace-nowrap">
            {formatTimecode(clipLocalTime, fps)}
          </span>
          <input
            type="range"
            aria-label="Clip playback scrubber"
            min={clipStart}
            max={Math.max(clipStart + 0.05, clipEnd)}
            step={1 / fps}
            value={Math.min(clipEnd, Math.max(clipStart, currentTime))}
            disabled={!media}
            onChange={(e) => onTimeUpdate(parseFloat(e.target.value))}
            className="studio-slider flex-1"
          />
          <span className="font-mono text-xs tabular-nums text-[#8E8E89] whitespace-nowrap">
            {formatTimecode(clipDuration, fps)}
          </span>
        </div>

        {/* Transport Controls Row */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 text-xs text-[#8E8E89]">
            <button
              type="button"
              onClick={onToggleMute}
              title={muted ? 'Unmute audio' : 'Mute audio'}
              className="p-1.5 rounded hover:bg-[#26262D] text-[#A4A49F] hover:text-[#EDEDEA] transition-colors"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onToggleLoop}
              title="Loop clip playback"
              className={`p-1.5 rounded transition-colors ${
                loop
                  ? 'bg-[#D98A2B]/15 text-[#E8A54B]'
                  : 'text-[#A4A49F] hover:bg-[#26262D] hover:text-[#EDEDEA]'
              }`}
            >
              <Repeat className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!media}
              onClick={() => onJumpEdge('start')}
              title="Jump to clip In point (Home)"
              className="p-1.5 rounded text-[#A4A49F] hover:text-[#EDEDEA] hover:bg-[#26262D] disabled:opacity-40 transition-colors"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={!media}
              onClick={() => onStepFrame(-1)}
              title="Step back 1 frame (Left Arrow)"
              className="p-1.5 rounded text-[#A4A49F] hover:text-[#EDEDEA] hover:bg-[#26262D] disabled:opacity-40 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={!media}
              onClick={onTogglePlay}
              title="Play / Pause (Space)"
              className="px-3.5 py-1.5 rounded-md bg-[#EDEDEA] text-[#111113] hover:bg-white disabled:opacity-40 transition-colors flex items-center gap-1.5 text-xs font-semibold"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>
            <button
              type="button"
              disabled={!media}
              onClick={() => onStepFrame(1)}
              title="Step forward 1 frame (Right Arrow)"
              className="p-1.5 rounded text-[#A4A49F] hover:text-[#EDEDEA] hover:bg-[#26262D] disabled:opacity-40 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={!media}
              onClick={() => onJumpEdge('end')}
              title="Jump to clip Out point (End)"
              className="p-1.5 rounded text-[#A4A49F] hover:text-[#EDEDEA] hover:bg-[#26262D] disabled:opacity-40 transition-colors"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-[11px] text-[#787873] font-mono tabular-nums">
            <span>Frame {Math.floor(clipLocalTime * fps)}</span>
            <span aria-hidden="true">·</span>
            <span>{previewResolution === 'full' ? '100%' : previewResolution === 'half' ? '50%' : '25%'}</span>
          </div>
        </div>
      </div>
    </section>
  );
};
