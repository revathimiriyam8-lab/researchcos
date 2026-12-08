import React, { useMemo, useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  ClipboardPaste,
  Trash2,
  Scissors,
  Layers,
} from 'lucide-react';
import type { ColorGrade, MediaAsset, TimelineClip } from '../types/studio.ts';
import { isGradeModified } from '../engine/colorScience.ts';
import { formatShortDuration, formatTimecode } from '../utils/format.ts';

interface TimelineProps {
  clips: TimelineClip[];
  mediaMap: Map<string, MediaAsset>;
  selectedClipId: string | null;
  activeClipTime: number;
  copiedGrade: ColorGrade | null;
  onSelectClip: (clipId: string, jumpToStart?: boolean) => void;
  onSeekTimeline: (clipId: string, sourceTime: number) => void;
  onMoveClip: (clipId: string, direction: -1 | 1) => void;
  onUpdateTrim: (clipId: string, trimStart: number, trimEnd: number) => void;
  onRemoveClip: (clipId: string) => void;
  onDuplicateClip: (clipId: string) => void;
  onCopyGrade: (clipId: string) => void;
  onPasteGrade: (clipId: string) => void;
}

export const Timeline: React.FC<TimelineProps> = ({
  clips,
  mediaMap,
  selectedClipId,
  activeClipTime,
  copiedGrade,
  onSelectClip,
  onSeekTimeline,
  onMoveClip,
  onUpdateTrim,
  onRemoveClip,
  onDuplicateClip,
  onCopyGrade,
  onPasteGrade,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);

  const clipLayouts = useMemo(() => {
    let cursor = 0;
    return clips.map((clip) => {
      const duration = Math.max(0.1, clip.trimEnd - clip.trimStart);
      const start = cursor;
      cursor += duration;
      return { clip, start, end: cursor, duration };
    });
  }, [clips]);

  const totalDuration = useMemo(
    () => clipLayouts.reduce((acc, item) => acc + item.duration, 0),
    [clipLayouts]
  );

  const selectedLayout =
    clipLayouts.find((l) => l.clip.id === selectedClipId) || null;
  const selectedMedia = selectedLayout
    ? mediaMap.get(selectedLayout.clip.mediaId) || null
    : null;

  const globalPlayheadSec = useMemo(() => {
    if (!selectedLayout) return 0;
    const localOffset = Math.max(
      0,
      Math.min(selectedLayout.duration, activeClipTime - selectedLayout.clip.trimStart)
    );
    return selectedLayout.start + localOffset;
  }, [selectedLayout, activeClipTime]);

  const handleRulerScrub = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!trackRef.current || totalDuration <= 0) return;
    const rect = trackRef.current.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const targetGlobal = ratio * totalDuration;

    const hit =
      clipLayouts.find((l) => targetGlobal >= l.start && targetGlobal <= l.end) ||
      clipLayouts[clipLayouts.length - 1];
    if (hit) {
      const localSec = hit.clip.trimStart + (targetGlobal - hit.start);
      onSeekTimeline(
        hit.clip.id,
        Math.min(hit.clip.trimEnd, Math.max(hit.clip.trimStart, localSec))
      );
    }
  };

  return (
    <section className="w-full bg-[#151518] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2 border-b border-[#26262B] bg-[#19191D]">
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-[#EDEDEA]">Sequence Timeline</span>
          <span className="text-xs font-mono tabular-nums text-[#8E8E89]">
            {clips.length} {clips.length === 1 ? 'clip' : 'clips'} · Total{' '}
            {formatTimecode(totalDuration, 24)}
          </span>
        </div>

        {selectedLayout && selectedMedia && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="flex items-center gap-1.5 mr-2 text-[11px] font-mono tabular-nums text-[#9A9A94]">
              <Scissors className="w-3 h-3 text-[#8E8E89]" />
              <label className="flex items-center gap-1">
                <span>In</span>
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  max={Math.max(0, Number((selectedLayout.clip.trimEnd - 0.2).toFixed(2)))}
                  value={Number(selectedLayout.clip.trimStart.toFixed(2))}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    if (Number.isFinite(val)) {
                      onUpdateTrim(
                        selectedLayout.clip.id,
                        Math.max(0, Math.min(selectedLayout.clip.trimEnd - 0.2, val)),
                        selectedLayout.clip.trimEnd
                      );
                    }
                  }}
                  className="w-14 bg-[#111114] border border-[#2E2E35] rounded px-1.5 py-0.5 text-[#EDEDEA] focus:outline-none focus:border-[#D98A2B]"
                />
              </label>
              <label className="flex items-center gap-1">
                <span>Out</span>
                <input
                  type="number"
                  step={0.1}
                  min={Number((selectedLayout.clip.trimStart + 0.2).toFixed(2))}
                  max={Number(selectedMedia.duration.toFixed(2))}
                  value={Number(selectedLayout.clip.trimEnd.toFixed(2))}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    if (Number.isFinite(val)) {
                      onUpdateTrim(
                        selectedLayout.clip.id,
                        selectedLayout.clip.trimStart,
                        Math.min(
                          selectedMedia.duration,
                          Math.max(selectedLayout.clip.trimStart + 0.2, val)
                        )
                      );
                    }
                  }}
                  className="w-14 bg-[#111114] border border-[#2E2E35] rounded px-1.5 py-0.5 text-[#EDEDEA] focus:outline-none focus:border-[#D98A2B]"
                />
              </label>
            </div>

            <button
              type="button"
              onClick={() => onMoveClip(selectedLayout.clip.id, -1)}
              disabled={clips[0]?.id === selectedLayout.clip.id}
              title="Move clip earlier"
              className="p-1.5 rounded bg-[#1E1E24] border border-[#2E2E35] text-[#C8C8C2] hover:text-[#EDEDEA] disabled:opacity-35"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onMoveClip(selectedLayout.clip.id, 1)}
              disabled={clips[clips.length - 1]?.id === selectedLayout.clip.id}
              title="Move clip later"
              className="p-1.5 rounded bg-[#1E1E24] border border-[#2E2E35] text-[#C8C8C2] hover:text-[#EDEDEA] disabled:opacity-35"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onCopyGrade(selectedLayout.clip.id)}
              title="Copy color grade from selected clip"
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded bg-[#1E1E24] border border-[#2E2E35] text-[#C8C8C2] hover:text-[#EDEDEA] whitespace-nowrap"
            >
              <Copy className="w-3 h-3" />
              <span>Copy Grade</span>
            </button>
            <button
              type="button"
              disabled={!copiedGrade}
              onClick={() => onPasteGrade(selectedLayout.clip.id)}
              title="Paste copied grade onto selected clip"
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded bg-[#1E1E24] border border-[#2E2E35] text-[#C8C8C2] hover:text-[#EDEDEA] disabled:opacity-35 whitespace-nowrap"
            >
              <ClipboardPaste className="w-3 h-3" />
              <span>Paste</span>
            </button>
            <button
              type="button"
              onClick={() => onDuplicateClip(selectedLayout.clip.id)}
              title="Duplicate clip"
              className="p-1.5 rounded bg-[#1E1E24] border border-[#2E2E35] text-[#C8C8C2] hover:text-[#EDEDEA]"
            >
              <Layers className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onRemoveClip(selectedLayout.clip.id)}
              title="Remove clip from timeline"
              className="p-1.5 rounded bg-[#1E1E24] border border-[#2E2E35] text-[#A4A49F] hover:text-[#E06C6C]"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      <div className="p-3 bg-[#111114]">
        {clips.length === 0 ? (
          <div className="h-20 flex items-center justify-center text-xs text-[#787873] border border-dashed border-[#2C2C33] rounded-md">
            Timeline is empty — click "+ Timeline" on any asset in the Media Pool to start grading.
          </div>
        ) : (
          <div className="space-y-1.5">
            <div
              onPointerDown={handleRulerScrub}
              className="relative h-5 border-b border-[#26262C] cursor-pointer select-none flex items-center justify-between text-[10px] font-mono tabular-nums text-[#72726E] px-1"
            >
              {[0, 0.25, 0.5, 0.75, 1].map((frac) => (
                <span key={frac}>{formatShortDuration(totalDuration * frac)}</span>
              ))}
              {totalDuration > 0 && (
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-[#D98A2B] pointer-events-none"
                  style={{ left: `${(globalPlayheadSec / totalDuration) * 100}%` }}
                >
                  <div className="w-2.5 h-2.5 -ml-[4px] -mt-0.5 bg-[#D98A2B] rotate-45" />
                </div>
              )}
            </div>

            <div
              ref={trackRef}
              className="relative flex items-stretch gap-1 h-16 w-full select-none"
            >
              {clipLayouts.map(({ clip, duration }, index) => {
                const media = mediaMap.get(clip.mediaId);
                const widthPct = totalDuration > 0 ? (duration / totalDuration) * 100 : 100;
                const selected = clip.id === selectedClipId;
                const graded = clip.gradeEnabled && isGradeModified(clip.grade);

                return (
                  <button
                    key={clip.id}
                    type="button"
                    onClick={() => onSelectClip(clip.id, false)}
                    style={{ width: `${widthPct}%`, minWidth: '88px' }}
                    className={`relative rounded-md overflow-hidden border text-left transition-colors flex flex-col justify-between p-2 ${
                      selected
                        ? 'border-[#D98A2B] bg-[#25211B]'
                        : 'border-[#2D2D35] bg-[#1B1B20] hover:border-[#41414D]'
                    }`}
                  >
                    {media && (
                      <img
                        src={media.thumbnailUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
                      />
                    )}
                    <div className="relative z-10 flex items-center justify-between gap-1.5 w-full">
                      <span className="text-[11px] font-semibold text-[#EDEDEA] truncate">
                        {index + 1}. {clip.name}
                      </span>
                      {graded && (
                        <span
                          title="Custom color grade active"
                          className="text-[10px] font-mono text-[#E8A54B] shrink-0"
                        >
                          FX
                        </span>
                      )}
                    </div>
                    <div className="relative z-10 flex items-center justify-between text-[10px] font-mono tabular-nums text-[#A4A49F]">
                      <span>{formatShortDuration(duration)}</span>
                      {media && (
                        <span className="hidden sm:inline truncate">
                          {clip.trimStart.toFixed(1)}s–{clip.trimEnd.toFixed(1)}s
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}

              {totalDuration > 0 && (
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-[#D98A2B] pointer-events-none z-20"
                  style={{ left: `${(globalPlayheadSec / totalDuration) * 100}%` }}
                />
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
