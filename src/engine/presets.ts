import type { GradePreset } from '../types/studio.ts';
import { createDefaultGrade } from './colorScience.ts';

function makePreset(
  id: string,
  name: string,
  category: GradePreset['category'],
  description: string,
  patch: (g: ReturnType<typeof createDefaultGrade>) => void
): GradePreset {
  const grade = createDefaultGrade();
  patch(grade);
  return { id, name, category, description, grade };
}

export const BUILTIN_PRESETS: GradePreset[] = [
  makePreset(
    'neutral-rec709',
    'Neutral Rec.709',
    'Cinematic',
    'Clean zeroed baseline for fresh balancing.',
    () => {}
  ),
  makePreset(
    'kodak-2383',
    'Kodak 2383 Print',
    'Cinematic',
    'Rich print contrast, deep teal shadows, warm luminous highlights, and fine 35mm grain.',
    (g) => {
      g.primary.contrast = 18;
      g.primary.saturation = 8;
      g.primary.temperature = 6;
      g.primary.highlights = -12;
      g.primary.shadows = -8;
      g.wheels.lift = { x: -0.18, y: 0.08, luma: -0.05 };
      g.wheels.gamma = { x: 0.06, y: -0.04, luma: 0.02 };
      g.wheels.gain = { x: 0.14, y: -0.12, luma: 0.06 };
      g.curves.master = [
        { x: 0, y: 0.03 },
        { x: 0.22, y: 0.18 },
        { x: 0.76, y: 0.81 },
        { x: 1, y: 0.96 },
      ];
      g.hsl.hueVsSat = [12, 8, -10, -18, 6, 4, -12, -8];
      g.effects.vignetteAmount = 24;
      g.effects.grainAmount = 14;
    }
  ),
  makePreset(
    'teal-orange-cinema',
    'Teal & Orange Feature',
    'Cinematic',
    'Classic theatrical color separation with cyan-blue shadows and amber skin highlights.',
    (g) => {
      g.primary.contrast = 22;
      g.primary.saturation = 12;
      g.primary.blacks = -10;
      g.wheels.lift = { x: -0.28, y: 0.06, luma: -0.06 };
      g.wheels.gamma = { x: 0.12, y: -0.08, luma: 0.0 };
      g.wheels.gain = { x: 0.22, y: -0.18, luma: 0.08 };
      g.hsl.hueVsHue = [4, -5, -14, -18, 8, -6, 0, 0];
      g.hsl.hueVsSat = [8, 16, -20, -28, 18, 12, -16, -12];
      g.effects.vignetteAmount = 28;
      g.effects.grainAmount = 10;
    }
  ),
  makePreset(
    'bleach-bypass',
    'Bleach Bypass Silver',
    'Cinematic',
    'High-contrast silver-retained cinema stock with desaturated midtones and crisp blacks.',
    (g) => {
      g.primary.contrast = 38;
      g.primary.saturation = -46;
      g.primary.highlights = 14;
      g.primary.shadows = -20;
      g.primary.blacks = -14;
      g.wheels.lift = { x: -0.08, y: 0.1, luma: -0.08 };
      g.curves.master = [
        { x: 0, y: 0.0 },
        { x: 0.25, y: 0.16 },
        { x: 0.72, y: 0.82 },
        { x: 1, y: 0.98 },
      ];
      g.effects.vignetteAmount = 32;
      g.effects.grainAmount = 22;
    }
  ),
  makePreset(
    'golden-hour-amber',
    'Golden Hour Amber',
    'Warm',
    'Sunlit late-afternoon warmth with lifted creamy highlights and soft amber midtones.',
    (g) => {
      g.primary.exposure = 0.15;
      g.primary.temperature = 32;
      g.primary.tint = 6;
      g.primary.contrast = 10;
      g.primary.saturation = 14;
      g.primary.highlights = -14;
      g.primary.shadows = 12;
      g.wheels.gamma = { x: 0.16, y: -0.14, luma: 0.04 };
      g.wheels.gain = { x: 0.2, y: -0.16, luma: 0.06 };
      g.effects.vignetteAmount = 18;
      g.effects.grainAmount = 8;
    }
  ),
  makePreset(
    'tungsten-vintage',
    'Tungsten Amber 500T',
    'Warm',
    'Nostalgic indoor cinema warmth with gentle shadow fade and rich ochre tones.',
    (g) => {
      g.primary.temperature = 24;
      g.primary.tint = -4;
      g.primary.contrast = 14;
      g.primary.saturation = -6;
      g.wheels.lift = { x: 0.08, y: -0.06, luma: 0.06 };
      g.wheels.gain = { x: 0.18, y: -0.18, luma: 0.02 };
      g.curves.master = [
        { x: 0, y: 0.06 },
        { x: 0.3, y: 0.28 },
        { x: 0.78, y: 0.82 },
        { x: 1, y: 0.94 },
      ];
      g.effects.vignetteAmount = 26;
      g.effects.grainAmount = 18;
    }
  ),
  makePreset(
    'nordic-slate',
    'Nordic Slate Cool',
    'Cool',
    'Restrained desaturated cool blues and crisp architectural shadows for moody drama.',
    (g) => {
      g.primary.temperature = -26;
      g.primary.tint = -6;
      g.primary.contrast = 16;
      g.primary.saturation = -22;
      g.primary.highlights = -10;
      g.wheels.lift = { x: -0.18, y: 0.14, luma: -0.04 };
      g.wheels.gamma = { x: -0.12, y: 0.08, luma: -0.02 };
      g.effects.vignetteAmount = 20;
    }
  ),
  makePreset(
    'midnight-blue-hour',
    'Blue Hour Twilight',
    'Cool',
    'Deep cobalt shadows balanced against clean neutral highlights for dusk exteriors.',
    (g) => {
      g.primary.exposure = -0.15;
      g.primary.temperature = -34;
      g.primary.tint = 8;
      g.primary.contrast = 20;
      g.primary.saturation = 6;
      g.wheels.lift = { x: -0.22, y: 0.24, luma: -0.08 };
      g.wheels.gain = { x: -0.06, y: 0.08, luma: 0.05 };
      g.effects.vignetteAmount = 30;
      g.effects.grainAmount = 12;
    }
  ),
  makePreset(
    'ilford-hp5-noir',
    'Ilford HP5 Noir',
    'Black & White',
    'Classic monochrome documentary film with punchy midtone micro-contrast and organic grain.',
    (g) => {
      g.primary.saturation = -100;
      g.primary.contrast = 28;
      g.primary.highlights = 10;
      g.primary.shadows = -14;
      g.primary.blacks = -12;
      g.curves.master = [
        { x: 0, y: 0.02 },
        { x: 0.24, y: 0.17 },
        { x: 0.74, y: 0.81 },
        { x: 1, y: 0.98 },
      ];
      g.effects.vignetteAmount = 34;
      g.effects.grainAmount = 26;
    }
  ),
  makePreset(
    'silver-gelatin-soft',
    'Silver Gelatin Soft',
    'Black & White',
    'Luminous fine-art monochrome with lifted matte blacks and gentle tonal roll-off.',
    (g) => {
      g.primary.saturation = -100;
      g.primary.contrast = 10;
      g.primary.highlights = -16;
      g.primary.shadows = 14;
      g.curves.master = [
        { x: 0, y: 0.07 },
        { x: 0.3, y: 0.31 },
        { x: 0.78, y: 0.82 },
        { x: 1, y: 0.95 },
      ];
      g.effects.vignetteAmount = 22;
      g.effects.grainAmount = 16;
    }
  ),
];
