/**
 * How each area sounds. This is the file to edit when tuning sound by region:
 * keys are biome names from world/biomes.ts, and anything left out uses DEFAULT.
 * All levels are multipliers around 1, except `echo`, which runs 0 to 1.
 */
export interface Soundscape {
  /** Overall wind level. */
  wind: number;
  /** Deep, distant roar. */
  rumble: number;
  /** Thin whistle over exposed ground. */
  whistle: number;
  /** Hiss of wind through needles and branches. */
  trees: number;
  /** Tone of the wind: below 1 is muffled, above 1 is harsher. */
  brightness: number;
  /** How strongly gusts swell above the calm. */
  gusts: number;
  footsteps: number;
  /** Reflections from hillsides and rock. */
  echo: number;
}

const DEFAULT: Soundscape = { wind: 1, rumble: 1, whistle: 0.4, trees: 0.2, brightness: 1, gusts: 1, footsteps: 1, echo: 0.05 };

const AREAS: Record<string, Partial<Soundscape>> = {
  'Frozen coast': { wind: 1.25, rumble: 1.5, whistle: 0.5, trees: 0, gusts: 1.2 },
  'Spruce forest': { wind: 0.6, rumble: 0.7, whistle: 0.05, trees: 1.2, brightness: 0.7, gusts: 0.7, echo: 0.02 },
  'Open muskeg': { wind: 0.95, whistle: 0.35, trees: 0.15 },
  'River valley': { wind: 0.8, rumble: 0.9, whistle: 0.2, trees: 0.5, echo: 0.1 },
  'Bare meadow': { wind: 1, whistle: 0.3, trees: 0.35 },
  /** The clearing behind the main menu: near and close, all in the treetops. */
  'The clearing': { wind: 1.15, rumble: 0.8, whistle: 0.12, trees: 1.5, brightness: 0.8, gusts: 1.1, echo: 0.02 },
  Tundra: { wind: 1.3, rumble: 1.1, whistle: 0.9, trees: 0, brightness: 1.15, gusts: 1.3 },
  'High mountains': { wind: 1.5, rumble: 1.5, whistle: 1.2, trees: 0, brightness: 1.2, gusts: 1.5, echo: 0.22 },
};

export const soundscapeFor = (area: string): Soundscape => ({ ...DEFAULT, ...AREAS[area] });
