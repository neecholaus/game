/** The first thing to run. Building the world leaves the page no time to draw, so the loading ring has to be on screen before it begins. */
let gone = false;
const once = (): void => { if (!gone) { gone = true; void import('./main'); } };
requestAnimationFrame(() => requestAnimationFrame(once));
setTimeout(once, 250); // a page in the background is never drawn
export {};
