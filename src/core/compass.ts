const NAMES = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
/** The nearest of eight directions. North is towards -Z, as on the map. */
export function compass(dx: number, dz: number): string { return NAMES[Math.round(((Math.atan2(dx, -dz) / (Math.PI * 2)) * 8 + 8) % 8) % 8]; }
/** Roughly how far, in words. */
export function howFar(metres: number): string { return metres < 320 ? 'not far' : metres < 650 ? 'a fair walk' : 'a long way'; }
