import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { HslCurves } from '../types/studio.ts';
import { HUE_BAND_LABELS } from '../engine/colorScience.ts';

interface HslCurvesEditorProps {
  hsl: HslCurves;
  onChange: (hsl: HslCurves) => void;
  onCommit: () => void;
}

type HslMode = 'hueVsSat' | 'hueVsHue' | 'hueVsLuma';

const MODES: Array<{
  id: HslMode;
  label: string;
  min: number;
  max: number;
  unit: string;
  description: string;
}> = [
  {
    id: 'hueVsSat',
    label: 'Hue vs Sat',
    min: -100,
    max: 100,
    unit: '%',
    description: 'Boost or tame saturation for specific color bands (e.g. skin tones or foliage).',
  },
  {
    id: 'hueVsHue',
    label: 'Hue vs Hue',
    min: -60,
    max: 60,
    unit: '°',
    description: 'Rotate individual hue ranges clockwise or counter-clockwise.',
  },
  {
    id: 'hueVsLuma',
    label: 'Hue vs Luma',
    min: -100,
    max: 100,
    unit: '%',
    description: 'Darken or brighten luminance selectively by color range (e.g. deepen blue skies).',
  },
];

export const HslCurvesEditor: React.FC<HslCurvesEditorProps> = ({
  hsl,
  onChange,
  onCommit,
}) => {
  const [mode, setMode] = useState<HslMode>('hueVsSat');
  const activeSpec = MODES.find((m) => m.id === mode)!;
  const values = hsl[mode];

  const updateBand = (index: number, val: number) => {
    const next = [...values];
    next[index] = val;
    onChange({ ...hsl, [mode]: next });
  };

  const resetCurrent = () => {
    onChange({ ...hsl, [mode]: [0, 0, 0, 0, 0, 0, 0, 0] });
    onCommit();
  };

  const polylinePts = values
    .map((v, idx) => {
      const x = (idx / (values.length - 1)) * 100;
      const norm = (v - activeSpec.min) / (activeSpec.max - activeSpec.min);
      const y = (1 - norm) * 100;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 bg-[#121215] border border-[#2A2A2F] rounded-md p-0.5">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                mode === m.id
                  ? 'bg-[#2B2B32] text-[#EDEDEA]'
                  : 'text-[#8E8E89] hover:text-[#EDEDEA]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={resetCurrent}
          className="inline-flex items-center gap-1 text-xs text-[#A4A49F] hover:text-[#EDEDEA] whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset</span>
        </button>
      </div>

      <p className="text-xs text-[#8E8E89]">{activeSpec.description}</p>

      <div className="bg-[#0E0E11] border border-[#2A2A2F] rounded-md p-2.5">
        <div
          className="h-1.5 rounded-sm mb-2 opacity-85"
          style={{
            background:
              'linear-gradient(90deg, #E05252 0%, #E08A3C 14%, #D6C447 28%, #5AB868 43%, #47B5B8 57%, #4E7FE0 71%, #8E63D6 86%, #D6569E 100%)',
          }}
        />
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-24 overflow-visible">
          <line x1="0" y1="50" x2="100" y2="50" stroke="#34343C" strokeWidth="0.8" strokeDasharray="2 2" />
          <polyline
            fill="none"
            stroke="#D98A2B"
            strokeWidth="1.8"
            points={polylinePts}
          />
          {values.map((v, idx) => {
            const x = (idx / (values.length - 1)) * 100;
            const norm = (v - activeSpec.min) / (activeSpec.max - activeSpec.min);
            const y = (1 - norm) * 100;
            return (
              <circle
                key={HUE_BAND_LABELS[idx].name}
                cx={x}
                cy={y}
                r="2.4"
                fill={HUE_BAND_LABELS[idx].color}
                stroke="#111113"
                strokeWidth="0.9"
              />
            );
          })}
        </svg>
      </div>

      <div className="space-y-2">
        {HUE_BAND_LABELS.map((band, idx) => {
          const val = values[idx];
          return (
            <div key={band.name} className="grid grid-cols-[72px_1fr_46px] items-center gap-2.5">
              <div className="flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: band.color }}
                />
                <span className="text-xs text-[#C8C8C2]">{band.name}</span>
              </div>
              <input
                type="range"
                aria-label={`${activeSpec.label} ${band.name}`}
                min={activeSpec.min}
                max={activeSpec.max}
                step={1}
                value={val}
                onChange={(e) => updateBand(idx, parseInt(e.target.value, 10))}
                onPointerUp={onCommit}
                onDoubleClick={() => {
                  updateBand(idx, 0);
                  onCommit();
                }}
                className="studio-slider w-full"
              />
              <span className="text-right font-mono text-xs tabular-nums text-[#9A9A94]">
                {val > 0 ? `+${val}` : val}
                {activeSpec.unit}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
