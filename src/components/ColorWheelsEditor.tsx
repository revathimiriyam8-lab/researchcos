import React, { useRef } from 'react';
import { RotateCcw } from 'lucide-react';
import type { ColorWheelValue, ColorWheels } from '../types/studio.ts';
import { createDefaultWheel, wheelCoordsToRgbTint } from '../engine/colorScience.ts';

interface ColorWheelsEditorProps {
  wheels: ColorWheels;
  onChange: (wheels: ColorWheels) => void;
  onCommit: () => void;
}

interface SingleWheelProps {
  label: string;
  subtitle: string;
  value: ColorWheelValue;
  onUpdate: (val: ColorWheelValue) => void;
  onCommit: () => void;
}

const SingleColorWheel: React.FC<SingleWheelProps> = ({
  label,
  subtitle,
  value,
  onUpdate,
  onCommit,
}) => {
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const updateFromPointer = (clientX: number, clientY: number, fine: boolean) => {
    const el = wheelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const radius = rect.width / 2 - 6;

    let nx = (clientX - cx) / radius;
    let ny = (clientY - cy) / radius;
    if (fine) {
      nx *= 0.4;
      ny *= 0.4;
    }
    const dist = Math.hypot(nx, ny);
    if (dist > 1) {
      nx /= dist;
      ny /= dist;
    }
    onUpdate({
      ...value,
      x: Math.round(nx * 1000) / 1000,
      y: Math.round(ny * 1000) / 1000,
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    updateFromPointer(e.clientX, e.clientY, e.shiftKey);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    updateFromPointer(e.clientX, e.clientY, e.shiftKey);
  };

  const handlePointerUp = () => {
    if (draggingRef.current) {
      draggingRef.current = false;
      onCommit();
    }
  };

  const [tr, tg, tb] = wheelCoordsToRgbTint(value.x, value.y);
  const isModified =
    Math.abs(value.x) > 0.001 ||
    Math.abs(value.y) > 0.001 ||
    Math.abs(value.luma) > 0.001;

  // CSS conic-gradient starts at 0deg = top and goes clockwise.
  // Our wheel math: 0° right = Red, 60° top-right = Yellow, 120° top-left = Green,
  // 180° left = Cyan, 240° bot-left = Blue, 300° bot-right = Magenta.
  // Mapping to CSS conic clockwise from top (12 o'clock = 90° math = Yellow-Green):
  //   0deg (top): #9ED645 (90° yellow-green)
  //  30deg (top-right): #DEC949 (60° yellow)
  //  90deg (right): #E05252 (0° red)
  // 150deg (bot-right): #D6569E (300° magenta)
  // 210deg (bot-left): #4E7FE0 (240° blue)
  // 270deg (left): #47B5B8 (180° cyan)
  // 330deg (top-left): #5AB868 (120° green)
  const wheelGradient =
    'conic-gradient(from 0deg, #98C94B 0deg, #D9C448 30deg, #E05252 90deg, #D4569D 150deg, #4E7FE0 210deg, #47B5B8 270deg, #56B868 330deg, #98C94B 360deg)';

  const puckLeftPct = 50 + value.x * 44;
  const puckTopPct = 50 + value.y * 44;

  return (
    <div className="bg-[#18181C] border border-[#28282E] rounded-md p-3 flex flex-col items-center">
      <div className="w-full flex items-center justify-between mb-2">
        <div>
          <span className="text-xs font-semibold text-[#EDEDEA]">{label}</span>
          <span className="ml-1.5 text-[11px] text-[#787873]">{subtitle}</span>
        </div>
        <button
          type="button"
          disabled={!isModified}
          onClick={() => {
            onUpdate(createDefaultWheel());
            onCommit();
          }}
          title={`Reset ${label}`}
          className="p-1 rounded text-[#8E8E89] hover:text-[#EDEDEA] hover:bg-[#26262D] disabled:opacity-30 transition-colors"
        >
          <RotateCcw className="w-3 h-3" />
        </button>
      </div>

      {/* Circular Chromatic Wheel */}
      <div
        ref={wheelRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDoubleClick={() => {
          onUpdate({ ...value, x: 0, y: 0 });
          onCommit();
        }}
        role="slider"
        aria-label={`${label} color balance wheel`}
        aria-valuetext={`R ${tr.toFixed(2)} G ${tg.toFixed(2)} B ${tb.toFixed(2)}`}
        className="relative w-28 h-28 rounded-full cursor-crosshair select-none touch-none border border-[#35353D] overflow-hidden"
        style={{
          backgroundImage: `radial-gradient(circle, #1A1A1E 0%, rgba(26,26,30,0.72) 52%, rgba(26,26,30,0.22) 86%, rgba(26,26,30,0.05) 100%), ${wheelGradient}`,
        }}
      >
        {/* Crosshair guides */}
        <div className="absolute inset-x-0 top-1/2 h-px bg-white/15 pointer-events-none" />
        <div className="absolute inset-y-0 left-1/2 w-px bg-white/15 pointer-events-none" />
        <div className="absolute inset-[24%] rounded-full border border-white/10 pointer-events-none" />

        {/* Vector Line from Center */}
        {(Math.abs(value.x) > 0.01 || Math.abs(value.y) > 0.01) && (
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none"
            viewBox="0 0 100 100"
          >
            <line
              x1="50"
              y1="50"
              x2={puckLeftPct}
              y2={puckTopPct}
              stroke="#E8A54B"
              strokeWidth="1.4"
              strokeOpacity="0.8"
            />
          </svg>
        )}

        {/* Draggable Puck */}
        <div
          className="absolute w-3.5 h-3.5 -ml-[7px] -mt-[7px] rounded-full border-2 border-[#EDEDEA] bg-[#141417] shadow pointer-events-none"
          style={{
            left: `${puckLeftPct}%`,
            top: `${puckTopPct}%`,
            borderColor: isModified ? '#E8A54B' : '#EDEDEA',
          }}
        />
      </div>

      {/* Master Wheel Luminance Slider */}
      <div className="w-full mt-2.5">
        <div className="flex items-center justify-between text-[11px] mb-1">
          <span className="text-[#8E8E89]">Master Y</span>
          <span className="font-mono tabular-nums text-[#C8C8C2]">
            {value.luma >= 0 ? '+' : ''}
            {value.luma.toFixed(2)}
          </span>
        </div>
        <input
          type="range"
          aria-label={`${label} master luminance`}
          min={-1}
          max={1}
          step={0.01}
          value={value.luma}
          onChange={(e) => onUpdate({ ...value, luma: parseFloat(e.target.value) })}
          onPointerUp={onCommit}
          onDoubleClick={() => {
            onUpdate({ ...value, luma: 0 });
            onCommit();
          }}
          className="studio-slider w-full"
        />
      </div>

      {/* Compact RGB Offset Readout */}
      <div className="w-full flex items-center justify-between text-[10px] font-mono tabular-nums text-[#7E7E79] mt-1.5 pt-1.5 border-t border-[#24242A]">
        <span className="text-[#D47070]">R {(tr >= 0 ? '+' : '') + tr.toFixed(2)}</span>
        <span className="text-[#6BC47C]">G {(tg >= 0 ? '+' : '') + tg.toFixed(2)}</span>
        <span className="text-[#699BE0]">B {(tb >= 0 ? '+' : '') + tb.toFixed(2)}</span>
      </div>
    </div>
  );
};

export const ColorWheelsEditor: React.FC<ColorWheelsEditorProps> = ({
  wheels,
  onChange,
  onCommit,
}) => {
  const handleResetAll = () => {
    onChange({
      lift: createDefaultWheel(),
      gamma: createDefaultWheel(),
      gain: createDefaultWheel(),
      offset: createDefaultWheel(),
    });
    onCommit();
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs text-[#8E8E89]">
          Drag inside a wheel to tint · Hold Shift for fine control · Double-click to reset
        </p>
        <button
          type="button"
          onClick={handleResetAll}
          className="text-xs text-[#A4A49F] hover:text-[#EDEDEA] whitespace-nowrap shrink-0"
        >
          Reset Wheels
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <SingleColorWheel
          label="Lift"
          subtitle="Shadows"
          value={wheels.lift}
          onUpdate={(lift) => onChange({ ...wheels, lift })}
          onCommit={onCommit}
        />
        <SingleColorWheel
          label="Gamma"
          subtitle="Midtones"
          value={wheels.gamma}
          onUpdate={(gamma) => onChange({ ...wheels, gamma })}
          onCommit={onCommit}
        />
        <SingleColorWheel
          label="Gain"
          subtitle="Highlights"
          value={wheels.gain}
          onUpdate={(gain) => onChange({ ...wheels, gain })}
          onCommit={onCommit}
        />
        <SingleColorWheel
          label="Offset"
          subtitle="Master"
          value={wheels.offset}
          onUpdate={(offset) => onChange({ ...wheels, offset })}
          onCommit={onCommit}
        />
      </div>
    </div>
  );
};
