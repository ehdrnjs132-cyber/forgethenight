// Sound files (config/sounds.ts): loads the ready ones (and, with ?dummysound, every dummy too), plays effects,
// keeps one music track and one ambience track running. Sfx falls back to its synthesised sound when an
// effect has no file loaded, so swapping a real file in changes the game without touching the code.
import Phaser from 'phaser';
import { SOUNDS, SOUND_BY_ID, soundFile, soundKey } from '../../config/sounds';

let game: Phaser.Game | null = null;
let muted = false;
let musicId: string | null = null;
let ambId: string | null = null;
let music: Phaser.Sound.BaseSound | null = null;
let amb: Phaser.Sound.BaseSound | null = null;

/** ?dummysound: play every file, dummies included, to check when each sound fires. */
export const DUMMY_MODE = (() => {
  try {
    return new URLSearchParams(location.search).has('dummysound');
  } catch {
    return false;
  }
})();

/** Queue the sound files on the boot loader (after ready.json says which ones are real). */
export function loadSounds(scene: Phaser.Scene) {
  scene.load.json('snd-ready', 'assets/audio/ready.json');
  scene.load.once('filecomplete-json-snd-ready', (_k: string, _t: string, ready: unknown) => {
    const ok = new Set(Array.isArray(ready) ? (ready as string[]) : []);
    for (const s of SOUNDS) if (DUMMY_MODE || ok.has(s.id)) scene.load.audio(soundKey(s.id), `assets/audio/${soundFile(s)}`);
  });
}

export function initBank(g: Phaser.Game, startMuted: boolean) {
  game = g;
  muted = startMuted;
}

export function hasSound(id: string): boolean {
  return !!game && game.cache.audio.exists(soundKey(id));
}

/** Play a one-shot effect; false when there is no file for it (the caller may fall back to its synth). */
const lastPlayed: Record<string, number> = {};

export function playSound(id: string): boolean {
  if (!game || !hasSound(id)) return false;
  if (muted) return true;
  // one press can reach the same cue twice (every Button clicks, and some handlers click too): play it once
  const now = performance.now();
  if (now - (lastPlayed[id] ?? -1e9) < 60) return true;
  lastPlayed[id] = now;
  game.sound.play(soundKey(id), { volume: SOUND_BY_ID[id]?.volume ?? 0.8 });
  return true;
}

function startLoop(id: string | null, current: Phaser.Sound.BaseSound | null): Phaser.Sound.BaseSound | null {
  current?.destroy();
  if (!game || !id || !hasSound(id) || muted) return null;
  const s = game.sound.add(soundKey(id), { loop: true, volume: SOUND_BY_ID[id]?.volume ?? 0.4 });
  s.play();
  return s;
}

/** Switch the background music (the same track keeps playing). null stops it. */
export function setMusic(id: string | null) {
  if (id === musicId && (music || !id)) return;
  musicId = id;
  music = startLoop(id, music);
}

/** Switch the ambience loop (separate from the music). null stops it. */
export function setAmbience(id: string | null) {
  if (id === ambId && (amb || !id)) return;
  ambId = id;
  amb = startLoop(id, amb);
}

/**
 * A scene's music and ambience, set when it starts and again whenever it resumes (after an overlay closed).
 * undefined leaves that track as it is; null stops it.
 */
export function bindMusic(scene: Phaser.Scene, bgm: string | null | undefined | (() => string | null), ambience?: string | null) {
  const apply = () => {
    if (bgm !== undefined) setMusic(typeof bgm === 'function' ? bgm() : bgm);
    if (ambience !== undefined) setAmbience(ambience);
  };
  apply();
  scene.events.on(Phaser.Scenes.Events.RESUME, apply);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(Phaser.Scenes.Events.RESUME, apply));
}

/** The lobby sound switch: loops stop when muted and come back when unmuted. */
export function setBankMuted(on: boolean) {
  muted = on;
  const m = musicId;
  const a = ambId;
  music?.destroy();
  amb?.destroy();
  music = amb = null;
  musicId = ambId = null;
  if (!on) {
    setMusic(m);
    setAmbience(a);
  } else {
    musicId = m;
    ambId = a;
  }
}
