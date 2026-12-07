// The final direction (docs/FINAL_DIRECTION.md, user 2026-12-07: "세금 못 내고 죽기 전에 왕을 빨리 죽이는 게 목표,
// 왕을 빨리 죽이고 검 레벨을 될 수 있을 때까지 올려서 랭킹에"): the knobs of the king's fall and what follows it.
export const THRONE = {
  /** After the king falls the run goes on without tax until the morning of this day, then ends with the final record. */
  endDay: 60,
  /** A king slain late still leaves at least this many tax-free days. */
  minDaysAfter: 3,
  /** 왕의 금고: this share of all the tax the run paid comes back the moment the king falls. */
  treasuryShare: 0.5,
  /** 살찐 왕: the king and his wall guards get +100% HP for every this much tax the run has paid… */
  fatPer: 300_000,
  /** …up to this many times their HP. */
  fatMax: 3,
  /** The lands the fat applies to (8 왕도 성벽, 9 왕궁). */
  fatLands: [8, 9] as readonly number[],
  /** 진격: health back between two stages of the same night (a share of the max). */
  advanceHeal: 0.35,
  /** 진격 연승 보너스: protect stones added to the 2nd, 3rd and 4th win of a night (streak − 1, at most this many). */
  streakStonesMax: 3,
  /** The last stage: the king himself. */
  kingStage: '9-4',
} as const;
