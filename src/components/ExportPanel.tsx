import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Play,
  Square,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Film,
} from 'lucide-react';
import type {
  ExportConfig,
  ExportFormat,
  ExportFps,
  ExportJob,
  ExportQuality,
  ExportResolution,
  MediaAsset,
  TimelineClip,
} from '../types/studio.ts';
import { formatFileSize, formatShortDuration } from '../utils/format.ts';

interface ExportPanelProps {
  projectName: string;
  clips: TimelineClip[];
  selectedClip: TimelineClip | null;
  mediaMap: Map<string, MediaAsset>;
  ffmpegInfo: { available: boolean; version: string };
}

export const ExportPanel: React.FC<ExportPanelProps> = ({
  projectName,
  clips,
  selectedClip,
  mediaMap,
  ffmpegInfo,
}) => {
  const [config, setConfig] = useState<ExportConfig>({
    scope: 'timeline',
    format: 'mp4_h264',
    resolution: 'source',
    fps: 'source',
    quality: 'high',
    includeAudio: true,
    outputName: projectName.replace(/\s+/g, '_') || 'ColorGrade_Master',
  });

  const [jobs, setJobs] = useState<ExportJob[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    setConfig((prev) => ({
      ...prev,
      outputName:
        prev.outputName === 'ColorGrade_Master' || prev.outputName === 'Untitled_Project'
          ? projectName.replace(/\s+/g, '_') || 'ColorGrade_Master'
          : prev.outputName,
    }));
  }, [projectName]);

  useEffect(() => {
    let active = true;
    const loadJobs = async () => {
      try {
        const res = await fetch('/api/export');
        if (res.ok) {
          const data = (await res.json()) as { jobs: ExportJob[] };
          if (active) setJobs(data.jobs);
        }
      } catch {
        // Ignore transient network errors
      }
    };
    loadJobs();

    const interval = window.setInterval(() => {
      setJobs((prev) => {
        const hasRunning = prev.some(
          (j) => j.status === 'queued' || j.status === 'rendering'
        );
        if (hasRunning) {
          loadJobs();
        }
        return prev;
      });
    }, 650);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  const targetClips = useMemo(() => {
    if (config.scope === 'selected-clip') {
      return selectedClip ? [selectedClip] : [];
    }
    return clips;
  }, [config.scope, clips, selectedClip]);

  const totalDurationSec = useMemo(
    () =>
      targetClips.reduce(
        (sum, c) => sum + Math.max(0.1, c.trimEnd - c.trimStart),
        0
      ),
    [targetClips]
  );

  const firstMedia = targetClips[0] ? mediaMap.get(targetClips[0].mediaId) : null;

  const handleStartRender = async () => {
    if (targetClips.length === 0) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch('/api/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          config,
          clips: targetClips,
        }),
      });
      const data = (await res.json()) as { job?: ExportJob; error?: string };
      if (!res.ok || !data.job) {
        throw new Error(data.error || 'Failed to queue FFmpeg render.');
      }
      setJobs((prev) => [data.job!, ...prev]);
    } catch (err) {
      setSubmitError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelJob = async (jobId: string) => {
    try {
      const res = await fetch(`/api/export/${jobId}/cancel`, { method: 'POST' });
      if (res.ok) {
        const data = (await res.json()) as { job: ExportJob };
        setJobs((prev) => prev.map((j) => (j.id === jobId ? data.job : j)));
      }
    } catch {
      // Ignore cancel errors
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[440px_1fr] gap-0 divide-y lg:divide-y-0 lg:divide-x divide-[#26262B] h-full w-full min-h-0">
      <section className="bg-[#151518] flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-[#26262B] bg-[#19191D]">
          <h2 className="text-sm font-semibold text-[#EDEDEA]">
            Render & Export Settings
          </h2>
          <p className="text-xs text-[#8E8E89] mt-0.5">
            Bakes a 33³ 3D LUT per clip so FFmpeg output matches your live WebGL grade.
          </p>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {!ffmpegInfo.available && (
            <div className="flex items-start gap-2.5 p-3 rounded-md bg-[#2B181A] border border-[#52272A] text-xs text-[#E88A8A]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                FFmpeg is unavailable in this environment. Video rendering cannot execute.
              </span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#C8C8C2] mb-1.5">
              Output File Name
            </label>
            <input
              type="text"
              value={config.outputName}
              onChange={(e) => setConfig({ ...config, outputName: e.target.value })}
              maxLength={80}
              className="w-full bg-[#111114] border border-[#2E2E35] rounded-md px-3 py-2 text-xs text-[#EDEDEA] focus:outline-none focus:border-[#D98A2B]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#C8C8C2] mb-1.5">
              Render Range
            </label>
            <div className="grid grid-cols-2 gap-1.5 bg-[#111114] border border-[#2A2A30] rounded-md p-1">
              <button
                type="button"
                onClick={() => setConfig({ ...config, scope: 'timeline' })}
                className={`py-1.5 text-xs font-medium rounded transition-colors ${
                  config.scope === 'timeline'
                    ? 'bg-[#2B2B32] text-[#EDEDEA]'
                    : 'text-[#8E8E89] hover:text-[#D4D4CE]'
                }`}
              >
                Full Timeline ({clips.length})
              </button>
              <button
                type="button"
                disabled={!selectedClip}
                onClick={() => setConfig({ ...config, scope: 'selected-clip' })}
                className={`py-1.5 text-xs font-medium rounded transition-colors disabled:opacity-40 ${
                  config.scope === 'selected-clip'
                    ? 'bg-[#2B2B32] text-[#EDEDEA]'
                    : 'text-[#8E8E89] hover:text-[#D4D4CE]'
                }`}
              >
                Selected Clip
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#C8C8C2] mb-1.5">
              Format & Codec
            </label>
            <select
              value={config.format}
              onChange={(e) =>
                setConfig({ ...config, format: e.target.value as ExportFormat })
              }
              className="w-full bg-[#111114] border border-[#2E2E35] rounded-md px-3 py-2 text-xs text-[#EDEDEA] focus:outline-none focus:border-[#D98A2B]"
            >
              <option value="mp4_h264">MP4 · H.264 (Universal Delivery)</option>
              <option value="mp4_h265">MP4 · H.265 / HEVC (Compact Mastering)</option>
              <option value="webm_vp9">WebM · VP9 (Open Web Video)</option>
              <option value="mov_prores">MOV · Apple ProRes 422 (10-bit Intermediate)</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#C8C8C2] mb-1.5">
                Resolution
              </label>
              <select
                value={config.resolution}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    resolution: e.target.value as ExportResolution,
                  })
                }
                className="w-full bg-[#111114] border border-[#2E2E35] rounded-md px-2.5 py-2 text-xs text-[#EDEDEA] focus:outline-none focus:border-[#D98A2B]"
              >
                <option value="source">
                  Source ({firstMedia ? `${firstMedia.width}×${firstMedia.height}` : 'Auto'})
                </option>
                <option value="2160p">4K UHD (3840×2160)</option>
                <option value="1080p">1080p HD (1920×1080)</option>
                <option value="720p">720p HD (1280×720)</option>
                <option value="480p">480p SD (854×480)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#C8C8C2] mb-1.5">
                Frame Rate
              </label>
              <select
                value={String(config.fps)}
                onChange={(e) => {
                  const raw = e.target.value;
                  setConfig({
                    ...config,
                    fps: raw === 'source' ? 'source' : (Number(raw) as ExportFps),
                  });
                }}
                className="w-full bg-[#111114] border border-[#2E2E35] rounded-md px-2.5 py-2 text-xs text-[#EDEDEA] focus:outline-none focus:border-[#D98A2B]"
              >
                <option value="source">
                  Source ({firstMedia ? `${firstMedia.fps} fps` : 'Auto'})
                </option>
                <option value="23.976">23.976 fps (Cinema)</option>
                <option value="24">24 fps (Film)</option>
                <option value="25">25 fps (PAL)</option>
                <option value="30">30 fps (Broadcast)</option>
                <option value="60">60 fps (High Motion)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#C8C8C2] mb-1.5">
              Encoding Quality
            </label>
            <div className="grid grid-cols-4 gap-1 bg-[#111114] border border-[#2A2A30] rounded-md p-1">
              {(
                [
                  { id: 'master', label: 'Master' },
                  { id: 'high', label: 'High' },
                  { id: 'medium', label: 'Medium' },
                  { id: 'web', label: 'Web' },
                ] as Array<{ id: ExportQuality; label: string }>
              ).map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setConfig({ ...config, quality: q.id })}
                  className={`py-1.5 text-xs font-medium rounded transition-colors ${
                    config.quality === q.id
                      ? 'bg-[#2B2B32] text-[#EDEDEA]'
                      : 'text-[#8E8E89] hover:text-[#D4D4CE]'
                  }`}
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between py-2 border-t border-[#24242A] cursor-pointer">
            <span className="text-xs text-[#C8C8C2]">Include Source Audio Tracks</span>
            <input
              type="checkbox"
              checked={config.includeAudio}
              onChange={(e) => setConfig({ ...config, includeAudio: e.target.checked })}
              className="accent-[#D98A2B] w-4 h-4 rounded"
            />
          </label>

          <div className="pt-2 border-t border-[#24242A] text-xs font-mono tabular-nums text-[#8E8E89] flex items-center justify-between">
            <span>{targetClips.length} clip(s) queued</span>
            <span>Duration {formatShortDuration(totalDurationSec)}</span>
          </div>

          {submitError && (
            <div className="flex items-start gap-2 p-2.5 rounded-md bg-[#2B181A] border border-[#52272A] text-xs text-[#E88A8A]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-[#26262B] bg-[#19191D]">
          <button
            type="button"
            disabled={submitting || targetClips.length === 0 || !ffmpegInfo.available}
            onClick={handleStartRender}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-md bg-[#D98A2B] text-[#111113] hover:bg-[#E59A3E] disabled:opacity-45 transition-colors"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Play className="w-4 h-4" />
            )}
            <span>{submitting ? 'Preparing FFmpeg Pipeline...' : 'Start FFmpeg Render'}</span>
          </button>
        </div>
      </section>

      <section className="bg-[#151518] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#26262B] bg-[#19191D]">
          <div>
            <h2 className="text-sm font-semibold text-[#EDEDEA]">Render Queue</h2>
            <p className="text-xs text-[#8E8E89] mt-0.5">
              {ffmpegInfo.available ? ffmpegInfo.version : 'FFmpeg offline'}
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-[#8E8E89]">
            {jobs.length} {jobs.length === 1 ? 'job' : 'jobs'}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {jobs.length === 0 ? (
            <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center px-6">
              <Film className="w-8 h-8 text-[#4E4E56] mb-2.5" />
              <p className="text-sm font-medium text-[#D4D4CE]">No renders yet</p>
              <p className="text-xs text-[#8E8E89] mt-1 max-w-sm">
                Configure your delivery resolution, frame rate, codec, and quality on the left, then start rendering to encode graded video directly via FFmpeg.
              </p>
            </div>
          ) : (
            jobs.map((job) => {
              const isRunning = job.status === 'queued' || job.status === 'rendering';
              return (
                <div
                  key={job.id}
                  className="p-4 rounded-md bg-[#1A1A1F] border border-[#2B2B33] space-y-3"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#EDEDEA] truncate">
                        {job.outputName}
                      </p>
                      <p className="text-xs font-mono tabular-nums text-[#8E8E89] mt-0.5">
                        {job.stage} · {job.elapsedSec.toFixed(1)}s elapsed
                        {job.currentFrame > 0 ? ` · Frame ${job.currentFrame}` : ''}
                        {job.fps > 0 && isRunning ? ` · ${job.fps} fps` : ''}
                        {job.fileSize ? ` · ${formatFileSize(job.fileSize)}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isRunning && (
                        <button
                          type="button"
                          onClick={() => handleCancelJob(job.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-[#26262E] text-[#D4D4CE] hover:bg-[#322224] hover:text-[#E88A8A] transition-colors"
                        >
                          <Square className="w-3 h-3" />
                          <span>Cancel</span>
                        </button>
                      )}
                      {job.status === 'completed' && job.downloadUrl && (
                        <a
                          href={job.downloadUrl}
                          download={job.outputName}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#D98A2B] text-[#111113] hover:bg-[#E59A3E] transition-colors whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download</span>
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="h-1.5 w-full bg-[#111114] rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-200 ${
                          job.status === 'error'
                            ? 'bg-[#DC4C4C]'
                            : job.status === 'completed'
                              ? 'bg-[#4BB56E]'
                              : 'bg-[#D98A2B]'
                        }`}
                        style={{ width: `${job.progress}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                      <span className="inline-flex items-center gap-1.5 text-[#A4A49F]">
                        {job.status === 'completed' && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#4BB56E]" />
                        )}
                        {job.status === 'error' && (
                          <AlertCircle className="w-3.5 h-3.5 text-[#DC4C4C]" />
                        )}
                        {isRunning && (
                          <Loader2 className="w-3.5 h-3.5 text-[#D98A2B] animate-spin" />
                        )}
                        <span className="capitalize">{job.status}</span>
                      </span>
                      <span className="text-[#EDEDEA]">{job.progress}%</span>
                    </div>
                  </div>

                  {job.error && (
                    <div className="text-xs font-mono text-[#E88A8A] bg-[#251517] border border-[#4D2428] rounded p-2.5 break-words">
                      {job.error}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
