/** Camera, picture and sound. Units are metres, seconds and degrees. */
export const picture = {
  /** Brush strokes and stepped light on people and animals: 0 plain, 1 full. */
  paintWorld: 0.45, // the same on trees, rocks and buildings
  paint: 1,
  faceBlur: 1, // how far the face of anyone living is smeared, as on the news. 0 turns it off
  /** Black over anything bright, white once what is behind it is darker than `darkBelow` (0 black, 1 white). */
  aimDot: { size: 3, line: 1.1, darkBelow: 0.4 },
  camera: {
    fov: 32,
    /** Over the shoulder, inside a shelter. */
    /** Behind his shoulder in the car. */
    cab: { fov: 62, distance: 1.1, height: 1.12, aside: 0.17, pitch: 2 },
    /** Over his shoulder into the back of the car. */
    peer: { fov: 60, distance: 0.75, height: 1.72, aside: 0.5, pitch: 27 },
    indoors: {
      fov: 56,
      distance: 1.25,
      height: 1.56, // of the point the camera swings round, above the floor
      aside: 0.36, // metres to one side of him
      pitch: 6, // degrees below level at rest
      ease: 4.5, // how briskly it moves in and out
      nearest: 0.15, // metres, with his back right up against something
    },
    /** Looking along a raised gun. */
    sights: { fov: 44, distance: 0.44, height: 1.53, aside: 0.27, pitch: 2, ease: 8, comesIn: 15, firm: 0.08, pastBack: 0.45, lyingIn: 0.3, lyingOut: 1.05, lyingUp: 0.06 }, // what is slung on his back is left out of the picture once the camera is within the last of these of him
    /** Lying down: shares of the usual height, distance and downward angle. */
    prone: { height: 0.5, close: 0.36, distance: 0.7, pitch: 0.7 },
    falling: 0.42, // share of the usual distance while he falls from a height
    climbs: 12, // degrees it will rise to see over a hill behind him; for anything steeper it comes in close instead
    minDistance: 4.5,
    maxDistance: 34,
    startDistance: 8.5, // how far back it stands; scrolling changes it from there
    beside: 0.85, // metres it stands to one side of him at that distance, and it stays there
    pitchNear: 11, // degrees below horizontal when zoomed right in
    pitchFar: 30, // and when zoomed right out
    frameAhead: 0.11, // aims past the player, as a share of zoom distance; 0 centres them
    sensitivity: 0.0024, // mouse look, radians per pixel
    aimDistance: 0.35, // holding right click brings the camera in to this share of its distance
    aimNearest: 2.1, // but no closer than this, in metres
    aimFov: 26, // and narrows the view to this, for a longer look
    aimSensitivity: 0.5, // and slows the mouse by this much
    lookUp: 50, // degrees above the horizon the view can tilt
    lookDown: 65,
    lookSmoothing: 9, // lower is heavier
    lookDrift: 0.3, // furthest the player slides in a turn, as a share of the way to the screen edge
    shoulder: 0.1, // how far to one side they may stay afterwards, as the same kind of share
    recentreAfter: 10, // seconds without much sideways looking before they ease back to the middle
    recentreIgnores: 6, // degrees per second that count as not looking round
    crossTurn: 14, // degrees of looking round that carry him all the way from one side to the other
    crossAfter: 3, // degrees the other way after which he goes on across by himself
    crossForgets: 2, // how soon that is forgotten once the view is still
    crossCarries: 3.2, crossEase: 8, // how briskly he goes on across after a look, and when Q asks for it
    lookSettle: 2.6, // how briskly they ease back from a big turn
    /** Looking down, the camera goes round him rather than sliding him across: from this many degrees below rest to this many, how much of the slide it gives up, and how much further off it stands. */
    downTurns: { from: 2, full: 34, holds: 0.95, wider: 1.35 },
    lookSway: 1, // camera movement from walking and running
    windowInner: 0.8, // see-through window around a hidden player, in metres
    windowOuter: 2.1,
    /** At a run, and at speed on a snowmobile: shares of the usual distance and downward angle, and the height on him the middle
     *  of the view may come down to, in metres. It is 1.8 otherwise, just over his head. */
    running: { distance: 0.72, pitch: 0.35, middle: 1.15 },
    riding: { distance: 0.72, pitch: 0.35, middle: 1.25 },
    ridesAlong: 0.9, // share of a snowmobile's turns that the view goes along with
    startShoulder: 'right' as 'left' | 'right', // the one the camera looks over until Q swaps it
    follow: 5,
    lookAhead: 0.2, // seconds ahead of him it aims. 1 / follow keeps it level with him; more slides it over his head at speed
  },
  leaves: { most: 900, onSnow: 0.12 }, // blowing by in autumn country, 0 for none; and the share of that out on the snow. Takes a reload
  render: {
    smoothing: 2, // samples taken along every edge: 4 is smoother and slower, 0 is jagged. Takes a reload
    maxPixelRatio: 1.75,
    minPixelRatio: 0.9, // sharpness it may drop to when frames run slow
    targetFps: 60,
    shadowSize: 3072,
    shadowRange: 58,
    snowflakes: 9000, // in the worst blizzard
    raindrops: 5200,
    footprints: 1600,
  },
  audio: { master: 0.8, wind: 0.55, footsteps: 0.5, actions: 0.6, fire: 0.6, rain: 0.5, engine: 0.26 }, // per-area levels are in audio/soundscapes.ts
};
