// Lit instrument HUD: compass tape, airspeed and altitude tapes, a brass
// panel with artificial horizon, fuel, throttle, vertical speed and hull,
// plus mission card, minimap and objective arrow. Big numerals first —
// altitude, speed and heading must read at thumbnail size.

import { VIEW, PALETTE, clamp, lerp, formatHeading, headingDegrees, wrapAngle } from './config.js';
import { knots, feet } from './physics.js';
import { currentMission, objectivePoint, RINGS } from './missions.js';
import { ISLANDS, RUNWAYS, TOWN } from './terrain.js';

export function drawHud(ctx, state) {
  const { plane, sortie, t, muted } = state;
  drawCompassTape(ctx, plane);
  drawSpeedTape(ctx, plane);
  drawAltitudeTape(ctx, plane);
  drawMissionCard(ctx, sortie, plane);
  drawScoreCard(ctx, sortie, plane, muted);
  drawMinimap(ctx, plane, sortie);
  drawObjectiveArrow(ctx, state);
  drawInstrumentPanel(ctx, plane, t);
  drawWarnings(ctx, plane, sortie, t);
  if (sortie.messageTimer > 0 && sortie.message) drawBanner(ctx, sortie.message);
}

function panelBox(ctx, x, y, w, h, alpha = 0.78) {
  ctx.fillStyle = 'rgba(18,28,36,' + alpha + ')';
  ctx.strokeStyle = 'rgba(201,162,75,0.75)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 9);
  ctx.fill();
  ctx.stroke();
}

function drawCompassTape(ctx, plane) {
  const w = 430, x = VIEW.width / 2 - w / 2, y = 12, h = 40;
  panelBox(ctx, x, y, w, h, 0.72);
  const deg = headingDegrees(plane.heading);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 4, y + 3, w - 8, h - 6);
  ctx.clip();
  ctx.textAlign = 'center';
  for (let raw = Math.floor((deg - 62) / 5) * 5; raw <= deg + 62; raw += 5) {
    const heading = ((raw % 360) + 360) % 360;
    const d = raw - deg;
    const px = VIEW.width / 2 + d * 3.4;
    const major = heading % 30 === 0;
    ctx.strokeStyle = major ? PALETTE.hudInk : PALETTE.hudDim;
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(px, y + h - 8);
    ctx.lineTo(px, y + h - (major ? 20 : 14));
    ctx.stroke();
    if (major) {
      const label = heading === 0 ? 'N' : heading === 90 ? 'E' :
        heading === 180 ? 'S' : heading === 270 ? 'W' : String(heading / 10);
      ctx.fillStyle = heading % 90 === 0 ? PALETTE.hudAmber : PALETTE.hudInk;
      ctx.font = 'bold 15px ui-monospace, Menlo, monospace';
      ctx.fillText(label, px, y + 19);
    }
  }
  ctx.restore();
  // Fixed lubber line and digital heading readout.
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.beginPath();
  ctx.moveTo(VIEW.width / 2 - 7, y + h + 1);
  ctx.lineTo(VIEW.width / 2 + 7, y + h + 1);
  ctx.lineTo(VIEW.width / 2, y + h + 10);
  ctx.closePath();
  ctx.fill();
  panelBox(ctx, VIEW.width / 2 - 52, y + h + 12, 104, 30, 0.82);
  ctx.fillStyle = PALETTE.hudInk;
  ctx.font = 'bold 20px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('HDG ' + formatHeading(plane.heading), VIEW.width / 2, y + h + 34);
}

function tape(ctx, x, y, w, h, value, step, label, unit, dangerBelow, format) {
  panelBox(ctx, x, y, w, h, 0.72);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 3, y + 3, w - 6, h - 6);
  ctx.clip();
  const pxPerUnit = h / (step * 6);
  const base = Math.round(value / step) * step;
  ctx.font = 'bold 13px ui-monospace, Menlo, monospace';
  for (let v = base - step * 4; v <= base + step * 4; v += step) {
    if (v < 0) continue;
    const py = y + h / 2 - (v - value) * pxPerUnit;
    const danger = dangerBelow !== null && v < dangerBelow;
    ctx.strokeStyle = danger ? PALETTE.hudRed : PALETTE.hudDim;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x + w - 16, py);
    ctx.lineTo(x + w - 5, py);
    ctx.stroke();
    ctx.fillStyle = danger ? PALETTE.hudRed : PALETTE.hudInk;
    ctx.textAlign = 'right';
    ctx.fillText(format(v), x + w - 20, py + 4.5);
  }
  if (dangerBelow !== null) {
    const py = y + h / 2 - (dangerBelow - value) * pxPerUnit;
    ctx.fillStyle = 'rgba(255,80,64,0.20)';
    ctx.fillRect(x + 3, Math.max(y + 3, py), w - 6, y + h - 3 - Math.max(y + 3, py));
  }
  ctx.restore();
  // Centre readout window.
  ctx.fillStyle = '#0d161d';
  ctx.strokeStyle = PALETTE.brass;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x - 4, y + h / 2 - 19, w + 8, 38, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.hudGreen;
  ctx.font = 'bold 23px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(format(Math.round(value)), x + w / 2, y + h / 2 + 8);
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.font = 'bold 12px ui-monospace, Menlo, monospace';
  ctx.fillText(label + ' ' + unit, x + w / 2, y - 7);
}

function drawSpeedTape(ctx, plane) {
  tape(ctx, 16, 118, 86, 214, knots(plane), 20, 'SPD', 'KT', 55,
    (v) => String(v));
}

function drawAltitudeTape(ctx, plane) {
  tape(ctx, VIEW.width - 102, 118, 86, 214, feet(plane), 200, 'ALT', 'FT', null,
    (v) => v >= 1000 ? (v / 1000).toFixed(1) + 'k' : String(v));
}

function drawMissionCard(ctx, sortie, plane) {
  const mission = currentMission(sortie);
  panelBox(ctx, 16, 12, 318, 74, 0.78);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.font = 'bold 12px ui-monospace, Menlo, monospace';
  ctx.fillText('JOB ' + Math.min(sortie.missionIndex + 1, 5) + ' OF 5', 30, 33);
  ctx.fillStyle = PALETTE.hudInk;
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText(mission.title, 30, 56);
  ctx.font = '13px Georgia, serif';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText(mission.brief, 30, 73);
  if (mission.kind === 'rings') {
    for (let i = 0; i < RINGS.length; i++) {
      ctx.beginPath();
      ctx.arc(292 + i * 0, 0, 0, 0, 0);
      ctx.fillStyle = i < sortie.ringIndex ? PALETTE.ringDone :
        i === sortie.ringIndex ? PALETTE.hudAmber : 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(252 + i * 17, 29, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  void plane;
}

function drawScoreCard(ctx, sortie, plane, muted) {
  panelBox(ctx, VIEW.width - 252, 12, 236, 66, 0.78);
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.font = 'bold 12px ui-monospace, Menlo, monospace';
  ctx.fillText('SCORE', VIEW.width - 118, 33);
  ctx.fillText('TIME', VIEW.width - 32, 33);
  ctx.fillStyle = PALETTE.hudInk;
  ctx.font = 'bold 24px ui-monospace, Menlo, monospace';
  ctx.fillText(String(sortie.score).padStart(5, '0'), VIEW.width - 118, 62);
  const mins = Math.floor(sortie.elapsed / 60);
  const secs = Math.floor(sortie.elapsed % 60);
  ctx.fillText(mins + ':' + String(secs).padStart(2, '0'), VIEW.width - 32, 62);
  ctx.textAlign = 'left';
  ctx.font = 'bold 12px ui-monospace, Menlo, monospace';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText('SALTLINE', VIEW.width - 238, 40);
  if (muted) {
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText('MUTED (M)', VIEW.width - 238, 71);
  }
}

function drawMinimap(ctx, plane, sortie) {
  const x = VIEW.width - 306, y = 92, w = 180, h = 132;
  panelBox(ctx, x, y, w, h, 0.72);
  const mapX = (wx) => x + ((wx + 4200) / 8400) * w;
  const mapY = (wz) => y + h - ((wz + 1400) / 7800) * h;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 3, w - 6, h - 6, 7);
  ctx.clip();
  ctx.fillStyle = '#1d5a68';
  ctx.fillRect(x, y, w, h);
  for (const isle of ISLANDS) {
    ctx.fillStyle = '#6f9a5e';
    ctx.beginPath();
    ctx.ellipse(mapX(isle.x), mapY(isle.z), isle.r / 8400 * w, isle.r / 7800 * h, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a9bd7a';
    ctx.beginPath();
    ctx.ellipse(mapX(isle.x), mapY(isle.z), isle.r / 8400 * w * 0.55, isle.r / 7800 * h * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#e8dcc4';
  ctx.beginPath();
  ctx.arc(mapX(TOWN.x), mapY(TOWN.z), 3.4, 0, Math.PI * 2);
  ctx.fill();
  for (const runway of RUNWAYS) {
    ctx.save();
    ctx.translate(mapX(runway.x), mapY(runway.z));
    ctx.rotate(-runway.heading);
    ctx.fillStyle = '#f5efdc';
    ctx.fillRect(-1.6, -8, 3.2, 16);
    ctx.restore();
  }
  const objective = objectivePoint(sortie);
  ctx.strokeStyle = PALETTE.hudAmber;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(mapX(objective.x), mapY(objective.z), 6.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.beginPath();
  ctx.arc(mapX(objective.x), mapY(objective.z), 2.2, 0, Math.PI * 2);
  ctx.fill();
  // Own ship: coral arrow on heading.
  ctx.save();
  ctx.translate(mapX(plane.x), mapY(plane.z));
  ctx.rotate(plane.heading);
  ctx.fillStyle = '#ff7a4d';
  ctx.strokeStyle = '#fff3cf';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(5.5, 6);
  ctx.lineTo(0, 3);
  ctx.lineTo(-5.5, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = 'bold 10px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('SALTLINE CHART', x + 9, y + 15);
  ctx.fillText('N', x + w - 16, y + 15);
}

function drawObjectiveArrow(ctx, state) {
  const { plane, sortie, project } = state;
  const objective = objectivePoint(sortie);
  const distance = Math.hypot(plane.x - objective.x, plane.z - objective.z);
  const p = project ? project(objective.x, objective.y, objective.z) : null;
  let ax, ay, angle;
  if (p && p.x > 130 && p.x < VIEW.width - 130 && p.y > 90 && p.y < 360) {
    ax = p.x; ay = p.y - 40; angle = Math.PI;
  } else {
    const bearing = Math.atan2(objective.x - plane.x, objective.z - plane.z);
    const diff = wrapAngle(bearing - plane.heading);
    ax = VIEW.width / 2 + Math.sin(diff) * 300;
    ay = 150 - Math.cos(diff) * 42;
    angle = diff;
  }
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(angle);
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.strokeStyle = 'rgba(20,32,40,0.8)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -15);
  ctx.lineTo(10, 9);
  ctx.lineTo(0, 3);
  ctx.lineTo(-10, 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.font = 'bold 14px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  const label = objective.label + '  ' + (distance / 1000).toFixed(1) + ' km';
  const w = ctx.measureText(label).width + 20;
  panelBox(ctx, ax - w / 2, ay + 14, w, 24, 0.78);
  ctx.fillStyle = PALETTE.hudInk;
  ctx.fillText(label, ax, ay + 31);
}

function gauge(ctx, x, y, r, fraction, label, valueText, color) {
  ctx.fillStyle = '#101a21';
  ctx.strokeStyle = PALETTE.brass;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  const start = Math.PI * 0.75, sweep = Math.PI * 1.5;
  ctx.strokeStyle = 'rgba(234,246,236,0.28)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(x, y, r - 8, start, start + sweep);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r - 8, start, start + sweep * clamp(fraction, 0, 1));
  ctx.stroke();
  const needle = start + sweep * clamp(fraction, 0, 1);
  ctx.strokeStyle = '#fff3cf';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(needle) * (r - 13), y + Math.sin(needle) * (r - 13));
  ctx.stroke();
  ctx.fillStyle = PALETTE.brass;
  ctx.beginPath();
  ctx.arc(x, y, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.hudInk;
  ctx.font = 'bold 14px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(valueText, x, y + r - 12);
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.font = 'bold 10px ui-monospace, Menlo, monospace';
  ctx.fillText(label, x, y + r + 13);
}

function drawArtificialHorizon(ctx, x, y, r, plane) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-plane.roll);
  const pitchPx = plane.pitch * r * 1.5;
  ctx.fillStyle = '#4d8fa8';
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a6a44';
  ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.strokeStyle = '#fff3cf';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r * 1.6, pitchPx);
  ctx.lineTo(r * 1.6, pitchPx);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,243,207,0.65)';
  ctx.lineWidth = 1.4;
  for (const step of [-20, -10, 10, 20]) {
    const py = pitchPx - step * r / 42;
    const w = step % 20 === 0 ? r * 0.42 : r * 0.24;
    ctx.beginPath();
    ctx.moveTo(-w, py);
    ctx.lineTo(w, py);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = PALETTE.brass;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = PALETTE.hudAmber;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.62, y);
  ctx.lineTo(x - r * 0.2, y);
  ctx.lineTo(x - r * 0.2, y + 6);
  ctx.moveTo(x + r * 0.62, y);
  ctx.lineTo(x + r * 0.2, y);
  ctx.lineTo(x + r * 0.2, y + 6);
  ctx.stroke();
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.beginPath();
  ctx.arc(x, y, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = 'bold 10px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', x, y + r + 13);
}

function drawInstrumentPanel(ctx, plane, t) {
  const y = VIEW.height - 96;
  const grad = ctx.createLinearGradient(0, y, 0, VIEW.height);
  grad.addColorStop(0, '#27343f');
  grad.addColorStop(0.12, PALETTE.panel);
  grad.addColorStop(1, PALETTE.panelEdge);
  ctx.fillStyle = grad;
  ctx.fillRect(0, y, VIEW.width, 96);
  ctx.fillStyle = PALETTE.brass;
  ctx.fillRect(0, y, VIEW.width, 2.4);
  // Rivets along the brass rail.
  ctx.fillStyle = '#8f742f';
  for (let x = 18; x < VIEW.width; x += 46) {
    ctx.beginPath();
    ctx.arc(x, y + 8, 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
  const cy = y + 46, r = 32;
  drawArtificialHorizon(ctx, 356, cy - 4, 37, plane);
  gauge(ctx, 452, cy - 4, r, plane.throttle, 'THROTTLE',
    Math.round(plane.throttle * 100) + '%', PALETTE.hudAmber);
  gauge(ctx, 540, cy - 4, r, plane.fuel / 100, 'FUEL',
    Math.round(plane.fuel) + '%', plane.fuel < 18 ? PALETTE.hudRed : PALETTE.hudGreen);
  const vsi = clamp(plane.verticalSpeed / 14, -1, 1);
  gauge(ctx, 740, cy - 4, r, (vsi + 1) / 2, 'VERT SPEED',
    (plane.verticalSpeed >= 0 ? '+' : '') + Math.round(plane.verticalSpeed * 197), '#8fd0e8');
  gauge(ctx, 828, cy - 4, r, (100 - plane.damage) / 100, 'HULL',
    Math.round(100 - plane.damage) + '%', plane.damage > 55 ? PALETTE.hudRed : '#8fd0e8');
  // Big digital readouts flanking the panel centre.
  digitalReadout(ctx, 128, cy, 'SPD', Math.round(knots(plane)) + ' KT');
  digitalReadout(ctx, 238, cy, 'ALT', Math.round(feet(plane)).toLocaleString('en-US') + ' FT');
  digitalReadout(ctx, 1042, cy, 'HDG', formatHeading(plane.heading));
  digitalReadout(ctx, 1162, cy, 'WIND', Math.round(Math.hypot(plane.windX, plane.windZ) * 1.944) + ' KT');
  // Panel placard and a blinking gear lamp.
  ctx.fillStyle = PALETTE.brass;
  ctx.font = 'bold 12px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('SALTLINE COURIER · S1', 640, y + 20);
  const lampOn = plane.onGround || Math.sin(t * 4) > 0;
  ctx.fillStyle = plane.onGround ? PALETTE.hudGreen : (lampOn ? '#3d5a46' : '#24382c');
  ctx.beginPath();
  ctx.arc(640, y + 78, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = 'bold 10px ui-monospace, Menlo, monospace';
  ctx.fillText(plane.onGround ? 'ON GROUND' : 'AIRBORNE', 640, y + 93);
}

function digitalReadout(ctx, x, cy, label, value) {
  panelBox(ctx, x - 52, cy - 30, 104, 56, 0.55);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.font = 'bold 11px ui-monospace, Menlo, monospace';
  ctx.fillText(label, x, cy - 12);
  ctx.fillStyle = PALETTE.hudGreen;
  ctx.font = 'bold 21px ui-monospace, Menlo, monospace';
  ctx.fillText(value, x, cy + 15);
}

function drawWarnings(ctx, plane, sortie, t) {
  const warnings = [];
  if (plane.stalled) warnings.push(['STALL — nose down, add power', PALETTE.hudRed]);
  else if (!plane.onGround && knots(plane) < 62) warnings.push(['LOW SPEED', PALETTE.hudAmber]);
  if (plane.fuel <= 0) warnings.push(['FUEL EXHAUSTED — glide to a strip', PALETTE.hudRed]);
  else if (plane.fuel < 15) warnings.push(['LOW FUEL', PALETTE.hudAmber]);
  if (plane.damage > 65) warnings.push(['HULL CRITICAL', PALETTE.hudRed]);
  if (sortie.missionIndex >= 3 && !plane.onGround) warnings.push(['EVENING GUSTS — crab into wind', '#8fd0e8']);
  warnings.slice(0, 2).forEach(([text, color], i) => {
    if (Math.sin(t * 6 + i) < -0.75 && color === PALETTE.hudRed) return;
    ctx.font = 'bold 17px ui-monospace, Menlo, monospace';
    const w = ctx.measureText(text).width + 34;
    const x = VIEW.width / 2 - w / 2, y = 104 + i * 36;
    ctx.fillStyle = 'rgba(20,16,12,0.78)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(x, y, w, 30, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.fillText(text, VIEW.width / 2, y + 21);
  });
}

function drawBanner(ctx, text) {
  ctx.font = 'bold 22px Georgia, serif';
  const w = ctx.measureText(text).width + 52;
  const x = VIEW.width / 2 - w / 2, y = 316;
  ctx.fillStyle = 'rgba(18,28,36,0.82)';
  ctx.strokeStyle = PALETTE.brass;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x, y, w, 40, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffe9a8';
  ctx.textAlign = 'center';
  ctx.fillText(text, VIEW.width / 2, y + 28);
}
