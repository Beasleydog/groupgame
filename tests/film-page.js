// Runs in the host page before anything else, for film.ts. The page gets a clock that only moves when we say so, so a
// level is filmed as fast as this computer can draw it, with every frame there and the sound in the right place.
(() => {
  const later = window.setTimeout.bind(window), paint = window.requestAnimationFrame.bind(window);
  // Draw on the processor. Copying every frame back from the graphics card is slower, and only one page can do it at a time.
  const context = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, o) { return context.call(this, kind, kind === '2d' ? { ...o, willReadFrequently: true } : o); };
  let now = 0;
  const frames = [], timers = [], ending = [];
  performance.now = () => now;
  window.requestAnimationFrame = (f) => frames.push(f);
  window.setInterval = (f, ms) => timers.push({ f, ms, at: now + ms });
  window.clearInterval = (id) => { if (timers[id - 1]) timers[id - 1].off = true; };
  /**
   * Stands in for the real sound card. It only writes down what it is asked to play, because thousands of sounds made
   * up front are too much for any page. `render` makes each one just before it is due.
   */
  let sound;
  const param = () => { const p = { ops: [] }; for (const k of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime']) p[k] = (...a) => p.ops.push([k, a]); return p; };
  const PARAMS = { Oscillator: ['frequency'], Gain: ['gain'], StereoPanner: ['pan'], BiquadFilter: ['frequency', 'Q'], DynamicsCompressor: ['threshold', 'ratio'], BufferSource: [] };
  window.AudioContext = class {
    constructor() { sound = this; this.destination = { end: true }; this.sampleRate = 48000; this.state = 'running'; this.starts = []; }
    get currentTime() { return now / 1000; }
    resume() { return Promise.resolve(); }
    createBuffer(channels, length, sampleRate) { return new AudioBuffer({ numberOfChannels: channels, length, sampleRate }); }
    async render(seconds) {
      const c = new OfflineAudioContext(2, Math.ceil(seconds * 48000), 48000), kept = new Map();
      const make = (n) => {
        if (n.end) return c.destination;
        if (kept.has(n)) return kept.get(n);
        const real = c['create' + n.kind]();
        for (const k of PARAMS[n.kind]) { if (n[k].value !== undefined) real[k].value = n[k].value; for (const [f, a] of n[k].ops) real[k][f](...a); }
        if (n.type) real.type = n.type; if (n.buffer) real.buffer = n.buffer;
        if (n.kind === 'DynamicsCompressor' || n.to?.end) kept.set(n, real);
        real.connect(make(n.to)); return real;
      };
      const due = this.starts.filter((n) => n.on[0] < seconds).sort((a, b) => a.on[0] - b.on[0]);
      const play = (until) => { while (due.length && due[0].on[0] < until) { const n = due.shift(), real = make(n); real.start(...n.on); real.stop(n.off); } };
      for (let t = 0.5; t < seconds; t += 0.5) c.suspend(t).then(() => { play(t + 0.6); c.resume(); });
      play(0.6);
      return c.startRendering();
    }
  };
  for (const kind of Object.keys(PARAMS)) window.AudioContext.prototype['create' + kind] = function () {
    const n = { kind, connect: (to) => (n.to = to), disconnect() {}, start: (...on) => { n.on = on; this.starts.push(n); }, stop: (t) => { n.off = t; ending.push({ t: t * 1000, node: n }); } };
    for (const k of PARAMS[kind]) n[k] = param();
    return n;
  };
  const step = (ms) => {
    now += ms;
    for (let i = ending.length - 1; i >= 0; i--) if (ending[i].t <= now) { ending[i].node.onended?.(); ending.splice(i, 1); }
    for (const t of timers) while (!t.off && t.at <= now) { t.f(); t.at += t.ms; }
    for (const f of frames.splice(0)) f(now);
  };
  const FACE = '"Darumadrop One", sans-serif', BODY = '"M PLUS Rounded 1c", sans-serif', INK = '#1d1a2b', PAPER = '#fff6e5';
  /** The words the page lays over the game, painted on: they are not part of the canvas. */
  function words(c, W, H) {
    const pill = (text, x, y, size, fill, ink, font, line) => {
      c.font = `800 ${size}px ${font}`; const w = c.measureText(text).width + size * 1.5, h = size * 1.75;
      c.beginPath(); c.roundRect(x, y, w, h, h * 0.36); c.fillStyle = fill; c.fill(); if (line) { c.lineWidth = 3; c.strokeStyle = INK; c.stroke(); }
      c.fillStyle = ink; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(text, x + size * 0.75, y + h / 2 + 1); return w;
    };
    let x = 24; for (const b of document.querySelectorAll('.hud > b')) x += pill(b.textContent, x, 20, 19, PAPER, INK, BODY, true) + 10;
    const hint = document.querySelector('#hint');
    if (hint && !hint.hidden) {
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = INK;
      c.font = `46px ${FACE}`; c.fillText(hint.querySelector('h2').textContent, W / 2, 48);
      c.font = `800 21px ${BODY}`; c.fillText([...hint.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join(' '), W / 2, 92);
    }
    const strip = document.querySelector('#banner');
    if (strip && !strip.hidden && strip.textContent.trim()) {
      const rows = [[]]; for (const n of strip.childNodes) if (n.nodeName === 'BR') rows.push([]); else rows.at(-1).push(n);
      const size = 38, tall = size * 1.6; c.fillStyle = INK; c.fillRect(0, H * 0.34, W, rows.length * tall + 34);
      rows.forEach((row, i) => {
        c.font = `${size}px ${FACE}`; const wide = row.map((n) => c.measureText(n.textContent).width + (n.nodeName === 'B' ? 32 : 0)), y = H * 0.34 + 17 + (i + 0.5) * tall;
        let at = W / 2 - wide.reduce((a, w) => a + w, 0) / 2; c.textAlign = 'left'; c.textBaseline = 'middle';
        row.forEach((n, j) => { if (n.nodeName === 'B') { c.beginPath(); c.roundRect(at + 3, y - 25, wide[j] - 6, 50, 16); c.fillStyle = n.style.background; c.fill(); c.fillStyle = INK; c.fillText(n.textContent, at + 16, y + 2); } else { c.fillStyle = PAPER; c.fillText(n.textContent, at, y + 2); } at += wide[j]; });
      });
    }
  }
  const text64 = (b) => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
  window.film = async (fps, most) => {
    await Promise.all([document.fonts.load(`40px ${FACE}`), document.fonts.load(`800 20px ${BODY}`)]);
    const W = 1280, H = 720, out = new OffscreenCanvas(W, H), c = out.getContext('2d', { alpha: false, willReadFrequently: true }), chunks = [];
    let failed;
    const enc = new VideoEncoder({ output: (k) => { const b = new Uint8Array(k.byteLength); k.copyTo(b); chunks.push(b); }, error: (e) => (failed = e) });
    enc.configure({ codec: 'avc1.640028', width: W, height: H, bitrate: 4e6, framerate: fps, avc: { format: 'annexb' }, hardwareAcceleration: 'prefer-software' });
    const flush = async () => { while (chunks.length) await window.keep('h264', text64(chunks.shift())); };
    let n = 0, done = false;
    for (; n < most * fps && !done; n++) {
      step(1000 / fps);
      const ui = document.querySelector('#ui').dataset.screen; done = ui === 'results';
      if (done) break;
      c.drawImage(document.querySelector('#prize') ?? document.querySelector('#game'), 0, 0, W, H); words(c, W, H);
      const f = new VideoFrame(out, { timestamp: (n * 1e6) / fps }); enc.encode(f, { keyFrame: n % (fps * 2) === 0 }); f.close();
      if (failed) throw failed;
      while (enc.encodeQueueSize > 6) await new Promise((r) => later(r, 1));
      // Finished frames are only let go of when the browser gets to paint. Without this it runs out of memory.
      if (n % 12 === 0) await new Promise((r) => paint(r));
      if (n % 60 === 0) await flush();
    }
    await enc.flush(); await flush();
    if (sound) {
      const b = await sound.render(n / fps), l = b.getChannelData(0), r = b.getChannelData(1), size = Math.min(l.length, Math.ceil((n / fps) * 48000)), pcm = new Int16Array(size * 2);
      for (let i = 0; i < size; i++) { pcm[i * 2] = Math.max(-1, Math.min(1, l[i])) * 32767; pcm[i * 2 + 1] = Math.max(-1, Math.min(1, r[i])) * 32767; }
      const bytes = new Uint8Array(pcm.buffer); for (let i = 0; i < bytes.length; i += 3e6) await window.keep('pcm', text64(bytes.subarray(i, i + 3e6)));
    }
    return { done, seconds: n / fps };
  };
})();
