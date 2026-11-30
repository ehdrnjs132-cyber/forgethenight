// Frame-rate budget (2026-11-30 performance pass, user: "cpu/gpu 많이 먹는지 확인해서 효율적으로, 핸드폰도").
// On phones the screens that mostly sit still (forge, lobby, evening, menus) run at 30 fps, which halves the
// CPU/GPU work and the heat; the moments that move — a hammer strike and its effects, the duel — get 60.
import type Phaser from 'phaser';
import { PORTRAIT } from './layout';

/** The calm cap on phones. 30 divides a 60 Hz screen evenly, so motion stays even. */
const CALM_FPS = 30;

interface Loop {
  running: boolean;
  fpsLimit: number;
  hasFpsLimit: boolean;
  _limitRate: number;
  forceSetTimeOut: boolean;
  _target: number;
  raf: { stop(): void; start(cb: (t: number) => void, forceSetTimeOut: boolean, delay: number): void };
  step(t: number): void;
  stepLimitFPS(t: number): void;
}

/** Cap the game loop at `fps` (0 = no cap). Restarts the frame callback only when the cap changes. */
function setCap(game: Phaser.Game, fps: number) {
  const loop = game.loop as unknown as Loop;
  const on = fps > 0;
  if (loop.hasFpsLimit === on && (!on || loop.fpsLimit === fps)) return;
  loop.fpsLimit = fps;
  loop.hasFpsLimit = on;
  loop._limitRate = on ? 1000 / fps : 0;
  if (!loop.running) return;
  loop.raf.stop();
  loop.raf.start((on ? loop.stepLimitFPS : loop.step).bind(loop), loop.forceSetTimeOut, loop._target);
}

/** Something is moving now (a strike, a fight): full frame rate. */
export function busyFrames(game: Phaser.Game) {
  if (PORTRAIT) setCap(game, 0);
}

/** Back to the calm cap (phones). */
export function calmFrames(game: Phaser.Game) {
  if (PORTRAIT) setCap(game, CALM_FPS);
}
