// What other players see of this game, kept fresh while playing (user 2026-12-01):
// - the ranking profile (swords on the rack, the one being enhanced, day, play time) → server /api/profile
// - the duel room's sword (it used to change only when the duel screen sent it) → the live connection
import type { GameCore } from '../core/game';
import { account, sendProfile } from './account';
import { duel, type MyDuelInfo } from './duel';
import { profileOf } from './profileShape';

export { profileOf };

/** Throttled sender: at most once per `gapMs`, always ending with the latest value. */
function throttle(gapMs: number, fn: () => void): () => void {
  let last = 0;
  let timer: number | null = null;
  return () => {
    if (timer !== null) return;
    const wait = Math.max(0, last + gapMs - Date.now());
    timer = window.setTimeout(() => {
      timer = null;
      last = Date.now();
      fn();
    }, wait);
  };
}

export function keepPresence(core: GameCore, duelInfo: (core: GameCore) => MyDuelInfo, sendProfiles: boolean) {
  let currentId: string | null = null;
  core.on('enhanced', (r) => {
    currentId = r.weaponAfter?.id ?? null;
  });

  // the duel room: the sword the others see changes as soon as it changes here
  let lastDuel = '';
  const pushDuel = throttle(400, () => {
    if (!duel.connected) return;
    const info = duelInfo(core);
    const key = JSON.stringify(info.weapon);
    if (key === lastDuel) return;
    lastDuel = key;
    duel.update(info);
  });
  // a reconnect announces the sword itself (hello); start comparing afresh
  duel.on((m) => {
    if (m.t === 'welcome') lastDuel = JSON.stringify(duelInfo(core).weapon);
  });

  // the ranking profile: on any change of the swords (≤ every 8 s), and the play time once a minute
  let lastProfile = '';
  const pushProfile = throttle(8_000, () => {
    if (!sendProfiles || !account.user) return;
    const p = profileOf(core, currentId);
    const { runSec: _t, gold: _g, ...shape } = p;
    const key = JSON.stringify(shape);
    if (key === lastProfile) return;
    lastProfile = key;
    void sendProfile(p);
  });
  core.on('changed', () => {
    pushDuel();
    pushProfile();
  });
  if (sendProfiles) {
    window.setInterval(() => {
      if (document.visibilityState !== 'visible' || !account.user) return;
      lastProfile = ''; // the time moved on: send even if the swords did not
      pushProfile();
    }, 60_000);
    account.onChange(() => {
      lastProfile = '';
      pushProfile();
    });
    pushProfile();
  }
}
