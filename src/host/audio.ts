import type { GameEvent, SoundName } from '../game/core/events';
export const effects = {
  press: [320, 150, 90],
  release: [160, 290, 75],
  gate: [95, 235, 320],
  bounce: [150, 790, 240],
  key: [970, 1220, 180],
  steal: [740, 300, 150],
  unlock: [380, 870, 220],
  coin: [1100, 1510, 115],
  shove: [170, 62, 135],
  grab: [220, 400, 110],
  throw: [570, 95, 265],
  crumble: [115, 38, 360],
  zap: [880, 85, 140],
  swap: [330, 910, 360],
  tick: [825, 610, 50],
  thud: [88, 49, 120],
  honk: [307, 282, 255],
} satisfies Record<SoundName, number[]>;
export const uiSounds = {
  move: [410, 500, 60],
  pick: [550, 840, 100],
  back: [380, 240, 130],
  join: [250, 650, 240],
  leave: [470, 175, 250],
  start: [220, 880, 320],
};
export class Audio {
  private ctx?: AudioContext;
  private bus?: DynamicsCompressorNode;
  private master?: GainNode;
  private volume = 0.65;
  private active = 0;
  private last = new Map<string, number>();
  private playing = false;
  private timer?: number;
  unlock() {
    if (!window.AudioContext) return;
    if (!this.ctx) {
      const c = (this.ctx = new AudioContext());
      this.master = c.createGain();
      this.master.gain.value = this.volume;
      this.bus = c.createDynamicsCompressor();
      this.bus.threshold.value = -16;
      this.bus.ratio.value = 10;
      this.bus.connect(this.master).connect(c.destination);
      this.music(this.playing);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
  }
  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master) this.master.gain.value = this.volume;
  }
  private tone(
    f: number,
    end: number,
    ms: number,
    pan = 0,
    delay = 0,
    level = 0.15,
    wave: OscillatorType = 'sine',
  ) {
    const c = this.ctx;
    if (!c || !this.bus || this.active >= 28 || c.state === 'closed') return;
    const osc = c.createOscillator(),
      gain = c.createGain(),
      stereo = c.createStereoPanner();
    const t = c.currentTime + delay,
      stop = t + ms / 1000;
    stereo.pan.value = Math.max(-1, Math.min(1, pan));
    osc.type = wave;
    osc.frequency.setValueAtTime(f, t);
    osc.frequency.exponentialRampToValueAtTime(end, stop);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(level, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, stop);
    osc.connect(gain).connect(stereo).connect(this.bus);
    this.active++;
    osc.onended = () => {
      this.active--;
      osc.disconnect();
    };
    osc.start(t);
    osc.stop(stop + 0.01);
  }
  private allowed(key: string) {
    const t = performance.now();
    if (!this.ctx || t - (this.last.get(key) ?? -100) < 25) return false;
    this.last.set(key, t);
    return true;
  }
  ui(name: keyof typeof uiSounds) {
    const [f, e, d] = uiSounds[name];
    if (this.allowed(name)) this.tone(f, e, d);
  }
  event(e: GameEvent, pan = 0) {
    const key = e.type === 'sound' ? e.name : e.type === 'jump' ? 'jump' + e.player : e.type;
    if (!this.allowed(key)) return;
    const play = (a: number, b: number, d: number, l = 0.15) =>
      this.tone(a, b, d, pan, 0, l, 'triangle');
    switch (e.type) {
      case 'sound': {
        const [a, b, d] = effects[e.name];
        play(a, b, d);
        if (e.name === 'honk') this.tone(386, 362, 290, pan, 0.008, 0.18, 'triangle');
        if (e.name === 'crumble')
          for (let i = 1; i < 5; i++) this.tone(130 + i * 17, 65, 80, pan, i * 0.042);
        break;
      }
      case 'jump': {
        const f = [262, 330, 392, 494, 523, 659, 784][e.player % 7];
        this.tone(f, f * 1.72, 195, pan, 0, 0.11);
        break;
      }
      case 'land':
        play(141, 72, 96);
        break;
      case 'step':
        play(180, 104, 51, 0.045);
        break;
      case 'death':
        for (const [i, f] of [294, 247, 196].entries())
          this.tone(
            f,
            f * (i === 2 ? 0.56 : 0.95),
            i === 2 ? 790 : 240,
            pan,
            i * 0.18,
            0.25,
            'triangle',
          );
        break;
      case 'respawn':
        play(134, 540, 405);
        break;
      case 'checkpoint':
        play(490, 550, 250);
        this.tone(740, 740, 340, pan, 0.1);
        break;
      case 'exit':
        play(350, 1020, 290);
        break;
      case 'emote':
        play(420 + 70 * e.id, 250, 190);
        break;
      case 'win':
        for (const [i, f] of [392, 523, 659, 587, 784, 1046].entries()) {
          this.tone(f, f, i === 5 ? 900 : 320, 0, i * 0.125, 0.2, 'triangle');
          this.tone(f * 0.5, f * 0.5, 380, 0, i * 0.125, 0.12);
        }
        break;
    }
  }
  music(on: boolean) {
    this.playing = on;
    clearInterval(this.timer);
    if (!on || !this.ctx) return;
    let step = 0;
    this.timer = window.setInterval(() => {
      if (this.ctx?.state !== 'running') return;
      const i = step++ % 64,
        k = i % 8;
      const root = [147, 123.47, 98, 110, 147, 98, 123.47, 110][Math.floor(i / 8)];
      if (k === 0 || k === 5) this.tone(root, root * 0.995, 510, 0, 0, 0.055);
      if (k === 2 || k === 6)
        for (const ratio of [1.5, 2, i < 8 || (i >= 32 && i < 40) ? 2.5 : 2.25])
          this.tone(root * ratio, root * ratio, 240, 0.2, 0, 0.023, 'triangle');
      if (k === 3 || (k === 7 && i % 16 === 15)) this.tone(root * 3, root * 3, 210, -0.35, 0.02, 0.03);
    }, 185);
  }
}
