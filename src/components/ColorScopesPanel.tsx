import React, { useEffect, useRef, useState } from 'react';
import type { ScopeType } from '../types/studio.ts';
import {
  computeScopeStats,
  drawHistogram,
  drawRgbParade,
  drawVectorscope,
  drawWaveform,
  type ScopeStats,
} from '../engine/scopes.ts';

interface ColorScopesPanelProps {
  frameData: ImageData | null;
  activeScope: ScopeType;
  onScopeChange: (scope: ScopeType) => void;
  expanded?: boolean;
}

const SCOPE_TABS: Array<{ id: ScopeType; label: string }> = [
  { id: 'parade', label: 'Parade' },
  { id: 'waveform', label: 'Waveform' },
  { id: 'histogram', label: 'Histogram' },
  { id: 'vectorscope', label: 'Vectorscope' },
  { id: 'quad', label: 'Quad' },
];

export const ColorScopesPanel: React.FC<ColorScopesPanelProps> = ({
  frameData,
  activeScope,
  onScopeChange,
  expanded = false,
}) => {
  const singleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const quadHistRef = useRef<HTMLCanvasElement | null>(null);
  const quadParadeRef = useRef<HTMLCanvasElement | null>(null);
  const quadWaveRef = useRef<HTMLCanvasElement | null>(null);
  const quadVecRef = useRef<HTMLCanvasElement | null>(null);
  const [liveUpdate, setLiveUpdate] = useState(true);
  const [stats, setStats] = useState<ScopeStats>({
    avgLumaIre: 0,
    shadowClipPct: 0,
    highlightClipPct: 0,
    avgSatPct: 0,
  });

  useEffect(() => {
    if (!frameData || !liveUpdate) return;
    setStats(computeScopeStats(frameData));

    if (activeScope === 'quad') {
      if (quadHistRef.current) drawHistogram(quadHistRef.current, frameData);
      if (quadParadeRef.current) drawRgbParade(quadParadeRef.current, frameData);
      if (quadWaveRef.current) drawWaveform(quadWaveRef.current, frameData);
      if (quadVecRef.current) drawVectorscope(quadVecRef.current, frameData);
    } else if (singleCanvasRef.current) {
      if (activeScope === 'histogram') drawHistogram(singleCanvasRef.current, frameData);
      else if (activeScope === 'parade') drawRgbParade(singleCanvasRef.current, frameData);
      else if (activeScope === 'waveform') drawWaveform(singleCanvasRef.current, frameData);
      else if (activeScope === 'vectorscope') drawVectorscope(singleCanvasRef.current, frameData);
    }
  }, [frameData, activeScope, liveUpdate]);

  return (
    <section className="flex flex-col h-full w-full bg-[#151518] overflow-hidden">
      {/* Scope Header */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[#26262B] bg-[#19191D]">
        <div className="flex items-center gap-1 overflow-x-auto">
          {SCOPE_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onScopeChange(tab.id)}
              className={`px-2 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                activeScope === tab.id
                  ? 'bg-[#2B2B32] text-[#EDEDEA]'
                  : 'text-[#8E8E89] hover:text-[#D4D4CE]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setLiveUpdate((v) => !v)}
          className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
            liveUpdate
              ? 'bg-[#121215] border-[#2E2E35] text-[#C8C8C2]'
              : 'bg-[#D98A2B]/15 border-[#D98A2B]/40 text-[#E8A54B]'
          }`}
        >
          {liveUpdate ? 'Live' : 'Frozen'}
        </button>
      </div>

      {/* Scope Canvas Area */}
      <div className="flex-1 min-h-0 p-2.5 bg-[#0E0E11] flex flex-col justify-center">
        {!frameData ? (
          <div className="flex-1 flex items-center justify-center text-xs text-[#72726E]">
            Play or select a clip to inspect live video scopes
          </div>
        ) : activeScope === 'quad' ? (
          <div className="grid grid-cols-2 gap-2 h-full min-h-[210px]">
            <div className="relative bg-[#0B0B0D] border border-[#232329] rounded overflow-hidden">
              <span className="absolute top-1.5 left-2 text-[10px] font-mono text-[#9A9A94] z-10 pointer-events-none">
                RGB Parade
              </span>
              <canvas
                ref={quadParadeRef}
                width={expanded ? 420 : 240}
                height={expanded ? 220 : 120}
                className="w-full h-full object-contain"
              />
            </div>
            <div className="relative bg-[#0B0B0D] border border-[#232329] rounded overflow-hidden">
              <span className="absolute top-1.5 left-2 text-[10px] font-mono text-[#9A9A94] z-10 pointer-events-none">
                Waveform (Y)
              </span>
              <canvas
                ref={quadWaveRef}
                width={expanded ? 420 : 240}
                height={expanded ? 220 : 120}
                className="w-full h-full object-contain"
              />
            </div>
            <div className="relative bg-[#0B0B0D] border border-[#232329] rounded overflow-hidden">
              <span className="absolute top-1.5 left-2 text-[10px] font-mono text-[#9A9A94] z-10 pointer-events-none">
                Histogram
              </span>
              <canvas
                ref={quadHistRef}
                width={expanded ? 420 : 240}
                height={expanded ? 220 : 120}
                className="w-full h-full object-contain"
              />
            </div>
            <div className="relative bg-[#0B0B0D] border border-[#232329] rounded overflow-hidden">
              <span className="absolute top-1.5 left-2 text-[10px] font-mono text-[#9A9A94] z-10 pointer-events-none">
                Vectorscope Rec.709
              </span>
              <canvas
                ref={quadVecRef}
                width={expanded ? 320 : 200}
                height={expanded ? 220 : 140}
                className="w-full h-full object-contain"
              />
            </div>
          </div>
        ) : (
          <div className="relative flex-1 min-h-[160px] bg-[#0B0B0D] border border-[#232329] rounded overflow-hidden flex items-center justify-center">
            <canvas
              ref={singleCanvasRef}
              width={activeScope === 'vectorscope' ? 320 : expanded ? 640 : 380}
              height={activeScope === 'vectorscope' ? 240 : expanded ? 320 : 190}
              className="w-full h-full object-contain"
            />
          </div>
        )}
      </div>

      {/* Numeric Scope Telemetry Readout (Clean Unboxed Tabular Text) */}
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-t border-[#26262B] bg-[#18181C] text-[11px] font-mono tabular-nums text-[#9A9A94]">
        <span>Luma {stats.avgLumaIre} IRE</span>
        <span aria-hidden="true">·</span>
        <span>Sat {stats.avgSatPct}%</span>
        <span aria-hidden="true">·</span>
        <span className={stats.shadowClipPct > 5 ? 'text-[#E8A54B]' : ''}>
          Blk {stats.shadowClipPct.toFixed(1)}%
        </span>
        <span aria-hidden="true">·</span>
        <span className={stats.highlightClipPct > 5 ? 'text-[#E87A5A]' : ''}>
          Hi {stats.highlightClipPct.toFixed(1)}%
        </span>
      </div>
    </section>
  );
};
