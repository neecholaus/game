/// <reference types="vite/client" />
import type { Space, Spot } from './Space';
import { growl, retch, roar, shriek } from './throat';

export type FoleySound = 'whoosh' | 'chopWood' | 'chopStone' | 'chopSnow' | 'cloth' | 'creak' | 'crash' | 'thud' | 'thump' | 'clunk' | 'door'
  | 'thunder' | 'thunderClose' | 'crackle' | 'pop' | 'flare' | 'fizz' | 'hiss' | 'howl' | 'growl' | 'snarl' | 'yelp' | 'bite' | 'snort' | 'bleat' | 'bugle'
  | 'groan' | 'rasp' | 'pained' | 'dying' | 'retch' | 'scream' | 'beat' | 'glass' | 'ice' | 'splat' | 'chirp' | 'croak' | 'flutter' | 'shot' | 'hushedShot' | 'hushedRifle' | 'rifleShot' | 'bolt' | 'gunShift' | 'clipOut' | 'clipIn' | 'boxOut' | 'boxIn' | 'slap' | 'slideBack' | 'slideHome' | 'boltHome' | 'handleBack' | 'handleHome' | 'rummage' | 'beltRattle' | 'shellDig' | 'magazineDrop' | 'magazineClatter' | 'knock' | 'chug' | 'alarm' | 'beacon' | 'bell' | 'tune' | 'horn' | 'static' | 'voice' | 'engine' | 'mutter' | 'shout' | 'hurt' | 'heave' | 'effort' | 'pump' | 'pistolShot' | 'machineShot' | 'slide' | 'magazineOut' | 'magazineIn' | 'shell' | 'dry' | 'sled' | 'cord' | 'cough' | 'smash' | 'pour' | 'crank';

const lerpTo = (a: number, b: number, t: number) => a + (b - a) * Math.min(1, Math.max(0, t));
type Synth = (t: number, noise: () => number) => number;

/** Each sound as a function of time in seconds. `noise` gives fresh white noise. */
export const SOUNDS: Record<FoleySound, { seconds: number; level: number; make: () => Synth }> = {
  whoosh: {
    seconds: 0.34, level: 0.22,
    make: () => { const low = smoother(), sub = smoother(); return (t, n) => { const e = Math.sin(Math.PI * Math.min(1, t / 0.32)) ** 2; const w = n(); return (low(w, 0.1 + 0.18 * e) - sub(w, 0.03)) * e; }; },
  },
  chopWood: {
    seconds: 0.4, level: 0.85,
    make: () => {
      const crack = smoother(), pitch = 0.92 + Math.random() * 0.16;
      return (t, n) => Math.sin(2 * Math.PI * 150 * pitch * t) * Math.exp(-t * 26) * 0.9
        + Math.sin(2 * Math.PI * 415 * pitch * t) * Math.exp(-t * 42) * 0.5
        + Math.sin(2 * Math.PI * 960 * pitch * t) * Math.exp(-t * 75) * 0.25
        + crack(n(), 0.55) * Math.exp(-t * 95) * 1.1 + crack(n(), 0.3) * Math.exp(-t * 20) * 0.1;
    },
  },
  chopStone: {
    seconds: 0.5, level: 0.6,
    make: () => (t, n) => (Math.sin(2 * Math.PI * 2310 * t) + 0.7 * Math.sin(2 * Math.PI * 3720 * t) + 0.4 * Math.sin(2 * Math.PI * 5480 * t)) * Math.exp(-t * 24) * 0.4
      + n() * Math.exp(-t * 130) * 0.9 + Math.sin(2 * Math.PI * 190 * t) * Math.exp(-t * 45) * 0.5,
  },
  chopSnow: {
    seconds: 0.35, level: 0.5,
    make: () => { const low = smoother(); return (t, n) => low(n(), 0.22) * Math.exp(-t * 17) * (0.6 + 0.4 * Math.random()) + Math.sin(2 * Math.PI * 70 * t) * Math.exp(-t * 28) * 0.4; },
  },
  // Fibres letting go one after another, faster and faster.
  creak: {
    seconds: 1.5, level: 0.5,
    make: () => {
      const low = smoother();
      let next = 0.02, since = 9, pitch = 300, force = 0;
      return (t, n) => {
        if (t > next) { since = 0; pitch = 180 + Math.random() * 420; force = 0.3 + 0.7 * Math.random(); next = t + (0.015 + Math.random() * 0.16) * (1.25 - t * 0.7); }
        since += 1 / 48000;
        return (Math.sin(2 * Math.PI * pitch * since) * 0.6 + low(n(), 0.4)) * Math.exp(-since * 70) * force * (0.35 + 0.65 * (t / 1.5));
      };
    },
  },
  // A long trunk and all its branches meeting deep snow.
  crash: {
    seconds: 2.2, level: 0.95,
    make: () => {
      const low = smoother(), air = smoother();
      return (t, n) => {
        const w = n();
        const twigs = Math.random() < 0.004 * Math.exp(-t * 2.2) ? (Math.random() - 0.5) * 2.4 : 0;
        return Math.sin(2 * Math.PI * (44 + 22 * Math.exp(-t * 9)) * t) * Math.exp(-t * 5) * 1.1
          + low(w, 0.07) * Math.exp(-t * 3.4) * 2.6 + air(w, 0.28) * Math.exp(-t * 2.4) * 0.45 + twigs;
      };
    },
  },
  thud: {
    seconds: 0.35, level: 0.55,
    make: () => { const low = smoother(); return (t, n) => Math.sin(2 * Math.PI * (72 + 40 * Math.exp(-t * 40)) * t) * Math.exp(-t * 19) + low(n(), 0.12) * Math.exp(-t * 22) * 0.9; },
  },
  // Something solid going into a body: felt more than heard.
  thump: {
    seconds: 0.32, level: 0.8,
    make: () => { const low = smoother(), pitch = 0.92 + Math.random() * 0.16; let phase = 0; return (t, n) => { phase += (pitch * (44 + 62 * Math.exp(-t * 34))) / 48000; return Math.sin(6.283 * phase) * Math.exp(-t * 15) * 1.1 + low(n(), 0.08) * Math.exp(-t * 34) * 1.3; }; },
  },
  // Dry hinges, then the weight of the door coming to rest.
  door: {
    seconds: 1, level: 0.4,
    make: () => {
      const wood = smoother(), body = smoother();
      let phase = 0;
      const pitch = 95 + Math.random() * 40;
      return (t, n) => {
        phase += (pitch * (1 + 0.5 * Math.sin(t * 5) + 0.2 * Math.sin(t * 31))) / 48000;
        const squeal = wood(phase % 1 < 0.12 ? 1 : -0.1, 0.35) * Math.sin(Math.PI * Math.min(1, t / 0.7)) * 0.5;
        const k = t - 0.72;
        return squeal + (k > 0 ? Math.sin(2 * Math.PI * 85 * k) * Math.exp(-k * 22) + body(n(), 0.2) * Math.exp(-k * 35) : 0);
      };
    },
  },
  clunk: {
    seconds: 0.3, level: 0.35,
    make: () => {
      const taps = [0, 0.045 + Math.random() * 0.03, 0.11 + Math.random() * 0.04].map((at) => ({ at, hz: 520 + Math.random() * 480 }));
      return (t) => taps.reduce((sum, { at, hz }) => sum + (t > at ? Math.sin(2 * Math.PI * hz * (t - at)) * Math.exp(-(t - at) * 70) : 0), 0);
    },
  },
  // A scatter of small dry snaps, a few of them hard. The steady burn underneath is FireBed.
  crackle: {
    seconds: 1.8, level: 0.6,
    make: () => {
      const low = smoother();
      let snap = 0, tone = 0.4, fade = 0.99;
      return (t, n) => {
        if (Math.random() < 0.0004) { snap = 0.2 + Math.random() ** 3 * 1.8; tone = 0.2 + Math.random() * 0.55; fade = 0.982 + Math.random() * 0.013; }
        snap *= fade;
        return low(n(), tone) * snap * Math.sin(Math.PI * Math.min(1, t / 1.8)) ** 0.4;
      };
    },
  },
  // Sap bursting: a hollow knock with a crack on the front.
  pop: {
    seconds: 0.22, level: 0.7,
    make: () => { const crack = smoother(), pitch = 260 + Math.random() * 240; return (t, n) => crack(n(), 0.6) * Math.exp(-t * 170) * 1.3 + Math.sin(2 * Math.PI * pitch * t * (1 - t * 0.8)) * Math.exp(-t * 55) * 0.6; },
  },
  flare: {
    seconds: 1.3, level: 0.6,
    make: () => { const low = smoother(), sub = smoother(); return (t, n) => { const e = Math.min(1, t * 7) * Math.exp(-t * 3.2); const w = n(); return (low(w, 0.03 + 0.12 * e) * 1.6 + sub(w, 0.008) * 3) * e * (1 + 0.35 * Math.sin(t * 70 + 9 * Math.sin(t * 13))); }; },
  },
  // A striker dragged across, then the flare catching with a rush.
  fizz: {
    seconds: 1.1, level: 0.5,
    make: () => { const low = smoother(), rough = smoother(); return (t, n) => { const w = n(), scrape = t < 0.13 ? rough(w, 0.5) * (0.5 + 0.5 * Math.sin(t * 900)) * 0.9 : 0, e = Math.max(0, Math.min(1, (t - 0.12) * 14)) * Math.exp(-(t - 0.12) * 2.6); return scrape + ((w - low(w, 0.25)) * 0.75 + low(w, 0.1) * 1.2) * e * (0.75 + 0.25 * Math.random()) * Math.min(1, (1.1 - t) * 6); }; },
  },
  hiss: {
    seconds: 1.4, level: 0.35,
    make: () => { const low = smoother(); return (t, n) => { const w = n(); return (w - low(w, 0.35)) * Math.min(1, t * 30) * Math.exp(-t * 3.4) * (0.7 + 0.3 * Math.random()); }; },
  },
  // Far thunder is all roll; close thunder tears first and rolls after.
  thunder: { seconds: 6.5, level: 0.8, make: () => rumble(6.5, false) },
  thunderClose: { seconds: 6, level: 0.95, make: () => rumble(6, true) },
  howl: {
    seconds: 3.6, level: 0.5,
    make: () => {
      const base = 0.88 + Math.random() * 0.3, air = smoother(), wobble = 4.5 + Math.random() * 1.5;
      let phase = 0;
      return (t, n) => {
        const rise = 1 - Math.exp(-t * 5), fall = Math.max(0, t - 2.3) / 1.3;
        phase += ((290 + 250 * rise - 190 * fall * fall) * base * (1 + 0.008 * Math.sin(t * wobble * 6.28) * Math.min(1, t))) / 48000;
        const p = phase * 2 * Math.PI;
        const voice = Math.sin(p) + 0.32 * Math.sin(2 * p) + 0.14 * Math.sin(3 * p) + 0.05 * Math.sin(4 * p);
        return (voice + air(n(), 0.12) * 0.25) * Math.min(1, t * 3.5) * Math.max(0, 1 - fall) ** 1.4;
      };
    },
  },
  // A blast of breath through wide nostrils.
  snort: { seconds: 0.5, level: 0.6, make: () => { const low = smoother(), body = smoother(), f = 0.16 + Math.random() * 0.06; return (t, n) => { const w = n(), e = Math.min(1, t * 60) * Math.exp(-t * 9) * (0.75 + 0.25 * Math.sin(t * 330)); return (low(w, f) * 1.5 + body(w, 0.04) * 1.4) * e; }; } },
  bleat: { seconds: 0.6, level: 0.4, make: () => { const base = 390 + Math.random() * 130, air = smoother(); let phase = 0; return (t, n) => { phase += (base * (1.15 - t * 0.55) * (1 + 0.035 * Math.sin(t * 150))) / 48000; const p = phase * 6.2832; return (Math.sin(p) + 0.5 * Math.sin(2 * p) + 0.35 * Math.sin(3 * p) + 0.2 * Math.sin(5 * p) + air(n(), 0.3) * 0.4) * 0.6 * Math.min(1, t * 40) * Math.max(0, 1 - t / 0.6) ** 1.2; }; } },
  // An elk: up through a groan to one thin note held, then off the end of it.
  bugle: { seconds: 3.4, level: 0.34, make: () => { const top = 1250 + Math.random() * 350, air = smoother(); let phase = 0; return (t, n) => { const rise = Math.min(1, t / 0.9), fall = Math.max(0, t - 2.6) / 0.8, f = t < 0.9 ? 260 + (top - 260) * rise * rise : top * (1 + 0.012 * Math.sin(t * 34)) * (1 - 0.6 * fall); phase += f / 48000; const p = phase * 6.2832; return (Math.sin(p) + 0.22 * Math.sin(2 * p) + (1 - rise) * 0.5 * Math.sin(3 * p) + air(n(), 0.25) * 0.3) * Math.min(1, t * 5) * Math.max(0, 1 - fall) ** 1.5; }; } },
  growl: { seconds: 1.6, level: 0.42, make: () => throat(74 + Math.random() * 16, 1.6, 0.16) },
  snarl: { seconds: 0.7, level: 0.62, make: () => throat(105 + Math.random() * 25, 0.7, 0.34) },
  yelp: {
    seconds: 0.42, level: 0.55,
    make: () => {
      const high = 820 + Math.random() * 180;
      let phase = 0;
      return (t) => {
        const second = t > 0.19, u = second ? t - 0.19 : t;
        phase += (high * (second ? 0.82 : 1) * (1.25 - 1.9 * u)) / 48000;
        const p = phase * 2 * Math.PI;
        return (Math.sin(p) + 0.4 * Math.sin(2 * p) + 0.2 * Math.sin(3 * p)) * Math.sin(Math.PI * Math.min(1, u / 0.18)) * (second ? 0.6 : 1);
      };
    },
  },
  bite: {
    seconds: 0.3, level: 0.75,
    make: () => { const low = smoother(), rip = smoother(); return (t, n) => { const w = n(); return low(w, 0.6) * Math.exp(-t * 130) + Math.sin(2 * Math.PI * 95 * t) * Math.exp(-t * 26) + rip(w, 0.25) * Math.exp(-(((t - 0.09) / 0.05) ** 2)) * 0.6; }; },
  },
  // The tower's generator, one beat of it; the hiss of an empty band; and someone, or something, on the other end.
  chug: { seconds: 0.42, level: 0.7, make: () => { const low = smoother(), rattle = band(1250 + Math.random() * 200, 6); return (t, n) => { const w = n(); return (Math.sin(2 * Math.PI * 58 * t) * 1.1 + Math.sin(2 * Math.PI * 117 * t) * 0.5) * Math.exp(-t * 11) + low(w, 0.09) * 1.6 * Math.exp(-t * 9) + rattle(w) * 0.18 * Math.exp(-t * 16); }; } },
  static: { seconds: 3.2, level: 0.4, make: () => { const a = band(1900, 0.8), b = band(700, 9), drift = Math.random() * 6; return (t, n) => { const w = n(), e = Math.min(1, t * 9) * Math.min(1, (3.2 - t) * 3); return (a(w) * (0.5 + 0.3 * Math.sin(t * 5 + drift)) + b(w) * 0.5 * Math.max(0, Math.sin(t * 2.3 + drift))) * e; }; } },
  voice: {
    seconds: 5.5, level: 0.55,
    make: () => {
      const talk = voiced(60, (t) => 118 + 22 * Math.sin(t * 3.1) + 14 * Math.sin(t * 7.7), [480, 1350, 2400], 0.2), tin = band(1300, 0.8), hiss = band(2100, 0.8);
      return (t, n) => { const said = Math.max(0, Math.sin(t * 11 + 3 * Math.sin(t * 1.9))) ** 0.6 * (Math.sin(t * 1.35) > -0.55 ? 1 : 0); return (tin(talk(t, n) * said) * 1.5 + hiss(n()) * 0.35) * Math.min(1, t * 6) * Math.min(1, (5.5 - t) * 3); };
    },
  },
  engine: { seconds: 1.1, level: 0.8, make: () => { const low = smoother(), f = 74 + Math.random() * 3; return (t, n) => { const p = (t * f) % 1, buzz = Math.exp(-p * 5) - 0.2; return (low(buzz, 0.22) * 1.3 + Math.sin(2 * Math.PI * f * 0.5 * t) * 0.4 + low(n(), 0.05) * 0.15) * Math.sin(Math.PI * Math.min(1, t / 1.1)) ** 0.8; }; } },
  // Snowmobile: cord off its spool, an engine that will not catch, metal meeting a tree, fuel going in.
  cord: { seconds: 0.75, level: 0.55, make: () => { const zip = band(1700, 1.6), low = smoother(); return (t, n) => { const w = n(), e = Math.sin(Math.PI * Math.min(1, t / 0.5)) ** 1.5, back = t > 0.5 ? Math.exp(-(t - 0.5) * 14) * 0.3 : 0, tick = ((t * lerpTo(30, 85, t / 0.4)) % 1) < 0.35 ? 1 : 0.25; return zip(w) * (e * tick + back) * 0.9 + low(w, 0.06) * e * tick * 1.5; }; } },
  cough: { seconds: 0.95, level: 0.6, make: () => { const low = smoother(), gaps = 8 + Math.random() * 3; return (t, n) => { const p = (t * gaps * (1 - t * 0.35)) % 1, e = Math.exp(-p * 7) * Math.exp(-t * 2.8); return (Math.sin(2 * Math.PI * 62 * t) * 0.9 + low(n(), 0.16) * 2) * e; }; } },
  // A starter turning over on a cold battery: a labouring whine, a knock with every stroke.
  crank: { seconds: 1.6, level: 0.5, make: () => { const low = smoother(), grit = band(1150, 5); let turn = 0, hum = 0; return (t, n) => { const pace = 7.5 - 3.4 * t, w = n(); turn += pace / 44100; hum += (62 + 58 * (1 - Math.abs((turn % 1) * 2 - 1)) * (1 - 0.3 * t)) / 44100; const stroke = Math.exp(-(turn % 1) * 6), e = Math.min(1, t * 30) * Math.min(1, (1.55 - t) * 6); return (Math.sin(hum * 6.283) * 0.34 + Math.sin(hum * 12.566) * 0.16 + low(w, 0.09) * stroke * 2.2 + grit(w) * (0.25 + 0.5 * stroke)) * Math.max(0, e); }; } },
  // A cheap car alarm, two horns a sour third apart, on a battery that is nearly done.
  alarm: { seconds: 0.62, level: 0.5, make: () => { const low = smoother(); return (t, n) => { const e = Math.min(1, t * 60) * Math.min(1, (0.5 - t) * 40), f = 1 - 0.03 * t, saw = (h: number) => ((t * h * f) % 1) * 2 - 1; return e <= 0 ? 0 : low(Math.tanh((saw(412) + saw(498) + 0.5 * saw(206)) * 1.6) + n() * 0.04, 0.42) * e * 0.6; }; } },
  // Three bars of an old waltz, from very far off, through a small speaker.
  /** An emergency transmitter with not much left in it: two thin falling chirps. */
  beacon: { seconds: 0.5, level: 0.16, make: () => (t) => { const u = t % 0.22; return t > 0.44 ? 0 : Math.sin(6.283 * (1900 - 2600 * u) * u) * Math.min(1, u * 200) * Math.exp(-u * 13); } },
  /** A ship's bell, cracked a little by the frost. */
  bell: { seconds: 3.2, level: 0.5, make: () => (t, n) => { let s = n() * Math.exp(-t * 160) * 0.5; for (const [f, a, d] of [[392, 0.5, 1.1], [786, 0.7, 1.5], [942, 0.45, 2.1], [1182, 0.4, 2.8], [1571, 0.3, 3.8], [2110, 0.2, 6]]) s += Math.sin(6.283 * f * t) * a * Math.exp(-t * d) * (1 + 0.12 * Math.sin(17 * t)); return s * 0.45 * Math.min(1, (3.2 - t) * 4); } },
  tune: { seconds: 8.4, level: 0.34, make: () => {
    const notes = [[0, 440], [0.6, 523.25], [1.2, 659.25], [2.1, 587.33], [2.7, 523.25], [3.3, 493.88], [4.2, 440], [4.8, 415.3], [5.4, 440], [6.3, 329.63]], bass = [220, 164.81, 146.83, 207.65], tin = band(1050, 1.1), hiss = band(2100, 0.7);
    return (t, n) => {
      let s = 0;
      for (const [at, f] of notes) { const d = t - at; if (d > 0 && d < 1.8) s += (Math.sin(6.2832 * f * d + 0.5 * Math.sin(35 * d)) + 0.35 * Math.sin(12.566 * f * d)) * Math.min(1, d * 30) * Math.exp(-d * 1.7) * 0.5; }
      const bar = Math.min(3, Math.floor(t / 2.1)), beat = Math.floor((t % 2.1) / 0.6), d = (t % 2.1) - beat * 0.6; s += Math.sin(6.2832 * bass[bar] * (beat ? 1.5 : 1) * d) * Math.exp(-d * 5) * 0.4;
      const fade = 0.55 + 0.45 * Math.sin(t * 0.9 + 1) , ends = Math.min(1, t * 3) * Math.min(1, (8.3 - t) * 1.5);
      return (tin(s) * 2.2 * fade + hiss(n()) * (0.5 - 0.3 * fade)) * Math.max(0, ends);
    };
  } },
  horn: { seconds: 0.95, level: 0.6, make: () => { const low = smoother(); return (t, n) => { const e = Math.min(1, t * 45) * Math.min(1, Math.max(0, 0.88 - t) * 30), saw = (h: number) => ((t * h) % 1) * 2 - 1; return low(Math.tanh((saw(349) + saw(440)) * 1.4) + n() * 0.03, 0.36) * e * 0.62; }; } },
  smash: { seconds: 1.1, level: 0.95, make: () => { const low = smoother(), a = band(820, 14), b = band(2350, 18), rattle = band(1500, 3); return (t, n) => { const w = n(); return low(w, 0.07) * 3 * Math.exp(-t * 12) + (a(w) * 1.6 + b(w)) * Math.exp(-t * 6) + rattle(w) * 0.7 * Math.exp(-t * 4) * (Math.sin(t * 95) > 0.5 ? 1 : 0.1); }; } },
  pour: { seconds: 1.7, level: 0.35, make: () => { const a = band(520, 5), b = band(980, 7); return (t, n) => { const w = n(), glug = 0.5 + 0.5 * Math.sin(t * 27 + Math.sin(t * 9)); return (a(w) * glug + b(w) * (1 - glug) * 0.8) * Math.min(1, t * 8) * Math.min(1, (1.7 - t) * 4); }; } },
  // People, muffled by a scarf: a low "hm?", a shout, a cry of pain. No words.
  mutter: { seconds: 0.6, level: 0.15, make: () => { const f = 98 + Math.random() * 34; return voiced(0.5, (t) => f * (1 + 0.28 * smooth(t / 0.4)), [320, 900, 2300], 0.1); } },
  shout: { seconds: 0.85, level: 0.33, make: () => { const f = 165 + Math.random() * 50; return voiced(0.7, (t) => f * (1 + 0.5 * Math.sin(Math.min(1, t / 0.45) * 2.4)), [620, 1250, 2600], 0.5); } },
  // His own, through his teeth: a full swing, and anything quicker.
  heave: { seconds: 0.5, level: 0.17, make: () => { const f = 118 + Math.random() * 20; return voiced(0.36, (t) => f * (1.2 - 0.9 * t), [480, 1020, 2400], 0.7); } },
  effort: { seconds: 0.35, level: 0.13, make: () => { const f = 125 + Math.random() * 20; return voiced(0.2, (t) => f * (1.15 - t), [450, 1000, 2350], 0.8); } },
  hurt: { seconds: 0.5, level: 0.28, make: () => { const f = 190 + Math.random() * 50; return voiced(0.38, (t) => f * (1.25 - 1.1 * t), [560, 1080, 2500], 0.6); } },
  // The dead still have human throats: see throat.ts.
  groan: { seconds: 2.4, level: 0.5, make: () => growl(2.3) },
  rasp: { seconds: 1.4, level: 0.62, make: () => roar(1.3) },
  dying: { seconds: 1.4, level: 0.62, make: () => roar(1.3) },
  pained: { seconds: 0.8, level: 0.62, make: () => roar(0.7) },
  retch: { seconds: 0.7, level: 0.6, make: () => retch(0.65) },
  scream: { seconds: 2, level: 0.62, make: () => shriek(1.9) },
  // Flat hands and forearms on heavy boards.
  beat: {
    seconds: 0.6, level: 0.75,
    make: () => {
      const low = smoother(), mid = band(210, 3), f = 74 + Math.random() * 16;
      let phase = 0;
      return (t, n) => { const w = n(); phase += (f * (1 + 0.7 * Math.exp(-t * 40))) / 48000; return Math.sin(6.283 * phase) * Math.exp(-t * 15) * 1.1 + low(w, 0.12) * Math.exp(-t * 26) * 2 + mid(w) * Math.exp(-t * 19) * 0.8; };
    },
  },
  glass: {
    seconds: 1.3, level: 0.55,
    make: () => {
      const bits = Array.from({ length: 26 }, () => ({ at: Math.random() ** 2 * 0.75, f: 2300 + Math.random() * 5200, fade: 18 + Math.random() * 40, size: 0.1 + Math.random() * 0.3 }));
      return (t, n) => n() * Math.exp(-t * 34) * 0.8 + bits.reduce((s, b) => (t < b.at ? s : s + Math.sin((t - b.at) * b.f * 6.283) * Math.exp(-(t - b.at) * b.fade) * b.size), 0);
    },
  },
  // Ice cracking off cloth.
  ice: {
    seconds: 0.9, level: 0.4,
    make: () => { const cracks = Array.from({ length: 11 }, () => ({ at: Math.random() * 0.75, size: 0.3 + Math.random() * 0.7 })), high = band(3100, 1.6); return (t, n) => high(cracks.reduce((s, c) => (t < c.at ? s : s + Math.exp(-(t - c.at) * 170) * c.size), 0) * n()) * 2.6; },
  },
  splat: { seconds: 0.4, level: 0.5, make: () => { const low = smoother(), wet = band(780, 1.4); return (t, n) => { const w = n(); return low(w, 0.1) * Math.exp(-t * 24) * 3 + wet(w) * Math.exp(-t * 17) * (0.6 + 0.4 * Math.sin(t * 150)) * 0.8; }; } },
  // Three calls a chickadee makes: a clear two-note whistle, thin quick notes, or its own name.
  chirp: {
    seconds: 1.25, level: 0.16,
    make: () => {
      const kind = Math.random(), base = 0.94 + Math.random() * 0.12, notes: { at: number; long: number; from: number; to: number; buzz: number; size: number }[] = [];
      if (kind < 0.36) notes.push({ at: 0.02, long: 0.38, from: 4050, to: 3930, buzz: 0, size: 1 }, { at: 0.48, long: 0.42, from: 3420, to: 3380, buzz: 0, size: 0.85 });
      else if (kind < 0.68) for (let i = 0, n = 2 + Math.floor(Math.random() * 4); i < n; i++) notes.push({ at: 0.02 + i * (0.13 + Math.random() * 0.05), long: 0.07, from: 7400 - Math.random() * 500, to: 6300, buzz: 0, size: 0.7 + Math.random() * 0.3 });
      else {
        notes.push({ at: 0.02, long: 0.06, from: 6900, to: 5200, buzz: 0, size: 0.7 }, { at: 0.11, long: 0.05, from: 6000, to: 4700, buzz: 0, size: 0.6 });
        for (let i = 0, n = 2 + Math.floor(Math.random() * 3); i < n; i++) notes.push({ at: 0.21 + i * 0.19, long: 0.15, from: 3700, to: 3560, buzz: 1, size: 0.9 });
      }
      let phase = 0;
      return (t) => {
        const n = notes.find((o) => t >= o.at && t < o.at + o.long);
        if (!n) return 0;
        const k = (t - n.at) / n.long;
        phase += ((n.from + (n.to - n.from) * k) * base) / 48000;
        const p = phase * 6.283, voice = n.buzz ? Math.sin(p + 2.2 * Math.sin(6.283 * 430 * t)) * 0.8 : Math.sin(p) + 0.06 * Math.sin(2 * p);
        return voice * Math.sin(Math.PI * k) ** 0.55 * n.size;
      };
    },
  },
  // A raven: hoarse, low, two or three at a time.
  croak: {
    seconds: 1.3, level: 0.4,
    make: () => {
      const calls = Array.from({ length: 2 + Math.floor(Math.random() * 2) }, (_, i) => 0.02 + i * 0.4), pitch = 185 + Math.random() * 40, nose = band(1150, 3), chest = band(620, 2.2), rough = smoother();
      let phase = 0;
      return (t, n) => {
        const at = calls.find((c) => t >= c && t < c + 0.27);
        if (at === undefined) return nose(0) * 0;
        const k = (t - at) / 0.27;
        phase += (pitch * (1.08 - 0.2 * k) * (1 + 0.12 * rough(n(), 0.03) * 6)) / 48000;
        const pulse = Math.exp(-(phase % 1) * 7) - 0.14 + n() * 0.08;
        return (nose(pulse) * 1.2 + chest(pulse)) * Math.sin(Math.PI * Math.min(1, k)) ** 0.5 * (0.75 + 0.25 * Math.sin(t * 6.283 * 31));
      };
    },
  },
  // A small flock going up.
  flutter: {
    seconds: 0.9, level: 0.3,
    make: () => { const low = smoother(), sub = smoother(); return (t, n) => { const w = n(); return (low(w, 0.25) - sub(w, 0.04)) * Math.max(0, Math.sin(t * 6.283 * (23 - 5 * t) + 1.5 * Math.sin(t * 40))) * Math.min(1, t * 14) * Math.exp(-t * 2.6); }; },
  },
  // A hard crack on top of a heavy boom, driven until it clips, then a long roll off the hills.
  shot: {
    seconds: 2.8, level: 1,
    make: () => {
      const body = smoother(), chest = smoother(), tail = smoother(), roll = smoother(), far = smoother();
      let phase = 0;
      return (t, n) => {
        const w = n();
        // Drops from a punch into a boom.
        phase += (46 + 105 * Math.exp(-t * 26)) / 48000;
        const boom = Math.sin(6.283 * phase) * Math.exp(-t * 7.5) * 1.7;
        const blast = body(w, 0.3) * Math.exp(-t * 24) * 3.2 + chest(w, 0.085) * Math.exp(-t * 9) * 4.6;
        const crack = w * Math.exp(-t * 260) * 1.6;
        const echo = (at: number, size: number) => (t > at ? size * Math.min(1, (t - at) * 25) * Math.exp(-(t - at) * 3.6) : 0);
        const air = tail(w, 0.05) * Math.exp(-t * 3.2) * 1.5 + far(roll(w, 0.045), 0.06) * (echo(0.24, 2.2) + echo(0.55, 1.5) + echo(0.98, 1));
        return Math.tanh((crack + blast + boom) * 1.5) + air * 0.55;
      };
    },
  },
  // A whip-crack and a long roll coming back off the hills.
  rifleShot: {
    seconds: 4.6, level: 1,
    make: () => {
      const body = smoother(), chest = smoother(), tail = smoother(), roll = smoother(), far = smoother();
      let phase = 0;
      return (t, n) => {
        const w = n();
        phase += (52 + 170 * Math.exp(-t * 34)) / 48000;
        const crack = w * Math.exp(-t * 170) * 3.4, blast = body(w, 0.42) * Math.exp(-t * 30) * 3.6 + chest(w, 0.1) * Math.exp(-t * 11) * 4.2;
        const echo = (at: number, size: number, fade: number) => (t > at ? size * Math.min(1, (t - at) * 14) * Math.exp(-(t - at) * fade) : 0);
        const hills = tail(w, 0.06) * Math.exp(-t * 2.4) * 1.3 + far(roll(w, 0.05), 0.07) * (echo(0.32, 3, 2.6) + echo(0.8, 2.4, 2) + echo(1.5, 1.8, 1.7) + echo(2.4, 1.1, 1.6));
        return Math.tanh((crack + blast + Math.sin(6.283 * phase) * Math.exp(-t * 9) * 1.5) * 1.7) + hills * 0.6;
      };
    },
  },
  // Up, back, forward, down.
  bolt: {
    seconds: 1.05, level: 0.6,
    make: () => {
      const up = clack(0.08, 0.02, [1700, 2900], 0.6), back = clack(0.34, 0.16, [820, 1600, 2600], 0.9), home = clack(0.72, 0.15, [900, 1750, 3000], 1), down = clack(0.88, 0.02, [1300, 2400], 0.8);
      return (t, n) => { const w = n(); return up(t, w) + back(t, w) + home(t, w) + down(t, w); };
    },
  },
  // A hammer on a nail, three times.
  knock: {
    seconds: 1.2, level: 0.5,
    make: () => { const low = smoother(); return (t, n) => { const k = t % 0.4, w = n(); return (Math.sin(6.283 * 240 * k) * Math.exp(-k * 42) + low(w, 0.3) * Math.exp(-k * 60) * 1.6 + Math.sin(6.283 * 2350 * k) * Math.exp(-k * 60) * 0.3) * (t < 1.15 ? 1 : 0); }; },
  },
  // Through a silencer: a dull thump and a breath of gas, with the slide going back and home over it.
  hushedShot: {
    seconds: 0.42, level: 0.5,
    make: () => {
      const body = smoother(), chest = smoother(), gas = smoother(), works = clack(0.05, 0.016, [1150, 2300, 3900], 0.4);
      let phase = 0;
      return (t, n) => {
        const w = n();
        phase += (70 + 90 * Math.exp(-t * 60)) / 48000;
        const thump = Math.sin(6.283 * phase) * Math.exp(-t * 34) * 0.8 + chest(w, 0.1) * Math.exp(-t * 32) * 3;
        return Math.tanh(thump + body(w, 0.3) * Math.exp(-t * 60) * 1.4) + (w - gas(w, 0.35)) * Math.exp(-t * 26) * 0.16 + works(t, w) * 0.4;
      };
    },
  },
  // The same on a rifle: more behind the thump, and the round still cracks as it goes, a little after and off among the trees.
  hushedRifle: {
    seconds: 0.75, level: 0.62,
    make: () => {
      const body = smoother(), chest = smoother(), gas = smoother(), tail = smoother(), works = clack(0.038, 0.016, [980, 2050, 3500], 0.45);
      let phase = 0;
      return (t, n) => {
        const w = n(), late = Math.max(0, t - 0.012);
        phase += (58 + 130 * Math.exp(-t * 52)) / 48000;
        const thump = Math.sin(6.283 * phase) * Math.exp(-t * 26) * 1.1 + chest(w, 0.12) * Math.exp(-t * 26) * 3.4;
        const crack = t > 0.012 ? (w - gas(w, 0.3)) * Math.exp(-late * 95) * 0.7 : 0;
        return Math.tanh(thump + body(w, 0.34) * Math.exp(-t * 48) * 1.7 + crack) + tail(w, 0.14) * Math.exp(-t * 8) * 0.28 + works(t, w) * 0.4;
      };
    },
  },
  // Shorter and sharper than the shotgun, with less weight under it.
  pistolShot: {
    seconds: 1.9, level: 0.85,
    make: () => {
      const body = smoother(), chest = smoother(), tail = smoother(), roll = smoother(), far = smoother();
      let phase = 0;
      return (t, n) => {
        const w = n();
        phase += (85 + 190 * Math.exp(-t * 45)) / 48000;
        const punch = Math.sin(6.283 * phase) * Math.exp(-t * 17) * 1.2;
        const blast = body(w, 0.5) * Math.exp(-t * 42) * 3 + chest(w, 0.16) * Math.exp(-t * 17) * 3.4, crack = w * Math.exp(-t * 330) * 2;
        const echo = (at: number, size: number) => (t > at ? size * Math.min(1, (t - at) * 30) * Math.exp(-(t - at) * 5) : 0);
        return Math.tanh((crack + blast + punch) * 1.5) + (tail(w, 0.09) * Math.exp(-t * 5) * 0.9 + far(roll(w, 0.07), 0.09) * (echo(0.2, 1.7) + echo(0.48, 1.1) + echo(0.85, 0.6))) * 0.5;
      };
    },
  },
  // Short and hard, since the next is on its heels, with only a little coming back off the trees.
  machineShot: {
    seconds: 0.85, level: 0.7,
    make: () => {
      const body = smoother(), chest = smoother(), tail = smoother(), works = clack(0.045, 0.02, [720, 1540, 2600], 0.35);
      let phase = 0;
      return (t, n) => {
        const w = n();
        phase += (62 + 170 * Math.exp(-t * 40)) / 48000;
        const crack = w * Math.exp(-t * 240) * 2.6, blast = body(w, 0.44) * Math.exp(-t * 40) * 3.3 + chest(w, 0.12) * Math.exp(-t * 19) * 3.8;
        return Math.tanh((crack + blast + Math.sin(6.283 * phase) * Math.exp(-t * 17) * 1.4) * 1.5) + works(t, w) + tail(w, 0.06) * Math.exp(-t * 5.5) * 0.55 * Math.min(1, (0.85 - t) * 6);
      };
    },
  },
  slide: { seconds: 0.22, level: 0.5, make: () => { const home = clack(0.02, 0.012, [980, 1850, 3100], 1.2); return (t, n) => home(t, n()); } },
  // Chk-chk: the forend scrapes back to a hard stop, then runs forward and locks. Timed to his hand.
  pump: {
    seconds: 0.72, level: 0.75,
    make: () => {
      const back = clack(0.185, 0.13, [610, 1130, 1870, 2950], 1), home = clack(0.45, 0.12, [740, 1390, 2280, 3500], 1.25), catchOff = clack(0.022, 0.012, [1500, 2600], 0.3);
      return (t, n) => { const w = n(); return back(t, w) + home(t, w) + catchOff(t, w); };
    },
  },
  // Loading. Every knock is LEAD (0.08 s) in, to land as his hands do: see gear/Firearm.ts.
  // The gun swung up into his other hand: a slap of glove on steel, sleeves, and the sling swivel ticking.
  gunShift: {
    seconds: 0.36, level: 0.5,
    make: () => { const palm = band(420, 0.8), rub = band(1500, 0.6), tick = clack(0.15, 0.01, [2300, 3700], 0.3), tock = clack(0.21, 0.01, [1900, 3300], 0.18); return (t, n) => { const w = n(), k = t - 0.08; return palm(w * (k > 0 ? Math.exp(-k * 55) : 0)) * 2.4 + rub(w) * 0.16 * Math.exp(-(((t - 0.12) / 0.07) ** 2)) + tick(t, w) + tock(t, w); }; },
  },
  // The catch goes in with a sharp click, and the magazine rasps down out of the well and comes free.
  magazineOut: { seconds: 0.4, level: 0.78, make: () => parts([clack(0.045, 0.008, [2100, 3400], 0.7), clack(0.08, 0.02, [980, 1850, 2900], 1), rasp(0.09, 0.15, 1900, 0.75), clack(0.245, 0.01, [720, 1500], 0.4)]) },
  clipOut: { seconds: 0.34, level: 0.72, make: () => parts([clack(0.05, 0.007, [2500, 3900], 0.7), clack(0.08, 0.015, [1350, 2500, 3800], 0.9), rasp(0.09, 0.11, 2900, 0.7)]) },
  boxOut: { seconds: 0.6, level: 0.85, make: () => parts([clack(0.03, 0.012, [1500, 2500], 0.6), clack(0.08, 0.03, [430, 940, 1700], 1.2), rasp(0.1, 0.16, 1300, 0.7), jingle(0.12, 0.35, 9, 0.35)]) },
  // Up into the well with a scrape, and a deep, final clack as it catches.
  magazineIn: { seconds: 0.36, level: 0.92, make: () => parts([rasp(0, 0.075, 1700, 0.8), clack(0.08, 0.05, [520, 1120, 2150], 1.5), clack(0.108, 0.01, [1700, 2900], 0.55), thunk(0.08, 150, 0.8)]) },
  clipIn: { seconds: 0.32, level: 0.86, make: () => parts([rasp(0, 0.075, 2700, 0.75), clack(0.08, 0.05, [800, 1650, 3000], 1.4), clack(0.102, 0.008, [2300, 3600], 0.5), thunk(0.08, 210, 0.5)]) },
  boxIn: { seconds: 0.55, level: 0.96, make: () => parts([rasp(0, 0.075, 1200, 0.7), clack(0.08, 0.05, [330, 720, 1480], 1.7), clack(0.15, 0.02, [1100, 2100], 0.8), thunk(0.08, 105, 1.2), jingle(0.09, 0.3, 7, 0.3)]) },
  // The heel of a gloved hand against the bottom of it.
  slap: { seconds: 0.26, level: 0.75, make: () => { const palm = band(620, 0.7); return ((ring) => (t, n) => { const w = n(), k = t - 0.08; return palm(w * (k > 0 ? Math.exp(-k * 70) : 0)) * 3 + ring(t, () => w); })(parts([clack(0.08, 0.004, [900, 1900], 0.7), thunk(0.08, 190, 0.8)])); } },
  // Drawn back against its spring to a stop, and let go to slam shut.
  slideBack: { seconds: 0.24, level: 0.7, make: () => parts([rasp(0, 0.075, 3000, 0.9), clack(0.08, 0.06, [1250, 2350, 3700], 1)]) },
  slideHome: { seconds: 0.3, level: 0.9, make: () => parts([clack(0.08, 0.035, [900, 1780, 3050], 1.6), clack(0.1, 0.004, [2600, 4100], 0.5), thunk(0.08, 230, 0.6)]) },
  boltHome: { seconds: 0.36, level: 0.95, make: () => parts([clack(0.045, 0.006, [2400, 3600], 0.45), clack(0.08, 0.03, [640, 1320, 2500], 1.7), thunk(0.08, 160, 0.8), hum(0.08, 1240, 0.12)]) },
  handleBack: { seconds: 0.34, level: 0.85, make: () => parts([rasp(0, 0.078, 1500, 1.1), clack(0.08, 0.075, [560, 1180, 2100], 1.3), thunk(0.08, 140, 0.6)]) },
  handleHome: { seconds: 0.42, level: 1, make: () => parts([clack(0.08, 0.05, [420, 930, 1900], 1.9), clack(0.115, 0.01, [1500, 2700], 0.6), thunk(0.08, 95, 1.3)]) },
  // A hand in the pouch: canvas, a flap, and what is in there knocking together.
  rummage: { seconds: 0.42, level: 0.5, make: () => parts([canvas(0.08, 0.1, 1), canvas(0.27, 0.06, 0.7), clack(0.11, 0.01, [1500, 2600], 0.35), clack(0.19, 0.01, [1250, 2300], 0.45)]) },
  beltRattle: { seconds: 0.7, level: 0.6, make: () => parts([canvas(0.09, 0.12, 0.8), jingle(0.08, 0.55, 22, 0.8)]) },
  shellDig: { seconds: 0.26, level: 0.36, make: () => parts([canvas(0.08, 0.06, 1), clack(0.09, 0.004, [780, 1500], 0.4), clack(0.14, 0.004, [860, 1700], 0.3)]) },
  // Thrown down: a soft crump in snow, or a clatter on boards.
  magazineDrop: { seconds: 0.32, level: 0.6, make: () => { const crump = band(700, 0.5); return ((ring) => (t, n) => { const w = n(); return crump(w * Math.exp(-t * 26)) * 1.5 + ring(t, () => w); })(parts([thunk(0.004, 130, 0.9), clack(0.01, 0.004, [1500, 2700], 0.35), clack(0.05, 0.004, [1900, 3100], 0.16)])); } },
  magazineClatter: { seconds: 0.5, level: 0.8, make: () => parts([clack(0.004, 0.003, [900, 1900, 3200], 1), clack(0.09, 0.003, [1150, 2300], 0.7), clack(0.15, 0.003, [1000, 2100], 0.45), clack(0.19, 0.003, [1250, 2500], 0.3), thunk(0.004, 170, 0.8)]) },
  // A shell pushed up past the lifter against the spring, and the catch snapping behind it.
  shell: { seconds: 0.3, level: 0.8, make: () => parts([rasp(0, 0.075, 1500, 0.8), clack(0.08, 0.05, [820, 1650, 2600], 1.3), clack(0.112, 0.008, [1900, 3100], 0.6), thunk(0.08, 240, 0.5)]) },
  dry: { seconds: 0.16, level: 0.48, make: () => { const snap = clack(0.012, 0.008, [1250, 2150, 3300], 1); return (t, n) => snap(t, n()); } },
  // Runners hissing over a stretch of snow.
  sled: {
    seconds: 0.9, level: 0.26,
    make: () => { const low = smoother(), sub = smoother(); return (t, n) => { const w = n(); return (low(w, 0.3) - sub(w, 0.05)) * Math.sin(Math.PI * Math.min(1, t / 0.9)) * (0.75 + 0.25 * Math.sin(t * 60 + 5 * Math.sin(t * 17))); }; },
  },
  cloth: {
    seconds: 0.75, level: 0.3,
    make: () => { const low = smoother(); return (t, n) => low(n(), 0.3) * (Math.exp(-(((t - 0.12) / 0.07) ** 2)) + 0.7 * Math.exp(-(((t - 0.42) / 0.1) ** 2))); },
  },
};
/** How many of each are made. */
export const VARIANTS = 3;
/** Real recordings, which take the place of the made-up sound they are named after. See voices/README.md. */
const RECORDED = import.meta.glob<string>('./voices/*.mp3', { eager: true, query: '?url', import: 'default' });

/** One-off sounds for actions, made at start-up like the footsteps. */
export class Foley {
  readonly output: GainNode;
  private buffers = {} as Record<FoleySound, AudioBuffer[]>;
  private last: Partial<Record<FoleySound, AudioBuffer>> = {};

  /** `made` is every sound there is, each as it comes. */
  constructor(private ctx: BaseAudioContext, private space: Space, made: Made<FoleySound>[], rate: number) {
    this.output = ctx.createGain();
    for (const name of Object.keys(SOUNDS) as FoleySound[]) this.buffers[name] = [];
    void Promise.all(made.map(async ({ name, out }) => { this.buffers[name].push(bufferOf(ctx, await out, rate)); })).then(() => this.bringRecorded());
  }

  /** Bring in the recordings, each made as loud as what it replaces so the balance of everything holds. */
  private async bringRecorded(): Promise<void> {
    const found = new Map<FoleySound, AudioBuffer[]>();
    await Promise.all(Object.entries(RECORDED).map(async ([path, url]) => {
      const name = path.split('/').pop()!.split('.')[0] as FoleySound;
      if (!(name in SOUNDS)) return console.warn(`No sound called ${name}: ${path}`);
      try {
        const buffer = await this.ctx.decodeAudioData(await (await fetch(url)).arrayBuffer()), was = this.buffers[name];
        const target = was.reduce((sum, b) => sum + loudest(b).body, 0) / was.length, { body, peak } = loudest(buffer);
        const gain = Math.min(target / Math.max(body, 1e-4), 0.98 / Math.max(peak, 1e-4)), data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] *= gain;
        found.set(name, [...(found.get(name) ?? []), buffer]);
      } catch (e) { console.warn(`Could not load ${path}`, e); }
    }));
    for (const [name, list] of found) this.buffers[name] = list;
  }

  /** Without a place it is his own: at his ears. `follow` keeps it with whatever is at `from` as that moves. */
  play(name: FoleySound, loudness: number, from?: Spot, follow = false): void {
    const made = this.buffers[name];
    // Still being made, in the first moments.
    if (!made.length) return;
    // Never the same one twice running, if there is a choice.
    const source = this.ctx.createBufferSource();
    let pick = Math.floor(Math.random() * made.length);
    if (made.length > 1 && made[pick] === this.last[name]) pick = (pick + 1) % made.length;
    source.buffer = this.last[name] = made[pick];
    source.playbackRate.value = 0.93 + Math.random() * 0.14;
    const gain = this.ctx.createGain();
    gain.gain.value = loudness;
    source.connect(gain);
    (from ? this.space.from(gain, from, follow ? source.buffer.duration * 1.1 : 0) : gain).connect(this.output);
    source.start();
  }
}

/** How loud the loudest quarter second is, and the highest point. */
function loudest(buffer: AudioBuffer): { body: number; peak: number } {
  const data = buffer.getChannelData(0), span = Math.floor(buffer.sampleRate / 4);
  let body = 0, peak = 0;
  for (let at = 0; at < data.length; at += span) {
    let sum = 0;
    for (let i = at; i < Math.min(data.length, at + span); i++) { sum += data[i] * data[i]; peak = Math.max(peak, Math.abs(data[i])); }
    body = Math.max(body, Math.sqrt(sum / span));
  }
  return { body, peak };
}

/** Several overlapping booms, each duller than the last. */
function rumble(seconds: number, close: boolean): Synth {
  const deep = smoother(), deeper = smoother(), tear = smoother();
  const booms = Array.from({ length: close ? 6 : 5 }, (_, i) => ({ at: (close ? 0.05 : 0.2) + i * (0.35 + Math.random() * 0.55), size: (0.5 + Math.random() * 0.7) * 0.86 ** i }));
  let crack = 0;
  return (t, n) => {
    const w = n();
    let swell = 0;
    for (const b of booms) if (t > b.at) swell += b.size * Math.min(1, (t - b.at) * (close ? 30 : 7)) * Math.exp(-(t - b.at) * 1.5);
    const roll = deeper(deep(w, 0.018), 0.03) * 15 * swell;
    if (!close) return roll * Math.min(1, (seconds - t) * 1.5);
    if (Math.random() < 0.004 * Math.exp(-t * 4)) crack = 1;
    crack *= 0.997;
    return (roll + tear(w, 0.45) * (crack * 0.7 + Math.exp(-t * 9)) * Math.exp(-t * 2.2) * 1.3) * Math.min(1, (seconds - t) * 1.5);
  };
}

/** A low, uneven rattle through a closed or open throat. */
function throat(pitch: number, seconds: number, open: number): Synth {
  const low = smoother(), mouth = smoother();
  let phase = 0;
  return (t, n) => {
    phase += (pitch * (1 + 0.09 * Math.sin(t * 21) + 0.05 * Math.sin(t * 47))) / 48000;
    const pulse = Math.exp(-(phase % 1) * 5) * (0.75 + 0.25 * Math.sin(t * 160));
    return mouth(pulse * 1.4 - 0.4 + low(n(), 0.5) * 0.55 * pulse, open) * Math.sin(Math.PI * Math.min(1, t / seconds)) ** 0.6;
  };
}

/**
 * Steel sliding on steel and stopping dead at `at` seconds. The scrape lasts `slide` seconds. `modes` are how the parts
 * ring, but they are held in a fist and die at once, so it clacks and does not chime.
 */
function clack(at: number, slide: number, modes: number[], size: number): (t: number, white: number) => number {
  const grit = band(2600, 0.9), hit = band(1900, 0.7), body = band(330, 1.1);
  const parts = modes.map((hz, i) => ({ hz: hz * (0.96 + Math.random() * 0.08), size: 0.34 / (1 + i * 0.35), fade: 75 + i * 30 }));
  let rough = 1;
  return (t, white) => {
    const k = t - at;
    if (Math.random() < 0.02) rough = 0.4 + Math.random();
    // Quickens as it goes.
    const moving = k < 0 && k > -slide ? ((k + slide) / slide) ** 1.4 * rough : 0;
    const struck = k >= 0 ? 1 : 0;
    // Metal bounces once, too soon after to hear as a second knock.
    const blow = struck * (Math.exp(-k * 150) + (k > 0.013 ? 0.45 * Math.exp(-(k - 0.013) * 170) : 0));
    const ring = struck ? parts.reduce((sum, m) => sum + m.size * Math.sin(6.283 * m.hz * k) * Math.exp(-k * m.fade), 0) : 0;
    return size * (grit(white * moving) * 0.42 + hit(white * blow) * 2.6 + body(white * struck * Math.exp(-k * 60)) * 1.1 + ring * 1.25 + struck * Math.sin(6.283 * 165 * k) * Math.exp(-k * 55) * 0.22);
  };
}

/** Several at once. */
function parts(all: ((t: number, white: number) => number)[]): Synth { return (t, n) => { const w = n(); let sum = 0; for (const part of all) sum += part(t, w); return sum; }; }
/** Metal dragged along metal for `long` seconds from `at`, catching as it goes. */
function rasp(at: number, long: number, hz: number, size: number): (t: number, white: number) => number {
  const grit = band(hz, 1.3), teeth = 150 + Math.random() * 60;
  return (t, w) => { const k = (t - at) / long; return grit(k > 0 && k < 1 ? w * Math.sin(Math.PI * k) ** 0.6 * (0.6 + 0.4 * Math.sin(6.283 * teeth * t)) : 0) * size; };
}
/** Weight behind a knock. */
const thunk = (at: number, hz: number, size: number) => (t: number): number => t < at ? 0 : Math.sin(6.283 * hz * (t - at)) * Math.exp(-(t - at) * 38) * size;
/** A spring left singing. */
const hum = (at: number, hz: number, size: number) => (t: number): number => t < at ? 0 : Math.sin(6.283 * hz * (t - at) + 2 * Math.sin(6.283 * 31 * (t - at))) * Math.exp(-(t - at) * 17) * size;
/** Heavy cloth pushed aside, thickest at `at`. */
function canvas(at: number, wide: number, size: number): (t: number, white: number) => number { const cloth = band(1100, 0.5); return (t, w) => cloth(w) * Math.exp(-(((t - at) / wide) ** 2)) * size * (0.75 + 0.25 * Math.sin(t * 190)); }
/** Loose brass knocking about, `many` times over `long` seconds. */
function jingle(at: number, long: number, many: number, size: number): (t: number) => number {
  const hits = Array.from({ length: many }, () => ({ at: at + Math.random() * long, hz: 2600 + Math.random() * 2600, size: 0.3 + Math.random() * 0.7 }));
  return (t) => { let sum = 0; for (const h of hits) { const k = t - h.at; if (k > 0 && k < 0.09) sum += Math.sin(6.283 * h.hz * k) * Math.exp(-k * 80) * h.size; } return sum * size; };
}

/** Lets through sound around one pitch. Higher `q` is narrower. */
function band(hz: number, q: number): (x: number) => number {
  const f = 2 * Math.sin((Math.PI * hz) / 48000);
  let low = 0, mid = 0;
  return (x) => { low += f * mid; mid += f * (x - low - mid / q); return mid; };
}

/** A one-pole low-pass: small amounts are dull, large amounts are bright. */
function smoother() {
  let y = 0;
  return (x: number, amount: number) => (y += (x - y) * amount);
}

/** Something on its way from the workshop. */
export interface Made<T> { name: T; out: Promise<Float32Array> }
export function bufferOf(ctx: BaseAudioContext, data: Float32Array, rate: number): AudioBuffer {
  const buffer = ctx.createBuffer(1, data.length, rate);
  buffer.getChannelData(0).set(data);
  return buffer;
}

export function samples({ seconds, level, make }: (typeof SOUNDS)[FoleySound], rate: number): Float32Array {
  const n = Math.floor(seconds * rate);
  const out = new Float32Array(n);
  const synth = make();
  const noise = () => Math.random() * 2 - 1;
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    out[i] = synth(t, noise) * Math.min(1, t * 1500) * Math.min(1, (seconds - t) * 40);
    peak = Math.max(peak, Math.abs(out[i]));
  }
  for (let i = 0; i < n; i++) out[i] *= level / peak;
  return out;
}

const smooth = (x: number) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
/** A human throat: a buzz at `pitch`, shaped by the mouth into a vowel, with breath and roughness as it strains. */
function voiced(seconds: number, pitch: (t: number) => number, mouth: number[], strain: number): (t: number, n: () => number) => number {
  const shapes = mouth.map((f) => band(f, 5)), scarf = smoother(), wobble = 5 + Math.random() * 3;
  let phase = 0;
  return (t, n) => {
    phase += (pitch(t) * (1 + 0.012 * Math.sin(t * wobble * 6.28) + strain * 0.05 * (n() - 0.0))) / 48000;
    const p = phase % 1, buzz = (p < 0.55 ? Math.sin((Math.PI * p) / 0.55) ** 2 : 0) - 0.27, air = n() * (0.05 + 0.12 * strain), source = buzz + air;
    const said = shapes[0](source) * 1.6 + shapes[1](source) * 0.9 + shapes[2](source) * 0.35, end = Math.max(0, 1 - t / seconds);
    return Math.tanh(scarf(said, 0.4) * (2.2 + 2 * strain)) * smooth(t / 0.05) * end ** 0.7;
  };
}
