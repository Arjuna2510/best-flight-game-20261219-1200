// Arcade-but-honest flight model: throttle discipline, stall, banked
// turns, gusts, fuel burn, hard-landing damage and ground roll. Controls
// answer at every speed, but the wing still quits if you get slow.

import { clamp, lerp, wrapAngle, FLIGHT } from './config.js';
import { heightAt, RUNWAYS, onRunway, runwayFrame } from './terrain.js';

export function createPlane() {
  return {
    x: 0, y: RUNWAYS[0].elev + 2.2, z: -380,
    heading: 0, pitch: 0, roll: 0,
    speed: 0, throttle: 0, verticalSpeed: 0,
    fuel: 100, damage: 0,
    onGround: true, stalled: false, crashed: false,
    justStoppedOn: '', lastTouchdownSink: 0,
    windX: 0, windZ: 0, gustPhase: 0,
  };
}

export function knots(plane) { return plane.speed * 1.944; }
export function feet(plane) { return Math.max(0, plane.y * 3.281); }

function updateWind(plane, sortie, dt) {
  // Evening crosswind builds after the delivery; gusts are smooth noise,
  // never a dice roll, so a careful pilot can read them.
  const evening = sortie.missionIndex >= 3 ? 1 : 0.35;
  plane.gustPhase += dt;
  const gust = Math.sin(plane.gustPhase * 0.7) * 0.6 +
               Math.sin(plane.gustPhase * 1.9 + 2.1) * 0.4;
  const strength = (2.2 + gust * 2.6) * evening *
    (sortie.difficulty === 'gusty' ? 1.7 : 1);
  plane.windX = strength;            // from the west, pushing east
  plane.windZ = strength * 0.25;
}

export function stepFlight(plane, sortie, input, dt) {
  if (plane.crashed) return;
  updateWind(plane, sortie, dt);

  // Throttle: W/S or Shift/Ctrl, with a spool lag so it feels mechanical.
  if (input.throttleUp) plane.throttle = clamp(plane.throttle + dt * 0.55, 0, 1);
  if (input.throttleDown) plane.throttle = clamp(plane.throttle - dt * 0.7, 0, 1);
  if (plane.fuel <= 0) plane.throttle = 0;
  plane.fuel = Math.max(0,
    plane.fuel - dt * lerp(FLIGHT.fuelBurnIdle, FLIGHT.fuelBurnFull, plane.throttle) *
    (plane.onGround && plane.speed < 2 ? 0.25 : 1));

  // Stick: pitch and roll ease toward the commanded attitude.
  const authority = clamp(plane.speed / FLIGHT.rotateSpeed, 0, 1);
  const targetRoll = input.roll * 1.05 * authority;
  plane.roll = lerp(plane.roll, targetRoll, 1 - Math.exp(-dt * 4.2));
  const targetPitch = plane.onGround
    ? (plane.speed > FLIGHT.rotateSpeed ? input.pitch * 0.30 : 0)
    : input.pitch * 0.52;
  plane.pitch = lerp(plane.pitch, targetPitch, 1 - Math.exp(-dt * 3.4));

  // Speed: thrust against drag, gravity along the flight path, flap drag.
  const thrust = plane.throttle * 15.5;
  const drag = 0.0021 * plane.speed * plane.speed + (input.brake && !plane.onGround ? 2.4 : 0);
  const slope = plane.onGround ? 0 : Math.sin(plane.pitch) * FLIGHT.gravity;
  plane.speed = clamp(plane.speed + (thrust - drag - slope) * dt, 0, FLIGHT.maxSpeed);

  // Banked turn: rate grows with bank, fades when slow.
  if (!plane.onGround) {
    plane.heading = wrapAngle(plane.heading +
      Math.sin(plane.roll) * FLIGHT.turnRate * clamp(plane.speed / 45, 0.35, 1.25) * dt);
  } else if (plane.speed > 4) {
    plane.heading = wrapAngle(plane.heading + input.roll * 0.35 * dt);
  }

  // Vertical: lift follows speed and pitch; below stall the nose drops.
  plane.stalled = !plane.onGround && plane.speed < FLIGHT.stallSpeed;
  if (plane.onGround) {
    plane.verticalSpeed = 0;
    const liftOff = plane.speed > FLIGHT.rotateSpeed && plane.pitch > 0.06;
    if (liftOff) { plane.onGround = false; plane.verticalSpeed = 2.2; }
  } else {
    const climb = Math.sin(plane.pitch) * plane.speed;
    const sink = plane.stalled ? (FLIGHT.stallSpeed - plane.speed) * 0.85 + 3 : 0;
    const ceilingFade = plane.y > 560 ? (plane.y - 560) * 0.08 : 0;
    plane.verticalSpeed = lerp(plane.verticalSpeed,
      climb - sink - ceilingFade, 1 - Math.exp(-dt * 2.6));
    if (plane.stalled) plane.pitch = lerp(plane.pitch, -0.34, dt * 1.6);
  }

  // Integrate position, with wind drift once airborne.
  const fx = Math.sin(plane.heading), fz = Math.cos(plane.heading);
  plane.x += (fx * plane.speed + (plane.onGround ? 0 : plane.windX)) * dt;
  plane.z += (fz * plane.speed + (plane.onGround ? 0 : plane.windZ)) * dt;
  plane.y += plane.verticalSpeed * dt;

  resolveGroundContact(plane, input, dt);
}

function resolveGroundContact(plane, input, dt) {
  const ground = Math.max(heightAt(plane.x, plane.z), 0);
  const gearHeight = 2.2;
  if (plane.y > ground + gearHeight) {
    if (plane.onGround && plane.speed > FLIGHT.rotateSpeed) plane.onGround = false;
    return;
  }
  const sink = -plane.verticalSpeed;
  const runway = RUNWAYS.find((rw) => onRunway(rw, plane.x, plane.z, 4));
  const aligned = runway &&
    Math.abs(wrapAngle(plane.heading - runway.heading)) < 0.42 ||
    runway && Math.abs(wrapAngle(plane.heading - runway.heading - Math.PI)) < 0.42;

  if (!plane.onGround) {
    // Touchdown judgement: sink, alignment and surface decide the story.
    plane.lastTouchdownSink = Math.max(0, sink);
    if (ground <= 0.5 && !runway) return crash(plane, 'Ditched in the Saltline sea.');
    if (!runway && plane.speed > 30) return crash(plane, 'Caught the hillside at speed.');
    if (runway && !aligned && plane.speed > 34) return crash(plane, 'Ran off the strip sideways.');
    if (sink > 7.5) return crash(plane, 'Slammed in. The gear folded.');
    if (sink > 3.4) plane.damage += (sink - 3) * 9;
    if (!runway) plane.damage += 12;
    plane.onGround = true;
    plane.verticalSpeed = 0;
    plane.pitch = Math.min(plane.pitch, 0.05);
  }

  plane.y = ground + gearHeight;
  // Ground roll: brakes bite, grass drags, full throttle can lift again.
  const rollingDrag = runway ? 0.55 : 2.6;
  const brake = input.brake ? 7.5 : 0;
  if (plane.throttle < 0.55) {
    plane.speed = Math.max(0, plane.speed - (rollingDrag + brake) * dt);
  }
  if (runway && plane.speed < 1.2 && plane.throttle < 0.2) {
    plane.justStoppedOn = runway.id;
  }
  if (plane.damage >= 100) crash(plane, 'Too much damage. She will not fly again today.');
}

function crash(plane, reason) {
  plane.crashed = true;
  plane.crashReason = reason;
  plane.speed = 0;
  plane.verticalSpeed = 0;
}

export function runwayAhead(plane) {
  // Nearest strip centreline point, for the approach guide in the HUD.
  let best = null;
  for (const runway of RUNWAYS) {
    const f = runwayFrame(runway, plane.x, plane.z);
    const d = Math.hypot(plane.x - runway.x, plane.z - runway.z);
    if (!best || d < best.distance) best = { runway, ...f, distance: d };
  }
  return best;
}
