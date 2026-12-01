// The kingdom map (user 2026-12-01; the team's idea: "처음엔 현재 지역만 보여주다가 클리어할수록 넓혀가며 보여주기,
// 지역을 클릭해서 들어가면 세부 타임라인 형태의 스테이지 — 슈퍼마리오 하듯이"). Ten lands on the way to the king,
// four stages each (1-1 … 10-4). Positions are shares of the picture (tools/art/gen-worldmap.ts kingdom_game).
import { WORLD_MAP } from './stages';

export interface LandArt {
  image: string;
  start: { x: number; y: number };
  points: Record<string, { x: number; y: number }>;
  road?: { x: number; y: number }[];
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

export const KINGDOM_MAP = {
  image: 'kingdom_map',
  forge: [0.66, 0.91] as [number, number],
  lands: [
    { n: 1, name: '대장간 마을', at: [0.37, 0.83], detail: { image: WORLD_MAP.image, start: WORLD_MAP.forge, points: WORLD_MAP.points, road: WORLD_MAP.road, wide: WORLD_MAP.wide } },
    { n: 2, name: '검은 소나무 숲', at: [0.33, 0.68] },
    { n: 3, name: '안개 강 삼각주', at: [0.62, 0.575] },
    { n: 4, name: '폐광 언덕', at: [0.34, 0.47] },
    { n: 5, name: '붉은 협곡', at: [0.55, 0.375] },
    { n: 6, name: '얼어붙은 봉우리', at: [0.47, 0.26] },
    { n: 7, name: '불타는 화산', at: [0.49, 0.19] },
    { n: 8, name: '백탑 대성당 도시', at: [0.78, 0.175] },
    { n: 9, name: '왕도 성벽', at: [0.77, 0.12] },
    { n: 10, name: '왕궁', at: [0.79, 0.047] },
  ] as MapLand[],
};

/** The land the next stage is in (1 at the start; stays on the last land once all made stages are cleared). */
export function currentLand(cleared: number): number {
  return Math.min(KINGDOM_MAP.lands.length, Math.floor(cleared / 4) + 1);
}
