import type { GameEvent, SoundName } from '../game/core/events';
import { clips, type Clip } from './clips';
import { REACTIONS, type Reaction } from '../game/core/reactions';

export const effects = {
  slide: [145, 95, 180],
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
  gong: [196, 185, 1400],
  drum: [130, 42, 260],
  flip: [620, 930, 90],
  stone: [150, 74, 110],
  rune: [660, 990, 210],
  wrong: [205, 118, 340],
  pass: [440, 700, 70],
  fuse: [1500, 1180, 45],
  stomp: [74, 34, 300],
  growl: [95, 60, 420],
  boo: [330, 150, 520],
  caw: [920, 520, 170],
  squeak: [820, 1500, 150],
  munch: [520, 210, 110],
  burp: [150, 62, 260],
  fire: [240, 90, 260],
  splash: [900, 260, 220],
  gust: [320, 140, 420],
  spark: [1700, 240, 160],
  hat: [520, 1040, 220],
  boing: [180, 420, 140],
  crank: [360, 300, 60],
  kick: [240, 90, 120],
  hiss: [1200, 700, 500],
  light: [500, 900, 200],
  creak: [180, 260, 420],
  stare: [880, 440, 260],
  clap: [1400, 300, 60],
  rewind: [300, 1500, 380],
} satisfies Record<SoundName, number[]>;
export const uiSounds = {
  prize: [660, 1320, 320],
  move: [410, 500, 60],
  pick: [550, 840, 100],
  back: [380, 240, 130],
  join: [250, 650, 240],
  leave: [470, 175, 250],
  start: [220, 880, 320],
};
type Cue = readonly [Clip, number, number]; // sample, gain, playback rate
const foley: Partial<Record<SoundName, Cue>> = {
  shove: ['hit', .57, 1.08], grab: ['pop', .29, .76], throw: ['air', .43, 1.32],
  press: ['pat', .25, 1.1], release: ['toe', .17, 1.42], gate: ['latch', .35, 1.3],
  unlock: ['latch', .32, 1.55], coin: ['coin', .23, 1.27], key: ['coin', .32, .9],
  drum: ['drum', .53, .86], gong: ['chink', .16, .72], crumble: ['rustle', .42, .86],
  stone: ['crunch', .4, .76], thud: ['drum', .38, 1.24], stomp: ['hit', .5, .78],
  pass: ['pop', .28, 1.38], kick: ['hit', .44, 1.3], munch: ['crunch', .34, 1.5],
  growl: ['growl', .25, 1.4], squeak: ['squeal', .17, 1.5], clap: ['clap', .25, 1.45],
  hat: ['pop', .31, 1.18], bounce: ['whip', .27, 1.55], boing: ['pop', .32, .82],
  swap: ['whip', .26, 1.23], rewind: ['whip', .26, .9], zap: ['crackle', .31, 1.8],
  splash: ['splash', .33, 1.6], fire: ['gust', .32, .83], gust: ['air', .37, .9],
  spark: ['crackle', .32, 1.65], wrong: ['squeal', .17, .95], light: ['coin', .16, 1.5],
};
const reactions: Record<Reaction, Cue> = {
  laugh: ['giggle', .32, 1], rage: ['growl', .4, .87], dance: ['clap', .3, 1],
  dead: ['drum', .47, .7], cry: ['horn', .26, .98], cheer: ['whistle', .31, 1.16],
};
const feet = ['toe', 'heel', 'tap', 'pat'] as const;
const scrapes = ['drag', 'slide', 'scrape'] as const;

/** The compressor keeps a crowd in check, so there is room to turn it all up. */
const LOUD = 2;
export class Audio {
  private ctx?: AudioContext;
  private bus?: DynamicsCompressorNode;
  private master?: GainNode;
  private volume = 0.65;
  private active = 0;
  private last = new Map<string, number>();
  private playing = false;
  private bank?: AudioBuffer;
  private strides = new Uint8Array(7);
  private scrape = 0;
  private timer?: number;
  private hiss?: AudioBuffer;
  /** Browsers keep a page silent until somebody touches this computer. A phone does not count. */
  get muted() {
    return this.ctx?.state !== 'running';
  }
  unlock() {
    if (!window.AudioContext) return;
    if (!this.ctx) {
      const c = (this.ctx = new AudioContext());
      this.master = c.createGain();
      this.master.gain.value = this.volume * LOUD;
      this.bus = c.createDynamicsCompressor();
      this.bus.threshold.value = -16;
      this.bus.ratio.value = 10;
      this.bus.connect(this.master).connect(c.destination);
      // A single request. Keep the synth playable offline and while decoding.
      void fetch(new URL('./foley.wav', import.meta.url))
        .then(r => r.arrayBuffer()).then(data => c.decodeAudioData(data))
        .then(bank => { this.bank = bank; }).catch(() => {});
      this.music(this.playing);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
  }
  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master) this.master.gain.value = this.volume * LOUD;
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
    if (!c || !this.bus || this.active >= 28 || c.state !== 'running') return;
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
  /** A puff of filtered noise: feet, swings and thumps that small speakers can actually play. */
  private noise(freq: number, end: number, ms: number, pan = 0, level = 0.2, delay = 0) {
    const c = this.ctx;
    if (!c || !this.bus || this.active >= 24 || c.state !== 'running') return;
    if (!this.hiss) {
      this.hiss = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = this.hiss.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = c.createBufferSource(),
      filter = c.createBiquadFilter(),
      gain = c.createGain(),
      stereo = c.createStereoPanner();
    const t = c.currentTime + delay,
      stop = t + ms / 1000;
    src.buffer = this.hiss;
    stereo.pan.value = Math.max(-1, Math.min(1, pan));
    filter.type = 'bandpass';
    filter.Q.value = 1.1;
    filter.frequency.setValueAtTime(freq, t);
    filter.frequency.exponentialRampToValueAtTime(end, stop);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(level, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, stop);
    src.connect(filter).connect(gain).connect(stereo).connect(this.bus);
    this.active++;
    src.onended = () => {
      this.active--;
      src.disconnect();
    };
    src.start(t, Math.random() * 0.5);
    src.stop(stop + 0.01);
  }
  private sample(pan: number, clip: Clip, level: number, rate: number, delay = 0) {
    const c = this.ctx;
    if (!this.bank || !c || !this.bus || c.state !== 'running' || this.active >= 24) return;
    const src = c.createBufferSource(), gain = c.createGain(), stereo = c.createStereoPanner();
    const [start, duration] = clips[clip];
    src.buffer = this.bank;
    src.playbackRate.value = rate;
    gain.gain.value = level;
    stereo.pan.value = Math.max(-1, Math.min(1, pan));
    src.connect(gain).connect(stereo).connect(this.bus);
    this.active++;
    src.onended = () => { this.active--; src.disconnect(); };
    src.start(c.currentTime + delay, start / 1000, duration / 1000);
  }
  private allowed(key: string, gap = 25) {
    const t = performance.now();
    if (!this.ctx || t - (this.last.get(key) ?? -Infinity) < gap) return false;
    this.last.set(key, t);
    return true;
  }
  ui(name: keyof typeof uiSounds) {
    const [f, e, d] = uiSounds[name];
    if (!this.allowed(name)) return;
    if (name === 'pick' || name === 'join') this.sample(0, 'pop', .23, name === 'pick' ? 1.36 : .96);
    if (name === 'prize' || name === 'start') this.sample(0, 'coin', .19, 1.1);
    this.tone(f, e, d);
  }
  event(e: GameEvent, pan = 0) {
    const key = e.type === 'sound' ? e.name : e.type === 'jump' || e.type === 'land' || e.type === 'step' || e.type === 'emote' ? e.type + e.player : e.type;
    if (!this.allowed(key)) return;
    const play = (a: number, b: number, d: number, l = 0.15) =>
      this.tone(a, b, d, pan, 0, l, 'triangle');
    switch (e.type) {
      case 'sound': {
        if (this.bank && e.name === 'slide') {
          this.sample(pan, scrapes[this.scrape++ % scrapes.length], .29, 1.32);
          return;
        }
        const cue = foley[e.name];
        if (cue) this.sample(pan, ...cue);
        if (this.bank && (e.name === 'shove' || e.name === 'throw' || e.name === 'grab' ||
          e.name === 'coin' || e.name === 'thud' || e.name === 'stone' || e.name === 'clap')) return;
        const [a, b, d] = effects[e.name];
        play(a, b, d);
        if (e.name === 'shove') {
          this.noise(1500, 350, 130, pan, 0.55);
          this.tone(330, 110, 130, pan, 0.01, 0.24, 'triangle');
        }
        if (e.name === 'grab') this.noise(700, 1300, 90, pan, 0.35);
        if (e.name === 'throw') this.noise(500, 2400, 260, pan, 0.5);
        if (e.name === 'stone') this.noise(420, 160, 170, pan, 0.6);
        if (e.name === 'thud') this.noise(380, 130, 150, pan, 0.6);
        if (e.name === 'honk') this.tone(386, 362, 290, pan, 0.008, 0.18, 'triangle');
        if (e.name === 'gong')
          for (const [i, k] of [1.52, 2.27, 2.96].entries())
            this.tone(196 * k, 193 * k, 1100 - i * 250, pan, 0, 0.09);
        if (e.name === 'drum') this.tone(320, 90, 90, pan, 0, 0.14, 'triangle');
        if (e.name === 'rune') this.tone(1320, 1320, 260, pan, 0.07, 0.08);
        if (e.name === 'crumble')
          for (let i = 1; i < 5; i++) this.tone(130 + i * 17, 65, 80, pan, i * 0.042);
        break;
      }
      case 'power':
        if (this.bank) {
          const cue = foley[e.kind === 'wind' ? 'gust' : e.kind === 'water' ? 'splash' : e.kind]!;
          this.sample(pan, ...cue);
          return;
        }
        if (e.kind === 'fire') { this.tone(180, 70, 260, pan, 0, 0.14, 'sawtooth'); this.noise(900, 300, 320, pan, 0.6); }
        if (e.kind === 'water') this.noise(2600, 700, 240, pan, 0.55);
        if (e.kind === 'wind') this.noise(500, 1500, 420, pan, 0.75);
        if (e.kind === 'spark') { this.tone(1900, 180, 130, pan, 0, 0.14, 'square'); this.tone(900, 1700, 60, pan, 0.05, 0.1, 'square'); }
        break;
      case 'jump': {
        const f = [262, 330, 392, 494, 523, 659, 784][e.player % 7];
        if (this.bank) {
          if (!this.allowed('jumpGroup', 34)) return;
          this.sample(pan, 'pop', .24, 1 + e.player * .046);
          this.tone(f, f * 1.72, 150, pan, 0, .115);
          return;
        }
        this.tone(f, f * 1.72, 195, pan, 0, 0.28);
        this.noise(700, 1500, 80, pan, 0.35);
        break;
      }
      case 'land':
        if (this.bank) {
          if (this.allowed('landGroup', 46)) this.sample(pan, 'drum', .26, 1.25 + e.player * .048);
          return;
        }
        play(170, 80, 96, 0.26);
        this.noise(620, 220, 85, pan, 0.8);
        break;
      case 'step':
        // A little pitch each, and a left and a right foot, so a crowd sounds like a crowd.
        const foot = (this.strides[e.player % 7]++ + e.player) % feet.length;
        if (!this.allowed('footGroup', 58) || this.active >= 12) return;
        if (this.bank) {
          this.sample(pan, feet[foot], .115, 1.08 + e.player * .035);
          return;
        }
        this.noise((foot % 2 ? 900 : 1120) + (e.player % 7) * 70, 480, 48, pan, 0.42);
        play(foot % 2 ? 210 : 235, 120, 45, 0.08);
        break;
      case 'death':
        this.sample(pan, 'hit', .43, .87);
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
        this.sample(pan, 'coin', .26, 1.06);
        play(490, 550, 250);
        this.tone(740, 740, 340, pan, 0.1);
        break;
      case 'exit':
        this.sample(pan, 'pop', .26, 1.5);
        play(350, 1020, 290);
        break;
      case 'emote':
        if (this.bank && REACTIONS[e.id]) {
          if (!this.allowed('reactionGroup', 110)) return;
          const id = REACTIONS[e.id].id;
          const [clip, level, rate] = reactions[id];
          this.sample(pan, clip, level, rate * (.94 + e.player * .035), id === 'dead' ? .3 : 0);
          if (id !== 'dance' && id !== 'dead' && id !== 'cheer') return;
        }
        this.reaction(e.id, [0, 3, 7, -4, 5, -2, 9][e.player % 7], pan);
        break;
      case 'win':
        this.sample(0, 'clap', .29, 1.06, .45);
        for (const [i, f] of [392, 523, 659, 587, 784, 1046].entries()) {
          this.tone(f, f, i === 5 ? 900 : 320, 0, i * 0.125, 0.2, 'triangle');
          this.tone(f * 0.5, f * 0.5, 380, 0, i * 0.125, 0.12);
        }
        break;
    }
  }
  /** Voices for the reactions, pitched per person so you can hear who it is. Same order as REACTIONS. */
  private reaction(id: number, semis: number, pan: number) {
    const k = 2 ** (semis / 12);
    const say = (f: number, end: number, ms: number, at: number, level = 0.14, wave: OscillatorType = 'triangle') =>
      this.tone(f * k, end * k, ms, pan, at, level, wave);
    switch (id) {
      case 0: // ha ha ha ha
        for (let i = 0; i < 7; i++) say(560 - i * 32, 390 - i * 26, 105, i * 0.145 + (i > 3 ? 0.13 : 0), 0.17);
        break;
      case 1: // a growl that goes up, and two stamps
        for (let i = 0; i < 6; i++) say(105 + i * 16, 82 + i * 18, 170, i * 0.13, 0.1, 'sawtooth');
        for (const at of [0, 0.42, 0.84]) say(90, 38, 140, at, 0.24, 'sine');
        break;
      case 2: // a little tune with a beat
        for (const [i, f] of [262, 392, 330, 392, 349, 440, 523, 392].entries()) {
          say(f, f, 190, i * 0.162, 0.1, 'square');
          if (i % 2 === 0) say(120, 45, 110, i * 0.162, 0.24, 'sine');
          else say(2400, 900, 40, i * 0.162, 0.05);
        }
        break;
      case 3: // sad trombone, then the floor
        for (const [i, f] of [311, 294, 277].entries()) say(f, f * 0.97, 260, i * 0.27, 0.09, 'sawtooth');
        say(262, 185, 900, 0.81, 0.1, 'sawtooth');
        say(95, 36, 180, 0.3, 0.26, 'sine');
        break;
      case 4: // waaah, waaah
        for (const at of [0, 0.72]) {
          say(420, 640, 200, at, 0.13);
          say(640, 330, 460, at + 0.19, 0.13);
          say(646, 336, 460, at + 0.19, 0.08, 'sawtooth');
        }
        break;
      case 5: // ta-daa
        for (const [i, f] of [392, 392, 523].entries()) for (const h of [1, 1.26, 1.5]) say(f * h, f * h, i === 2 ? 620 : 100, i * 0.13, 0.08);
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
