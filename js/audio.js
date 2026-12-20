// Procedural Web Audio API Sound Effects

window.MC = window.MC || {};

MC.Audio = (() => {
  let ctx = null;
  let noiseBuf = null;

  function ensureCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      const len = ctx.sampleRate * 0.5;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function playNoise(freq, q, dur, vol, pitchDrop = 0.7) {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;

    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, freq * pitchDrop), now + dur);
    filter.Q.value = q;

    const gain = c.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    src.start(now);
    src.stop(now + dur);
  }

  function playTone(f1, f2, dur, vol = 0.12, type = 'triangle') {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f1, now);
    osc.frequency.exponentialRampToValueAtTime(f2, now + dur);
    const gain = c.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + dur);
  }

  function playBreak(soundType) {
    switch (soundType) {
      case 'stone': playNoise(900, 1.5, 0.14, 0.25); playTone(160, 75, 0.09, 0.14); break;
      case 'wood': playNoise(520, 2.0, 0.13, 0.22); playTone(210, 110, 0.08, 0.12); break;
      case 'glass': playNoise(3400, 3.5, 0.18, 0.24, 0.5); break;
      case 'sand': playNoise(1500, 0.8, 0.14, 0.18); break;
      case 'leaves': playNoise(2000, 0.7, 0.12, 0.15); break;
      default: playNoise(680, 1.0, 0.13, 0.2); break;
    }
  }

  function playPlace(soundType) {
    switch (soundType) {
      case 'stone': playTone(180, 110, 0.07, 0.15); playNoise(700, 1.8, 0.07, 0.12); break;
      case 'wood': playTone(240, 140, 0.07, 0.15); playNoise(450, 2.0, 0.07, 0.1); break;
      default: playTone(140, 90, 0.07, 0.12); playNoise(500, 1.2, 0.07, 0.12); break;
    }
  }

  function playStep(soundType) {
    const jitter = 0.88 + Math.random() * 0.24;
    if (soundType === 'stone') playNoise(750 * jitter, 1.8, 0.06, 0.07);
    else if (soundType === 'sand') playNoise(1400 * jitter, 0.8, 0.07, 0.06);
    else if (soundType === 'wood') playNoise(460 * jitter, 2.2, 0.06, 0.07);
    else playNoise(560 * jitter, 1.1, 0.065, 0.065);
  }

  function playSplash() {
    playNoise(900, 0.6, 0.25, 0.2, 0.45);
  }

  function playHurt() {
    playTone(190, 65, 0.18, 0.22, 'sawtooth');
  }

  function playPickup() {
    playTone(540, 880, 0.08, 0.1, 'sine');
  }

  function playExplosion() {
    playNoise(220, 0.5, 0.65, 0.4, 0.25);
    playTone(90, 28, 0.55, 0.3, 'sawtooth');
  }

  return { playBreak, playPlace, playStep, playSplash, playHurt, playPickup, playExplosion, ensureCtx };
})();
