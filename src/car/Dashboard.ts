import type { Vector3 } from 'three';
import { CONFIG } from '../config';
import { num } from '../game/Save';
import type { Does } from '../vehicles/Garage';
import type { Car } from './Car';

export type DashSound = 'static' | 'tune' | 'voice' | 'horn' | 'cloth' | 'clunk';
const { partner, children: [elder, younger] } = CONFIG.family;

/** What the radio does once it is on: how long each thing lasts, and what is said. */
const DIAL: { sound: DashSound; seconds: number; loud: number; lines?: string[] }[] = [
  { sound: 'static', seconds: 3, loud: 0.5 }, { sound: 'tune', seconds: 8.6, loud: 0.5 }, { sound: 'static', seconds: 2.8, loud: 0.6 },
  { sound: 'voice', seconds: 9, loud: 0.8, lines: ['“…if you can hear this, you are not alone. Stay where you are.”', '“Tell us how many of you there are.”'] },
  { sound: 'static', seconds: 3, loud: 0.4 },
];
const MESSAGE = [
  `“It’s me. We left the road at the leaning mailbox and took the old track. ${elder} is counting the posts. ${younger} has lost a mitten already.”`,
  '“The stove is lit. Go slowly, it is only trees.”',
  '“Hang on, there is someone coming up the track. I think it is the people from the radio—”',
  'The phone says 3%.',
];

/** Everything within reach of the driver's seat that does nothing to help him leave: the radio, her message, the horn, the children's things. */
export class Dashboard {
  private dial = -1;
  private dialLeft = 0;
  /** Seconds until the phone dies. */
  private phone = CONFIG.car.phoneLasts;
  private heard = false;
  /** Seconds the horn has left, wedged down, and until its next blast. */
  private wedged = 0;
  private blast = 0;
  /** Seconds in which a second press wedges it. */
  private offer = 0;
  /** He has their things with him, and who has been given theirs. */
  taken = false;
  onSound: (what: DashSound, at: Vector3, loudness: number) => void = () => {};
  onNoise: (what: 'horn' | 'lid') => void = () => {};
  say: (...lines: string[]) => void = () => {};
  notify: (text: string) => void = () => {};
  /** A tin to hold the horn down with. */
  spare: () => boolean = () => false;
  useTin: () => void = () => {};
  giveTin: () => void = () => {};

  constructor(private car: Car) { car.extras = () => this.inside(); }
  enter(): void { this.dial = -1; this.phone = CONFIG.car.phoneLasts; this.heard = this.taken = false; this.wedged = this.blast = this.offer = 0; this.show(); }
  private show(): void { this.car.model.drawing.visible = this.car.model.toy.visible = !this.taken; }

  private inside(): Does[] {
    const does = (key: string, hint: string, run: () => void): Does => ({ key, code: `Key${key}`, hint, distance: 0, run }), out: Does[] = [];
    if (this.car.battery > 0.11) out.push(does('T', this.dial < 0 ? 'Radio' : 'Radio off', () => { if (this.dial < 0) this.tune(0); else { this.dial = -1; this.onSound('clunk', this.car.position, 0.25); } }));
    if (this.phone > 0) out.push(does('E', this.heard ? 'Hear it again' : `${partner}’s message`, () => { this.heard = true; this.dial = -1; this.say(...MESSAGE); }));
    if (this.wedged > 0) out.push(does('H', 'Pull the tin out', () => { this.wedged = 0; this.giveTin(); }));
    else if (this.car.battery > 0.11) out.push(does('H', this.offer > 0 && this.spare() ? 'Wedge it down with a tin' : 'Horn', () => this.press()));
    if (!this.taken) out.push(does('X', 'Take the children’s things', () => { this.taken = true; this.show(); this.onSound('cloth', this.car.position, 0.6); this.say(`${elder}’s picture, and ${younger}’s bear. They will want them.`); }));
    return out;
  }
  private tune(n: number): void {
    const s = DIAL[n];
    if (!s) { this.dial = -1; return; }
    this.dial = n; this.dialLeft = s.seconds;
    this.onSound(s.sound, this.car.position, s.loud);
    if (s.lines) this.say(...s.lines);
  }
  private press(): void {
    if (this.offer > 0 && this.spare()) { this.useTin(); this.wedged = CONFIG.car.hornLasts; this.blast = 0; this.offer = 0; return; }
    this.sound();
    this.offer = 5;
  }
  private sound(): void { this.onSound('horn', this.car.position, 1); this.onNoise('horn'); this.car.battery = Math.max(0.1, this.car.battery - 0.005); }

  update(dt: number): void {
    this.phone = Math.max(0, this.phone - dt);
    this.offer -= dt;
    if (this.dial >= 0 && !this.car.seated && this.car.position.distanceTo(this.car.listener) > 14) this.dial = -1;
    if (this.dial >= 0 && (this.dialLeft -= dt) <= 0) this.tune(this.dial + 1);
    if (this.wedged <= 0) return;
    this.wedged -= dt;
    if ((this.blast -= dt) <= 0) { this.blast = 1.05; this.sound(); }
    if (this.car.battery <= 0.1) this.wedged = 0;
  }
  save() { return { phone: this.phone, heard: this.heard, wedged: this.wedged, taken: this.taken }; }
  load(s: ReturnType<Dashboard['save']> | null): void {
    if (s) { this.phone = num(s.phone); this.heard = s.heard === true; this.wedged = num(s.wedged); this.taken = s.taken === true; }
    this.show();
  }
}
