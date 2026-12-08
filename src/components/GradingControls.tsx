import React, { useRef, useState } from 'react';
import {
  RotateCcw,
  Upload,
  Download,
  Trash2,
  BookmarkPlus,
  Check,
  AlertCircle,
} from 'lucide-react';
import type {
  ColorGrade,
  GradePreset,
  PresetCategory,
  PrimaryCorrection,
} from '../types/studio.ts';
import {
  bakeGradeToCubeText,
  cloneGrade,
  createDefaultGrade,
  parseCubeLut,
} from '../engine/colorScience.ts';
import { BUILTIN_PRESETS } from '../engine/presets.ts';
import { ColorWheelsEditor } from './ColorWheelsEditor.tsx';
import { RgbCurvesEditor } from './RgbCurvesEditor.tsx';
import { HslCurvesEditor } from './HslCurvesEditor.tsx';

interface GradingControlsProps {
  grade: ColorGrade;
  clipName: string;
  disabled: boolean;
  customPresets: GradePreset[];
  onChange: (grade: ColorGrade) => void;
  onCommit: (grade?: ColorGrade) => void;
  onSaveCustomPreset: (name: string, grade: ColorGrade) => void;
  onDeleteCustomPreset: (presetId: string) => void;
}

type ToolTab = 'primary' | 'wheels' | 'curves' | 'hsl' | 'effects' | 'presets';

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  defaultValue?: number;
  format?: (v: number) => string;
  onChange: (val: number) => void;
  onCommit: () => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  step,
  defaultValue = 0,
  format = (v) => (v > 0 ? `+${v}` : `${v}`),
  onChange,
  onCommit,
}) => {
  const isChanged = Math.abs(value - defaultValue) > 1e-4;
  return (
    <div className="grid grid-cols-[92px_1fr_52px] items-center gap-2.5 py-1">
      <button
        type="button"
        onDoubleClick={() => {
          onChange(defaultValue);
          onCommit();
        }}
        title="Double-click to reset"
        className={`text-left text-xs transition-colors truncate ${
          isChanged ? 'text-[#EDEDEA] font-medium' : 'text-[#A4A49F]'
        }`}
      >
        {label}
      </button>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        onPointerUp={onCommit}
        onDoubleClick={() => {
          onChange(defaultValue);
          onCommit();
        }}
        className="studio-slider w-full"
      />
      <span
        className={`text-right font-mono text-xs tabular-nums ${
          isChanged ? 'text-[#E8A54B]' : 'text-[#7E7E79]'
        }`}
      >
        {format(value)}
      </span>
    </div>
  );
};

export const GradingControls: React.FC<GradingControlsProps> = ({
  grade,
  clipName,
  disabled,
  customPresets,
  onChange,
  onCommit,
  onSaveCustomPreset,
  onDeleteCustomPreset,
}) => {
  const [activeTab, setActiveTab] = useState<ToolTab>('primary');
  const [presetFilter, setPresetFilter] = useState<'All' | PresetCategory>('All');
  const [newPresetName, setNewPresetName] = useState('');
  const [lutError, setLutError] = useState<string | null>(null);
  const [lutNotice, setLutNotice] = useState<string | null>(null);
  const lutInputRef = useRef<HTMLInputElement | null>(null);

  const updatePrimary = <K extends keyof PrimaryCorrection>(
    key: K,
    val: PrimaryCorrection[K]
  ) => {
    onChange({
      ...grade,
      primary: { ...grade.primary, [key]: val },
    });
  };

  const resetPrimarySection = (keys: Array<keyof PrimaryCorrection>) => {
    const nextPrimary = { ...grade.primary };
    for (const k of keys) nextPrimary[k] = 0;
    const next = { ...grade, primary: nextPrimary };
    onChange(next);
    onCommit(next);
  };

  const handleResetEntireGrade = () => {
    const fresh = createDefaultGrade();
    onChange(fresh);
    onCommit(fresh);
  };

  const handleImportCubeFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLutError(null);
    setLutNotice(null);
    try {
      const text = await file.text();
      const parsed = parseCubeLut(text, file.name);
      const next: ColorGrade = { ...grade, lut: parsed };
      onChange(next);
      onCommit(next);
      setLutNotice(`Loaded ${parsed.name} (${parsed.size}³ 3D LUT)`);
    } catch (err) {
      setLutError((err as Error).message);
    }
  };

  const handleExportCubeFile = () => {
    const title = `${clipName || 'ColorGrade'}_Look`;
    const cubeText = bakeGradeToCubeText(grade, 33, title);
    const blob = new Blob([cubeText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.replace(/[^a-zA-Z0-9_-]/g, '_')}.cube`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setLutNotice('Exported 33³ .cube 3D LUT');
  };

  const allPresets = [...customPresets, ...BUILTIN_PRESETS];
  const filteredPresets =
    presetFilter === 'All'
      ? allPresets
      : allPresets.filter((p) => p.category === presetFilter);

  const handleSavePresetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPresetName.trim();
    if (!trimmed) return;
    onSaveCustomPreset(trimmed, cloneGrade(grade));
    setNewPresetName('');
  };

  const tabs: Array<{ id: ToolTab; label: string }> = [
    { id: 'primary', label: 'Primary' },
    { id: 'wheels', label: 'Wheels' },
    { id: 'curves', label: 'Curves' },
    { id: 'hsl', label: 'HSL' },
    { id: 'effects', label: 'Effects & LUT' },
    { id: 'presets', label: 'Presets' },
  ];

  return (
    <aside className="flex flex-col h-full w-full bg-[#151518] overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[#26262B] bg-[#19191D]">
        <div className="flex items-center gap-0.5 overflow-x-auto">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab.id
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
          disabled={disabled}
          onClick={handleResetEntireGrade}
          title="Reset all grading adjustments on this clip"
          className="p-1.5 rounded text-[#8E8E89] hover:text-[#EDEDEA] hover:bg-[#26262D] disabled:opacity-40 transition-colors shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      <input
        ref={lutInputRef}
        type="file"
        accept=".cube"
        onChange={handleImportCubeFile}
        className="hidden"
      />

      <div
        className={`flex-1 overflow-y-auto p-4 ${
          disabled ? 'opacity-45 pointer-events-none' : ''
        }`}
      >
        {activeTab === 'primary' && (
          <div className="space-y-5">
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold text-[#D8D8D2]">White Balance</h3>
                <button
                  type="button"
                  onClick={() => resetPrimarySection(['temperature', 'tint'])}
                  className="text-[11px] text-[#7E7E79] hover:text-[#EDEDEA]"
                >
                  Reset
                </button>
              </div>
              <SliderRow
                label="Temperature"
                value={grade.primary.temperature}
                min={-100}
                max={100}
                step={1}
                onChange={(v) => updatePrimary('temperature', v)}
                onCommit={() => onCommit()}
              />
              <SliderRow
                label="Tint"
                value={grade.primary.tint}
                min={-100}
                max={100}
                step={1}
                onChange={(v) => updatePrimary('tint', v)}
                onCommit={() => onCommit()}
              />
            </div>

            <div className="h-px bg-[#24242A]" />

            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold text-[#D8D8D2]">Exposure & Color</h3>
                <button
                  type="button"
                  onClick={() =>
                    resetPrimarySection(['exposure', 'contrast', 'brightness', 'saturation'])
                  }
                  className="text-[11px] text-[#7E7E79] hover:text-[#EDEDEA]"
                >
                  Reset
                </button>
              </div>
              <SliderRow
                label="Exposure"
                value={grade.primary.exposure}
                min={-3}
                max={3}
                step={0.05}
                format={(v) => `${v >= 0 ? '+' : ''}${v.toFixed(2)}`}
                onChange={(v) => updatePrimary('exposure', v)}
                onCommit={() => onCommit()}
              />
              <SliderRow
                label="Contrast"
                value={grade.primary.contrast}
                min={-100}
                max={100}
                step={1}
                onChange={(v) => updatePrimary('contrast', v)}
                onCommit={() => onCommit()}
              />
              <SliderRow
                label="Brightness"
                value={grade.primary.brightness}
                min={-100}
                max={100}
                step={1}
                onChange={(v) => updatePrimary('brightness', v)}
                onCommit={() => onCommit()}
              />
              <SliderRow
                label="Saturation"
                value={grade.primary.saturation}
                min={-100}
                max={100}
                step={1}
                onChange={(v) => updatePrimary('saturation', v)}
                onCommit={() => onCommit()}
              />
            </div>

            <div className="h-px bg-[#24242A]" />

            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold text-[#D8D8D2]">Tone Range</h3>
                <button
                  type="button"
                  onClick={() =>
                    resetPrimarySection(['highlights', 'shadows', 'whites', 'blacks'])
                  }
                  className="text-[11px] text-[#7E7E79] hover:text-[#EDEDEA]"
                >
                  Reset
                </button>
              </div>
              <SliderRow
                label="Highlights"
                value={grade.primary.highlights}
                min={-100}
                max={100}
                step={1}
                onChange={(v) => updatePrimary('highlights', v)}
                onCommit={() => onCommit()}
              />
              <SliderRow
                label="Shadows"
                value={grade.primary.shadows}
                min={-100}
                max={100}
                step={1}
                onChange={(v) => updatePrimary('shadows', v)}
                onCommit={() => onCommit()}
              />
              <SliderRow
                label="Whites"
                value={grade.primary.whites}
                min={-100}
                max={100}
                step={1}
                onChange={(v) => updatePrimary('whites', v)}
                onCommit={() => onCommit()}
              />
              <SliderRow
                label="Blacks"
                value={grade.primary.blacks}
                min={-100}
                max={100}
                step={1}
                onChange={(v) => updatePrimary('blacks', v)}
                onCommit={() => onCommit()}
              />
            </div>
          </div>
        )}

        {activeTab === 'wheels' && (
          <ColorWheelsEditor
            wheels={grade.wheels}
            onChange={(wheels) => onChange({ ...grade, wheels })}
            onCommit={() => onCommit()}
          />
        )}

        {activeTab === 'curves' && (
          <RgbCurvesEditor
            curves={grade.curves}
            onChange={(curves) => onChange({ ...grade, curves })}
            onCommit={() => onCommit()}
          />
        )}

        {activeTab === 'hsl' && (
          <HslCurvesEditor
            hsl={grade.hsl}
            onChange={(hsl) => onChange({ ...grade, hsl })}
            onCommit={() => onCommit()}
          />
        )}

        {activeTab === 'effects' && (
          <div className="space-y-5">
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold text-[#D8D8D2]">Vignette</h3>
                <button
                  type="button"
                  onClick={() => {
                    const next = {
                      ...grade,
                      effects: {
                        ...grade.effects,
                        vignetteAmount: 0,
                        vignetteMidpoint: 55,
                        vignetteFeather: 55,
                      },
                    };
                    onChange(next);
                    onCommit(next);
                  }}
                  className="text-[11px] text-[#7E7E79] hover:text-[#EDEDEA]"
                >
                  Reset
                </button>
              </div>
              <SliderRow
                label="Amount"
                value={grade.effects.vignetteAmount}
                min={0}
                max={100}
                step={1}
                format={(v) => `${v}%`}
                onChange={(v) =>
                  onChange({
                    ...grade,
                    effects: { ...grade.effects, vignetteAmount: v },
                  })
                }
                onCommit={() => onCommit()}
              />
              <SliderRow
                label="Midpoint"
                value={grade.effects.vignetteMidpoint}
                min={10}
                max={95}
                step={1}
                defaultValue={55}
                format={(v) => `${v}%`}
                onChange={(v) =>
                  onChange({
                    ...grade,
                    effects: { ...grade.effects, vignetteMidpoint: v },
                  })
                }
                onCommit={() => onCommit()}
              />
              <SliderRow
                label="Feather"
                value={grade.effects.vignetteFeather}
                min={10}
                max={100}
                step={1}
                defaultValue={55}
                format={(v) => `${v}%`}
                onChange={(v) =>
                  onChange({
                    ...grade,
                    effects: { ...grade.effects, vignetteFeather: v },
                  })
                }
                onCommit={() => onCommit()}
              />
            </div>

            <div className="h-px bg-[#24242A]" />

            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold text-[#D8D8D2]">Film Grain</h3>
                <button
                  type="button"
                  onClick={() => {
                    const next = {
                      ...grade,
                      effects: { ...grade.effects, grainAmount: 0, grainSize: 1.0 },
                    };
                    onChange(next);
                    onCommit(next);
                  }}
                  className="text-[11px] text-[#7E7E79] hover:text-[#EDEDEA]"
                >
                  Reset
                </button>
              </div>
              <SliderRow
                label="Intensity"
                value={grade.effects.grainAmount}
                min={0}
                max={100}
                step={1}
                format={(v) => `${v}%`}
                onChange={(v) =>
                  onChange({
                    ...grade,
                    effects: { ...grade.effects, grainAmount: v },
                  })
                }
                onCommit={() => onCommit()}
              />
              <SliderRow
                label="Grain Size"
                value={grade.effects.grainSize}
                min={0.5}
                max={2.5}
                step={0.1}
                defaultValue={1.0}
                format={(v) => `${v.toFixed(1)}×`}
                onChange={(v) =>
                  onChange({
                    ...grade,
                    effects: { ...grade.effects, grainSize: v },
                  })
                }
                onCommit={() => onCommit()}
              />
            </div>

            <div className="h-px bg-[#24242A]" />

            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-[#D8D8D2]">
                3D Color Lookup Table (.cube)
              </h3>

              {grade.lut ? (
                <div className="p-3 bg-[#1A1A1F] border border-[#2D2D35] rounded-md space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#EDEDEA] truncate">
                        {grade.lut.name}
                      </p>
                      <p className="text-[11px] font-mono text-[#8E8E89]">
                        {grade.lut.size}×{grade.lut.size}×{grade.lut.size} 3D LUT
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const next = { ...grade, lut: null };
                        onChange(next);
                        onCommit(next);
                      }}
                      title="Remove LUT"
                      className="p-1.5 rounded text-[#8E8E89] hover:text-[#E06C6C] hover:bg-[#282830]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <SliderRow
                    label="LUT Intensity"
                    value={grade.lut.intensity}
                    min={0}
                    max={100}
                    step={1}
                    defaultValue={100}
                    format={(v) => `${v}%`}
                    onChange={(v) =>
                      onChange({
                        ...grade,
                        lut: grade.lut ? { ...grade.lut, intensity: v } : null,
                      })
                    }
                    onCommit={() => onCommit()}
                  />
                </div>
              ) : (
                <p className="text-xs text-[#8E8E89]">
                  No external 3D LUT applied. Import an industry-standard .cube file or export your current ColorGrade stack as a 33³ .cube LUT.
                </p>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => lutInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-[#1F1F25] border border-[#32323A] text-[#EDEDEA] hover:bg-[#282830] transition-colors whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import .cube</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCubeFile}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-[#1F1F25] border border-[#32323A] text-[#EDEDEA] hover:bg-[#282830] transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export .cube</span>
                </button>
              </div>

              {lutError && (
                <div className="flex items-start gap-2 text-xs text-[#E87A7A] bg-[#2B181A] border border-[#52272A] rounded-md p-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{lutError}</span>
                </div>
              )}

              {lutNotice && !lutError && (
                <div className="flex items-center gap-2 text-xs text-[#A5D6A7] bg-[#18261B] border border-[#294530] rounded-md p-2.5">
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>{lutNotice}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'presets' && (
          <div className="space-y-4">
            <form onSubmit={handleSavePresetSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={newPresetName}
                onChange={(e) => setNewPresetName(e.target.value)}
                placeholder="Save current look as preset..."
                maxLength={50}
                className="flex-1 min-w-0 bg-[#111114] border border-[#2E2E35] rounded-md px-2.5 py-1.5 text-xs text-[#EDEDEA] placeholder:text-[#6E6E6A] focus:outline-none focus:border-[#D98A2B]"
              />
              <button
                type="submit"
                disabled={!newPresetName.trim()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#D98A2B] text-[#111113] hover:bg-[#E59A3E] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>Save</span>
              </button>
            </form>

            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {(['All', 'Cinematic', 'Warm', 'Cool', 'Black & White', 'Custom'] as const).map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setPresetFilter(cat)}
                    className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                      presetFilter === cat
                        ? 'bg-[#2B2B32] text-[#EDEDEA]'
                        : 'text-[#8E8E89] hover:text-[#D4D4CE]'
                    }`}
                  >
                    {cat}
                  </button>
                )
              )}
            </div>

            <div className="space-y-1.5">
              {filteredPresets.length === 0 ? (
                <p className="text-xs text-[#787873] py-6 text-center">
                  No presets in this category yet.
                </p>
              ) : (
                filteredPresets.map((preset) => (
                  <div
                    key={preset.id}
                    className="group flex items-start justify-between gap-2 p-2.5 rounded-md bg-[#1A1A1F] border border-[#27272E] hover:border-[#3D3D47] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        const cloned = cloneGrade(preset.grade);
                        onChange(cloned);
                        onCommit(cloned);
                      }}
                      className="flex-1 text-left min-w-0"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#EDEDEA] group-hover:text-[#E8A54B] transition-colors truncate">
                          {preset.name}
                        </span>
                        <span className="text-[11px] text-[#787873] shrink-0">
                          {preset.category}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#8E8E89] mt-0.5 line-clamp-2">
                        {preset.description}
                      </p>
                    </button>

                    {preset.isCustom && (
                      <button
                        type="button"
                        onClick={() => onDeleteCustomPreset(preset.id)}
                        title="Delete custom preset"
                        className="p-1 rounded text-[#787873] hover:text-[#E06C6C] hover:bg-[#272730] shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="pt-2 border-t border-[#24242A] grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => lutInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md bg-[#1C1C21] border border-[#2E2E35] text-[#C8C8C2] hover:text-[#EDEDEA]"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import LUT</span>
              </button>
              <button
                type="button"
                onClick={handleExportCubeFile}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md bg-[#1C1C21] border border-[#2E2E35] text-[#C8C8C2] hover:text-[#EDEDEA]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export LUT</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
