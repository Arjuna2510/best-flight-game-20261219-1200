// Sortie structure: five jobs chained into one courier run. Each mission
// has a different verb — take off, thread rings, deliver, land short,
// come home — so fuel and damage decisions compound across the sortie.

export const RINGS = [
  { x: 60, y: 150, z: 1050, r: 58, label: 'Harbour Ring' },
  { x: -850, y: 240, z: 1950, r: 54, label: 'Gullback Ring' },
  { x: 420, y: 330, z: 3050, r: 52, label: 'Vesper Shoulder' },
  { x: 1750, y: 260, z: 3900, r: 50, label: 'Tern Crossing' },
  { x: 2850, y: 190, z: 4650, r: 48, label: 'Far Salt Gate' },
];

export const MISSIONS = [
  { id: 'takeoff', title: 'Roll out of Home Cay',
    brief: 'Full throttle, rotate past 65 kt, climb through 300 ft.',
    kind: 'takeoff', points: 150 },
  { id: 'rings', title: 'Thread the five rings',
    brief: 'Fly through each lit ring in order. Centre hits pay double.',
    kind: 'rings', points: 120 },
  { id: 'deliver', title: 'Land the mail at Far Salt',
    brief: 'Touch down on the far strip and roll to a stop to unload.',
    kind: 'land', runway: 'far', points: 400 },
  { id: 'gusts', title: 'Beat the evening gusts home',
    brief: 'Crosswind picks up. Bring her back over Port Lantern.',
    kind: 'checkpoint', x: 430, y: 220, z: -520, r: 420, points: 250 },
  { id: 'home', title: 'Put her down at Home Cay',
    brief: 'Final landing. Gentle hands earn the grease bonus.',
    kind: 'land', runway: 'home', points: 400 },
];

export function createSortie(difficulty) {
  return {
    difficulty,
    missionIndex: 0,
    ringIndex: 0,
    score: 0,
    ringsHit: 0,
    centreHits: 0,
    landings: 0,
    elapsed: 0,
    message: '',
    messageTimer: 0,
    finished: false,
    outcome: '',
  };
}

export function currentMission(sortie) {
  return MISSIONS[Math.min(sortie.missionIndex, MISSIONS.length - 1)];
}

// World position the objective arrow and minimap should point at.
export function objectivePoint(sortie) {
  const mission = currentMission(sortie);
  if (mission.kind === 'takeoff') return { x: 0, y: 130, z: 900, label: 'Climb out' };
  if (mission.kind === 'rings') {
    const ring = RINGS[Math.min(sortie.ringIndex, RINGS.length - 1)];
    return { ...ring, label: ring.label };
  }
  if (mission.kind === 'checkpoint') return { x: mission.x, y: mission.y, z: mission.z, label: 'Port Lantern' };
  return mission.runway === 'far'
    ? { x: 3300, y: 60, z: 5050, label: 'Far Salt Strip' }
    : { x: 0, y: 60, z: -80, label: 'Home Cay Strip' };
}

export function announce(sortie, text) {
  sortie.message = text;
  sortie.messageTimer = 4.2;
}

function advance(sortie, plane, text) {
  const mission = currentMission(sortie);
  sortie.score += mission.points;
  sortie.missionIndex += 1;
  announce(sortie, text + '  +' + mission.points);
  if (sortie.missionIndex >= MISSIONS.length) {
    sortie.finished = true;
    sortie.outcome = 'win';
    const fuelBonus = Math.round(plane.fuel * 4);
    const hullBonus = Math.round((100 - plane.damage) * 3);
    sortie.score += fuelBonus + hullBonus;
    sortie.bonusLine = 'Fuel bonus +' + fuelBonus + '   Hull bonus +' + hullBonus;
  }
}

// Checked every frame by the game loop; returns true when a ring is threaded
// so the caller can chime and burst particles.
export function updateMissions(sortie, plane, dt) {
  sortie.elapsed += dt;
  if (sortie.messageTimer > 0) sortie.messageTimer -= dt;
  if (sortie.finished) return false;
  const mission = currentMission(sortie);
  let ringThreaded = false;

  if (mission.kind === 'takeoff') {
    if (!plane.onGround && plane.y > 105) {
      advance(sortie, plane, 'Airborne. The Saltline is yours.');
    }
  } else if (mission.kind === 'rings') {
    const ring = RINGS[sortie.ringIndex];
    const d = Math.hypot(plane.x - ring.x, plane.y - ring.y, plane.z - ring.z);
    if (d < ring.r) {
      const centred = d < ring.r * 0.38;
      sortie.ringsHit += 1;
      if (centred) sortie.centreHits += 1;
      sortie.score += centred ? mission.points * 2 : mission.points;
      ringThreaded = true;
      sortie.ringIndex += 1;
      if (sortie.ringIndex >= RINGS.length) {
        sortie.missionIndex += 1;
        announce(sortie, 'All five rings. Now land the mail at Far Salt.');
      } else {
        announce(sortie, (centred ? 'Dead centre! ' : 'Ring threaded. ') +
          'Next: ' + RINGS[sortie.ringIndex].label);
      }
    }
  } else if (mission.kind === 'checkpoint') {
    const d = Math.hypot(plane.x - mission.x, plane.z - mission.z);
    if (d < mission.r && plane.y > 90) {
      advance(sortie, plane, 'Over Port Lantern, lanterns lit below.');
    }
  } else if (mission.kind === 'land') {
    if (plane.justStoppedOn === mission.runway) {
      sortie.landings += 1;
      const grease = plane.lastTouchdownSink < 1.6 ? 150 : 0;
      if (grease) sortie.score += grease;
      advance(sortie, plane,
        (grease ? 'Greased it on. ' : 'Down and stopped. ') +
        (mission.runway === 'far' ? 'Mail unloaded, tanks topped halfway.' : 'Home safe.'));
      if (mission.runway === 'far') plane.fuel = Math.min(100, plane.fuel + 45);
      plane.justStoppedOn = '';
    }
  }
  return ringThreaded;
}

export function gradeFor(sortie, plane) {
  if (sortie.outcome !== 'win') return '—';
  if (sortie.score >= 2600 && plane.damage < 15) return 'S — Saltline ace';
  if (sortie.score >= 2100) return 'A — Trusted courier';
  if (sortie.score >= 1600) return 'B — Steady hand';
  return 'C — Arrived, mostly';
}
