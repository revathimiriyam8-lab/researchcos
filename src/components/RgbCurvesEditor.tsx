import React, { useMemo, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { CurvePoint, RgbCurves } from '../types/studio.ts';
import { buildCurveTable, clamp01, createDefaultCurve } from '../engine/colorScience.ts';

interface RgbCurvesEditorProps {
  curves: RgbCurves;
  onChange: (curves: RgbCurves) => void;
  onCommit: () => void;
}

type ChannelKey = keyof RgbCurves;

const CHANNELS: Array<{ key: ChannelKey; label: string; stroke: string; activeBg: string }> = [
  { key: 'master', label: 'Master', stroke: '#EDEDEA', activeBg: 'bg-[#EDEDEA] text-[#111113]' },
  { key: 'red', label: 'Red', stroke: '#E05A5A', activeBg: 'bg-[#E05A5A] text-[#111113]' },
  { key: 'green', label: 'Green', stroke: '#5EC472', activeBg: 'bg-[#5EC472] text-[#111113]' },
  { key: 'blue', label: 'Blue', stroke: '#5B94E8', activeBg: 'bg-[#5B94E8] text-[#111113]' },
];

export const RgbCurvesEditor: React.FC<RgbCurvesEditorProps> = ({
  curves,
  onChange,
  onCommit,
}) => {
  const [channel, setChannel] = useState<ChannelKey>('master');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const activePoints = curves[channel];
  const channelSpec = CHANNELS.find((c) => c.key === channel)!;

  const polylinePoints = useMemo(() => {
    const table = buildCurveTable(activePoints);
    const coords: string[] = [];
    for (let i = 0; i < 256; i += 2) {
      const x = (i / 255) * 100;
      const y = (1 - table[i]) * 100;
      coords.push(`${x.toFixed(2)},${y.toFixed(2)}`);
    }
    coords.push(`100,${((1 - table[255]) * 100).toFixed(2)}`);
    return coords.join(' ');
  }, [activePoints]);

  const toNormalized = (clientX: number, clientY: number): CurvePoint => {
    const svg = svgRef.current;
    if (!svg) return { x: 0.5, y: 0.5 };
    const rect = svg.getBoundingClientRect();
    const x = clamp01((clientX - rect.left) / rect.width);
    const y = clamp01(1 - (clientY - rect.top) / rect.height);
    return {
      x: Math.round(x * 1000) / 1000,
      y: Math.round(y * 1000) / 1000,
    };
  };

  const updateChannelPoints = (pts: CurvePoint[]) => {
    const sorted = [...pts].sort((a, b) => a.x - b.x);
    onChange({ ...curves, [channel]: sorted });
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    const pt = toNormalized(e.clientX, e.clientY);

    // Check if clicking near an existing control point
    const hitIdx = activePoints.findIndex(
      (p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 0.065
    );

    e.currentTarget.setPointerCapture(e.pointerId);

    if (hitIdx !== -1) {
      setDragIndex(hitIdx);
      return;
    }

    // Add new control point if fewer than 10 points
    if (activePoints.length < 10) {
      const next = [...activePoints, pt].sort((a, b) => a.x - b.x);
      const newIdx = next.findIndex((p) => p === pt);
      onChange({ ...curves, [channel]: next });
      setDragIndex(newIdx);
    }
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (dragIndex === null) return;
    const pt = toNormalized(e.clientX, e.clientY);
    const next = activePoints.map((p, idx) => {
      if (idx !== dragIndex) return p;
      // Lock endpoints horizontally to 0 and 1 if first/last? Allow free X between neighbors!
      const minX = idx === 0 ? 0 : activePoints[idx - 1].x + 0.02;
      const maxX = idx === activePoints.length - 1 ? 1 : activePoints[idx + 1].x - 0.02;
      return {
        x: idx === 0 ? 0 : idx === activePoints.length - 1 ? 1 : Math.min(maxX, Math.max(minX, pt.x)),
        y: pt.y,
      };
    });
    onChange({ ...curves, [channel]: next });
  };

  const handleSvgPointerUp = () => {
    if (dragIndex !== null) {
      setDragIndex(null);
      onCommit();
    }
  };

  const handleRemovePoint = (idx: number) => {
    if (idx === 0 || idx === activePoints.length - 1) return;
    const next = activePoints.filter((_, i) => i !== idx);
    updateChannelPoints(next);
    onCommit();
  };

  const applyQuickCurve = (preset: 's-curve' | 'matte' | 'flat') => {
    if (preset === 's-curve') {
      updateChannelPoints([
        { x: 0, y: 0 },
        { x: 0.25, y: 0.19 },
        { x: 0.75, y: 0.81 },
        { x: 1, y: 1 },
      ]);
    } else if (preset === 'matte') {
      updateChannelPoints([
        { x: 0, y: 0.07 },
        { x: 0.28, y: 0.26 },
        { x: 0.78, y: 0.82 },
        { x: 1, y: 0.94 },
      ]);
    } else {
      updateChannelPoints(createDefaultCurve());
    }
    onCommit();
  };

  return (
    <div className="space-y-3">
      {/* Channel Selector & Reset */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 bg-[#121215] border border-[#2A2A2F] rounded-md p-0.5">
          {CHANNELS.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setChannel(c.key)}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                channel === c.key ? c.activeBg : 'text-[#8E8E89] hover:text-[#EDEDEA]'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            updateChannelPoints(createDefaultCurve());
            onCommit();
          }}
          className="inline-flex items-center gap-1 text-xs text-[#A4A49F] hover:text-[#EDEDEA] whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset</span>
        </button>
      </div>

      {/* Interactive Curve Canvas */}
      <div className="relative bg-[#0E0E11] border border-[#2A2A2F] rounded-md p-2">
        <svg
          ref={svgRef}
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          onPointerDown={handleSvgPointerDown}
          onPointerMove={handleSvgPointerMove}
          onPointerUp={handleSvgPointerUp}
          className="w-full h-48 cursor-crosshair select-none touch-none overflow-visible"
        >
          {/* 4x4 Grid */}
          {[25, 50, 75].map((pos) => (
            <React.Fragment key={pos}>
              <line
                x1={pos}
                y1="0"
                x2={pos}
                y2="100"
                stroke="#26262C"
                strokeWidth="0.5"
              />
              <line
                x1="0"
                y1={pos}
                x2="100"
                y2={pos}
                stroke="#26262C"
                strokeWidth="0.5"
              />
            </React.Fragment>
          ))}

          {/* Neutral Reference Diagonal */}
          <line
            x1="0"
            y1="100"
            x2="100"
            y2="0"
            stroke="#36363E"
            strokeWidth="0.6"
            strokeDasharray="2 2"
          />

          {/* Faint ghost lines for inactive channels */}
          {CHANNELS.filter((c) => c.key !== channel).map((c) => {
            const tbl = buildCurveTable(curves[c.key]);
            const pts: string[] = [];
            for (let i = 0; i < 256; i += 8) {
              pts.push(`${((i / 255) * 100).toFixed(1)},${((1 - tbl[i]) * 100).toFixed(1)}`);
            }
            pts.push(`100,${((1 - tbl[255]) * 100).toFixed(1)}`);
            return (
              <polyline
                key={c.key}
                fill="none"
                stroke={c.stroke}
                strokeOpacity="0.22"
                strokeWidth="0.9"
                points={pts.join(' ')}
              />
            );
          })}

          {/* Active Channel Spline */}
          <polyline
            fill="none"
            stroke={channelSpec.stroke}
            strokeWidth="1.6"
            points={polylinePoints}
          />

          {/* Control Point Handles */}
          {activePoints.map((pt, idx) => (
            <circle
              key={`${idx}-${pt.x}`}
              cx={pt.x * 100}
              cy={(1 - pt.y) * 100}
              r={dragIndex === idx ? 3.2 : 2.6}
              fill="#141417"
              stroke={channelSpec.stroke}
              strokeWidth="1.3"
              onDoubleClick={(e) => {
                e.stopPropagation();
                handleRemovePoint(idx);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                handleRemovePoint(idx);
              }}
            />
          ))}
        </svg>

        <div className="flex items-center justify-between text-[10px] font-mono text-[#72726E] mt-1.5">
          <span>Shadows (0)</span>
          <span>Midtones</span>
          <span>Highlights (255)</span>
        </div>
      </div>

      {/* Curve Helpers & Quick Shaping */}
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-[11px] text-[#787873]">
          Click to add point · Double-click interior point to remove
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => applyQuickCurve('s-curve')}
            className="px-2 py-1 text-[11px] bg-[#1D1D22] hover:bg-[#27272E] border border-[#2E2E35] rounded text-[#C8C8C2]"
          >
            S-Curve
          </button>
          <button
            type="button"
            onClick={() => applyQuickCurve('matte')}
            className="px-2 py-1 text-[11px] bg-[#1D1D22] hover:bg-[#27272E] border border-[#2E2E35] rounded text-[#C8C8C2]"
          >
            Film Matte
          </button>
        </div>
      </div>
    </div>
  );
};
