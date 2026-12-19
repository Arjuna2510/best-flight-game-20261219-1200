// The Saltline archipelago: a deterministic heightfield of five islands,
// two airstrips, a harbour town, a river valley and scattered pines.
// Everything is a pure function of position, so screenshots and replays
// always show the same coastline.

import { clamp, lerp, smoothNoise, hash2, PALETTE } from './config.js';

// Island humps: centre, radius, peak height. Overlapping humps make ridges.
export const ISLANDS = [
  { x: 0, z: 0, r: 1500, h: 120, name: 'Home Cay' },
  { x: -1900, z: 1500, r: 1300, h: 260, name: 'Gullback' },
  { x: 2300, z: 2100, r: 1200, h: 190, name: 'Tern Shoal' },
  { x: 900, z: 4300, r: 1700, h: 340, name: 'Mount Vesper' },
  { x: -2600, z: 4600, r: 1100, h: 150, name: 'Low Lantern' },
  { x: 3400, z: 5200, r: 1300, h: 150, name: 'Far Salt' },
];

// Airstrips: centre, heading, length, width, surface elevation.
export const RUNWAYS = [
  { id: 'home', name: 'Home Cay Strip', x: 0, z: -80, heading: 0, length: 760, width: 46, elev: 14 },
  { id: 'far', name: 'Far Salt Strip', x: 3300, z: 5050, heading: 0.62, length: 640, width: 42, elev: 26 },
];

export const TOWN = { x: 430, z: -520, r: 330, name: 'Port Lantern' };
export const LIGHTHOUSE = { x: -980, z: 640, h: 64 };

function islandHeight(x, z) {
  let h = -14;
  for (const isle of ISLANDS) {
    const dx = x - isle.x, dz = z - isle.z;
    const d = Math.sqrt(dx * dx + dz * dz) / isle.r;
    if (d < 1.6) {
      const dome = Math.max(0, 1 - d * d);
      h = Math.max(h, -14 + isle.h * dome * dome * (3 - 2 * dome));
    }
  }
  return h;
}

// Distance from a point to a runway centreline segment, plus along-track t.
export function runwayFrame(runway, x, z) {
  const fx = Math.sin(runway.heading), fz = Math.cos(runway.heading);
  const rx = x - runway.x, rz = z - runway.z;
  const along = rx * fx + rz * fz;
  const across = rx * fz - rz * fx;
  return { along, across };
}
export function onRunway(runway, x, z, margin = 0) {
  const f = runwayFrame(runway, x, z);
  return Math.abs(f.along) <= runway.length / 2 + margin &&
         Math.abs(f.across) <= runway.width / 2 + margin;
}

export function heightAt(x, z) {
  let h = islandHeight(x, z);
  if (h > 2) {
    // Ridged detail only on land, so beaches stay smooth.
    const ridge = smoothNoise(x / 340, z / 340) * 0.65 +
                  smoothNoise(x / 95, z / 95) * 0.35;
    h += (ridge - 0.42) * Math.min(90, h * 0.55);
    // River valley carving down Mount Vesper's south flank.
    const riverX = 900 + Math.sin(z / 620) * 260;
    const riverD = Math.abs(x - riverX);
    if (z > 2900 && z < 4700 && riverD < 130) {
      h = lerp(Math.max(3, h * 0.25), h, riverD / 130);
    }
  }
  // Flatten the town bench and both strips into the hillside.
  const townD = Math.hypot(x - TOWN.x, z - TOWN.z);
  if (townD < TOWN.r + 220) h = lerp(16, h, clamp((townD - TOWN.r) / 220, 0, 1));
  for (const runway of RUNWAYS) {
    const f = runwayFrame(runway, x, z);
    const da = Math.max(0, Math.abs(f.along) - runway.length / 2);
    const dc = Math.max(0, Math.abs(f.across) - runway.width / 2);
    const d = Math.hypot(da, dc);
    if (d < 340) h = lerp(runway.elev, h, clamp(d / 340, 0, 1) ** 1.4);
    // Approach corridor: a gentle funnel along each extended centreline
    // so final approach is over fields and shore, not a cliff face.
    const beyond = Math.max(0, Math.abs(f.along) - runway.length / 2);
    if (beyond < 1100 && Math.abs(f.across) < 300) {
      const corridorH = runway.elev + beyond * 0.045;
      const blend = clamp(Math.abs(f.across) / 300, 0, 1) ** 1.5;
      h = lerp(Math.min(h, corridorH + 26), h, blend);
    }
  }
  return h;
}

// Surface colour by height and slope, with foam at the waterline.
export function terrainColor(x, z, h, slope) {
  if (h < 1.2) return PALETTE.foam;
  if (h < 7) return PALETTE.sand;
  if (h > 250) return PALETTE.snow;
  if (h > 190 || slope > 1.5) return PALETTE.rockHigh;
  if (slope > 0.95) return PALETTE.rock;
  const patch = smoothNoise(x / 210 + 40, z / 210 - 17);
  if (h > 95) return patch > 0.55 ? PALETTE.forest : PALETTE.grassDry;
  return patch > 0.62 ? PALETTE.grassDry : PALETTE.grass;
}

// Deterministic scenery placement inside a world rectangle.
export function sceneryInRect(minX, maxX, minZ, maxZ) {
  const trees = [], houses = [];
  const cell = 150;
  for (let gx = Math.floor(minX / cell); gx <= maxX / cell; gx++) {
    for (let gz = Math.floor(minZ / cell); gz <= maxZ / cell; gz++) {
      const r = hash2(gx * 3.1, gz * 7.7);
      const x = gx * cell + hash2(gx, gz) * cell;
      const z = gz * cell + hash2(gz, gx) * cell;
      const h = heightAt(x, z);
      const inTown = Math.hypot(x - TOWN.x, z - TOWN.z) < TOWN.r;
      if (inTown && r > 0.25 && h > 4) {
        houses.push({ x, z, h, rot: hash2(gx * 9, gz) * Math.PI,
          w: 26 + r * 30, d: 22 + hash2(gz, gx * 5) * 26, tall: 14 + r * 22,
          roof: r > 0.6 ? PALETTE.townRoof : PALETTE.townRoof2 });
      } else if (!inTown && h > 9 && h < 190 && r > 0.42 &&
                 !RUNWAYS.some((rw) => onRunway(rw, x, z, 60))) {
        trees.push({ x, z, h, size: 8 + r * 10, lean: (hash2(gz * 4, gx) - 0.5) * 0.14 });
      }
    }
  }
  return { trees, houses };
}

// Fixed cloud puffs drifting slowly east; seeded once, wrapped by modulo.
export const CLOUDS = Array.from({ length: 46 }, (_, i) => ({
  x: -4200 + hash2(i, 11) * 9200,
  z: -1600 + hash2(i, 23) * 8600,
  y: 520 + hash2(i, 37) * 300,
  scale: 110 + hash2(i, 51) * 210,
  puffs: 4 + Math.floor(hash2(i, 67) * 4),
}));
