// Keyboard and mouse controls. Arrows or A/D roll, Up/Down pitch,
// W/S throttle, Space brake/flaps, R restart, P pause, M mute, C camera.
// Mouse steer is optional: hold the button and the nose follows the pointer.

export function createInput(canvas, hooks) {
  const keys = new Set();
  const input = {
    pitch: 0, roll: 0, throttleUp: false, throttleDown: false, brake: false,
    mouseSteer: false, mouseX: 0, mouseY: 0,
  };
  const handled = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];

  window.addEventListener('keydown', (event) => {
    if (handled.includes(event.code)) event.preventDefault();
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'KeyR') hooks.onRestart();
    if (event.code === 'KeyP' || event.code === 'Escape') hooks.onPause();
    if (event.code === 'KeyM') hooks.onMute();
    if (event.code === 'KeyC') hooks.onCamera();
    if (event.code === 'Enter' || event.code === 'Space') hooks.onConfirm();
    if (event.code === 'Digit1') hooks.onDifficulty('calm');
    if (event.code === 'Digit2') hooks.onDifficulty('gusty');
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointerdown', (event) => {
    input.mouseSteer = true;
    updateMouse(event);
    hooks.onConfirm();
  });
  window.addEventListener('pointerup', () => { input.mouseSteer = false; });
  canvas.addEventListener('pointermove', updateMouse);
  function updateMouse(event) {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    input.mouseY = ((event.clientY - rect.top) / rect.height) * 2 - 1;
  }

  input.poll = function pollInput() {
    const left = keys.has('ArrowLeft') || keys.has('KeyA');
    const right = keys.has('ArrowRight') || keys.has('KeyD');
    const up = keys.has('ArrowUp');
    const down = keys.has('ArrowDown');
    input.roll = (right ? 1 : 0) - (left ? 1 : 0);
    input.pitch = (up ? 1 : 0) - (down ? 1 : 0);
    if (input.mouseSteer) {
      input.roll = clampInput(input.mouseX * 1.6);
      input.pitch = clampInput(-input.mouseY * 1.4);
    }
    input.throttleUp = keys.has('KeyW') || keys.has('ShiftLeft') || keys.has('ShiftRight');
    input.throttleDown = keys.has('KeyS') || keys.has('ControlLeft') || keys.has('ControlRight');
    input.brake = keys.has('Space') || keys.has('KeyB');
    return input;
  };
  return input;
}

function clampInput(v) { return v < -1 ? -1 : v > 1 ? 1 : v; }

export const CONTROL_LINES = [
  ['W / S', 'Throttle up / down'],
  ['Arrows or A D', 'Pitch and roll (bank to turn)'],
  ['Space', 'Brake on ground, flaps in air'],
  ['Mouse hold', 'Steer toward the pointer'],
  ['C', 'Chase / cockpit camera'],
  ['P', 'Pause      M  Mute      R  Restart'],
];
