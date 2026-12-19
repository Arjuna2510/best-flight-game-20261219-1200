// Saltline Courier — game loop and state machine.
// Title -> sortie (five jobs) -> delivery complete or down, with pause,
// chase/cockpit cameras and deterministic ?demo= states for screenshots.

import { VIEW, clamp } from './config.js';
import { createPlane, stepFlight } from './physics.js';
import { createSortie, updateMissions, announce } from './missions.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createCamera, updateCamera, renderWorld } from './render.js';
import { drawAircraft, createParticles, spawnParticles, updateParticles, drawParticles } from './aircraft.js';
import { drawHud } from './hud.js';
import { drawTitleScreen, drawPauseScreen, drawEndScreen } from './screens.js';
import { heightAt } from './terrain.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const audio = createAudio();
const particles = createParticles();

const state = {
  mode: 'title',           // title | flying | paused | ended
  difficulty: 'calm',
  cockpit: false,
  plane: createPlane(),
  sortie: createSortie('calm'),
  camera: createCamera(),
  t: 0,
  demo: null,
  wasOnGround: true,
};

function resetSortie() {
  state.plane = createPlane();
  state.sortie = createSortie(state.difficulty);
  state.camera = createCamera();
  state.wasOnGround = true;
  snapCamera();
}

function snapCamera() {
  for (let i = 0; i < 90; i++) updateCamera(state.camera, state.plane, 1 / 30, state.cockpit);
}

function startSortie() {
  audio.start();
  resetSortie();
  state.mode = 'flying';
  announce(state.sortie, 'Wind calm. Roll when ready — W for throttle.');
}

const input = createInput(canvas, {
  onRestart() { if (state.mode !== 'title') startSortie(); },
  onPause() {
    if (state.mode === 'flying') state.mode = 'paused';
    else if (state.mode === 'paused') state.mode = 'flying';
  },
  onMute() { audio.toggleMute(); },
  onCamera() { state.cockpit = !state.cockpit; snapCamera(); },
  onConfirm() {
    audio.start();
    if (state.mode === 'title' || state.mode === 'ended') startSortie();
  },
  onDifficulty(level) {
    state.difficulty = level;
    if (state.mode === 'title') state.sortie = createSortie(level);
  },
});

function stepGame(dt) {
  const plane = state.plane;
  const polled = input.poll();
  stepFlight(plane, state.sortie, polled, dt);
  const ringThreaded = updateMissions(state.sortie, plane, dt);
  if (ringThreaded) {
    audio.chime(state.sortie.centreHits > 0);
    spawnParticles(particles, VIEW.width / 2, 210, 0, -30, 46, '#ffd166', 1.1, 4.2);
    spawnParticles(particles, VIEW.width / 2, 210, 0, -10, 24, '#fff3cf', 0.8, 3);
  }
  // Touchdown thump and dust; spray when skimming the sea.
  if (!state.wasOnGround && plane.onGround) {
    audio.thump(plane.lastTouchdownSink > 3);
    spawnParticles(particles, VIEW.width / 2, 372, 0, -26, 30, '#d8c9a8', 0.9, 5);
  }
  state.wasOnGround = plane.onGround;
  if (plane.onGround && plane.speed > 14 && plane.throttle > 0.5) {
    spawnParticles(particles, VIEW.width / 2 + (Math.random() - 0.5) * 130, 380,
      0, 26, 2, '#cbbd9c', 0.7, 6);
  }
  const ground = Math.max(heightAt(plane.x, plane.z), 0);
  if (!plane.onGround && ground <= 0.5 && plane.y < 26 && plane.speed > 40) {
    spawnParticles(particles, VIEW.width / 2 + (Math.random() - 0.5) * 220, 392,
      0, -18, 2, '#e8f3e9', 0.6, 4);
  }
  if (plane.crashed && state.mode === 'flying') {
    state.mode = 'ended';
    state.sortie.outcome = 'crash';
    state.sortie.finished = true;
    audio.thump(true);
    spawnParticles(particles, VIEW.width / 2, 320, 0, -60, 70, '#8a7a5f', 1.6, 7);
  }
  if (state.sortie.finished && state.sortie.outcome === 'win' && state.mode === 'flying') {
    state.mode = 'ended';
    audio.chime(true);
  }
  audio.update(plane, state.mode === 'flying');
}

function drawCockpitNose() {
  // Cowling and windscreen pillars for the cockpit camera.
  ctx.fillStyle = '#e4572e';
  ctx.beginPath();
  ctx.moveTo(430, 480);
  ctx.bezierCurveTo(470, 386, 560, 352, 640, 350);
  ctx.bezierCurveTo(720, 352, 810, 386, 850, 480);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#c84b32';
  ctx.beginPath();
  ctx.ellipse(640, 392, 120, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,32,40,0.85)';
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.moveTo(118, 480);
  ctx.lineTo(252, 60);
  ctx.moveTo(1162, 480);
  ctx.lineTo(1028, 60);
  ctx.stroke();
  ctx.fillStyle = '#274156';
  ctx.beginPath();
  ctx.roundRect(596, 318, 88, 26, 8);
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 13px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SALT-1', 640, 336);
}

function drawFrame() {
  const project = renderWorld(ctx, state);
  state.project = project;
  if (!state.cockpit) {
    const bob = state.plane.onGround ? Math.sin(state.t * 22) * clamp(state.plane.speed / 60, 0, 1) * 1.6 : 0;
    drawAircraft(ctx, VIEW.width / 2, 294 + bob, 0.92, state.plane, state.t);
  } else {
    drawCockpitNose();
  }
  drawParticles(ctx, particles);
  if (state.mode === 'flying' || state.mode === 'paused') {
    drawHud(ctx, { ...state, muted: audio.muted });
  }
  if (state.mode === 'title') drawTitleScreen(ctx, state, state.t);
  if (state.mode === 'paused') drawPauseScreen(ctx);
  if (state.mode === 'ended') drawEndScreen(ctx, state);
}

let lastTime = performance.now();
function frame(now) {
  const dt = clamp((now - lastTime) / 1000, 0, 0.05);
  lastTime = now;
  if (!state.demo) {
    state.t += dt;
    if (state.mode === 'flying') stepGame(dt);
    else audio.update(state.plane, false);
    updateParticles(particles, dt);
    updateCamera(state.camera, state.plane, dt, state.cockpit);
  }
  drawFrame();
  requestAnimationFrame(frame);
}

// Deterministic demo states: fixed seed scene, fixed clock, frozen physics.
// Used for the entry screenshots; each is a real render of this same code.
function applyDemo(name) {
  state.demo = name;
  state.t = 12.4;
  const plane = state.plane;
  const sortie = state.sortie;
  if (name === 'title') {
    state.mode = 'title';
    Object.assign(plane, { x: 30, y: 168, z: 430, heading: 0.12, pitch: 0.05,
      roll: 0.2, speed: 58, throttle: 0.7, onGround: false, windX: 3, windZ: 0.8 });
  } else if (name === 'takeoff') {
    state.mode = 'flying';
    Object.assign(plane, { x: 95, y: 58, z: -300, windX: 2.4, windZ: 0.6, heading: 0.06, pitch: 0.24, roll: -0.12,
      speed: 47, throttle: 0.94, verticalSpeed: 6.4, onGround: false, fuel: 97 });
    sortie.missionIndex = 0;
    sortie.score = 0;
    sortie.elapsed = 21;
    announce(sortie, 'Rotate... and she climbs.');
  } else if (name === 'ring') {
    state.mode = 'flying';
    Object.assign(plane, { x: -2, y: 150, z: 700, heading: 0.08, pitch: 0.04, roll: 0.26, windX: 3.1, windZ: 0.8,
      speed: 61, throttle: 0.72, verticalSpeed: 1.8, onGround: false, fuel: 91 });
    sortie.missionIndex = 1;
    sortie.ringIndex = 0;
    sortie.score = 150;
    sortie.elapsed = 74;
  } else if (name === 'landing') {
    state.mode = 'flying';
    const heading = 0.62;
    Object.assign(plane, {
      x: 3300 - Math.sin(heading) * 780 + Math.cos(heading) * 85, y: 126, z: 5050 - Math.cos(heading) * 780 - Math.sin(heading) * 85, windX: 4.2, windZ: 1.0,
      heading, pitch: -0.07, roll: 0.08, speed: 39, throttle: 0.34,
      verticalSpeed: -2.6, onGround: false, fuel: 58, damage: 6,
    });
    sortie.missionIndex = 2;
    sortie.ringIndex = 5;
    sortie.ringsHit = 5;
    sortie.centreHits = 2;
    sortie.score = 1170;
    sortie.elapsed = 286;
  } else if (name === 'win') {
    state.mode = 'ended';
    Object.assign(plane, { x: 4, y: 16.2, z: -60, heading: 0.02, pitch: 0, roll: 0,
      speed: 0, throttle: 0, onGround: true, fuel: 34, damage: 9 });
    sortie.missionIndex = 5;
    sortie.ringsHit = 5;
    sortie.centreHits = 3;
    sortie.landings = 2;
    sortie.score = 2486;
    sortie.elapsed = 542;
    sortie.finished = true;
    sortie.outcome = 'win';
    sortie.bonusLine = 'Fuel bonus +136   Hull bonus +273';
  } else if (name === 'crash') {
    state.mode = 'ended';
    Object.assign(plane, { x: -420, y: 8, z: 1250, heading: -0.7, pitch: -0.12, roll: 0.42,
      speed: 0, throttle: 0, onGround: false, fuel: 63, damage: 100,
      crashed: true, crashReason: 'Slammed in. The gear folded.' });
    sortie.missionIndex = 1;
    sortie.ringsHit = 2;
    sortie.score = 510;
    sortie.elapsed = 163;
    sortie.finished = true;
    sortie.outcome = 'crash';
  }
  snapCamera();
}

const demoName = new URLSearchParams(window.location.search).get('demo');
if (demoName) applyDemo(demoName);
else snapCamera();
requestAnimationFrame(frame);
