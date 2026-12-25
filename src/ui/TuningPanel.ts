import GUI from 'three/examples/jsm/libs/lil-gui.module.min.js';
import { CONFIG } from '../config';
import { shared } from '../render/uniforms';
import type { DayCycle } from '../render/DayCycle';
import { FRONTS, type Weather, type WeatherKind } from '../render/Weather';
import { MOODS, type Mood } from '../render/Atmosphere';

interface Hooks {
  seed: string;
  loadSeed(seed: string): void;
  applyMood(mood: Mood | null): void;
  clock: DayCycle;
  weather: Weather;
  stats(): string;
  callWolves(): void;
  senses: { on: boolean };
}

/** Live sliders over the config. Values here are for trying out; keep the good ones in config.ts. */
export class TuningPanel {
  private gui = new GUI({ title: 'Tuning' });
  private info = { stats: '' };

  constructor(private hooks: Hooks) {
    const world = this.gui.addFolder('World');
    const state = { seed: hooks.seed, mood: CONFIG.atmosphere };
    const seed = world.add(state, 'seed').onFinishChange((s: string) => hooks.loadSeed(s));
    world.add({ random: () => { seed.setValue(Math.random().toString(36).slice(2, 8)); hooks.loadSeed(state.seed); } }, 'random').name('new random world');

    const day = this.gui.addFolder('Time of day');
    day.add(hooks.clock, 'hour', 0, 23.99).listen();
    day.add(CONFIG.time, 'dayMinutes', 0.5, 120).name('minutes per day');
    day.add(CONFIG.time, 'sunHeight', 8, 60).name('noon sun height');

    const sky = this.gui.addFolder('Weather');
    sky.add({ weather: 'changing' }, 'weather', ['changing', ...Object.keys(FRONTS)]).onChange((k: string) => hooks.weather.hold(k === 'changing' ? null : (k as WeatherKind)));
    sky.add(CONFIG.weather, 'clearMinutes', 0.5, 30).name('minutes between storms');
    sky.add(CONFIG.weather, 'stormMinutes', 0.5, 20).name('minutes a storm lasts');
    sky.add(CONFIG.weather, 'flash', 0, 1).name('lightning brightness');

    const mood = { ...(MOODS[state.mood] ?? MOODS.lowSun) };
    const look = this.gui.addFolder('Atmosphere');
    const push = () => hooks.applyMood(mood);
    look.add(state, 'mood', ['cycle', ...Object.keys(MOODS)]).onChange((m: string) => {
      const fixed = MOODS[m];
      if (fixed) Object.assign(mood, fixed);
      hooks.applyMood(fixed ? mood : null);
      for (const c of sliders) c.updateDisplay().show(!!fixed);
    });
    // These adjust a fixed mood, so they hide while the time of day is in charge.
    const sliders = [
      look.add(mood, 'elevation', 0, 80).name('sun height'),
      look.add(mood, 'azimuth', 0, 360).name('sun direction'),
      look.add(mood, 'sunPower', 0, 8).name('sun power'),
      look.add(mood, 'ambient', 0, 4).name('sky light'),
      look.add(mood, 'fogFar', 50, 250).name('fog distance'),
      look.add(mood, 'exposure', 0.2, 2),
      look.add(mood, 'clouds', 0, 1),
      look.add(mood, 'stars', 0, 1),
      look.add(mood, 'aurora', 0, 1),
      look.add(mood, 'snowfall', 0, 1),
      look.add(mood, 'wind', 0, 5),
    ];
    for (const c of sliders) c.onChange(push).show(state.mood in MOODS);

    look.add(shared.uFaceBlur, 'value', 0, 2).name('face blur');
    look.add(shared.uPaint, 'value', 0, 1).name('painted look');
    look.add(shared.uPaintWorld, 'value', 0, 1).name('painted world');

    const cam = this.gui.addFolder('Camera');
    cam.add(CONFIG.camera, 'followTurn', 0.3, 6).name('follow speed');
    cam.add(CONFIG.camera, 'sensitivity', 0.0005, 0.008).name('mouse speed');
    cam.add(CONFIG.player, 'headTurn', 0.5, 2.5).name('head turn');
    cam.add(CONFIG.camera, 'aimDistance', 0.3, 1).name('right-click zoom');
    cam.add(CONFIG.camera, 'lookUp', 0, 80).name('look up limit');
    cam.add(CONFIG.camera, 'lookSmoothing', 2, 25).name('look smoothing');
    cam.add(CONFIG.camera, 'lookDrift', 0, 0.8).name('look drift');
    cam.add(CONFIG.camera, 'shoulder', 0, 0.6).name('shoulder offset');
    cam.add(CONFIG, 'targetCue', 0, 1).name('target cue');
    cam.add(CONFIG.camera, 'lookSettle', 0.5, 8).name('drift settle');
    cam.add(CONFIG.camera, 'lookSway', 0, 4).name('walking sway');
    cam.add(CONFIG.aimDot, 'size', 0, 20).name('dot size');
    cam.addColor(CONFIG.aimDot, 'color').name('dot colour');
    cam.addColor(CONFIG.aimDot, 'onDark').name('dot on dark');
    cam.add(CONFIG.camera, 'pitchNear', 4, 60).name('angle, zoomed in');
    cam.add(CONFIG.camera, 'pitchFar', 10, 80).name('angle, zoomed out');
    cam.add(CONFIG.camera, 'frameAhead', 0, 0.5).name('look ahead');
    cam.add(CONFIG.camera, 'beside', 0, 2).name('to one side');
    cam.add(shared.uWindow.value, 'x', 0, 4).name('window, clear');
    cam.add(shared.uWindow.value, 'y', 0.2, 6).name('window, edge');

    const dead = this.gui.addFolder('The dead');
    dead.add(CONFIG.zombies, 'enabled').name('about');
    dead.add(CONFIG.zombies, 'nearHome', 0, 2).name('near home');
    dead.add(CONFIG.zombies, 'farOut', 0, 4).name('far out');
    dead.add(CONFIG.zombies, 'chase', 0.5, 4).name('chasing speed');
    dead.add(CONFIG.zombies, 'fast', 0, 1).name('share that run');
    dead.add(CONFIG.zombies, 'bite', 0, 0.5);
    const lamp = this.gui.addFolder('Headlamp');
    lamp.add(CONFIG.headlamp, 'light', 0, 400).name('brightness');
    lamp.add(CONFIG.headlamp, 'width', 10, 110);
    lamp.add(CONFIG.headlamp, 'softness', 0, 1);
    lamp.add(CONFIG.headlamp, 'range', 10, 150);

    const wild = this.gui.addFolder('Wolves');
    wild.add(CONFIG.wolves, 'enabled');
    wild.add({ call: () => hooks.callWolves() }, 'call').name('call a pack now');
    wild.add(CONFIG.wolves, 'pack', 1, 6, 1).name('pack size');
    wild.add(CONFIG.wolves, 'between', 30, 900).name('seconds between packs');
    wild.add(CONFIG.wolves, 'bite', 0, 1).name('bite damage');

    const sense = this.gui.addFolder('Senses');
    sense.add(hooks.senses, 'on').name('show noise and sight');
    sense.add(CONFIG.senses, 'seeByDay', 5, 120).name('seen by day');
    sense.add(CONFIG.senses, 'seeByNight', 2, 60).name('seen by night');
    sense.add(CONFIG.senses, 'stormCovers', 0, 1).name('storm covers noise');

    const audio = this.gui.addFolder('Sound');
    audio.add(CONFIG.audio, 'master', 0, 1.5);
    audio.add(CONFIG.audio, 'wind', 0, 1.5);
    audio.add(CONFIG.audio, 'footsteps', 0, 1.5);
    audio.add(CONFIG.audio, 'actions', 0, 1.5);
    audio.add(CONFIG.audio, 'fire', 0, 1.5);
    audio.add(CONFIG.audio, 'rain', 0, 1.5);

    const move = this.gui.addFolder('Player');
    move.add(CONFIG.player, 'walkSpeed', 0.5, 4);
    move.add(CONFIG.player, 'runSpeed', 2, 12);
    move.add(CONFIG.player, 'acceleration', 1, 20);
    move.add(CONFIG.player, 'turnSpeed', 2, 20);
    move.add(CONFIG.player, 'snowDrag', 0, 0.9);
    move.add(CONFIG.player, 'backSpeed', 0.3, 1);
    move.add(CONFIG.player, 'sideSpeed', 0.3, 1);
    move.add(CONFIG.player, 'swingSeconds', 0.6, 2.5);

    this.gui.add(this.info, 'stats').disable().listen();
    this.gui.hide();
  }

  toggle(): void { this.gui.show(this.gui._hidden); }

  update(): void {
    if (!this.gui._hidden) this.info.stats = this.hooks.stats();
  }
}
