// The kingdom map (user 2026-12-01; the team's idea: "처음엔 현재 지역만 보여주다가 클리어할수록 넓혀가며 보여주기,
// 지역을 클릭해서 들어가면 세부 타임라인 형태의 스테이지 — 슈퍼마리오 하듯이"). Ten lands on the way to the king,
// four stages each (1-1 … 10-4). Positions are shares of the picture (tools/art/gen-worldmap.ts kingdom_game).
import { LAND2_MAP, LAND3_MAP, LAND4_MAP, LAND5_MAP, LAND6_MAP, LAND7_MAP, LAND8_MAP, LAND9_MAP, WORLD_MAP } from './stages';

export interface LandArt {
  image: string;
  start: { x: number; y: number };
  points: Record<string, { x: number; y: number }>;
  road?: { x: number; y: number }[];
  /** The same picture with something mended, shown once stage `after` is cleared (land 2's bridge after 2-2). */
  mended?: { image: string; after: string };
}

export interface MapLand {
  n: number;
  name: string;
  /** Where the land sits on the kingdom map. */
  at: [number, number];
  /** Its own stage map, once drawn (the lands after it are still under the fog). */
  detail?: LandArt & {
    /** The landscape picture for PC screens (the tall one is for phones), with its own road. */
    wide?: LandArt;
  };
}

// Nine lands since 2026-12-02 (user: "8 대성당 도시는 그냥 없애 줘, 총 9스테이지로"; tools/art/gen-worldmap.ts
// kingdom9): from land 3 on each is held by foes of one element and only the counter weapon bites (config/stages
// LAND_NEEDS) — never shown, the land's look is the clue: water delta, earth mines, fire canyon, ice peaks,
// thunder plateau, the royal walls (the dog line) and the palace with its serpent banners (the snake line).
export const KINGDOM_MAP = {
  image: 'kingdom_map',
  forge: [0.6, 0.92] as [number, number],
  lands: [
    { n: 1, name: '대장간 마을', at: [0.28, 0.845], detail: { image: WORLD_MAP.image, start: WORLD_MAP.forge, points: WORLD_MAP.points, road: WORLD_MAP.road, wide: WORLD_MAP.wide } },
    { n: 2, name: '검은 소나무 숲', at: [0.37, 0.74], detail: LAND2_MAP },
    { n: 3, name: '안개 강 삼각주', at: [0.58, 0.62], detail: LAND3_MAP },
    { n: 4, name: '폐광 언덕', at: [0.32, 0.5], detail: LAND4_MAP },
    { n: 5, name: '붉은 협곡', at: [0.53, 0.42], detail: LAND5_MAP },
    { n: 6, name: '얼어붙은 봉우리', at: [0.42, 0.305], detail: LAND6_MAP },
    { n: 7, name: '뇌운 고원', at: [0.46, 0.215], detail: LAND7_MAP },
    { n: 8, name: '왕도 성벽', at: [0.62, 0.14], detail: LAND8_MAP },
    { n: 9, name: '왕궁', at: [0.78, 0.05], detail: LAND9_MAP },
  ] as MapLand[],
  /**
   * Phones (2026-12-02, user: "핸드폰에서 피시처럼 스크롤해서 올릴 수 있게, 옆으로 스크롤은 안 되게"): a taller, narrower
   * picture of the same kingdom (Higgsfield, 1280 × 3584, cliff and sea trimmed to 1020 wide) shown at the screen's
   * width, so it only scrolls up and down. Positions are shares of that picture.
   */
  tall: {
    image: 'kingdom_map_tall',
    forge: [0.582, 0.937] as [number, number],
    at: {
      1: [0.206, 0.889], 2: [0.373, 0.762], 3: [0.484, 0.619], 4: [0.262, 0.508], 5: [0.54, 0.413],
      6: [0.68, 0.302], 7: [0.428, 0.19], 8: [0.568, 0.095], 9: [0.708, 0.03],
    } as Record<number, [number, number]>,
  },
};

/** The land the next stage is in (1 at the start; stays on the last land once all made stages are cleared). */
export function currentLand(cleared: number): number {
  return Math.min(KINGDOM_MAP.lands.length, Math.floor(cleared / 4) + 1);
}
