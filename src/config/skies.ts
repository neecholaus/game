/** Time, weather and winter. Units are metres, seconds and degrees. */
export const skies = {
  atmosphere: 'cycle', // or the name of a mood in render/Atmosphere.ts to stay in it
  weather: {
    changes: true, // false keeps whatever weather it is
    clearMinutes: 3.5, // between storms, give or take
    stormMinutes: 2.6,
    rollIn: 32, // seconds to arrive or clear
    odds: { wind: 3, snow: 4, rain: 2, thunder: 2 }, // how often each comes, against the others
    moonlit: 0.6, moonlitMinutes: 6, // chance of a yellow moon, stars and thin wisps of cloud, as a clear night falls or a storm passes in the dark; and how long it stays
    flash: 1, // brightness of lightning; lower it if the flashes bother you
  },
  /** One curve, from 0 on the first day to 1 on day `fullDay`, drives everything here. The numbers are how things stand at 1. */
  winter: {
    enabled: true,
    mildDays: 1, // days before it begins to turn
    fullDay: 8,
    creeps: 0.25, // how much further it goes in the end
    colder: 0.45, // extra heat lost out of doors, and in
    bleaker: 0.85, // share of a still day's warmth that is gone
    stormsLonger: 0.7, clearShorter: 0.35, // extra, and share lost
    lessRain: 0.8, // share of the rain and thunder that turns to snow
    darker: 1.5, // hours lost at each end of the day
    /** The dead near the cabin: how many to a square, and how far out it stays quiet, against `zombies.nearHome` and `gentleTo`. */
    nearHome: 0.75, gentleTo: 45,
    visitor: 2.4, // times likelier that one comes by in the night
    /** A great storm, with hours of warning in the sky, the wind and the birds, and never a word on screen. Times are game hours. */
    great: { first: [38, 60], between: [54, 80], breaks: [13, 17], warns: 4, lasts: 5, putOff: 20, bites: 1.9 },
  },
  time: {
    dayMinutes: 30, // real minutes for a whole day and night
    startHour: 13, // seven or eight minutes of daylight, then the whole night; 9 is mid-morning
    sunrise: 7,
    sunset: 19,
    sunHeight: 28, // degrees above the horizon at its highest
    moonHeight: 42,
    swing: 78, // degrees east and west of south where they rise and set
  },
};
