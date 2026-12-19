// Chase-camera renderer: projected-polygon terrain over a golden-hour
// sea, with runways, a harbour town, pines, clouds and lit target rings.
// Painter's algorithm throughout; no library, just canvas paths.

import { VIEW, WORLD, PALETTE, clamp, lerp, wrapAngle, hash2, mixColor } from './config.js';
import { heightAt, terrainColor, RUNWAYS, TOWN, LIGHTHOUSE, CLOUDS, sceneryInRect } from './terrain.js';
import { RINGS } from './missions.js';

export function createCamera() {
  return { x: 0, y: 30, z: -430, heading: 0, pitch: 0, roll: 0 };
}

export function updateCamera(camera, plane, dt, cockpit) {
  const back = cockpit ? 2 : 42;
  const up = cockpit ? 4.5 : 15;
  const fx = Math.sin(plane.heading), fz = Math.cos(plane.heading);
  const tx = plane.x - fx * back, tz = plane.z - fz * back;
  const ty = Math.max(plane.y + up, heightAt(tx, tz) + 7);
  const k = 1 - Math.exp(-dt * 5.5);
  camera.x = lerp(camera.x, tx, k);
  camera.y = lerp(camera.y, ty, k);
  camera.z = lerp(camera.z, tz, k);
  camera.heading = plane.heading + wrapAngle(camera.heading - plane.heading) * Math.exp(-dt * 4);
  camera.pitch = lerp(camera.pitch, plane.pitch * 0.55, k);
  camera.roll = lerp(camera.roll, plane.roll, 1 - Math.exp(-dt * 3.6));
}

const FOCAL = 640;
export function makeProjector(camera) {
  const fx = Math.sin(camera.heading), fz = Math.cos(camera.heading);
  const rx = Math.cos(camera.heading), rz = -Math.sin(camera.heading);
  const horizon = 208 + camera.pitch * 260;
  const cosR = Math.cos(-camera.roll * 0.62), sinR = Math.sin(-camera.roll * 0.62);
  return function project(x, y, z) {
    const dx = x - camera.x, dz = z - camera.z;
    const camX = dx * rx + dz * rz;
    const camZ = dx * fx + dz * fz;
    if (camZ < 6) return null;
    let sx = VIEW.width / 2 + (camX / camZ) * FOCAL;
    let sy = horizon - ((y - camera.y) / camZ) * FOCAL;
    const ox = sx - VIEW.width / 2, oy = sy - 240;
    sx = VIEW.width / 2 + ox * cosR - oy * sinR;
    sy = 240 + ox * sinR + oy * cosR;
    return { x: sx, y: sy, z: camZ, scale: FOCAL / camZ };
  };
}

function poly(ctx, points, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  ctx.fill();
}

export function renderWorld(ctx, state) {
  const { camera, plane, sortie, t } = state;
  const project = makeProjector(camera);
  drawSky(ctx, camera, t);
  drawSeaBase(ctx, camera);
  drawTerrainMesh(ctx, camera, project);
  drawRunways(ctx, project, t);
  drawScenery(ctx, camera, project);
  drawLighthouse(ctx, project, t);
  drawRings(ctx, project, sortie, t);
  drawClouds(ctx, camera, project);
  drawPlaneShadow(ctx, project, plane);
  return project;
}

function drawSky(ctx, camera, t) {
  const horizon = 208 + camera.pitch * 260;
  const grad = ctx.createLinearGradient(0, 0, 0, Math.max(60, horizon + 90));
  grad.addColorStop(0, PALETTE.skyTop);
  grad.addColorStop(0.55, PALETTE.skyMid);
  grad.addColorStop(0.88, PALETTE.skyLow);
  grad.addColorStop(1, '#f7d9a0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Sun low in the west-northwest; slides across as you turn.
  const sunBearing = -0.44;
  const diff = wrapAngle(sunBearing - camera.heading);
  if (Math.abs(diff) < 1.35) {
    const sx = VIEW.width / 2 + Math.tan(diff) * FOCAL;
    const sy = horizon - 92 + camera.roll * 40;
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 190);
    glow.addColorStop(0, 'rgba(255,243,207,0.95)');
    glow.addColorStop(0.18, 'rgba(255,214,140,0.55)');
    glow.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 200, sy - 200, 400, 400);
    ctx.fillStyle = PALETTE.sun;
    ctx.beginPath();
    ctx.arc(sx, sy, 27, 0, Math.PI * 2);
    ctx.fill();
  }
  // A few early stars up top and distant birds for scale.
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 26; i++) {
    const x = hash2(i, 91) * VIEW.width;
    const y = hash2(i, 97) * 70;
    ctx.fillRect(x, y, 1.6, 1.6);
  }
  ctx.strokeStyle = 'rgba(32,49,60,0.65)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 5; i++) {
    const bx = 240 + i * 46 + Math.sin(t * 0.4 + i) * 14;
    const by = 84 + (i % 3) * 17 + Math.cos(t * 0.9 + i * 2) * 3;
    const flap = Math.sin(t * 7 + i * 1.7) * 3.5;
    ctx.beginPath();
    ctx.moveTo(bx - 8, by + flap);
    ctx.quadraticCurveTo(bx - 2, by - 3, bx, by);
    ctx.quadraticCurveTo(bx + 2, by - 3, bx + 8, by + flap);
    ctx.stroke();
  }
}

function drawSeaBase(ctx, camera) {
  const horizon = 208 + camera.pitch * 260;
  const grad = ctx.createLinearGradient(0, horizon - 30, 0, VIEW.height);
  grad.addColorStop(0, '#8fb8ad');
  grad.addColorStop(0.25, PALETTE.seaShallow);
  grad.addColorStop(1, PALETTE.seaDeep);
  ctx.fillStyle = grad;
  ctx.fillRect(0, Math.max(0, horizon - 26), VIEW.width, VIEW.height);
}

function drawTerrainMesh(ctx, camera, project) {
  const step = 100, radius = 30;
  const cx = Math.round(camera.x / step), cz = Math.round(camera.z / step);
  const quads = [];
  // Corner heights are a pure function of position: cache them for the
  // whole session so the mesh rebuild each frame stays cheap.
  const heights = drawTerrainMesh.heightCache ||
    (drawTerrainMesh.heightCache = new Map());
  const height = (gx, gz) => {
    const key = gx + ',' + gz;
    if (!heights.has(key)) heights.set(key, heightAt(gx * step, gz * step));
    return heights.get(key);
  };
  for (let gx = cx - radius; gx < cx + radius; gx++) {
    for (let gz = cz - radius; gz < cz + radius; gz++) {
      const corners = [
        [gx * step, gz * step], [(gx + 1) * step, gz * step],
        [(gx + 1) * step, (gz + 1) * step], [gx * step, (gz + 1) * step],
      ];
      const hs = corners.map(([x, z]) => height(Math.round(x / step), Math.round(z / step)));
      const midH = (hs[0] + hs[1] + hs[2] + hs[3]) / 4;
      const midX = (gx + 0.5) * step, midZ = (gz + 0.5) * step;
      const dist = Math.hypot(midX - camera.x, midZ - camera.z);
      if (dist > 3400) continue;
      quads.push({ corners, hs, midH, midX, midZ, dist });
    }
  }
  quads.sort((a, b) => b.dist - a.dist);
  for (const quad of quads) {
    const pts = quad.corners.map(([x, z], i) =>
      project(x, Math.max(quad.hs[i], -2), z));
    if (pts.some((p) => !p)) continue;
    if (pts.every((p) => p.x < -80 || p.x > VIEW.width + 80 || p.y < -80 || p.y > VIEW.height + 80)) continue;
    let color;
    if (quad.midH < 0.6) {
      // Open water with a checker of sun glitter.
      const glitter = hash2(Math.round(quad.midX / step), Math.round(quad.midZ / step));
      color = glitter > 0.82 ? '#46aaa2' : PALETTE.seaShallow;
      if (quad.dist > 1500) color = glitter > 0.82 ? '#3d9a97' : '#2b8a92';
      if (quad.midH > -3.5) color = '#63b8a8';
    } else {
      const slope = Math.max(...quad.hs) - Math.min(...quad.hs);
      color = terrainColor(quad.midX, quad.midZ, quad.midH, slope / step);
      // Shade by facing: east slopes catch the evening sun.
      const shade = clamp(0.82 + (quad.hs[0] + quad.hs[3] - quad.hs[1] - quad.hs[2]) / 160, 0.62, 1.18);
      color = shadeColor(color, shade);
    }
    const fogT = clamp((quad.dist - WORLD.fogNear) / (WORLD.fogFar - WORLD.fogNear), 0, 1);
    if (fogT > 0) color = mixColor(toHex(color), '#c8d8c9', fogT * 0.8);
    poly(ctx, pts, color);
  }
}

function shadeColor(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(Math.round((n >> 16 & 255) * factor), 0, 255);
  const g = clamp(Math.round((n >> 8 & 255) * factor), 0, 255);
  const b = clamp(Math.round((n & 255) * factor), 0, 255);
  return '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
}
function toHex(color) { return color.startsWith('#') ? color : '#5d9455'; }

function runwayPoint(runway, along, across, lift = 0.6) {
  const fx = Math.sin(runway.heading), fz = Math.cos(runway.heading);
  return {
    x: runway.x + fx * along + fz * across,
    y: runway.elev + lift,
    z: runway.z + fz * along - fx * across,
  };
}

function drawRunways(ctx, project, t) {
  for (const runway of RUNWAYS) {
    const L = runway.length / 2, W = runway.width / 2;
    // Apron and strip are drawn in segments along their length, so the
    // part ahead still paints when the threshold is behind the camera
    // during the takeoff roll.
    for (let a = -L - 34; a < L + 34; a += 57) {
      const seg = [[a, -W - 22], [a + 57, -W - 22], [a + 57, W + 22], [a, W + 22]]
        .map(([aa, c]) => { const p = runwayPoint(runway, aa, c, 0.3); return project(p.x, p.y, p.z); });
      if (seg.every(Boolean)) poly(ctx, seg, PALETTE.taxi);
    }
    let stripVisible = false;
    for (let a = -L; a < L; a += 53) {
      const seg = [[a, -W], [a + 53, -W], [a + 53, W], [a, W]]
        .map(([aa, c]) => { const p = runwayPoint(runway, aa, c); return project(p.x, p.y, p.z); });
      if (seg.every(Boolean)) { poly(ctx, seg, PALETTE.runway); stripVisible = true; }
    }
    if (!stripVisible) continue;
    // Threshold piano keys, centreline dashes and edge lights.
    for (const end of [-1, 1]) {
      for (let i = -2; i <= 2; i++) {
        const a0 = end * (L - 8), a1 = end * (L - 58);
        const quad = [[a0, i * 8 - 2.6], [a1, i * 8 - 2.6], [a1, i * 8 + 2.6], [a0, i * 8 + 2.6]]
          .map(([a, c]) => { const p = runwayPoint(runway, a, c, 0.9); return project(p.x, p.y, p.z); });
        if (quad.every(Boolean)) poly(ctx, quad, PALETTE.runwayMark);
      }
    }
    for (let a = -L + 90; a < L - 70; a += 92) {
      const quad = [[a, -1.8], [a + 44, -1.8], [a + 44, 1.8], [a, 1.8]]
        .map(([aa, c]) => { const p = runwayPoint(runway, aa, c, 0.9); return project(p.x, p.y, p.z); });
      if (quad.every(Boolean)) poly(ctx, quad, PALETTE.runwayMark);
    }
    for (let a = -L; a <= L; a += 76) {
      for (const side of [-1, 1]) {
        const p0 = runwayPoint(runway, a, side * (W + 3), 1.6);
        const p = project(p0.x, p0.y, p0.z);
        if (!p) continue;
        const blink = Math.sin(t * 3 + a * 0.05) > -0.4;
        ctx.fillStyle = blink ? '#ffe9a8' : '#b8a06a';
        ctx.beginPath();
        ctx.arc(p.x, p.y, clamp(p.scale * 1.5, 1, 4.5), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    drawWindsock(ctx, project, runway, t);
    drawHangar(ctx, project, runway);
  }
}

function drawWindsock(ctx, project, runway, t) {
  const base = runwayPoint(runway, -runway.length / 2 + 60, runway.width / 2 + 34, 0);
  const groundY = heightAt(base.x, base.z);
  const bottom = project(base.x, groundY, base.z);
  const top = project(base.x, groundY + 17, base.z);
  if (!bottom || !top) return;
  ctx.strokeStyle = '#e8e2d2';
  ctx.lineWidth = Math.max(1.4, top.scale * 0.7);
  ctx.beginPath();
  ctx.moveTo(bottom.x, bottom.y);
  ctx.lineTo(top.x, top.y);
  ctx.stroke();
  const flap = Math.sin(t * 6) * 0.16;
  const sockLen = 44 * top.scale;
  ctx.fillStyle = '#e4572e';
  ctx.beginPath();
  ctx.moveTo(top.x, top.y - 4 * top.scale);
  ctx.lineTo(top.x + sockLen, top.y + (3 + flap * 8) * top.scale);
  ctx.lineTo(top.x, top.y + 4 * top.scale);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f5efdc';
  ctx.beginPath();
  ctx.moveTo(top.x + sockLen * 0.45, top.y - 2.2 * top.scale);
  ctx.lineTo(top.x + sockLen * 0.72, top.y + (1.6 + flap * 6) * top.scale);
  ctx.lineTo(top.x + sockLen * 0.45, top.y + 2.4 * top.scale);
  ctx.closePath();
  ctx.fill();
}

function drawHangar(ctx, project, runway) {
  const c = runwayPoint(runway, -runway.length / 2 + 150, -(runway.width / 2 + 130), 0);
  const gy = heightAt(c.x, c.z);
  const corners = [[-38, -25], [38, -25], [38, 25], [-38, 25]].map(([dx, dz]) => ({
    x: c.x + dx, z: c.z + dz,
  }));
  const roof = corners.map((p) => project(p.x, gy + 26, p.z));
  const base = corners.map((p) => project(p.x, gy, p.z));
  if (!roof.every(Boolean) || !base.every(Boolean)) return;
  poly(ctx, [base[3], base[2], roof[2], roof[3]], '#9a8f78');
  poly(ctx, [base[1], base[2], roof[2], roof[1]], '#b3a888');
  poly(ctx, roof, '#7d4a3a');
  // Open hangar mouth facing the strip.
  const mouth = [base[2], base[3], roof[3], roof[2]];
  ctx.fillStyle = '#241d18';
  ctx.beginPath();
  ctx.moveTo(lerp(mouth[0].x, mouth[1].x, 0.18), mouth[0].y);
  ctx.lineTo(lerp(mouth[0].x, mouth[1].x, 0.82), mouth[1].y);
  ctx.lineTo(lerp(mouth[3].x, mouth[2].x, 0.82), mouth[2].y + 4);
  ctx.lineTo(lerp(mouth[3].x, mouth[2].x, 0.18), mouth[3].y + 4);
  ctx.closePath();
  ctx.fill();
}

function drawScenery(ctx, camera, project) {
  const range = 2600;
  // Scenery placement is deterministic; rebuild only when the camera has
  // moved into a new 500 m cell.
  const cellKey = Math.round(camera.x / 500) + ',' + Math.round(camera.z / 500);
  if (drawScenery.cellKey !== cellKey) {
    drawScenery.cellKey = cellKey;
    drawScenery.cache = sceneryInRect(
      camera.x - range, camera.x + range, camera.z - range, camera.z + range);
  }
  const { trees, houses } = drawScenery.cache;
  const items = [];
  for (const house of houses) items.push({ kind: 'house', ...house, d: Math.hypot(house.x - camera.x, house.z - camera.z) });
  for (const tree of trees) items.push({ kind: 'tree', ...tree, d: Math.hypot(tree.x - camera.x, tree.z - camera.z) });
  items.sort((a, b) => b.d - a.d);
  for (const item of items) {
    if (item.d > 2500 || item.d < 85) continue;
    if (item.kind === 'tree') drawPine(ctx, project, item);
    else drawHouse(ctx, project, item);
  }
  // Harbour jetty and moored boats below the town.
  drawHarbour(ctx, project);
}

function drawPine(ctx, project, tree) {
  const base = project(tree.x, tree.h, tree.z);
  const top = project(tree.x + tree.lean * tree.size, tree.h + tree.size * 1.9, tree.z);
  if (!base || !top) return;
  const w = tree.size * 0.62 * base.scale;
  if (w < 0.7) return;
  ctx.strokeStyle = '#5a4632';
  ctx.lineWidth = Math.max(1, base.scale * 1.1);
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(lerp(base.x, top.x, 0.3), lerp(base.y, top.y, 0.3));
  ctx.stroke();
  ctx.fillStyle = tree.size > 24 ? '#2f5c40' : '#38684a';
  for (let tier = 0; tier < 3; tier++) {
    const ty = lerp(base.y, top.y, 0.22 + tier * 0.27);
    const tw = w * (1 - tier * 0.26);
    const tx = lerp(base.x, top.x, 0.22 + tier * 0.27);
    ctx.beginPath();
    ctx.moveTo(tx - tw, ty);
    ctx.lineTo(tx, ty - (base.y - top.y) * 0.34);
    ctx.lineTo(tx + tw, ty);
    ctx.closePath();
    ctx.fill();
  }
}

function drawHouse(ctx, project, house) {
  const hw = house.w / 2, hd = house.d / 2;
  const cos = Math.cos(house.rot), sin = Math.sin(house.rot);
  const corner = (dx, dz, lift) => project(
    house.x + dx * cos - dz * sin, house.h + lift,
    house.z + dx * sin + dz * cos);
  const base = [corner(-hw, -hd, 0), corner(hw, -hd, 0), corner(hw, hd, 0), corner(-hw, hd, 0)];
  const eave = [corner(-hw, -hd, house.tall), corner(hw, -hd, house.tall),
                corner(hw, hd, house.tall), corner(-hw, hd, house.tall)];
  if (!base.every(Boolean) || !eave.every(Boolean)) return;
  poly(ctx, [base[3], base[2], eave[2], eave[3]], '#d8c9a8');
  poly(ctx, [base[1], base[2], eave[2], eave[1]], PALETTE.townWall);
  // Pitched roof: ridge along the long axis, warm tiles.
  const ridgeA = corner(-hw * 1.08, 0, house.tall + house.d * 0.34);
  const ridgeB = corner(hw * 1.08, 0, house.tall + house.d * 0.34);
  if (ridgeA && ridgeB) {
    poly(ctx, [eave[3], eave[2], ridgeB, ridgeA], house.roof);
    poly(ctx, [eave[1], eave[0], ridgeA, ridgeB], shadeColor(house.roof, 0.78));
  }
  // Lit windows: the town is awake at golden hour.
  ctx.fillStyle = '#ffd98a';
  const win = corner(hw * 0.3, hd + 0.4, house.tall * 0.55);
  const win2 = corner(-hw * 0.35, hd + 0.4, house.tall * 0.55);
  for (const p of [win, win2]) {
    if (p) ctx.fillRect(p.x - 2.2 * p.scale, p.y - 3 * p.scale, 4.4 * p.scale, 6 * p.scale);
  }
}

function drawHarbour(ctx, project) {
  const jetty = [[TOWN.x - 60, TOWN.z - 300], [TOWN.x + 30, TOWN.z - 300],
                 [TOWN.x + 30, TOWN.z - 520], [TOWN.x - 60, TOWN.z - 520]]
    .map(([x, z]) => project(x, 3.5, z));
  if (jetty.every(Boolean)) poly(ctx, jetty, '#6e5a44');
  for (let i = 0; i < 6; i++) {
    const bx = TOWN.x - 130 + i * 62, bz = TOWN.z - 470 - (i % 2) * 70;
    const p = project(bx, 2, bz);
    const mast = project(bx, 34, bz);
    if (!p || !mast) continue;
    ctx.fillStyle = i % 2 ? '#e8dcc4' : '#b5543c';
    ctx.beginPath();
    ctx.moveTo(p.x - 13 * p.scale, p.y);
    ctx.lineTo(p.x + 13 * p.scale, p.y);
    ctx.lineTo(p.x + 8 * p.scale, p.y + 6 * p.scale);
    ctx.lineTo(p.x - 8 * p.scale, p.y + 6 * p.scale);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#4a3b2c';
    ctx.lineWidth = Math.max(1, p.scale);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(mast.x, mast.y);
    ctx.stroke();
    ctx.fillStyle = 'rgba(245,239,220,0.92)';
    ctx.beginPath();
    ctx.moveTo(mast.x, mast.y);
    ctx.lineTo(p.x + 11 * p.scale, p.y - 2);
    ctx.lineTo(p.x, p.y - 2);
    ctx.closePath();
    ctx.fill();
  }
}

function drawLighthouse(ctx, project, t) {
  const gy = heightAt(LIGHTHOUSE.x, LIGHTHOUSE.z);
  const base = project(LIGHTHOUSE.x, gy, LIGHTHOUSE.z);
  const top = project(LIGHTHOUSE.x, gy + LIGHTHOUSE.h, LIGHTHOUSE.z);
  if (!base || !top) return;
  const w = 13 * base.scale;
  for (let i = 0; i < 4; i++) {
    const y0 = lerp(base.y, top.y, i / 4), y1 = lerp(base.y, top.y, (i + 1) / 4);
    const w0 = w * (1 - i * 0.14), w1 = w * (1 - (i + 1) * 0.14);
    ctx.fillStyle = i % 2 ? '#c84b32' : '#f3ead8';
    ctx.beginPath();
    ctx.moveTo(base.x - w0, y0);
    ctx.lineTo(base.x + w0, y0);
    ctx.lineTo(base.x + w1, y1);
    ctx.lineTo(base.x - w1, y1);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#274156';
  ctx.fillRect(top.x - w * 0.62, top.y - 9 * top.scale, w * 1.24, 10 * top.scale);
  const sweep = Math.sin(t * 0.85);
  if (sweep > 0.25) {
    const grad = ctx.createLinearGradient(top.x, top.y, top.x + sweep * 320, top.y + 26);
    grad.addColorStop(0, 'rgba(255,233,168,0.5)');
    grad.addColorStop(1, 'rgba(255,233,168,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(top.x, top.y - 4);
    ctx.lineTo(top.x + sweep * 330, top.y - 22);
    ctx.lineTo(top.x + sweep * 330, top.y + 48);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.arc(top.x, top.y - 4 * top.scale, Math.max(2, 4.5 * top.scale), 0, Math.PI * 2);
  ctx.fill();
}

function drawRings(ctx, project, sortie, t) {
  RINGS.forEach((ring, index) => {
    const done = sortie.missionIndex > 1 || index < sortie.ringIndex;
    if (sortie.missionIndex > 1) return; // rings retire once threaded
    const next = sortie.missionIndex === 1 && index === sortie.ringIndex;
    const pulse = next ? 1 + Math.sin(t * 4) * 0.045 : 1;
    const points = [];
    for (let i = 0; i <= 30; i++) {
      const a = (i / 30) * Math.PI * 2;
      const p = project(
        ring.x + Math.cos(a) * ring.r * pulse,
        ring.y + Math.sin(a) * ring.r * pulse,
        ring.z);
      points.push(p);
    }
    if (points.some((p) => !p)) return;
    const centre = project(ring.x, ring.y, ring.z);
    if (!centre) return;
    const width = clamp(centre.scale * 5.5, 1.6, 13);
    if (next) {
      ctx.strokeStyle = 'rgba(255,209,102,0.32)';
      ctx.lineWidth = width * 2.6;
      ringPath(ctx, points);
      ctx.stroke();
      // Beacon column so the next ring is findable from far off.
      const foot = project(ring.x, Math.max(heightAt(ring.x, ring.z), 0), ring.z);
      if (foot) {
        ctx.strokeStyle = 'rgba(255,209,102,0.30)';
        ctx.lineWidth = Math.max(1.5, width * 0.5);
        ctx.setLineDash([7, 9]);
        ctx.beginPath();
        ctx.moveTo(centre.x, centre.y);
        ctx.lineTo(foot.x, foot.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    ctx.strokeStyle = done ? PALETTE.ringDone : next ? PALETTE.ringNext : PALETTE.ringLater;
    ctx.lineWidth = width;
    ringPath(ctx, points);
    ctx.stroke();
    // Chevron studs around the rim.
    ctx.fillStyle = done ? PALETTE.ringDone : '#fff3cf';
    for (let i = 0; i < 8; i++) {
      const p = points[Math.floor(i * 30 / 8)];
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.4, width * 0.42), 0, Math.PI * 2);
      ctx.fill();
    }
    if (next && centre.z < 2400) {
      ctx.font = 'bold ' + clamp(centre.scale * 17, 11, 21) + 'px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(20,32,40,0.55)';
      const label = ring.label.toUpperCase();
      const w = ctx.measureText(label).width + 18;
      ctx.fillRect(centre.x - w / 2, centre.y - ring.r * centre.scale - 34, w, 24);
      ctx.fillStyle = PALETTE.ringNext;
      ctx.fillText(label, centre.x, centre.y - ring.r * centre.scale - 17);
    }
  });
}

function ringPath(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
}

function drawClouds(ctx, camera, project) {
  const drift = (performance.now() / 1000 * 7) % 9200;
  const sorted = CLOUDS
    .map((cloud) => ({ cloud, d: Math.hypot(cloud.x - camera.x, cloud.z - camera.z) }))
    .sort((a, b) => b.d - a.d);
  for (const { cloud } of sorted) {
    const x = -4200 + ((cloud.x + 4200 + drift) % 9200);
    const p = project(x, cloud.y, cloud.z);
    if (!p || p.z < 240) continue;
    const s = cloud.scale * p.scale;
    if (s < 6) continue;
    for (let i = 0; i < cloud.puffs; i++) {
      const ox = (hash2(i, cloud.x) - 0.5) * s * 1.7;
      const oy = (hash2(i, cloud.z) - 0.5) * s * 0.34;
      const r = s * (0.34 + hash2(i, 7) * 0.3);
      const grad = ctx.createRadialGradient(p.x + ox, p.y + oy - r * 0.3, r * 0.1, p.x + ox, p.y + oy, r);
      grad.addColorStop(0, 'rgba(255,248,232,0.62)');
      grad.addColorStop(0.7, 'rgba(250,226,196,0.34)');
      grad.addColorStop(1, 'rgba(250,226,196,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(p.x + ox, p.y + oy, r * 1.25, r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPlaneShadow(ctx, project, plane) {
  const ground = Math.max(heightAt(plane.x, plane.z), 0);
  const heightAbove = plane.y - ground;
  if (heightAbove > 330) return;
  const p = project(plane.x + heightAbove * 0.35, ground + 0.8, plane.z);
  if (!p) return;
  const alpha = clamp(0.42 - heightAbove / 900, 0.05, 0.42);
  ctx.fillStyle = 'rgba(18,34,40,' + alpha + ')';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, 120 * p.scale * 8, 26 * p.scale * 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, 34 * p.scale * 8, 62 * p.scale * 8, 0, 0, Math.PI * 2);
  ctx.fill();
}
