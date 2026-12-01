// Animations generated as video with Higgsfield (Kling 4.0 image-to-video), then cut into sprite sheets.
// Key frames: tools/art/out/keys/<subject>.png (subject on a flat chroma colour, see keyframe.ts).
// Loops pass the same image as start and end frame so the cycle closes; one-shots pass only the start.

export interface AnimSpec {
  key: string;
  subject: string;
  loop: boolean;
  /** Frames kept in the sheet and playback rate. */
  frames: number;
  fps: number;
  /** Chroma colour of the key frame. */
  chroma: string;
  /** Sheet cell height in px (width follows the union box). */
  cellH: number;
  action: string;
  /** Strikes: where the hammer meets the anvil, as a share of the frames (0..1). The forge splits wind-up and slam there. */
  slamAt?: number;
  /**
   * Clips of one group share one crop box, so the same thing (the anvil) sits at the same place in every
   * sheet and the forge can swap between them (the random strike variants, 2026-11-30).
   */
  boxGroup?: string;
  /** Video resolution (default 1080p); 720p costs fewer credits and is plenty for a sprite sheet. */
  resolution?: '720p' | '1080p';
  /**
   * A blink: only the eyes change, and the video model closes them slowly (a 1.5 s squint). The sheet keeps
   * open → closing → shut → opening, picked from the face region, so the game plays a quick natural blink.
   */
  blink?: boolean;
}

/** Appended to every motion prompt (camera lock, prop inertia, facing lock). */
export const MOTION_LOCK =
  'Camera locked, no camera movement, no zoom, no cut, subject stays fully in frame, plain static flat background of the same colour, ' +
  'the character performs ONLY this action and nothing else happens, keeps facing the same direction for the whole video, ' +
  'same art style as the image: hand-drawn cartoon with thick ink outlines, no new objects appear.';

const hero = (w: string, action: string, frames: number): AnimSpec[] => [
  { key: `hero_${w}_walk`, subject: `hero_${w}`, loop: true, frames: 12, fps: 12, chroma: '00b050', cellH: 220, action: 'walks in place with a steady heavy stride, weapon held still at his side, a full walk cycle that repeats' },
  { key: `hero_${w}_attack`, subject: `hero_${w}`, loop: false, frames, fps: 24, chroma: '00b050', cellH: 220, action },
];

export const ANIMS: AnimSpec[] = [
  {
    key: 'forge_strike',
    subject: 'smith_anvil',
    loop: false,
    frames: 14,
    fps: 24,
    chroma: '00b050',
    cellH: 560,
    action:
      'the blacksmith brings the raised hammer straight down in one heavy blow onto the top of the anvil, the hammer stops on the anvil face and stays resting there; the anvil itself never moves',
  },
  // 2026-11-19: side view (user found the front view confrontational); one handle on the hammer
  {
    key: 'forge_strike_side',
    subject: 'smith_side',
    loop: false,
    // 28 frames since 2026-11-30 (was 14: "프레임이 너무 적어")
    frames: 28,
    fps: 30,
    chroma: '00b050',
    cellH: 440,
    // the girl clips (2026-11-30): first contact at frame 20 of 28 (the redone plain swing) / 17 of 26
    slamAt: 20 / 28,
    boxGroup: 'smith',
    resolution: '720p',
    action:
      // the hero is the little apprentice girl since 2026-11-30 (user: "치이카와처럼 귀엽고 정감가는", picked sample D)
      // redone 2026-11-30 (user: the first girl clip leapt at the anvil — "예전 드워프 영상모션처럼"): the dwarf's plain swing
      'the little blacksmith girl holds the raised hammer for a moment, then swings it forward and down in one single strong arc onto the middle of the anvil top and the hammer head stops on the anvil face and stays resting there; she does NOT jump or step, both feet stay planted on the ground the whole time, only her arms and upper body move, her hair bounces a little with the blow; the anvil itself never moves',
  },
  // 2026-11-30 (user: "대장장이 움직임이 너무 재미없어, 랜덤으로, 프레임도 적어"): more strike variants, more frames
  {
    key: 'forge_strike_spin',
    subject: 'smith_side',
    loop: false,
    frames: 26,
    fps: 30,
    chroma: '00b050',
    cellH: 440,
    resolution: '720p',
    slamAt: 21 / 26,
    action:
      'the blacksmith twirls the hammer once in a full fast circle over his head with a showy flourish, then brings it down in one heavy slam onto the middle of the anvil top, the hammer head stops on the anvil face and stays resting there; the anvil itself never moves, his feet stay planted',
  },
  {
    key: 'forge_strike_jump',
    subject: 'smith_side',
    loop: false,
    frames: 26,
    fps: 30,
    chroma: '00b050',
    cellH: 440,
    resolution: '720p',
    slamAt: 17 / 26,
    boxGroup: 'smith',
    action:
      'the little blacksmith girl crouches, springs up in a joyful little jump with the hammer raised high in both hands, hair flying, and comes down with a huge overhead slam onto the middle of the anvil top, landing on her feet with a bright excited grin, the hammer head stops on the anvil face and stays resting there; the anvil itself never moves',
  },
  {
    key: 'forge_strike_double',
    subject: 'smith_side',
    loop: false,
    frames: 26,
    fps: 30,
    chroma: '00b050',
    cellH: 440,
    resolution: '720p',
    slamAt: 22 / 26,
    action:
      'the blacksmith taps the anvil top twice quickly with small strikes, then winds up high and delivers one big heavy blow onto the middle of the anvil top, the hammer head stops on the anvil face and stays resting there; the anvil itself never moves, his feet stay planted',
  },
  // 2026-11-30: resting and exhausted poses from the SAME key frame and crop as the strikes, so size, colour and
  // detail match (the separate stills looked different). The forge plays the clip, then loops its last frames.
  {
    key: 'forge_rest',
    subject: 'smith_side',
    loop: false,
    frames: 26,
    fps: 24,
    chroma: '00b050',
    cellH: 440,
    resolution: '720p',
    boxGroup: 'smith',
    action:
      // redone 2026-11-30 like the dwarf's: the hammer comes straight down in front of her, no swing to the side
      'the little blacksmith girl slowly lowers the raised hammer straight down in front of her body, sets its head on the floor just in front of her feet with the handle standing upright, and leans on top of the handle with both hands, relaxing with a content smile, then breathes calmly and stays in that relaxed resting pose; the hammer never swings sideways or toward the anvil, her feet stay planted; the anvil itself never moves',
  },
  {
    key: 'forge_tired',
    subject: 'smith_side',
    loop: false,
    frames: 26,
    fps: 24,
    chroma: '00b050',
    cellH: 440,
    resolution: '720p',
    boxGroup: 'smith',
    action:
      'the little blacksmith girl, completely worn out, lets the hammer slip down to the floor and plops down to sit on the floor next to the anvil with her legs out, shoulders sagging, head drooping, dizzy swirly tired eyes, panting and staying sitting there; the anvil itself never moves',
  },
  ...hero('sword', 'performs one single fast horizontal sword slash to the right, strong wind-up, sharp swing, short follow-through, then stops', 12),
  ...hero('spear', 'performs one single fast forward spear thrust to the right, the spear stabs out and pulls back once', 12),
  ...hero('axe', 'performs one single powerful full spinning axe attack, turning around once with the axe swung wide, ending facing right again', 14),
  ...hero('hammer', 'performs one single heavy overhead hammer smash down in front of him, the hammer hits the ground once', 12),
  { key: 'skeleton_walk', subject: 'skeleton', loop: true, frames: 10, fps: 10, chroma: '00b050', cellH: 160, action: 'shambles forward in place with a creepy jerky undead walk cycle that repeats' },
  { key: 'slime_walk', subject: 'slime', loop: true, frames: 10, fps: 12, chroma: 'ff00ff', cellH: 150, action: 'bounces and squishes in place, squash and stretch, a bouncy movement cycle that repeats' },
];

// ── playable characters (2026-11-30: "게임 첫 시작시 3명 중 선택"): 루비 (the clips above, subject smith_side),
// 세라 and 미오 get the same four forge clips from their own key frames, each set in its own crop group so the
// anvil sits on one spot within a character's sheets. Every character also blinks now and then ("가끔 눈 깜빡이는 것도").
const BLINK =
  'the little blacksmith girl holds completely still in the same pose with the hammer raised over her head, only her eyes blink twice naturally ' +
  'and her chest rises with a small breath; the hammer, the arms and the feet do not move; the anvil itself never moves';
const SLAM_AT: Record<string, number> = {
  // 유미 (the id stays sera) since 2026-12-01
  forge_strike_side_sera: 18 / 28,
  forge_strike_jump_sera: 15 / 26,
  forge_strike_side_rei: 21 / 28,
  forge_strike_jump_rei: 14 / 26,
  forge_strike_side_mio: 22 / 28,
  forge_strike_jump_mio: 17 / 26,
};
const FORGE_CLIPS = ['forge_strike_side', 'forge_strike_jump', 'forge_rest', 'forge_tired'];
for (const h of ['sera', 'mio', 'rei']) {
  for (const k of FORGE_CLIPS) {
    const base = ANIMS.find((a) => a.key === k)!;
    // slamAt measured on the processed sheets (the frame where the hammer meets the anvil)
    const slamAt = SLAM_AT[`${k}_${h}`] ?? base.slamAt;
    ANIMS.push({ ...base, key: `${k}_${h}`, subject: `smith_side_${h}`, boxGroup: `smith_${h}`, ...(slamAt !== undefined ? { slamAt } : {}) });
  }
}
// the apprentice walking along the stage map's road (2026-12-01, user: "길에 자연스럽게 걷는 모션"): a walk in place
// that loops, side view facing right; the map moves her and flips her for the way she goes
for (const suffix of ['', '_sera', '_mio', '_rei']) {
  ANIMS.push({
    key: `map_walk${suffix}`,
    subject: `walk${suffix}`,
    loop: true,
    frames: 12,
    fps: 12,
    chroma: '00b050',
    cellH: 220,
    resolution: '720p',
    action:
      'walks in place with a natural relaxed walking cycle, legs stepping one after the other and arms swinging gently, feet staying at the same height, ' +
      'she does not move across the frame, a full walk cycle that repeats seamlessly',
  });
}
for (const [suffix, subject, group] of [['', 'smith_side', 'smith'], ['_sera', 'smith_side_sera', 'smith_sera'], ['_mio', 'smith_side_mio', 'smith_mio'], ['_rei', 'smith_side_rei', 'smith_rei']]) {
  ANIMS.push({ key: `forge_blink${suffix}`, subject, loop: false, blink: true, frames: 8, fps: 24, chroma: '00b050', cellH: 440, resolution: '720p', boxGroup: group, action: BLINK });
}
