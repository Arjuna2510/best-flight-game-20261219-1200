// Procedural WebAudio: a puttering radial engine, wind rush that grows
// with airspeed, a ring chime and a touchdown thump. No audio files,
// everything is oscillators and filtered noise, mutable with M.

export function createAudio() {
  let ctx = null, engineOsc = null, engineGain = null;
  let windSource = null, windGain = null, master = null;
  let muted = false;

  function ensureContext() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.8;
    master.connect(ctx.destination);

    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 55;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(master);
    engineOsc.start();

    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03;
      data[i] = last * 3.2;
    }
    windSource = ctx.createBufferSource();
    windSource.buffer = noiseBuffer;
    windSource.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 900;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSource.connect(windFilter).connect(windGain).connect(master);
    windSource.start();
    return true;
  }

  return {
    start() { ensureContext(); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.8;
      return muted;
    },
    get muted() { return muted; },
    update(plane, flying) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const rpm = flying ? 48 + plane.throttle * 95 + plane.speed * 0.35 : 0;
      engineOsc.frequency.setTargetAtTime(Math.max(30, rpm), t, 0.08);
      engineGain.gain.setTargetAtTime(flying ? 0.05 + plane.throttle * 0.075 : 0, t, 0.1);
      windGain.gain.setTargetAtTime(
        flying && !plane.onGround ? Math.min(0.16, plane.speed / 700) : 0.012, t, 0.15);
    },
    chime(centred) {
      if (!ensureContext()) return;
      const notes = centred ? [880, 1174, 1568] : [784, 1046];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const start = ctx.currentTime + i * 0.09;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.14, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);
        osc.connect(gain).connect(master);
        osc.start(start);
        osc.stop(start + 0.6);
      });
    },
    thump(hard) {
      if (!ensureContext()) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hard ? 70 : 95, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(38, ctx.currentTime + 0.22);
      gain.gain.setValueAtTime(hard ? 0.3 : 0.16, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.3);
      osc.connect(gain).connect(master);
      osc.start();
      osc.stop(ctx.currentTime + 0.32);
    },
  };
}
