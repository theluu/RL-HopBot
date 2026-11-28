/** 8-bit style sound made on the fly with Web Audio: no sound files, nothing to license. */

export interface SoundSettings {
  sfx: boolean;
  music: boolean;
  volume: number;
}

interface Storage {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

const KEY = "hopbot-sound";
const DEFAULTS: SoundSettings = { sfx: true, music: false, volume: 0.6 };

export function loadSettings(s: Storage): SoundSettings {
  try {
    const v = JSON.parse(s.getItem(KEY) ?? "null");
    if (v && typeof v.sfx === "boolean" && typeof v.music === "boolean" && typeof v.volume === "number") return v;
  } catch {
    /* fall through to defaults */
  }
  return { ...DEFAULTS };
}

export function saveSettings(s: Storage, v: SoundSettings) {
  s.setItem(KEY, JSON.stringify(v));
}

const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);

// Original 16-step loops (eighth notes). 0 = rest.
const SONGS: Record<number, { bpm: number; lead: OscillatorType; melody: number[]; bass: number[]; echo?: boolean }> = {
  1: { bpm: 132, lead: "square", melody: [72, 76, 79, 76, 74, 77, 81, 77, 72, 76, 79, 84, 83, 79, 76, 74], bass: [48, 0, 55, 0, 50, 0, 57, 0, 48, 0, 55, 0, 55, 0, 43, 0] },
  2: { bpm: 96, lead: "triangle", echo: true, melody: [69, 0, 72, 76, 0, 72, 67, 0, 65, 0, 69, 72, 0, 69, 64, 71], bass: [45, 0, 0, 0, 43, 0, 0, 0, 41, 0, 0, 0, 40, 0, 0, 0] },
  3: { bpm: 152, lead: "square", melody: [62, 65, 69, 65, 62, 65, 70, 69, 60, 64, 67, 64, 61, 64, 69, 73], bass: [38, 38, 50, 38, 38, 38, 50, 38, 36, 36, 48, 36, 37, 37, 49, 37] },
};

type Listener = (s: SoundSettings) => void;

class Sound {
  settings: SoundSettings = typeof localStorage !== "undefined" ? loadSettings(localStorage) : { ...DEFAULTS };
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private listeners = new Set<Listener>();
  private song: { world: number; step: number; next: number; timer: number } | null = null;
  private wantWorld = 0;

  /** Browsers only allow audio after a click or key press; call this from one. */
  unlock() {
    if (this.ctx || typeof AudioContext === "undefined") {
      void this.ctx?.resume();
      return;
    }
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    this.sfxBus = ctx.createGain();
    this.sfxBus.connect(this.master);
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.35;
    this.musicBus.connect(this.master);
    const len = ctx.sampleRate * 0.5;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.apply();
    if (this.wantWorld) this.startMusic(this.wantWorld);
  }

  subscribe(fn: Listener) {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }

  set(patch: Partial<SoundSettings>) {
    this.settings = { ...this.settings, ...patch };
    if (typeof localStorage !== "undefined") saveSettings(localStorage, this.settings);
    this.apply();
    if (patch.music === true && this.wantWorld) this.startMusic(this.wantWorld);
    if (patch.music === false) this.stopSong();
    this.listeners.forEach((l) => l(this.settings));
  }

  private apply() {
    if (!this.master || !this.ctx) return;
    this.master.gain.setTargetAtTime(this.settings.volume, this.ctx.currentTime, 0.02);
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slide?: number, delay = 0, bus = this.sfxBus) {
    if (!this.ctx || !bus) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private hiss(dur: number, vol: number, freq: number, delay = 0) {
    if (!this.ctx || !this.sfxBus || !this.noise) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(80, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.sfxBus);
    src.start(t);
    src.stop(t + dur);
  }

  /** Play a game event: jump, land, coin, stomp, spring, death, win, beep, go. */
  play(name: string) {
    if (!this.settings.sfx || !this.ctx) return;
    switch (name) {
      case "jump":
        return this.tone(330, 0.14, "square", 0.12, 660);
      case "land":
        return this.hiss(0.06, 0.12, 900);
      case "coin":
        this.tone(988, 0.07, "square", 0.1);
        return this.tone(1319, 0.22, "square", 0.1, undefined, 0.07);
      case "stomp":
        this.hiss(0.12, 0.25, 2000);
        return this.tone(220, 0.12, "square", 0.12, 110);
      case "spring":
        return this.tone(200, 0.35, "triangle", 0.25, 900);
      case "death":
        this.hiss(0.4, 0.3, 3000);
        return this.tone(440, 0.6, "square", 0.12, 70);
      case "win":
        [72, 76, 79, 84, 79, 84].forEach((n, i) => this.tone(midi(n), i === 5 ? 0.5 : 0.12, "square", 0.12, undefined, i * 0.11));
        return;
      case "beep":
        return this.tone(660, 0.12, "square", 0.12);
      case "go":
        return this.tone(1320, 0.3, "square", 0.12);
    }
  }

  /** Loop the music for a world (only if music is switched on). */
  startMusic(world: number) {
    this.wantWorld = world;
    if (!this.ctx || !this.settings.music) return;
    if (this.song?.world === world) return;
    this.stopSong();
    const song = { world, step: 0, next: this.ctx.currentTime + 0.05, timer: 0 };
    const s = SONGS[world];
    const eighth = 60 / s.bpm / 2;
    song.timer = window.setInterval(() => {
      if (!this.ctx) return;
      while (song.next < this.ctx.currentTime + 0.12) {
        const i = song.step % 16;
        const delay = song.next - this.ctx.currentTime;
        const m = s.melody[i];
        if (m) {
          this.tone(midi(m), eighth * 0.9, s.lead, 0.09, undefined, delay, this.musicBus);
          if (s.echo) this.tone(midi(m), eighth * 0.9, s.lead, 0.03, undefined, delay + eighth * 1.5, this.musicBus);
        }
        const b = s.bass[i];
        if (b) this.tone(midi(b), eighth * 1.6, "triangle", 0.16, undefined, delay, this.musicBus);
        song.step++;
        song.next += eighth;
      }
    }, 25);
    this.song = song;
  }

  stopMusic() {
    this.wantWorld = 0;
    this.stopSong();
  }

  private stopSong() {
    if (this.song) clearInterval(this.song.timer);
    this.song = null;
  }
}

export const sound = new Sound();
