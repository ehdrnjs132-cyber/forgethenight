// 왕성 잠입 (user 2026-12-01: "데이 30부터 1-1, 1-2, 1-3 … 왕을 암살하러 나가는 스테이지"). A prototype:
// stage 1-1 only, fought in the night arena's hack-and-slash. Once a day, from the evening screen, with the
// highest sword on the rack. Clear: stones (not gold — the economy was just reined in) and the next stage.
// Fail: that sword loses one level.
import type { Element, WeaponClass } from './weapons';
import type { ItemId } from './economy';

export const STAGE_UNLOCK_DAY = 30;

/**
 * 상성 (2026-12-02, user: "스테이지 3부터는 상성 무기가 아니면 깰 수 없게, 뱀 무기는 맨 마지막 왕 잡을 때만,
 * 표시는 아예 안 하고 플레이어들이 직접 깨닫게"). The counter ring: 물 → 불 → 얼음 → 대지 → 번개 → 물
 * (water puts out fire, fire melts ice, ice cracks earth, earth grounds lightning, lightning shocks water).
 * Each land from 3 on is held by foes of one kind; only the weapon that counters them really cuts. Nothing on
 * screen says so: the land's look, the tiny damage numbers and Morr's hint are the only clues.
 */
export type WeaponKind = 'fire' | 'earth' | 'lightning' | 'water' | 'ice' | 'dog' | 'snake';
/** Land number → the one kind of weapon that bites there (lands without one take any weapon but the snake). */
export const LAND_NEEDS: Partial<Record<number, WeaponKind>> = {
  3: 'lightning', // 안개 강 삼각주: water foes
  4: 'ice', // 폐광 언덕: earth foes
  5: 'water', // 붉은 협곡: fire foes
  6: 'fire', // 얼어붙은 봉우리: ice foes
  7: 'earth', // 뇌운 고원: lightning foes
  8: 'dog', // 왕도 성벽: the king's guard, only the loyal dog line
  9: 'snake', // 왕궁: the king himself, only the snake line
};
/** Damage a weapon that does not counter the land's foes still does (a scratch: they cannot really be beaten). */
export const OFF_COUNTER_MUL = 0.04;

/** The painted road of land 1's map, forge to manor, traced on the 900 × 1600 picture (px). */
const LAND1_ROAD: [number, number][] = [
  [430, 1520], [360, 1460], [280, 1390], [240, 1300], [280, 1210], [370, 1160], [460, 1110], [525, 1050],
  [555, 985], [520, 925], [450, 880], [400, 830], [420, 770],
  [330, 720], [300, 650], [330, 580], [385, 530], [400, 480],
  [392, 400], [390, 330], [345, 290], [340, 255], [390, 230], [430, 215],
];
const LAND1_STOPS: Record<string, number> = { '1-1': 7, '1-2': 12, '1-3': 17, '1-4': 23 };
const pt = ([x, y]: [number, number]) => ({ x: x / 900, y: y / 1600 });

/**
 * World 1's map (tools/art/gen-worldmap.ts land1 → public/assets/world/land1_map.jpg, drawn in the kingdom map's
 * look on 2026-12-01): shown by Morr on his 5th visit and as land 1 on the kingdom map. Shares of the picture.
 */
export const WORLD_MAP = {
  image: 'land1_map',
  forge: pt(LAND1_ROAD[0]),
  points: Object.fromEntries(Object.entries(LAND1_STOPS).map(([id, i]) => [id, pt(LAND1_ROAD[i])])) as Record<string, { x: number; y: number }>,
  /** The road the apprentice walks, in order. */
  road: LAND1_ROAD.map(pt),
  /** The PC picture (gen-worldmap land1_wide → land1_map_wide.jpg, 1600×904): the road runs left to right. */
  wide: (() => {
    const road: [number, number][] = [
      [150, 785], [260, 758], [380, 735], [470, 712], [545, 665], [590, 612],
      [660, 575], [740, 562], [810, 556],
      [900, 540], [965, 505], [1025, 468], [1062, 445], [1085, 418],
      [1110, 438], [1200, 428], [1290, 405], [1350, 370], [1395, 335], [1385, 310], [1370, 298],
    ];
    const stops: Record<string, number> = { '1-1': 5, '1-2': 8, '1-3': 13, '1-4': 20 };
    const w = ([x, y]: [number, number]) => ({ x: x / 1600, y: y / 904 });
    return {
      image: 'land1_map_wide',
      start: w(road[0]),
      points: Object.fromEntries(Object.entries(stops).map(([id, i]) => [id, w(road[i])])) as Record<string, { x: number; y: number }>,
      road: road.map(w),
    };
  })(),
};

/** Land 2's road on its tall picture (gen-worldmap land2 → land2_map.jpg), traced on 900 × 1600. */
const LAND2_ROAD: [number, number][] = [
  [400, 1590], [385, 1530], [420, 1465], [480, 1400], [515, 1335], [505, 1290],
  [470, 1200], [420, 1130], [365, 1080], [335, 1020], [360, 960], [400, 915], [430, 880],
  [480, 835], [495, 790], [460, 755], [415, 725], [410, 690], [455, 655], [510, 625], [555, 595], [570, 575],
  [480, 520], [425, 445], [400, 380], [345, 335], [300, 305], [315, 265], [315, 232],
];
const LAND2_STOPS: Record<string, number> = { '2-1': 5, '2-2': 12, '2-3': 21, '2-4': 28 };

/** A land's picture with its traced road and stops, as shares of the picture. */
export function landArt(image: string, road: [number, number][], stops: Record<string, number>, w: number, h: number) {
  const q = ([x, y]: [number, number]) => ({ x: x / w, y: y / h });
  return {
    image,
    start: q(road[0]),
    points: Object.fromEntries(Object.entries(stops).map(([id, i]) => [id, q(road[i])])) as Record<string, { x: number; y: number }>,
    road: road.map(q),
  };
}

/** Land 2, 검은 소나무 숲 (2026-12-02): graveyard gate → woodcutters' hamlet → rotten tree shrine → skull crypt. */
export const LAND2_MAP = {
  ...landArt('land2_map', LAND2_ROAD, LAND2_STOPS, 900, 1600),
  // the PC picture (gen-worldmap land2_wide → land2_map_wide.jpg, 1600 × 904): the path runs left to right
  wide: landArt(
    'land2_map_wide',
    [
      [60, 880], [150, 845], [240, 815], [320, 790], [430, 770], [530, 740], [585, 690], [600, 630], [650, 585], [700, 560],
      [780, 560], [880, 575], [950, 555], [985, 500], [965, 455], [990, 425], [1040, 410],
      [1120, 420], [1210, 415], [1280, 385], [1320, 345], [1380, 320], [1410, 285], [1460, 262],
    ],
    { '2-1': 3, '2-2': 9, '2-3': 16, '2-4': 23 },
    1600,
    904,
  ),
};

/** Land 3, 안개 강 삼각주 (2026-12-02): ferry dock → stilt village → waterfall grotto → lake temple. */
export const LAND3_MAP = {
  ...landArt(
    'land3_map',
    [
      [420, 1595], [390, 1530], [320, 1450], [255, 1360], [260, 1280], [300, 1225],
      [280, 1160], [275, 1095], [330, 1045], [400, 1010], [430, 960], [400, 915], [370, 885],
      [375, 830], [420, 775], [430, 720], [480, 665], [560, 640], [640, 610], [700, 575], [690, 530],
      [560, 470], [430, 400], [350, 345], [320, 320], [400, 275], [500, 250], [590, 230], [680, 200], [620, 160],
    ],
    { '3-1': 5, '3-2': 12, '3-3': 20, '3-4': 29 },
    900,
    1600,
  ),
  // the PC picture (land3_map_wide.jpg, 1600 × 904)
  wide: landArt(
    'land3_map_wide',
    [
      [230, 900], [190, 830], [120, 765], [140, 700], [200, 662], [300, 640], [400, 618], [480, 600], [530, 560], [560, 540],
      [650, 545], [760, 560], [870, 545], [950, 520], [1030, 545], [1080, 520],
      [1180, 490], [1250, 460], [1310, 440], [1330, 340], [1360, 260], [1430, 215], [1385, 175],
    ],
    { '3-1': 4, '3-2': 9, '3-3': 15, '3-4': 22 },
    1600,
    904,
  ),
};

/** Land 4, 폐광 언덕: earth folk (only an ice sword really cuts them — never shown) (2026-12-02). */
export const LAND4_MAP = {
  ...landArt('land4_map', [[420, 1595], [455, 1500], [505, 1420], [540, 1340], [520, 1300], [560, 1200], [575, 1100], [560, 1000], [470, 930], [370, 895], [270, 860], [210, 800], [230, 750], [320, 720], [420, 690], [460, 630], [430, 575], [470, 520], [580, 505], [610, 490], [520, 460], [420, 420], [330, 385], [280, 330], [330, 295], [430, 275], [470, 250], [440, 228]], {'4-1': 4, '4-2': 14, '4-3': 19, '4-4': 27}, 900, 1600),
  // the PC picture (land4_map_wide.jpg, 1600 × 904)
  wide: landArt('land4_map_wide', [[40, 880], [110, 850], [210, 820], [330, 788], [480, 738], [600, 700], [680, 650], [660, 590], [600, 540], [565, 495], [600, 465], [650, 450], [780, 425], [900, 405], [1000, 400], [1120, 400], [1240, 392], [1330, 360], [1360, 300], [1420, 255], [1450, 232], [1400, 212]], {'4-1': 3, '4-2': 11, '4-3': 14, '4-4': 21}, 1600, 904),
};

/** Land 5, 붉은 협곡: zig-zag cliff, carved temple, chain bridge, ziggurat, fire-god face (2026-12-02, redrawn with its own layout). */
export const LAND5_MAP = {
  ...landArt('land5_map', [[555, 1595], [525, 1500], [540, 1420], [420, 1350], [310, 1320], [270, 1260], [150, 1200], [130, 1160], [250, 1110], [330, 1090], [230, 1060], [110, 1040], [190, 1000], [300, 975], [420, 930], [430, 880], [380, 830], [400, 740], [330, 690], [240, 640], [170, 600], [190, 545], [300, 520], [350, 490], [290, 465], [180, 450], [110, 420], [150, 385], [260, 370], [330, 375], [500, 465], [690, 410], [330, 375], [250, 330], [130, 330], [170, 295], [290, 285], [340, 260], [270, 240], [200, 225]], {'5-1': 2, '5-2': 13, '5-3': 31, '5-4': 39}, 900, 1600),
  // the PC picture (land5_map_wide.jpg, 1600 × 904)
  wide: landArt('land5_map_wide', [[130, 900], [110, 840], [140, 780], [250, 745], [380, 728], [480, 718], [585, 690], [560, 640], [470, 620], [420, 565], [490, 520], [540, 500], [460, 470], [350, 462], [330, 425], [420, 400], [470, 385], [360, 368], [470, 400], [560, 440], [760, 472], [930, 440], [960, 420], [1080, 470], [1170, 490], [1200, 455], [1300, 420], [1240, 380], [1260, 330], [1380, 300], [1300, 262], [1330, 232], [1420, 212]], {'5-1': 2, '5-2': 17, '5-3': 22, '5-4': 32}, 1600, 904),
};

/** Land 6, 얼어붙은 봉우리: a road round a frozen lake, viking village, stave church, runestones, ice hall (2026-12-02, redrawn with its own layout). */
export const LAND6_MAP = {
  ...landArt('land6_map', [[220, 1595], [265, 1500], [330, 1410], [450, 1385], [570, 1340], [655, 1280], [700, 1200], [760, 1120], [820, 1050], [870, 960], [850, 880], [790, 820], [850, 760], [870, 620], [860, 500], [830, 430], [760, 370], [620, 345], [470, 330], [330, 345], [180, 380], [90, 450], [220, 720], [400, 840], [330, 790], [320, 740], [400, 700], [450, 670], [470, 640]], {'6-1': 2, '6-2': 11, '6-3': 18, '6-4': 28}, 900, 1600),
  // the PC picture (land6_map_wide.jpg, 1600 × 904)
  wide: landArt('land6_map_wide', [[200, 900], [230, 830], [290, 780], [420, 760], [600, 740], [800, 730], [1060, 720], [1250, 700], [1400, 660], [1500, 600], [1510, 540], [1450, 480], [1350, 330], [1200, 250], [1000, 215], [830, 205], [600, 215], [420, 230], [260, 280], [140, 370], [150, 460], [380, 760], [600, 740], [790, 715], [720, 640], [700, 580], [790, 520], [850, 470], [860, 430]], {'6-1': 2, '6-2': 11, '6-3': 15, '6-4': 28}, 1600, 904),
};

/** Land 7, 뇌운 고원: storm folk on floating islands (only an earth sword really cuts them — never shown) (2026-12-02). */
export const LAND7_MAP = {
  ...landArt('land7_map', [[590, 1420], [560, 1330], [530, 1240], [480, 1170], [420, 1110], [370, 1060], [340, 1010], [330, 985], [420, 960], [470, 880], [480, 780], [520, 720], [560, 660], [530, 615], [440, 580], [340, 540], [290, 480], [240, 430], [200, 390], [230, 350]], {'7-1': 1, '7-2': 7, '7-3': 13, '7-4': 19}, 900, 1600),
  // the PC picture (land7_map_wide.jpg, 1600 × 904)
  wide: landArt('land7_map_wide', [[120, 790], [200, 770], [260, 760], [380, 700], [460, 640], [550, 600], [700, 570], [800, 540], [880, 520], [960, 480], [1000, 450], [1120, 420], [1180, 380], [1260, 340], [1330, 300], [1350, 270]], {'7-1': 1, '7-2': 5, '7-3': 10, '7-4': 15}, 1600, 904),
};

/** Land 9, 왕궁: the king himself (only the snake line really cuts him — never shown) (2026-12-02). */
export const LAND9_MAP = {
  ...landArt('land9_map', [[450, 1595], [450, 1480], [450, 1380], [450, 1200], [450, 1060], [450, 960], [450, 900], [450, 780], [450, 680], [450, 560], [450, 520], [450, 400], [450, 320], [450, 250]], {'9-1': 2, '9-2': 6, '9-3': 10, '9-4': 13}, 900, 1600),
  // the PC picture (land9_map_wide.jpg, 1600 × 904)
  wide: landArt('land9_map_wide', [[30, 450], [120, 450], [200, 450], [350, 455], [480, 455], [600, 455], [750, 455], [880, 460], [1000, 470], [1040, 470], [1150, 520], [1260, 540], [1360, 520], [1380, 470]], {'9-1': 2, '9-2': 5, '9-3': 9, '9-4': 13}, 1600, 904),
};

/** Land 8, 왕도 성벽: the king's guard in three rings of walls (only the dog line really cuts them — never shown) (2026-12-02). */
export const LAND8_MAP = {
  ...landArt('land8_map', [[440, 1595], [450, 1500], [440, 1420], [440, 1300], [440, 1200], [440, 1100], [440, 1000], [450, 930], [450, 880], [440, 780], [440, 700], [450, 640], [440, 560], [440, 480], [440, 420], [450, 370]], {'8-1': 2, '8-2': 8, '8-3': 11, '8-4': 15}, 900, 1600),
  // the PC picture (land8_map_wide.jpg, 1600 × 904)
  wide: landArt('land8_map_wide', [[40, 440], [120, 460], [200, 465], [330, 460], [420, 470], [500, 470], [620, 480], [700, 500], [770, 490], [860, 520], [980, 560], [1100, 520], [1150, 480], [1200, 460]], {'8-1': 2, '8-2': 5, '8-3': 8, '8-4': 13}, 1600, 904),
};

/**
 * Foe pictures (tools/art/gen-stage.ts → process-fighter.ts): where the front fist is, as a share of the
 * picture, and how tall it stands in the fight (the plain fighters are 96).
 */
export const FOE_ART = {
  guard: { fx: 0.907, fy: 0.467, height: 100 },
  captain: { fx: 0.923, fy: 0.435, height: 132 },
  collector: { fx: 0.923, fy: 0.436, height: 90 },
  halberdier: { fx: 0.912, fy: 0.466, height: 112 },
  warden: { fx: 0.955, fy: 0.482, height: 150 },
  taxlord: { fx: 0.918, fy: 0.43, height: 176 },
  // land 1's own, shabby village guards (2026-12-02, user: "대장간 마을에 어울리지 않는 적들 … 허름한 옷의 경비들";
  // the royal ones above go to land 8, the walls of the capital)
  militia: { fx: 0.913, fy: 0.425, height: 96 },
  lackey: { fx: 0.927, fy: 0.427, height: 88 },
  watchman: { fx: 0.92, fy: 0.41, height: 120 },
  gatekeeper: { fx: 0.907, fy: 0.401, height: 150 },
  reeve: { fx: 0.917, fy: 0.45, height: 160 },
  // land 2, 검은 소나무 숲: the undead (2026-12-02, user: "스테이지 2는 언데드 느낌으로")
  skeleton: { fx: 0.905, fy: 0.448, height: 100 },
  zombie: { fx: 0.925, fy: 0.413, height: 104 },
  ghoul: { fx: 0.917, fy: 0.4, height: 92 },
  boneknight: { fx: 0.923, fy: 0.377, height: 150 },
  lich: { fx: 0.925, fy: 0.425, height: 166 },
  // land 3, 안개 강 삼각주: water folk (only a lightning sword really cuts them — never shown)
  fishman: { fx: 0.914, fy: 0.417, height: 100 },
  crabman: { fx: 0.872, fy: 0.427, height: 108 },
  waterspirit: { fx: 0.907, fy: 0.419, height: 104 },
  toadgeneral: { fx: 0.913, fy: 0.425, height: 150 },
  siren: { fx: 0.9, fy: 0.415, height: 166 },
  // land 4, 폐광 언덕: earth folk (only an ice sword really cuts them — never shown)
  goblinminer: { fx: 0.902, fy: 0.439, height: 92 },
  molefolk: { fx: 0.916, fy: 0.422, height: 104 },
  golem: { fx: 0.933, fy: 0.409, height: 116 },
  rockgiant: { fx: 0.939, fy: 0.402, height: 156 },
  mountainking: { fx: 0.919, fy: 0.414, height: 172 },
  // land 5, 붉은 협곡: fire folk (only a water sword really cuts them — never shown)
  imp: { fx: 0.901, fy: 0.469, height: 90 },
  salamander: { fx: 0.897, fy: 0.404, height: 106 },
  magmabrute: { fx: 0.909, fy: 0.413, height: 120 },
  firedrake: { fx: 0.939, fy: 0.428, height: 156 },
  ifrit: { fx: 0.904, fy: 0.414, height: 172 },
  // land 6, 얼어붙은 봉우리: ice folk (only a fire sword really cuts them — never shown)
  yeti: { fx: 0.905, fy: 0.428, height: 100 },
  icewolfman: { fx: 0.935, fy: 0.423, height: 108 },
  icegolem: { fx: 0.919, fy: 0.412, height: 120 },
  frostgiant: { fx: 0.915, fy: 0.422, height: 160 },
  icequeen: { fx: 0.857, fy: 0.391, height: 170 },
  // land 7, 뇌운 고원: storm folk on floating islands (only an earth sword really cuts them — never shown)
  stormsprite: { fx: 0.899, fy: 0.478, height: 90 },
  harpy: { fx: 0.913, fy: 0.388, height: 108 },
  coilgolem: { fx: 0.914, fy: 0.406, height: 120 },
  thunderknight: { fx: 0.939, fy: 0.391, height: 150 },
  stormlord: { fx: 0.92, fy: 0.425, height: 170 },
  // land 9, 왕궁: the king himself (only the snake line really cuts him — never shown)
  serpentguard: { fx: 0.93, fy: 0.388, height: 104 },
  courtmage: { fx: 0.849, fy: 0.463, height: 108 },
  executioner: { fx: 0.915, fy: 0.395, height: 120 },
  serpentknight: { fx: 0.918, fy: 0.414, height: 150 },
  kingfoe: { fx: 0.911, fy: 0.419, height: 211 },
  // land 8, 왕도 성벽: the king's guard in three rings of walls (only the dog line really cuts them — never shown)

} as const;

export interface StageFoe {
  name: string;
  level: number;
  cls: WeaponClass;
  element: Element;
  /**
   * Blows of the player's own sword it takes to fell (any sword: the fight is as long with +15 as with +40).
   * The level decides how hard it hits back: the further it is above the player's sword, the harder.
   */
  hits: number;
  /** Its own picture (public/assets/world/foe_<art>.png, the duel fighters' weaponless stance). */
  art?: keyof typeof FOE_ART;
}

export interface StageDef {
  id: string;
  /** The world's place, shown with the number: "1-1 · 성 밖 마을". */
  place: string;
  /** One line under the title. */
  goal: string;
  /** Said when it is cleared (under the result title). */
  cleared: string;
  /** The ground tile (public/assets/world/<ground>.jpg); the night's own without it. */
  ground?: string;
  /** Foes come in waves; the next wave once the last one is down. */
  waves: StageFoe[][];
  reward: Partial<Record<ItemId, number>>;
  /**
   * A boss stage: the last wave's boss calls these in as its HP falls to `at` (a share of its HP), with a
   * shout. They count toward the clear like any foe.
   */
  summons?: { at: number; line: string; foes: StageFoe[] }[];
}


const foe = (art: NonNullable<StageFoe['art']>, name: string) => (level: number, cls: WeaponClass, element: Element, hits: number): StageFoe => ({ name, level, cls, element, hits, art });
const militia = foe('militia', '마을 경비병');
const lackey = foe('lackey', '징수소 심부름꾼');
const watchman = foe('watchman', '경비 반장');
const skeleton = foe('skeleton', '해골 병사');
const zombie = foe('zombie', '좀비 나무꾼');
const ghoul = foe('ghoul', '굶주린 구울');
const royalguard = foe('guard', '왕성 경비병');
const taxman = foe('collector', '세금 징수원');
const halberd = foe('halberdier', '성벽 중장병');
const sguard = foe('serpentguard', '뱀 문장 근위병');
const mage = foe('courtmage', '궁정 마법사');
const headsman = foe('executioner', '왕궁 처형인');
const sprite = foe('stormsprite', '번개 꼬마 정령');
const harpy = foe('harpy', '뇌조 하피');
const coil = foe('coilgolem', '구리 코일 골렘');
const yeti = foe('yeti', '아기 설인');
const wolfman = foe('icewolfman', '서리 늑대 전사');
const icegolem = foe('icegolem', '얼음 골렘');
const imp = foe('imp', '불꽃 임프');
const salam = foe('salamander', '샐러맨더 전사');
const magma = foe('magmabrute', '용암 거한');
const goblin = foe('goblinminer', '고블린 광부');
const mole = foe('molefolk', '두더지 굴착꾼');
const golem = foe('golem', '바위 골렘');
const fishman = foe('fishman', '물고기 전사');
const crabman = foe('crabman', '집게 게 전사');
const wspirit = foe('waterspirit', '물의 정령');

export const STAGES: readonly StageDef[] = [
  {
    id: '1-1',
    place: '성 밖 마을',
    goal: '세금 징수소를 지키는 허름한 마을 경비병들을 쓰러뜨리고 길을 연다',
    cleared: '징수소가 무너졌다 · 마을 장터로 가는 길이 열렸다',
    ground: 'stage_village',
    waves: [
      [militia(14, 'spear', 'earth', 3), militia(14, 'sword', 'fire', 3)],
      [militia(16, 'axe', 'earth', 4), militia(16, 'spear', 'water', 4), lackey(15, 'sword', 'ice', 2)],
      [watchman(22, 'axe', 'lightning', 14)],
    ],
    reward: { protect: 2, master: 1 },
  },
  {
    id: '1-2',
    place: '마을 장터',
    goal: '장터의 세금을 쓸어 담는 심부름꾼들과 경비병을 몰아낸다',
    cleared: '심부름꾼들이 달아났다 · 마을 관문까지 길이 트였다',
    ground: 'stage_market',
    waves: [
      [lackey(17, 'sword', 'fire', 2), lackey(17, 'sword', 'earth', 2), lackey(17, 'spear', 'ice', 2)],
      [militia(19, 'spear', 'water', 4), militia(19, 'axe', 'fire', 4), lackey(18, 'sword', 'lightning', 2)],
      [militia(20, 'sword', 'ice', 4), militia(20, 'spear', 'earth', 4), militia(20, 'axe', 'water', 4), lackey(19, 'sword', 'fire', 2)],
      [foe('watchman', '장터 경비 반장')(25, 'spear', 'fire', 16), lackey(20, 'sword', 'earth', 2)],
    ],
    reward: { master: 2, protect: 2 },
  },
  {
    id: '1-3',
    place: '마을 관문',
    goal: '마을을 막아선 경비 반장들과 덩치 큰 관문지기를 쓰러뜨리고 징수관 저택으로 간다',
    cleared: '관문지기가 쓰러졌다 · 관문이 열렸다',
    ground: 'stage_gate',
    waves: [
      [watchman(22, 'spear', 'earth', 6), militia(21, 'sword', 'fire', 4)],
      [watchman(23, 'spear', 'ice', 6), watchman(23, 'axe', 'lightning', 6), militia(22, 'sword', 'water', 4)],
      [watchman(24, 'spear', 'fire', 6), watchman(24, 'spear', 'earth', 6), militia(23, 'axe', 'ice', 4), militia(23, 'sword', 'lightning', 4)],
      [foe('gatekeeper', '관문지기 우락부락')(30, 'axe', 'earth', 22)],
    ],
    reward: { timeStone: 1, master: 1, protect: 2 },
  },
  {
    id: '1-4',
    place: '징수관 저택 금고',
    goal: '마을의 세금을 쌓아 둔 저택 금고의 주인, 욕심쟁이 징수관을 쓰러뜨린다',
    cleared: '징수관이 쓰러졌다 · 월드 1 돌파! 다음은 검은 소나무 숲',
    ground: 'stage_treasury',
    waves: [
      [watchman(26, 'spear', 'fire', 6), watchman(26, 'axe', 'ice', 6), lackey(25, 'sword', 'earth', 2), lackey(25, 'sword', 'water', 2)],
      [foe('reeve', '마을 징수관 그리드')(33, 'axe', 'lightning', 40)],
    ],
    summons: [
      { at: 0.66, line: '"세금을 안 낸 놈이다! 잡아라!"', foes: [lackey(27, 'sword', 'fire', 2), lackey(27, 'spear', 'earth', 2), militia(28, 'axe', 'ice', 4)] },
      { at: 0.33, line: '"내 금화에 손대지 마라!!"', foes: [watchman(29, 'spear', 'water', 6), watchman(29, 'axe', 'fire', 6)] },
    ],
    reward: { timeStone: 2, master: 4, protect: 3 },
  },
  // ── land 2, 검은 소나무 숲: the undead (2026-12-02). Any sword bites here; the 상성 starts in land 3.
  {
    id: '2-1',
    place: '숲 입구 무덤가',
    goal: '숲으로 드는 무덤가에서 무덤을 박차고 일어난 해골 병사들을 다시 잠재운다',
    cleared: '해골들이 흙으로 돌아갔다 · 나무꾼 마을로 가는 길이 열렸다',
    ground: 'stage_graveyard',
    waves: [
      [skeleton(30, 'sword', 'ice', 4), skeleton(30, 'spear', 'earth', 4)],
      [skeleton(31, 'axe', 'fire', 4), skeleton(31, 'sword', 'water', 4), ghoul(30, 'sword', 'lightning', 3)],
      [skeleton(32, 'spear', 'ice', 4), ghoul(31, 'sword', 'earth', 3), ghoul(31, 'sword', 'fire', 3), skeleton(32, 'axe', 'water', 4)],
      [foe('boneknight', '무덤지기 해골 기사')(35, 'sword', 'ice', 18)],
    ],
    reward: { protect: 3, master: 2 },
  },
  {
    id: '2-2',
    place: '버려진 나무꾼 마을',
    goal: '빈 오두막에서 비틀거리며 몰려나오는 좀비 나무꾼들을 헤치고 지나간다',
    cleared: '마을이 조용해졌다 · 썩은 고목으로 가는 길이 보인다',
    ground: 'stage_hamlet',
    waves: [
      [zombie(32, 'axe', 'earth', 5), zombie(32, 'axe', 'fire', 5), zombie(32, 'axe', 'water', 5)],
      [zombie(33, 'axe', 'ice', 5), ghoul(32, 'sword', 'lightning', 3), ghoul(32, 'sword', 'earth', 3), zombie(33, 'axe', 'fire', 5)],
      [skeleton(34, 'spear', 'water', 4), zombie(34, 'axe', 'ice', 5), zombie(34, 'axe', 'earth', 5), ghoul(33, 'sword', 'fire', 3), ghoul(33, 'sword', 'ice', 3)],
      [foe('zombie', '거구 좀비 나무꾼')(37, 'axe', 'earth', 20)],
    ],
    reward: { master: 3, protect: 2 },
  },
  {
    id: '2-3',
    place: '썩은 고목 사당',
    goal: '쇠사슬이 늘어진 고목 사당을 지키는 해골 기사를 쓰러뜨린다',
    cleared: '해골 기사가 무너졌다 · 지하 묘지의 문이 드러났다',
    ground: 'stage_shrine',
    waves: [
      [ghoul(35, 'sword', 'fire', 3), ghoul(35, 'sword', 'ice', 3), ghoul(35, 'sword', 'water', 3), skeleton(35, 'spear', 'earth', 4)],
      [skeleton(36, 'sword', 'lightning', 5), skeleton(36, 'axe', 'fire', 5), zombie(36, 'axe', 'ice', 5), zombie(36, 'axe', 'earth', 5)],
      [foe('boneknight', '고목 사당의 해골 기사')(40, 'sword', 'lightning', 26), skeleton(37, 'spear', 'water', 4)],
    ],
    reward: { timeStone: 1, master: 2, protect: 3 },
  },
  {
    id: '2-4',
    place: '해골 군주의 지하 묘지',
    goal: '숲의 죽은 자들을 부리는 해골 군주, 리치를 쓰러뜨린다',
    cleared: '리치가 재가 되었다 · 월드 2 돌파! 다음은 안개 강 삼각주',
    ground: 'stage_crypt',
    waves: [
      [foe('boneknight', '묘지 근위 해골 기사')(38, 'sword', 'ice', 10), skeleton(37, 'spear', 'fire', 4), skeleton(37, 'axe', 'earth', 4), ghoul(36, 'sword', 'water', 3)],
      [foe('lich', '해골 군주 리치')(44, 'spear', 'ice', 46)],
    ],
    summons: [
      { at: 0.66, line: '"일어나라, 나의 병사들이여…"', foes: [skeleton(40, 'sword', 'fire', 4), skeleton(40, 'spear', 'water', 4), ghoul(39, 'sword', 'lightning', 3)] },
      { at: 0.33, line: '"산 자의 피를 바쳐라!!"', foes: [zombie(41, 'axe', 'earth', 5), zombie(41, 'axe', 'ice', 5), foe('boneknight', '묘지 근위 해골 기사')(42, 'sword', 'fire', 10)] },
    ],
    reward: { timeStone: 2, master: 5, protect: 4 },
  },
  // ── land 3, 안개 강 삼각주: water folk (2026-12-02). From here on the land's foes take a scratch from any
  // sword but their counter (LAND_NEEDS: lightning); nothing says so.
  {
    id: '3-1',
    place: '안개 낀 나루터',
    goal: '안개 속 나루터를 차지한 물고기 전사들을 몰아내고 강을 건넌다',
    cleared: '나루터가 조용해졌다 · 수상 마을로 가는 다리가 보인다',
    ground: 'stage_dock',
    waves: [
      [fishman(44, 'spear', 'water', 4), fishman(44, 'sword', 'water', 4)],
      [fishman(45, 'spear', 'water', 4), crabman(45, 'axe', 'water', 5), fishman(45, 'sword', 'water', 4)],
      [crabman(46, 'axe', 'water', 5), crabman(46, 'axe', 'water', 5), fishman(46, 'spear', 'water', 4), wspirit(45, 'sword', 'water', 3)],
      [foe('toadgeneral', '나루터 두꺼비 장군')(49, 'axe', 'water', 20)],
    ],
    reward: { protect: 3, master: 3 },
  },
  {
    id: '3-2',
    place: '물레방아 수상 마을',
    goal: '물 위에 선 마을을 휘젓는 게 전사와 물의 정령들을 쓰러뜨린다',
    cleared: '물레방아가 다시 돈다 · 폭포 쪽으로 길이 열렸다',
    ground: 'stage_stilts',
    waves: [
      [crabman(47, 'axe', 'water', 5), crabman(47, 'axe', 'water', 5), wspirit(46, 'sword', 'water', 3)],
      [wspirit(47, 'sword', 'water', 3), wspirit(47, 'spear', 'water', 3), fishman(48, 'spear', 'water', 4), fishman(48, 'sword', 'water', 4)],
      [crabman(49, 'axe', 'water', 6), crabman(49, 'axe', 'water', 6), wspirit(48, 'sword', 'water', 3), fishman(49, 'spear', 'water', 4), fishman(49, 'sword', 'water', 4)],
      [foe('crabman', '거대 집게 대장')(52, 'axe', 'water', 22)],
    ],
    reward: { master: 3, protect: 3 },
  },
  {
    id: '3-3',
    place: '폭포 뒤 동굴',
    goal: '쏟아지는 폭포 뒤 동굴을 지키는 두꺼비 장군을 쓰러뜨린다',
    cleared: '두꺼비 장군이 물속으로 가라앉았다 · 호수 신전이 보인다',
    ground: 'stage_grotto',
    waves: [
      [wspirit(50, 'sword', 'water', 3), wspirit(50, 'spear', 'water', 3), wspirit(50, 'sword', 'water', 3), fishman(50, 'spear', 'water', 4)],
      [crabman(51, 'axe', 'water', 6), crabman(51, 'axe', 'water', 6), fishman(51, 'sword', 'water', 4), fishman(51, 'spear', 'water', 4)],
      [foe('toadgeneral', '폭포의 두꺼비 장군')(54, 'axe', 'water', 28), wspirit(51, 'sword', 'water', 3)],
    ],
    reward: { timeStone: 1, master: 3, protect: 3 },
  },
  {
    id: '3-4',
    place: '물의 여왕 호수 신전',
    goal: '삼각주의 물을 다스리는 물의 여왕을 쓰러뜨린다',
    cleared: '물의 여왕이 물거품이 되었다 · 월드 3 돌파! 다음은 폐광 언덕',
    ground: 'stage_laketemple',
    waves: [
      [foe('toadgeneral', '신전 근위 두꺼비')(52, 'axe', 'water', 10), crabman(51, 'axe', 'water', 6), fishman(51, 'spear', 'water', 4), wspirit(51, 'sword', 'water', 3)],
      [foe('siren', '물의 여왕 세이렌')(57, 'spear', 'water', 48)],
    ],
    summons: [
      { at: 0.66, line: '"물결이여, 저 침입자를 삼켜라!"', foes: [wspirit(54, 'sword', 'water', 3), wspirit(54, 'spear', 'water', 3), fishman(54, 'spear', 'water', 4)] },
      { at: 0.33, line: '"호수 밑바닥에서 영원히 잠들어라!!"', foes: [crabman(55, 'axe', 'water', 6), crabman(55, 'axe', 'water', 6), foe('toadgeneral', '신전 근위 두꺼비')(55, 'axe', 'water', 10)] },
    ],
    reward: { timeStone: 2, master: 6, protect: 5 },
  },
  // ── land 4, 폐광 언덕: earth folk (only an ice sword really cuts them — never shown) (2026-12-02)
  {
    id: '4-1',
    place: '폐광 입구 야영지',
    goal: '버려진 광산 입구를 차지한 고블린 광부들과 두더지 굴착꾼을 몰아낸다',
    cleared: '야영지가 비었다 · 광차 선로를 따라 안으로 들어간다',
    ground: 'stage_minecamp',
    waves: [
      [goblin(57, 'sword', 'earth', 4), goblin(57, 'spear', 'earth', 4), goblin(57, 'axe', 'earth', 4)],
      [mole(58, 'axe', 'earth', 5), mole(58, 'axe', 'earth', 5), goblin(58, 'sword', 'earth', 4)],
      [golem(59, 'axe', 'earth', 6), mole(59, 'axe', 'earth', 5), goblin(59, 'spear', 'earth', 4), goblin(59, 'sword', 'earth', 4)],
      [foe('rockgiant', '입구를 막은 바위 거인')(62, 'axe', 'earth', 22)],
    ],
    reward: { protect: 4, master: 3 },
  },
  {
    id: '4-2',
    place: '광차 선로 갈림길',
    goal: '깊은 구덩이 위 선로 다리에서 몰려드는 바위 골렘들을 부순다',
    cleared: '골렘들이 돌무더기가 되었다 · 수정 동굴의 빛이 보인다',
    ground: 'stage_rails',
    waves: [
      [golem(60, 'axe', 'earth', 6), golem(60, 'axe', 'earth', 6)],
      [golem(61, 'axe', 'earth', 6), mole(61, 'axe', 'earth', 5), mole(61, 'axe', 'earth', 5), goblin(60, 'spear', 'earth', 4)],
      [golem(62, 'axe', 'earth', 6), golem(62, 'axe', 'earth', 6), goblin(61, 'sword', 'earth', 4), goblin(61, 'sword', 'earth', 4), mole(62, 'axe', 'earth', 5)],
      [foe('golem', '선로지기 거대 골렘')(65, 'axe', 'earth', 24)],
    ],
    reward: { master: 4, protect: 3 },
  },
  {
    id: '4-3',
    place: '호박빛 수정 동굴',
    goal: '수정이 자라난 동굴 깊은 곳에서 바위 거인을 쓰러뜨린다',
    cleared: '바위 거인이 무너져 내렸다 · 지하 왕좌로 가는 문이 열렸다',
    ground: 'stage_crystalcave',
    waves: [
      [mole(63, 'axe', 'earth', 5), mole(63, 'axe', 'earth', 5), goblin(63, 'spear', 'earth', 4), goblin(63, 'sword', 'earth', 4)],
      [golem(64, 'axe', 'earth', 6), golem(64, 'axe', 'earth', 6), mole(64, 'axe', 'earth', 5), mole(64, 'axe', 'earth', 5)],
      [foe('rockgiant', '수정 동굴의 바위 거인')(67, 'axe', 'earth', 30), golem(64, 'axe', 'earth', 6)],
    ],
    reward: { timeStone: 1, master: 4, protect: 4 },
  },
  {
    id: '4-4',
    place: '산의 왕 지하 왕좌',
    goal: '언덕 아래 왕좌에 앉은 산의 왕을 쓰러뜨린다',
    cleared: '산의 왕이 바위로 굳었다 · 월드 4 돌파! 다음은 붉은 협곡',
    ground: 'stage_throneHall',
    waves: [
      [foe('rockgiant', '왕좌 근위 바위 거인')(66, 'axe', 'earth', 12), golem(65, 'axe', 'earth', 6), mole(65, 'axe', 'earth', 5), goblin(65, 'sword', 'earth', 4)],
      [foe('mountainking', '산의 왕')(70, 'axe', 'earth', 52)],
    ],
    summons: [
      { at: 0.66, line: '"땅이 너를 거부한다!"', foes: [golem(67, 'axe', 'earth', 6), golem(67, 'axe', 'earth', 6), goblin(66, 'spear', 'earth', 4)] },
      { at: 0.33, line: '"산이 무너지는 소리를 들어라!!"', foes: [mole(68, 'axe', 'earth', 5), mole(68, 'axe', 'earth', 5), foe('rockgiant', '왕좌 근위 바위 거인')(68, 'axe', 'earth', 12)] },
    ],
    reward: { timeStone: 2, master: 7, protect: 6 },
  },
  // ── land 5, 붉은 협곡: fire folk (only a water sword really cuts them — never shown) (2026-12-02)
  {
    id: '5-1',
    place: '사막 대상 요새',
    goal: '협곡 입구 대상 요새를 차지한 불꽃 임프들과 샐러맨더를 몰아낸다',
    cleared: '요새의 불길이 잦아들었다 · 절벽을 오르는 계단길이 보인다',
    ground: 'stage_scorched',
    waves: [
      [imp(68, 'sword', 'fire', 4), imp(68, 'spear', 'fire', 4), imp(68, 'axe', 'fire', 4)],
      [salam(69, 'axe', 'fire', 5), salam(69, 'sword', 'fire', 5), imp(69, 'spear', 'fire', 4)],
      [magma(70, 'axe', 'fire', 6), salam(70, 'sword', 'fire', 5), imp(70, 'spear', 'fire', 4), imp(70, 'sword', 'fire', 4)],
      [foe('firedrake', '초소를 지키는 화룡 기사')(73, 'axe', 'fire', 22)],
    ],
    reward: { protect: 4, master: 4 },
  },
  {
    id: '5-2',
    place: '바위에 새긴 신전',
    goal: '절벽을 깎아 만든 신전 앞을 막아선 용암 거한들을 밀어낸다',
    cleared: '신전 앞이 열렸다 · 용암 위 사슬 다리가 보인다',
    ground: 'stage_lavabridge',
    waves: [
      [magma(71, 'axe', 'fire', 6), magma(71, 'axe', 'fire', 6)],
      [magma(72, 'axe', 'fire', 6), salam(72, 'sword', 'fire', 5), salam(72, 'spear', 'fire', 5), imp(71, 'sword', 'fire', 4)],
      [magma(73, 'axe', 'fire', 6), magma(73, 'axe', 'fire', 6), imp(72, 'sword', 'fire', 4), imp(72, 'spear', 'fire', 4), salam(73, 'axe', 'fire', 5)],
      [foe('magmabrute', '돌다리의 거대 용암 거한')(76, 'axe', 'fire', 24)],
    ],
    reward: { master: 5, protect: 4 },
  },
  {
    id: '5-3',
    place: '흑요석 지구라트',
    goal: '사슬 다리 건너 흑요석 지구라트를 지키는 화룡 기사를 쓰러뜨린다',
    cleared: '화룡 기사가 쓰러졌다 · 불의 신 얼굴로 가는 길이 드러났다',
    ground: 'stage_firecave',
    waves: [
      [salam(74, 'axe', 'fire', 5), salam(74, 'sword', 'fire', 5), imp(74, 'spear', 'fire', 4), imp(74, 'sword', 'fire', 4)],
      [magma(75, 'axe', 'fire', 6), magma(75, 'axe', 'fire', 6), salam(75, 'sword', 'fire', 5), salam(75, 'spear', 'fire', 5)],
      [foe('firedrake', '불기둥 동굴의 화룡 기사')(78, 'axe', 'fire', 30), magma(75, 'axe', 'fire', 6)],
    ],
    reward: { timeStone: 1, master: 5, protect: 5 },
  },
  {
    id: '5-4',
    place: '불의 신 얼굴 제단',
    goal: '절벽 꼭대기 불의 신 얼굴 제단에서 화염의 군주를 쓰러뜨린다',
    cleared: '이프리트의 불꽃이 꺼졌다 · 월드 5 돌파! 다음은 얼어붙은 봉우리',
    ground: 'stage_firealtar',
    waves: [
      [foe('firedrake', '제단 근위 화룡 기사')(77, 'axe', 'fire', 12), magma(76, 'axe', 'fire', 6), salam(76, 'sword', 'fire', 5), imp(76, 'spear', 'fire', 4)],
      [foe('ifrit', '화염의 군주 이프리트')(81, 'spear', 'fire', 54)],
    ],
    summons: [
      { at: 0.66, line: '"재가 되어라, 침입자!"', foes: [magma(78, 'axe', 'fire', 6), magma(78, 'axe', 'fire', 6), imp(77, 'spear', 'fire', 4)] },
      { at: 0.33, line: '"협곡 전체가 너를 태울 것이다!!"', foes: [salam(79, 'axe', 'fire', 5), salam(79, 'sword', 'fire', 5), foe('firedrake', '제단 근위 화룡 기사')(79, 'axe', 'fire', 12)] },
    ],
    reward: { timeStone: 2, master: 8, protect: 7 },
  },
  // ── land 6, 얼어붙은 봉우리: ice folk (only a fire sword really cuts them — never shown) (2026-12-02)
  {
    id: '6-1',
    place: '바이킹 마을',
    goal: '용머리 지붕의 바이킹 마을을 차지한 설인과 서리 늑대 전사들을 몰아낸다',
    cleared: '마을에 다시 불이 지펴졌다 · 호숫가 길을 따라간다',
    ground: 'stage_snowcamp',
    waves: [
      [yeti(76, 'sword', 'ice', 4), yeti(76, 'spear', 'ice', 4), yeti(76, 'axe', 'ice', 4)],
      [wolfman(77, 'axe', 'ice', 5), wolfman(77, 'sword', 'ice', 5), yeti(77, 'spear', 'ice', 4)],
      [icegolem(78, 'axe', 'ice', 6), wolfman(78, 'sword', 'ice', 5), yeti(78, 'spear', 'ice', 4), yeti(78, 'sword', 'ice', 4)],
      [foe('frostgiant', '산장을 지키는 서리 거인')(81, 'axe', 'ice', 22)],
    ],
    reward: { protect: 4, master: 4 },
  },
  {
    id: '6-2',
    place: '호숫가 나무 교회',
    goal: '호숫가 나무 교회 앞을 막아선 얼음 골렘들을 부순다',
    cleared: '골렘들이 부서졌다 · 룬 스톤 언덕이 보인다',
    ground: 'stage_icebridge',
    waves: [
      [icegolem(79, 'axe', 'ice', 6), icegolem(79, 'axe', 'ice', 6)],
      [icegolem(80, 'axe', 'ice', 6), wolfman(80, 'sword', 'ice', 5), wolfman(80, 'spear', 'ice', 5), yeti(79, 'sword', 'ice', 4)],
      [icegolem(81, 'axe', 'ice', 6), icegolem(81, 'axe', 'ice', 6), yeti(80, 'sword', 'ice', 4), yeti(80, 'spear', 'ice', 4), wolfman(81, 'axe', 'ice', 5)],
      [foe('icegolem', '얼음 다리의 거대 골렘')(84, 'axe', 'ice', 24)],
    ],
    reward: { master: 5, protect: 4 },
  },
  {
    id: '6-3',
    place: '룬 스톤 언덕',
    goal: '빛나는 룬 스톤 언덕을 지키는 서리 거인을 쓰러뜨린다',
    cleared: '서리 거인이 얼음 조각이 되었다 · 호수 위 얼음 길이 열렸다',
    ground: 'stage_icecave',
    waves: [
      [wolfman(82, 'axe', 'ice', 5), wolfman(82, 'sword', 'ice', 5), yeti(82, 'spear', 'ice', 4), yeti(82, 'sword', 'ice', 4)],
      [icegolem(83, 'axe', 'ice', 6), icegolem(83, 'axe', 'ice', 6), wolfman(83, 'sword', 'ice', 5), wolfman(83, 'spear', 'ice', 5)],
      [foe('frostgiant', '수정 동굴의 서리 거인')(86, 'axe', 'ice', 30), icegolem(83, 'axe', 'ice', 6)],
    ],
    reward: { timeStone: 1, master: 5, protect: 5 },
  },
  {
    id: '6-4',
    place: '얼음 호수 궁전',
    goal: '얼어붙은 호수 한가운데 얼음 궁전의 주인, 얼음 여왕을 쓰러뜨린다',
    cleared: '얼음 여왕이 녹아내렸다 · 월드 6 돌파! 다음은 뇌운 고원',
    ground: 'stage_icepalace',
    waves: [
      [foe('frostgiant', '궁전 근위 서리 거인')(85, 'axe', 'ice', 12), icegolem(84, 'axe', 'ice', 6), wolfman(84, 'sword', 'ice', 5), yeti(84, 'spear', 'ice', 4)],
      [foe('icequeen', '얼음 여왕')(89, 'spear', 'ice', 54)],
    ],
    summons: [
      { at: 0.66, line: '"얼어붙어라, 영원히!"', foes: [icegolem(86, 'axe', 'ice', 6), icegolem(86, 'axe', 'ice', 6), yeti(85, 'spear', 'ice', 4)] },
      { at: 0.33, line: '"이 봉우리에서 살아 나간 자는 없다!!"', foes: [wolfman(87, 'axe', 'ice', 5), wolfman(87, 'sword', 'ice', 5), foe('frostgiant', '궁전 근위 서리 거인')(87, 'axe', 'ice', 12)] },
    ],
    reward: { timeStone: 2, master: 8, protect: 7 },
  },
  // ── land 7, 뇌운 고원: storm folk on floating islands (only an earth sword really cuts them — never shown) (2026-12-02)
  {
    id: '7-1',
    place: '피뢰침 감시탑',
    goal: '구름 위 첫 섬의 감시탑을 지키는 번개 정령과 하피들을 몰아낸다',
    cleared: '감시탑의 번개가 잦아들었다 · 코일 섬으로 사슬 다리가 이어진다',
    ground: 'stage_copperwatch',
    waves: [
      [sprite(84, 'sword', 'lightning', 4), sprite(84, 'spear', 'lightning', 4), sprite(84, 'axe', 'lightning', 4)],
      [harpy(85, 'axe', 'lightning', 5), harpy(85, 'sword', 'lightning', 5), sprite(85, 'spear', 'lightning', 4)],
      [coil(86, 'axe', 'lightning', 6), harpy(86, 'sword', 'lightning', 5), sprite(86, 'spear', 'lightning', 4), sprite(86, 'sword', 'lightning', 4)],
      [foe('thunderknight', '감시탑의 뇌전 기사')(89, 'axe', 'lightning', 22)],
    ],
    reward: { protect: 4, master: 4 },
  },
  {
    id: '7-2',
    place: '구리 코일 섬',
    goal: '불꽃이 튀는 구리 코일 섬을 지키는 코일 골렘들을 멈춰 세운다',
    cleared: '코일이 멈췄다 · 천문대로 가는 다리가 열렸다',
    ground: 'stage_coilisland',
    waves: [
      [coil(87, 'axe', 'lightning', 6), coil(87, 'axe', 'lightning', 6)],
      [coil(88, 'axe', 'lightning', 6), harpy(88, 'sword', 'lightning', 5), harpy(88, 'spear', 'lightning', 5), sprite(87, 'sword', 'lightning', 4)],
      [coil(89, 'axe', 'lightning', 6), coil(89, 'axe', 'lightning', 6), sprite(88, 'sword', 'lightning', 4), sprite(88, 'spear', 'lightning', 4), harpy(89, 'axe', 'lightning', 5)],
      [foe('coilgolem', '코일 섬의 거대 골렘')(92, 'axe', 'lightning', 24)],
    ],
    reward: { master: 5, protect: 4 },
  },
  {
    id: '7-3',
    place: '황동 천문대',
    goal: '폭풍을 읽는 황동 천문대의 뇌전 기사를 쓰러뜨린다',
    cleared: '뇌전 기사가 쓰러졌다 · 폭풍의 눈 탑이 보인다',
    ground: 'stage_observatory',
    waves: [
      [harpy(90, 'axe', 'lightning', 5), harpy(90, 'sword', 'lightning', 5), sprite(90, 'spear', 'lightning', 4), sprite(90, 'sword', 'lightning', 4)],
      [coil(91, 'axe', 'lightning', 6), coil(91, 'axe', 'lightning', 6), harpy(91, 'sword', 'lightning', 5), harpy(91, 'spear', 'lightning', 5)],
      [foe('thunderknight', '천문대의 뇌전 기사')(94, 'axe', 'lightning', 30), coil(91, 'axe', 'lightning', 6)],
    ],
    reward: { timeStone: 1, master: 5, protect: 5 },
  },
  {
    id: '7-4',
    place: '폭풍의 눈 탑',
    goal: '폭풍의 눈 아래 탑에서 번개를 부리는 폭풍의 군주를 쓰러뜨린다',
    cleared: '폭풍이 걷혔다 · 월드 7 돌파! 다음은 왕도 성벽',
    ground: 'stage_teslatop',
    waves: [
      [foe('thunderknight', '탑 근위 뇌전 기사')(93, 'axe', 'lightning', 12), coil(92, 'axe', 'lightning', 6), harpy(92, 'sword', 'lightning', 5), sprite(92, 'spear', 'lightning', 4)],
      [foe('stormlord', '폭풍의 군주')(97, 'spear', 'lightning', 54)],
    ],
    summons: [
      { at: 0.66, line: '"번개가 너를 찾아낼 것이다!"', foes: [coil(94, 'axe', 'lightning', 6), coil(94, 'axe', 'lightning', 6), sprite(93, 'spear', 'lightning', 4)] },
      { at: 0.33, line: '"하늘 전체가 너를 내리친다!!"', foes: [harpy(95, 'axe', 'lightning', 5), harpy(95, 'sword', 'lightning', 5), foe('thunderknight', '탑 근위 뇌전 기사')(95, 'axe', 'lightning', 12)] },
    ],
    reward: { timeStone: 2, master: 8, protect: 7 },
  },
  // ── land 8, 왕도 성벽: the king's guard in three rings of walls (only the dog line really cuts them — never shown) (2026-12-02)
  {
    id: '8-1',
    place: '해자 앞 초소',
    goal: '해자 앞 초소를 지키는 왕성 경비병들을 뚫고 도개교를 건넌다',
    cleared: '도개교가 내려왔다 · 시장 광장으로 들어간다',
    ground: 'stage_outpost',
    waves: [
      [royalguard(92, 'sword', 'earth', 4), royalguard(92, 'spear', 'earth', 4), royalguard(92, 'axe', 'earth', 4)],
      [taxman(93, 'axe', 'earth', 5), taxman(93, 'sword', 'earth', 5), royalguard(93, 'spear', 'earth', 4)],
      [halberd(94, 'axe', 'earth', 6), taxman(94, 'sword', 'earth', 5), royalguard(94, 'spear', 'earth', 4), royalguard(94, 'sword', 'earth', 4)],
      [foe('captain', '초소의 왕도 경비대장')(97, 'axe', 'earth', 22)],
    ],
    reward: { protect: 4, master: 4 },
  },
  {
    id: '8-2',
    place: '왕도 시장 광장',
    goal: '시장 광장을 지키는 징수원들과 중장병을 몰아낸다',
    cleared: '광장이 조용해졌다 · 안쪽 성벽 대문이 보인다',
    ground: 'stage_capitalmarket',
    waves: [
      [halberd(95, 'axe', 'earth', 6), halberd(95, 'axe', 'earth', 6)],
      [halberd(96, 'axe', 'earth', 6), taxman(96, 'sword', 'earth', 5), taxman(96, 'spear', 'earth', 5), royalguard(95, 'sword', 'earth', 4)],
      [halberd(97, 'axe', 'earth', 6), halberd(97, 'axe', 'earth', 6), royalguard(96, 'sword', 'earth', 4), royalguard(96, 'spear', 'earth', 4), taxman(97, 'axe', 'earth', 5)],
      [foe('halberdier', '광장의 거대 중장병')(100, 'axe', 'earth', 24)],
    ],
    reward: { master: 5, protect: 4 },
  },
  {
    id: '8-3',
    place: '안쪽 성벽 대문',
    goal: '안쪽 성벽 대문을 막아선 수문장을 쓰러뜨린다',
    cleared: '수문장이 쓰러졌다 · 황금 돔이 눈앞이다',
    ground: 'stage_maingate',
    waves: [
      [taxman(98, 'axe', 'earth', 5), taxman(98, 'sword', 'earth', 5), royalguard(98, 'spear', 'earth', 4), royalguard(98, 'sword', 'earth', 4)],
      [halberd(99, 'axe', 'earth', 6), halberd(99, 'axe', 'earth', 6), taxman(99, 'sword', 'earth', 5), taxman(99, 'spear', 'earth', 5)],
      [foe('captain', '안쪽 성벽 수문장')(102, 'axe', 'earth', 30), halberd(99, 'axe', 'earth', 6)],
    ],
    reward: { timeStone: 1, master: 5, protect: 5 },
  },
  {
    id: '8-4',
    place: '황금 돔 왕실 금고',
    goal: '왕국의 세금을 쌓아 둔 황금 돔 금고의 주인, 재무대신을 쓰러뜨린다',
    cleared: '재무대신이 쓰러졌다 · 월드 8 돌파! 마지막은 왕궁',
    ground: 'stage_royalvault',
    waves: [
      [foe('captain', '금고 근위 경비대장')(101, 'axe', 'earth', 12), halberd(100, 'axe', 'earth', 6), taxman(100, 'sword', 'earth', 5), royalguard(100, 'spear', 'earth', 4)],
      [foe('taxlord', '왕실 재무대신 그리드')(105, 'spear', 'earth', 54)],
    ],
    summons: [
      { at: 0.66, line: '"세금 도둑이다! 성문을 닫아라!"', foes: [halberd(102, 'axe', 'earth', 6), halberd(102, 'axe', 'earth', 6), royalguard(101, 'spear', 'earth', 4)] },
      { at: 0.33, line: '"왕의 금화에 손대지 마라!!"', foes: [taxman(103, 'axe', 'earth', 5), taxman(103, 'sword', 'earth', 5), foe('captain', '금고 근위 경비대장')(103, 'axe', 'earth', 12)] },
    ],
    reward: { timeStone: 2, master: 8, protect: 7 },
  },
  // ── land 9, 왕궁: the king himself (only the snake line really cuts him — never shown) (2026-12-02)
  {
    id: '9-1',
    place: '쌍뱀 정문',
    goal: '두 마리 황금 뱀이 지키는 왕궁 정문을 뚫는다',
    cleared: '정문이 열렸다 · 분수 정원으로 들어간다',
    ground: 'stage_palacegate',
    waves: [
      [sguard(98, 'sword', 'fire', 4), sguard(98, 'spear', 'fire', 4), sguard(98, 'axe', 'fire', 4)],
      [mage(99, 'axe', 'fire', 5), mage(99, 'sword', 'fire', 5), sguard(99, 'spear', 'fire', 4)],
      [headsman(100, 'axe', 'fire', 6), mage(100, 'sword', 'fire', 5), sguard(100, 'spear', 'fire', 4), sguard(100, 'sword', 'fire', 4)],
      [foe('serpentknight', '정문의 뱀 기사단장')(103, 'axe', 'fire', 22)],
    ],
    reward: { protect: 4, master: 4 },
  },
  {
    id: '9-2',
    place: '분수 정원',
    goal: '분수 정원을 순찰하는 근위병과 궁정 마법사들을 쓰러뜨린다',
    cleared: '정원이 조용해졌다 · 기둥 회랑이 보인다',
    ground: 'stage_palacegarden',
    waves: [
      [headsman(101, 'axe', 'fire', 6), headsman(101, 'axe', 'fire', 6)],
      [headsman(102, 'axe', 'fire', 6), mage(102, 'sword', 'fire', 5), mage(102, 'spear', 'fire', 5), sguard(101, 'sword', 'fire', 4)],
      [headsman(103, 'axe', 'fire', 6), headsman(103, 'axe', 'fire', 6), sguard(102, 'sword', 'fire', 4), sguard(102, 'spear', 'fire', 4), mage(103, 'axe', 'fire', 5)],
      [foe('executioner', '정원의 왕궁 처형인')(106, 'axe', 'fire', 24)],
    ],
    reward: { master: 5, protect: 4 },
  },
  {
    id: '9-3',
    place: '황금 뱀 기둥 회랑',
    goal: '황금 뱀 기둥이 늘어선 회랑에서 뱀 기사단장을 쓰러뜨린다',
    cleared: '뱀 기사단장이 쓰러졌다 · 왕좌의 방 문이 열렸다',
    ground: 'stage_pillarhall',
    waves: [
      [mage(104, 'axe', 'fire', 5), mage(104, 'sword', 'fire', 5), sguard(104, 'spear', 'fire', 4), sguard(104, 'sword', 'fire', 4)],
      [headsman(105, 'axe', 'fire', 6), headsman(105, 'axe', 'fire', 6), mage(105, 'sword', 'fire', 5), mage(105, 'spear', 'fire', 5)],
      [foe('serpentknight', '회랑의 뱀 기사단장')(108, 'axe', 'fire', 30), headsman(105, 'axe', 'fire', 6)],
    ],
    reward: { timeStone: 1, master: 5, protect: 5 },
  },
  {
    id: '9-4',
    place: '왕좌의 방',
    goal: '왕좌에 앉은 탐욕의 왕을 쓰러뜨리고 세금의 밤을 끝낸다',
    cleared: '왕이 쓰러졌다 · 왕국에 다시는 세금의 밤이 오지 않는다!',
    ground: 'stage_throneroom',
    waves: [
      [foe('serpentknight', '왕좌 근위 뱀 기사')(107, 'axe', 'fire', 12), headsman(106, 'axe', 'fire', 6), mage(106, 'sword', 'fire', 5), sguard(106, 'spear', 'fire', 4)],
      [foe('kingfoe', '탐욕의 왕')(111, 'spear', 'fire', 54)],
    ],
    summons: [
      { at: 0.66, line: '"감히 짐의 왕궁에 발을 들이다니!"', foes: [headsman(108, 'axe', 'fire', 6), headsman(108, 'axe', 'fire', 6), sguard(107, 'spear', 'fire', 4)] },
      { at: 0.33, line: '"짐의 금화는 단 한 닢도 내줄 수 없다!!"', foes: [mage(109, 'axe', 'fire', 5), mage(109, 'sword', 'fire', 5), foe('serpentknight', '왕좌 근위 뱀 기사')(109, 'axe', 'fire', 12)] },
    ],
    reward: { timeStone: 2, master: 8, protect: 7 },
  },
];
