// Title, pause, crash and delivery-complete screens, drawn over the live
// scene so the archipelago is always behind the words.

import { VIEW, PALETTE } from './config.js';
import { CONTROL_LINES } from './input.js';
import { gradeFor } from './missions.js';

function veil(ctx, alpha) {
  ctx.fillStyle = 'rgba(13,24,32,' + alpha + ')';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function card(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(18,30,39,0.90)';
  ctx.strokeStyle = PALETTE.brass;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(201,162,75,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x + 7, y + 7, w - 14, h - 14, 10);
  ctx.stroke();
}

export function drawTitleScreen(ctx, state, t) {
  veil(ctx, 0.18);
  const x = 84, y = 52, w = 512, h = 376;
  card(ctx, x, y, w, h);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.font = 'bold 14px ui-monospace, Menlo, monospace';
  ctx.fillText('EVENING MAIL RUN · FIVE JOBS · ONE TANK', x + 36, y + 44);
  ctx.fillStyle = '#f7ecd2';
  ctx.font = 'bold 58px Georgia, serif';
  ctx.fillText('Saltline', x + 34, y + 104);
  ctx.fillStyle = '#ff8a5c';
  ctx.fillText('Courier', x + 34, y + 162);
  ctx.fillStyle = 'rgba(234,246,236,0.88)';
  ctx.font = '17px Georgia, serif';
  const lines = [
    'Thread five lit rings over the archipelago, land the',
    'mail on the far strip, then beat the evening gusts',
    'home. Watch the fuel, mind the stall, grease the',
    'landings — the hull remembers every arrival.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, x + 36, y + 196 + i * 23));
  // Difficulty choice and start prompt.
  const calm = state.difficulty === 'calm';
  difficultyPill(ctx, x + 36, y + 300, '1  CALM EVENING', calm);
  difficultyPill(ctx, x + 238, y + 300, '2  GUSTY EVENING', !calm);
  const blink = Math.sin(t * 3.4) > -0.35;
  ctx.fillStyle = blink ? '#ffe9a8' : 'rgba(255,233,168,0.45)';
  ctx.font = 'bold 21px Georgia, serif';
  ctx.fillText('Press ENTER or click to roll', x + 36, y + 350);
  drawControlsCard(ctx);
}

function difficultyPill(ctx, x, y, label, selected) {
  ctx.fillStyle = selected ? '#c84b32' : 'rgba(255,255,255,0.08)';
  ctx.strokeStyle = selected ? '#ffb03a' : 'rgba(201,162,75,0.5)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x, y, 186, 34, 17);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = selected ? '#fff3cf' : 'rgba(234,246,236,0.75)';
  ctx.font = 'bold 14px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(label, x + 93, y + 22);
  ctx.textAlign = 'left';
}

function drawControlsCard(ctx) {
  const x = 806, y = 252, w = 428, h = 192;
  card(ctx, x, y, w, h);
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.font = 'bold 13px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('CONTROLS', x + 26, y + 34);
  CONTROL_LINES.forEach(([key, action], i) => {
    const rowY = y + 64 + i * 21;
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 14px ui-monospace, Menlo, monospace';
    ctx.fillText(key, x + 26, rowY);
    ctx.fillStyle = 'rgba(234,246,236,0.85)';
    ctx.font = '14px Georgia, serif';
    ctx.fillText(action, x + 176, rowY);
  });
}

export function drawPauseScreen(ctx) {
  veil(ctx, 0.45);
  const w = 440, h = 190, x = VIEW.width / 2 - w / 2, y = 130;
  card(ctx, x, y, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f7ecd2';
  ctx.font = 'bold 40px Georgia, serif';
  ctx.fillText('Holding pattern', VIEW.width / 2, y + 62);
  ctx.fillStyle = 'rgba(234,246,236,0.85)';
  ctx.font = '17px Georgia, serif';
  ctx.fillText('P or Esc to resume · R to restart the sortie', VIEW.width / 2, y + 102);
  ctx.fillText('M mute · C chase / cockpit camera', VIEW.width / 2, y + 130);
}

export function drawEndScreen(ctx, state) {
  const { plane, sortie } = state;
  const won = sortie.outcome === 'win';
  veil(ctx, won ? 0.28 : 0.5);
  const w = 620, h = 330, x = VIEW.width / 2 - w / 2, y = 66;
  card(ctx, x, y, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? PALETTE.hudAmber : PALETTE.hudRed;
  ctx.font = 'bold 14px ui-monospace, Menlo, monospace';
  ctx.fillText(won ? 'SORTIE COMPLETE' : 'SORTIE OVER', VIEW.width / 2, y + 42);
  ctx.fillStyle = '#f7ecd2';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText(won ? 'The mail got through' : 'She is down', VIEW.width / 2, y + 92);
  ctx.fillStyle = 'rgba(234,246,236,0.88)';
  ctx.font = '17px Georgia, serif';
  const story = won
    ? 'Five jobs, two strips, one tank of evening light.'
    : (plane.crashReason || 'The Saltline keeps another secret.');
  ctx.fillText(story, VIEW.width / 2, y + 124);
  if (won && sortie.bonusLine) {
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 16px ui-monospace, Menlo, monospace';
    ctx.fillText(sortie.bonusLine, VIEW.width / 2, y + 152);
  }
  const rows = [
    ['Final score', String(sortie.score)],
    ['Rings threaded', sortie.ringsHit + ' / 5  (' + sortie.centreHits + ' dead centre)'],
    ['Landings', String(sortie.landings) + ' / 2'],
    ['Fuel remaining', Math.round(plane.fuel) + '%'],
    ['Hull', Math.round(100 - plane.damage) + '%'],
    ['Grade', gradeFor(sortie, plane)],
  ];
  rows.forEach(([label, value], i) => {
    const rowY = y + 182 + i * 22;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(234,246,236,0.7)';
    ctx.font = '15px Georgia, serif';
    ctx.fillText(label, x + 90, rowY);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 16px ui-monospace, Menlo, monospace';
    ctx.fillText(value, x + w - 90, rowY);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f7ecd2';
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText('Press R or ENTER to fly the evening again', VIEW.width / 2, y + h - 22);
}
