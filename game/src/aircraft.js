// The courier plane herself: a cream-and-coral high-wing taildragger drawn
// as layered shapes so she reads at thumbnail size — broad wing, striped
// fuselage, glass canopy, tail feathers, big tundra wheels, nav lights.
// Plus the particle system for propwash dust, spray and ring bursts.

import { clamp, PALETTE } from './config.js';

export function createParticles() {
  return { list: [] };
}

export function spawnParticles(particles, x, y, vx, vy, count, color, life, size) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = Math.random() * 60;
    particles.list.push({
      x, y, vx: vx + Math.cos(a) * sp, vy: vy + Math.sin(a) * sp - 20,
      life: life * (0.5 + Math.random() * 0.8), maxLife: life,
      color, size: size * (0.6 + Math.random() * 0.9),
    });
  }
  if (particles.list.length > 420) particles.list.splice(0, particles.list.length - 420);
}

export function updateParticles(particles, dt) {
  for (const p of particles.list) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 55 * dt;
    p.vx *= 1 - dt * 1.4;
  }
  particles.list = particles.list.filter((p) => p.life > 0);
}

export function drawParticles(ctx, particles) {
  for (const p of particles.list) {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1) * 0.75;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// Chase view: plane centred low, rolled with the bank, nose rising with
// pitch. `t` drives the prop blur and beacon blink.
export function drawAircraft(ctx, cx, cy, scale, plane, t) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll * 0.82);
  ctx.scale(scale, scale);
  const pitchLift = -plane.pitch * 26;
  ctx.translate(0, pitchLift);

  // Propeller blur disc peeking either side of the cowling.
  ctx.save();
  ctx.globalAlpha = 0.16 + plane.throttle * 0.14;
  ctx.fillStyle = '#20313c';
  ctx.beginPath();
  ctx.ellipse(0, -6, 88, 62, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = '#20313c';
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    const a = t * (6 + plane.throttle * 26) + i * (Math.PI * 2 / 3);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 18, -6 + Math.sin(a) * 13);
    ctx.lineTo(Math.cos(a) * 84, -6 + Math.sin(a) * 59);
    ctx.stroke();
  }
  ctx.restore();

  // Main wing: broad, coral tips, slight dihedral, ailerons deflect.
  const aileron = clamp(plane.roll, -1, 1) * 7;
  wingHalf(ctx, -1, aileron);
  wingHalf(ctx, 1, -aileron);
  // Wing struts down to the fuselage.
  ctx.strokeStyle = PALETTE.trim;
  ctx.lineWidth = 4;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 118, -34);
    ctx.lineTo(side * 20, 26);
    ctx.stroke();
  }

  // Fuselage: tapered body from cowling to tail, coral cheatline.
  const body = ctx.createLinearGradient(-34, 0, 34, 0);
  body.addColorStop(0, '#d9cdb2');
  body.addColorStop(0.5, PALETTE.hull);
  body.addColorStop(1, '#cbbd9c');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-30, -34);
  ctx.bezierCurveTo(-36, 6, -26, 44, -13, 74);
  ctx.lineTo(13, 74);
  ctx.bezierCurveTo(26, 44, 36, 6, 30, -34);
  ctx.bezierCurveTo(16, -46, -16, -46, -30, -34);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(39,65,86,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = PALETTE.hullStripe;
  ctx.beginPath();
  ctx.moveTo(-31, 12);
  ctx.bezierCurveTo(-12, 20, 12, 20, 31, 12);
  ctx.lineTo(27, 30);
  ctx.bezierCurveTo(10, 37, -10, 37, -27, 30);
  ctx.closePath();
  ctx.fill();

  // Canopy glass with a sky reflection and the pilot's silhouette.
  const glass = ctx.createLinearGradient(0, -44, 0, 2);
  glass.addColorStop(0, '#bfe0e2');
  glass.addColorStop(0.55, '#5d8b96');
  glass.addColorStop(1, '#33555f');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(-21, -8);
  ctx.bezierCurveTo(-22, -38, -10, -48, 0, -48);
  ctx.bezierCurveTo(10, -48, 22, -38, 21, -8);
  ctx.bezierCurveTo(10, -1, -10, -1, -21, -8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(24,36,44,0.85)';
  ctx.beginPath();
  ctx.arc(0, -24, 8.5, 0, Math.PI * 2);       // head
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, -8, 12, 8, 0, Math.PI, 0);    // shoulders
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.ellipse(-9, -34, 5, 11, 0.5, 0, Math.PI * 2);
  ctx.fill();

  // Tail feathers: horizontal stabiliser and striped rudder.
  ctx.fillStyle = PALETTE.wing;
  ctx.beginPath();
  ctx.moveTo(-64, 66);
  ctx.lineTo(-14, 56);
  ctx.lineTo(14, 56);
  ctx.lineTo(64, 66);
  ctx.lineTo(58, 78);
  ctx.lineTo(-58, 78);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.hull;
  ctx.beginPath();
  ctx.moveTo(-7, 74);
  ctx.lineTo(-5, 30);
  ctx.quadraticCurveTo(0, 22, 5, 30);
  ctx.lineTo(7, 74);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.hullStripe;
  ctx.fillRect(-6, 40, 12, 9);
  ctx.fillStyle = PALETTE.trim;
  ctx.font = 'bold 10px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('S1', 0, 68);

  // Landing gear: sprung legs and fat tundra tyres.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = PALETTE.trim;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(side * 16, 40);
    ctx.lineTo(side * 44, 74);
    ctx.stroke();
    ctx.fillStyle = '#23282c';
    ctx.beginPath();
    ctx.ellipse(side * 48, 82, 13, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8b9296';
    ctx.beginPath();
    ctx.arc(side * 48, 82, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#23282c';
  ctx.beginPath();
  ctx.arc(0, 88, 6, 0, Math.PI * 2);
  ctx.fill();

  // Nav lights: red port, green starboard, blinking tail beacon.
  glowDot(ctx, -196, -26, '#ff5040');
  glowDot(ctx, 196, -26, '#51ff7a');
  if (Math.sin(t * 5.2) > 0.55) glowDot(ctx, 0, 26, '#ffb03a', 7);

  // Exhaust shimmer at full throttle.
  if (plane.throttle > 0.72) {
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#f7e8c8';
    ctx.beginPath();
    ctx.ellipse(24, 34, 10, 26, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function wingHalf(ctx, side, aileronLift) {
  const grad = ctx.createLinearGradient(0, -52, 0, -16);
  grad.addColorStop(0, '#f07a4a');
  grad.addColorStop(1, PALETTE.wing);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(side * 14, -46);
  ctx.lineTo(side * 196, -40 - aileronLift * 0.2);
  ctx.quadraticCurveTo(side * 208, -34, side * 200, -24 - aileronLift);
  ctx.lineTo(side * 120, -20 - aileronLift);
  ctx.lineTo(side * 16, -18);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,40,20,0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Cream tip band and rib lines so the wing looks built, not flat.
  ctx.fillStyle = PALETTE.hull;
  ctx.beginPath();
  ctx.moveTo(side * 168, -41);
  ctx.lineTo(side * 196, -40);
  ctx.lineTo(side * 200, -25);
  ctx.lineTo(side * 170, -22);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,40,20,0.35)';
  ctx.lineWidth = 1.4;
  for (let i = 1; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(side * (30 + i * 34), -45 + i * 0.8);
    ctx.lineTo(side * (30 + i * 34), -19);
    ctx.stroke();
  }
}

function glowDot(ctx, x, y, color, r = 5) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.45, 0, Math.PI * 2);
  ctx.fill();
}
