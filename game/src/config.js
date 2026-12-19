// Saltline Courier — shared constants, palette and deterministic helpers.
// Golden-hour island palette: deep teal sea, warm sand, coral aircraft,
// brass instruments. No purple gradients, no emoji: the look is a printed
// seaplane poster crossed with a lit brass-and-glass instrument panel.

export const VIEW = { width: 1280, height: 480 };
export const WORLD = {
  seaLevel: 0,
  ceiling: 620,          // metres; soft cap, engine fades above it
  fogNear: 900,
  fogFar: 5200,
  gridStep: 90,          // terrain mesh spacing in metres
  gridRadius: 26,        // mesh half-extent in cells around the camera
};

export const PALETTE = {
  skyTop: '#4a9db8', skyMid: '#9fc6bd', skyLow: '#f7cf92', sun: '#fff3cf',
  seaDeep: '#1d7183', seaShallow: '#3aa39b', foam: '#e8f3e9',
  sand: '#eed29c', grass: '#6fae5f', grassDry: '#a8ba68',
  forest: '#417a52', rock: '#7d7a6e', rockHigh: '#a49a86', snow: '#f4efe2',
  runway: '#3c4147', runwayMark: '#f5efdc', taxi: '#7d8069',
  townWall: '#e8dcc4', townRoof: '#b5543c', townRoof2: '#7d8b8a',
  hull: '#f3ead8', hullStripe: '#c84b32', wing: '#e4572e', trim: '#274156',
  brass: '#c9a24b', panel: '#1c262e', panelEdge: '#0e151b',
  hudGreen: '#9fe8b0', hudAmber: '#ffc857', hudRed: '#ff6b57',
  hudInk: '#eaf6ec', hudDim: 'rgba(234,246,236,0.55)',
  ringNext: '#ffd166', ringDone: '#7fd08a', ringLater: 'rgba(255,209,102,0.35)',
};

export const FLIGHT = {
  stallSpeed: 26,        // m/s; below this the wing quits
  rotateSpeed: 34,       // m/s; pitch authority lifts the nose
  maxSpeed: 92,
  cruiseThrottle: 0.62,
  fuelBurnIdle: 0.10,    // %/s
  fuelBurnFull: 0.62,
  turnRate: 0.55,        // rad/s at full bank, scaled by speed
  pitchRate: 0.75,
  gravity: 9.81,
};

export function clamp(value, lo, hi) { return value < lo ? lo : value > hi ? hi : value; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
export function headingDegrees(headingRad) {
  const deg = Math.round((headingRad * 180 / Math.PI) % 360);
  return (deg + 360) % 360;
}
export function formatHeading(headingRad) {
  return String(headingDegrees(headingRad)).padStart(3, '0') + '°';
}
// Deterministic hash noise: same seed, same islands, every run and screenshot.
export function hash2(x, z) {
  let h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return h - Math.floor(h);
}
export function smoothNoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return lerp(
    lerp(hash2(xi, zi), hash2(xi + 1, zi), u),
    lerp(hash2(xi, zi + 1), hash2(xi + 1, zi + 1), u), v);
}
export function mixColor(hexA, hexB, t) {
  const a = parseInt(hexA.slice(1), 16), b = parseInt(hexB.slice(1), 16);
  const r = Math.round(lerp(a >> 16 & 255, b >> 16 & 255, t));
  const g = Math.round(lerp(a >> 8 & 255, b >> 8 & 255, t));
  const bl = Math.round(lerp(a & 255, b & 255, t));
  return 'rgb(' + r + ',' + g + ',' + bl + ')';
}
export function fogMix(color, distance) {
  const t = clamp((distance - WORLD.fogNear) / (WORLD.fogFar - WORLD.fogNear), 0, 1);
  return t <= 0 ? color : mixColor(color.startsWith('#') ? color : '#7fb2b5', '#c8d8c9', t * 0.85);
}
