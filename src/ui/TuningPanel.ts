import GUI from 'three/examples/jsm/libs/lil-gui.module.min.js';
import { CONFIG } from '../config';
import { shared } from '../render/uniforms';
import { MOODS, type Mood } from '../render/Atmosphere';

interface Hooks {
  seed: string;
  loadSeed(seed: string): void;
  applyMood(mood: Mood): void;
  stats(): string;
  callWolves(): void;
}

/** Live sliders over the config. Values here are for trying out; keep the good ones in config.ts. */
export class TuningPanel {
  private gui = new GUI({ title: 'Tuning' });
  private info = { stats: '' };

  constructor(private hooks: Hooks) {
    const world = this.gui.addFolder('World');
    const state = { seed: hooks.seed, mood: CONFIG.atmosphere as string };
    const seed = world.add(state, 'seed').onFinishChange((s: string) => hooks.loadSeed(s));
    world.add({ random: () => { seed.setValue(Math.random().toString(36).slice(2, 8)); hooks.loadSeed(state.seed); } }, 'random').name('new random world');

    const mood = { ...MOODS[state.mood] };
    const look = this.gui.addFolder('Atmosphere');
    const push = () => hooks.applyMood(mood);
    look.add(state, 'mood', Object.keys(MOODS)).onChange((m: string) => {
      Object.assign(mood, MOODS[m]);
      push();
      look.controllersRecursive().forEach((c) => c.updateDisplay());
    });
    look.add(mood, 'elevation', 5, 80).name('sun height').onChange(push);
    look.add(mood, 'azimuth', 0, 360).name('sun direction').onChange(push);
    look.add(mood, 'sunPower', 0, 8).name('sun power').onChange(push);
    look.add(mood, 'ambient', 0, 4).name('sky light').onChange(push);
    look.add(mood, 'fogFar', 50, 250).name('fog distance').onChange(push);
    look.add(mood, 'exposure', 0.2, 2).onChange(push);
    look.add(mood, 'clouds', 0, 1).onChange(push);
    look.add(mood, 'stars', 0, 1).onChange(push);
    look.add(mood, 'aurora', 0, 1).onChange(push);
    look.add(mood, 'snowfall', 0, 1).onChange(push);
    look.add(mood, 'wind', 0, 5).onChange(push);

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
    cam.add(CONFIG.camera, 'pitchNear', 4, 60).name('angle, zoomed in');
    cam.add(CONFIG.camera, 'pitchFar', 10, 80).name('angle, zoomed out');
    cam.add(CONFIG.camera, 'frameAhead', 0, 0.5).name('look ahead');
    cam.add(shared.uWindow.value, 'x', 0, 4).name('window, clear');
    cam.add(shared.uWindow.value, 'y', 0.2, 6).name('window, edge');

    const wild = this.gui.addFolder('Wolves');
    wild.add(CONFIG.wolves, 'enabled');
    wild.add({ call: () => hooks.callWolves() }, 'call').name('call a pack now');
    wild.add(CONFIG.wolves, 'pack', 1, 6, 1).name('pack size');
    wild.add(CONFIG.wolves, 'between', 30, 900).name('seconds between packs');
    wild.add(CONFIG.wolves, 'bite', 0, 1).name('bite damage');

    const audio = this.gui.addFolder('Sound');
    audio.add(CONFIG.audio, 'master', 0, 1.5);
    audio.add(CONFIG.audio, 'wind', 0, 1.5);
    audio.add(CONFIG.audio, 'footsteps', 0, 1.5);
    audio.add(CONFIG.audio, 'actions', 0, 1.5);
    audio.add(CONFIG.audio, 'fire', 0, 1.5);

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
