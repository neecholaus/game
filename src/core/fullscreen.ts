/** Filling the screen. Browsers only allow it from a click or a key press, so it cannot be kept between visits. */
type KeyLock = { lock?(keys: string[]): Promise<void>; unlock?(): void };
const keyboard = (navigator as Navigator & { keyboard?: KeyLock }).keyboard;

export const canFill = document.fullscreenEnabled === true;
export const isFull = (): boolean => document.fullscreenElement !== null;

export async function toggleFull(): Promise<void> {
  try {
    if (isFull()) return await document.exitFullscreen();
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    // Where the browser allows it, Escape goes on pausing the game, and holding it down leaves full screen.
    await keyboard?.lock?.(['Escape']);
  } catch { /* the browser would not have it, so it stays as it was */ }
}
document.addEventListener('fullscreenchange', () => { if (!isFull()) keyboard?.unlock?.(); });
/** Told however it changes, by the button or by the browser. */
export const onFull = (then: () => void): void => document.addEventListener('fullscreenchange', then);
