import React, { useMemo, useRef, useState } from 'react';
import {
  Upload,
  Plus,
  Trash2,
  Search,
  Info,
  Film,
  Loader2,
  AlertTriangle,
  X,
} from 'lucide-react';
import type { MediaAsset } from '../types/studio.ts';
import {
  formatBitrate,
  formatFileSize,
  formatShortDuration,
} from '../utils/format.ts';

interface MediaLibraryProps {
  media: MediaAsset[];
  loading: boolean;
  uploading: boolean;
  uploadError: string | null;
  activeMediaId: string | null;
  expanded?: boolean;
  onUploadFiles: (files: FileList) => Promise<void>;
  onAddToTimeline: (asset: MediaAsset) => void;
  onDeleteMedia: (mediaId: string) => Promise<void>;
  onUpdateBin: (mediaId: string, bin: MediaAsset['bin']) => Promise<void>;
  onGenerateProxy: (mediaId: string) => Promise<void>;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
}

export const MediaLibrary: React.FC<MediaLibraryProps> = ({
  media,
  loading,
  uploading,
  uploadError,
  activeMediaId,
  expanded = false,
  onUploadFiles,
  onAddToTimeline,
  onDeleteMedia,
  onUpdateBin,
  onGenerateProxy,
  fileInputRef,
}) => {
  const [search, setSearch] = useState('');
  const [binFilter, setBinFilter] = useState<'All' | MediaAsset['bin']>('All');
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [proxyBusyId, setProxyBusyId] = useState<string | null>(null);
  const localDropCounter = useRef(0);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return media.filter((m) => {
      if (binFilter !== 'All' && m.bin !== binFilter) return false;
      if (
        q &&
        !m.name.toLowerCase().includes(q) &&
        !m.videoCodec.toLowerCase().includes(q) &&
        !m.originalName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [media, search, binFilter]);

  const inspected = useMemo(
    () => media.find((m) => m.id === inspectedId) || null,
    [media, inspectedId]
  );

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    localDropCounter.current = 0;
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await onUploadFiles(e.dataTransfer.files);
    }
  };

  const handleProxy = async (id: string) => {
    setProxyBusyId(id);
    try {
      await onGenerateProxy(id);
    } finally {
      setProxyBusyId(null);
    }
  };

  return (
    <section
      onDragEnter={(e) => {
        e.preventDefault();
        localDropCounter.current++;
        setIsDragOver(true);
      }}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={() => {
        localDropCounter.current--;
        if (localDropCounter.current <= 0) setIsDragOver(false);
      }}
      onDrop={handleDrop}
      className={`relative flex flex-col h-full w-full bg-[#151518] overflow-hidden transition-colors ${
        isDragOver ? 'ring-1 ring-inset ring-[#D98A2B] bg-[#1D1B17]' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[#26262B] bg-[#19191D]">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-xs font-semibold text-[#EDEDEA] whitespace-nowrap">
            Media Pool
          </h2>
          <span className="text-[11px] font-mono tabular-nums text-[#7E7E79]">
            {media.length}
          </span>
        </div>

        <button
          type="button"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded bg-[#26262D] hover:bg-[#31313B] text-[#EDEDEA] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
        >
          {uploading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Upload className="w-3.5 h-3.5" />
          )}
          <span>{uploading ? 'Importing...' : 'Import'}</span>
        </button>
      </div>

      <div className="p-2.5 border-b border-[#232328] space-y-2 bg-[#16161A]">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#72726E] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter clips or codec..."
            className="w-full bg-[#111114] border border-[#2A2A30] rounded-md pl-8 pr-2.5 py-1.5 text-xs text-[#EDEDEA] placeholder:text-[#6E6E6A] focus:outline-none focus:border-[#D98A2B]"
          />
        </div>

        <div className="flex items-center gap-1">
          {(['All', 'Footage', 'B-Roll', 'Archive'] as const).map((bin) => (
            <button
              key={bin}
              type="button"
              onClick={() => setBinFilter(bin)}
              className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                binFilter === bin
                  ? 'bg-[#2B2B32] text-[#EDEDEA]'
                  : 'text-[#8E8E89] hover:text-[#D4D4CE]'
              }`}
            >
              {bin}
            </button>
          ))}
        </div>

        {uploadError && (
          <p className="text-[11px] text-[#E87A7A] bg-[#2B181A] border border-[#52272A] rounded px-2 py-1.5">
            {uploadError}
          </p>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-2.5">
        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-20 rounded-md bg-[#1C1C21] border border-[#26262C] animate-pulse"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-10 px-4">
            <Film className="w-7 h-7 text-[#4E4E56] mb-2" />
            <p className="text-xs font-medium text-[#C8C8C2]">No matching clips</p>
            <p className="text-[11px] text-[#787873] mt-1">
              Drop local MP4, MOV, WebM, or MKV files here to import.
            </p>
          </div>
        ) : (
          <div
            className={
              expanded
                ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3'
                : 'space-y-2'
            }
          >
            {filtered.map((asset) => {
              const isActive = asset.id === activeMediaId;
              return (
                <div
                  key={asset.id}
                  className={`group rounded-md border overflow-hidden transition-colors ${
                    isActive
                      ? 'bg-[#201E1B] border-[#D98A2B]/60'
                      : 'bg-[#1A1A1F] border-[#27272E] hover:border-[#3A3A44]'
                  }`}
                >
                  <div className="relative aspect-video bg-[#0B0B0D] overflow-hidden">
                    <img
                      src={asset.thumbnailUrl}
                      alt={asset.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent opacity-80" />
                    <span className="absolute bottom-1.5 right-2 font-mono text-[10px] tabular-nums text-[#EDEDEA]">
                      {formatShortDuration(asset.duration)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onAddToTimeline(asset)}
                      title="Add clip to timeline"
                      className="absolute top-1.5 right-1.5 inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded bg-[#141418]/90 text-[#EDEDEA] hover:bg-[#D98A2B] hover:text-[#111113] transition-colors"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Timeline</span>
                    </button>
                  </div>

                  <div className="p-2 space-y-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <p
                        className="text-xs font-medium text-[#EDEDEA] truncate"
                        title={asset.name}
                      >
                        {asset.name}
                      </p>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setInspectedId(inspectedId === asset.id ? null : asset.id)
                          }
                          title="Inspect file metadata"
                          className={`p-1 rounded transition-colors ${
                            inspectedId === asset.id
                              ? 'text-[#E8A54B] bg-[#2B2620]'
                              : 'text-[#8E8E89] hover:text-[#EDEDEA] hover:bg-[#272730]'
                          }`}
                        >
                          <Info className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteMedia(asset.id)}
                          title="Remove from media pool"
                          className="p-1 rounded text-[#8E8E89] hover:text-[#E06C6C] hover:bg-[#272730] transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="text-[11px] text-[#8E8E89] font-mono tabular-nums truncate">
                      {asset.width}×{asset.height} · {asset.fps.toFixed(0)} fps ·{' '}
                      {asset.videoCodec.toUpperCase()} · {formatFileSize(asset.fileSize)}
                    </div>

                    {!asset.browserPlayable && !asset.hasProxy && (
                      <div className="pt-1 flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[10px] text-[#E8A54B]">
                          <AlertTriangle className="w-3 h-3" />
                          Needs proxy for preview
                        </span>
                        <button
                          type="button"
                          disabled={proxyBusyId === asset.id}
                          onClick={() => handleProxy(asset.id)}
                          className="text-[10px] font-semibold text-[#EDEDEA] underline hover:text-[#E8A54B]"
                        >
                          {proxyBusyId === asset.id ? 'Creating...' : 'Build Proxy'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {inspected && (
        <div className="border-t border-[#2C2C34] bg-[#19191E] p-3 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-[#EDEDEA] truncate">
              File Info · {inspected.name}
            </h3>
            <button
              type="button"
              onClick={() => setInspectedId(null)}
              className="p-1 rounded text-[#8E8E89] hover:text-[#EDEDEA]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
            <span className="text-[#7E7E79]">Resolution</span>
            <span className="font-mono tabular-nums text-[#D4D4CE] text-right">
              {inspected.width}×{inspected.height}
            </span>
            <span className="text-[#7E7E79]">Frame Rate</span>
            <span className="font-mono tabular-nums text-[#D4D4CE] text-right">
              {inspected.fps} fps
            </span>
            <span className="text-[#7E7E79]">Video Codec</span>
            <span className="font-mono text-[#D4D4CE] text-right">
              {inspected.videoCodec} ({inspected.pixelFormat})
            </span>
            <span className="text-[#7E7E79]">Audio</span>
            <span className="font-mono text-[#D4D4CE] text-right">
              {inspected.audioCodec ? inspected.audioCodec.toUpperCase() : 'None'}
            </span>
            <span className="text-[#7E7E79]">Bitrate / Size</span>
            <span className="font-mono tabular-nums text-[#D4D4CE] text-right">
              {formatBitrate(inspected.bitrate)} · {formatFileSize(inspected.fileSize)}
            </span>
            <span className="text-[#7E7E79]">Bin</span>
            <div className="text-right">
              <select
                aria-label="Media bin"
                value={inspected.bin}
                onChange={(e) =>
                  onUpdateBin(inspected.id, e.target.value as MediaAsset['bin'])
                }
                className="bg-[#121215] border border-[#2E2E35] rounded px-1.5 py-0.5 text-[11px] text-[#EDEDEA]"
              >
                <option value="Footage">Footage</option>
                <option value="B-Roll">B-Roll</option>
                <option value="Archive">Archive</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {isDragOver && (
        <div className="absolute inset-0 bg-[#111113]/85 flex items-center justify-center pointer-events-none z-20">
          <div className="text-center px-6 py-4 rounded-lg border border-[#D98A2B] bg-[#1A1814]">
            <Upload className="w-6 h-6 text-[#E8A54B] mx-auto mb-1.5" />
            <p className="text-xs font-semibold text-[#EDEDEA]">Drop video files to import</p>
          </div>
        </div>
      )}
    </section>
  );
};
