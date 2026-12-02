// Sound catalog (user 2026-11-27: "사운드 작업 목록" → dummy files hooked into the game). One entry per ID of
// docs/sound-list.md. Each one has a file at public/assets/audio/<file>. Since 2026-11-30 every file is an
// ElevenLabs first pass (tools/audio/elevenlabs-gen.cjs + elevenlabs-prompts.json → install-generated.cjs).
//
// How a sound gets into the game:
//   1. overwrite public/assets/audio/<file> with the real sound (same name, mp3)
//   2. add its ID to public/assets/audio/ready.json
// Only "ready" files play for players. Until then the old synthesised sound plays (where there is one).
// Open the game with ?dummysound to hear every file, dummies included, and check when each one fires.

export type SoundKind = 'sfx' | 'bgm' | 'amb';

export interface SoundDef {
  id: string;
  /** Short name for the file and the doc. */
  slug: string;
  kind: SoundKind;
  /** Korean description (where it plays). */
  ko: string;
  /** 0..1 playback volume (music and ambience sit under the effects). */
  volume?: number;
}

const S = (id: string, slug: string, ko: string, volume?: number): SoundDef => ({ id, slug, kind: 'sfx', ko, ...(volume !== undefined ? { volume } : {}) });
const M = (id: string, slug: string, ko: string): SoundDef => ({ id, slug, kind: 'bgm', ko, volume: 0.45 });
const A = (id: string, slug: string, ko: string): SoundDef => ({ id, slug, kind: 'amb', ko, volume: 0.35 });

export const SOUNDS: readonly SoundDef[] = [
  // ── music
  M('BGM-01', 'lobby', '로비'),
  M('BGM-02', 'forge', '대장간 (낮)'),
  M('BGM-03', 'forge_rent', '대장간 (세금 임박)'),
  M('BGM-04', 'evening', '저녁 (하루 끝)'),
  M('BGM-05', 'king', '왕 테마'),
  M('BGM-06', 'merchant', '상인 모르'),
  M('BGM-07', 'gambler', '도박꾼 · 카드 내기'),
  M('BGM-08', 'duel', '온라인 결투'),
  M('BGM-09', 'gameover', '게임 오버'),
  // ── ambience
  A('AMB-01', 'forge_fire', '대장간 화로'),
  A('AMB-02', 'kingdom_night', '밤의 왕국'),
  A('AMB-03', 'lobby_room', '로비 실내'),
  // ── enhancing
  S('ENH-01', 'hammer_raise', '망치 들기'),
  S('ENH-02-1', 'hammer_hit_1', '망치 타격 (+0~9)'),
  S('ENH-02-2', 'hammer_hit_2', '망치 타격 (+10~19)'),
  S('ENH-02-3', 'hammer_hit_3', '망치 타격 (+20~29)'),
  S('ENH-02-4', 'hammer_hit_4', '망치 타격 (+30 이상)'),
  S('ENH-03', 'success', '성공'),
  S('ENH-04', 'great', '대성공'),
  S('ENH-05', 'keep', '유지'),
  S('ENH-06', 'down', '하락'),
  S('ENH-07', 'destroy', '파괴'),
  S('ENH-08', 'combo', '연속 성공 콤보'),
  S('ENH-09', 'awaken', '각성 (+10, +20 …)'),
  S('ENH-10', 'god_hammer', '신의 망치'),
  S('ENH-11', 'miracle', '기적의 불꽃'),
  S('ENH-12', 'phoenix', '불사조 부활'),
  S('ENH-13', 'protect', '강화 보호석 발동'),
  S('ENH-14', 'fate_split', '운명 분열'),
  // ── forge, economy
  S('UI-01', 'click', '버튼 클릭'),
  S('UI-02', 'denied', '거절 · 불가'),
  S('ECO-01', 'sell', '무기 판매'),
  S('ECO-02', 'sell_big', '큰 판매 (+10 이상 · 2배)'),
  S('ECO-03', 'new_weapon', '새 무기 받기'),
  S('ECO-04', 'select_weapon', '무기 선택'),
  S('ECO-05', 'stamina_empty', '체력 바닥'),
  S('ECO-06', 'stamina_low', '체력 경고'),
  S('ECO-07', 'time_stone', '시간의 돌'),
  S('ECO-08', 'item_toggle', '아이템 켜기/끄기'),
  // ── skill tree
  S('SKL-01', 'star_small', '작은 별 배우기'),
  S('SKL-02', 'star_big', '큰 별 배우기'),
  S('SKL-03', 'star_final', '마지막 별 배우기'),
  S('SKL-04', 'tree_reset', '스킬트리 초기화'),
  // ── rent, king, perks
  S('KNG-01', 'king_door', '왕 등장 (문 쾅)'),
  S('KNG-02', 'king_roar', '왕의 웃음 · 포효'),
  S('KNG-03', 'rent_paid', '세금 납부'),
  S('KNG-04', 'rent_stamp', '세금 D-day 도장'),
  S('KNG-05', 'king_wrath', '왕의 분노 (게임 오버)'),
  S('PRK-01', 'perk_cards', '하사품 카드 등장'),
  S('PRK-02', 'perk_hover', '카드 위에 올리기', 0.5),
  S('PRK-03-bronze', 'perk_get_bronze', '하사품 획득 · 브론즈'),
  S('PRK-03-silver', 'perk_get_silver', '하사품 획득 · 실버'),
  S('PRK-03-gold', 'perk_get_gold', '하사품 획득 · 골드'),
  S('PRK-03-rainbow', 'perk_get_rainbow', '하사품 획득 · 레인보우'),
  S('PRK-04', 'perk_rainbow_appear', '레인보우 카드 등장'),
  S('PRK-05', 'perk_reroll', '다시 뽑기'),
  // ── evening, cards, merchant
  S('EVE-01', 'sunset', '해 지기'),
  S('EVE-02', 'dawn', '잠자기 → 새벽'),
  S('CRD-01', 'card_deal', '카드 놓기'),
  S('CRD-02', 'card_bet', '판돈 조절', 0.5),
  S('CRD-03', 'card_flip', '카드 뒤집기'),
  S('CRD-04-win', 'card_win', '카드 승리 (O)'),
  S('CRD-04-lose', 'card_lose', '카드 패배 (X)'),
  S('MRC-01', 'merchant_knock', '상인 도착'),
  S('MRC-02', 'shop_buy', '상점 구매'),
  // ── cutscenes, lobby, misc
  S('STY-01', 'line_next', '대사 넘김', 0.6),
  // softer (2026-12-01, user: "닭소리는 줄여주고"): it plays on every Morr visit
  S('STY-02', 'morning', '아침이 밝음', 0.25),
  S('STY-03-king', 'voice_king', '보이스 블립 · 왕', 0.6),
  S('STY-03-morr', 'voice_morr', '보이스 블립 · 모르', 0.6),
  S('STY-03-gambler', 'voice_gambler', '보이스 블립 · 도박꾼', 0.6),
  S('STY-03-me', 'voice_me', '보이스 블립 · 나', 0.6),
  S('LOB-01', 'chat', '채팅 메시지 도착', 0.6),
  S('LOB-02', 'invite', '결투 초대 도착'),
  S('COD-01', 'codex_tab', '도감 탭 넘기기'),
  S('COD-02', 'codex_new', '새 무기 도감 등록'),
  S('GOV-01', 'gameover', '게임 오버 스팅어'),
  // ── online duel
  S('DUL-01-light', 'swing_light', '휘두르기 (가벼움)'),
  S('DUL-01-heavy', 'swing_heavy', '휘두르기 (무거움)'),
  S('DUL-02', 'hit', '타격'),
  // 2026-12-01: a critical hit has its own, bigger sound
  S('DUL-10-crit', 'crit', '치명타'),
  S('DUL-03', 'hurt', '피격'),
  S('DUL-04', 'dodge', '회피'),
  S('DUL-05', 'kill', '쓰러뜨림'),
  S('DUL-06-start', 'duel_start', '결투 시작'),
  S('DUL-06-win', 'duel_win', '결투 승리'),
  S('DUL-06-lose', 'duel_lose', '결투 패배'),
  S('DUL-07-throw', 'weapon_throw', '무기 던지기'),
  S('DUL-08-stick', 'weapon_stick', '던진 무기가 땅에 박힘'),
  S('DUL-09-pickup', 'weapon_pickup', '무기 줍기'),
  // ── the king's Russian roulette (2026-12-02)
  S('RUL-01', 'roulette_offer', '왕의 룰렛 제안 (패배 화면이 흔들릴 때)'),
  S('RUL-02', 'cock', '리볼버 해머 당기기 (방아쇠 전)'),
  S('RUL-03', 'dry_click', '빈 약실 (찰칵)'),
  S('RUL-04', 'gunshot', '총소리 (탕)'),
  S('RUL-05', 'spin', '실린더 돌리기'),
  S('RUL-06', 'ricochet', '총알이 왕관에 튕김'),
  S('RUL-07', 'king_laugh', '왕의 웃음 (빈 약실 뒤)'),
  S('RUL-08', 'fall', '쓰러짐 (내가 맞았을 때)'),
  S('RUL-09', 'survive', '살아남음'),
];

export const SOUND_BY_ID: Readonly<Record<string, SoundDef>> = Object.fromEntries(SOUNDS.map((s) => [s.id, s]));

export const soundFile = (s: SoundDef) => `${s.id}_${s.slug}.mp3`;
export const soundKey = (id: string) => `snd-${id}`;
