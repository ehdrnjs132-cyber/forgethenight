// First-time dialogue cutscene (user request 2026-11-27, script approved: docs/story-script.md).
// Why the king collects rent, then the merchant Morr explains enhancing, selling, the skill tree at
// night and the rent D-day. Plays once, the first time the player enters the forge.
import { SPECIAL_INFO, type SpecialLine } from './specialWeapons';
import { STAGE_UNLOCK_DAY as STAGE_DAY } from './stages';
import { THRONE } from './throne';

export type Speaker = 'narration' | 'king' | 'me' | 'morr' | 'gambler';

/** A one-off moment that happens as the line starts. */
export type Beat =
  | 'kingEnters' // the door bursts open, the king appears and opens his eyes
  | 'kingGrins' // he leans in and the grin shows, red flash
  | 'kingLeaves' // he fades into the dark
  | 'morning' // daylight, Morr leans in
  | 'stamp' // a big "세금 D-5" stamp hits the screen
  | 'cards' // the gambler lays two face-down cards on the table
  | 'cardsFlip' // they turn: one O, one X
  | 'perkCards' // three glowing reward cards rise behind the king
  | 'gamblerEnters' // a card flies in and stops the king's blow; he steps back
  | 'gamblerLeaves' // the gambler slips away
  | 'execute' // the king's hand comes down: red, then dark (the rescue lost, 2026-12-01)
  | 'worldmap'; // Morr unrolls the map to the royal castle: the stage dots light up one by one

export interface StoryLine {
  speaker: Speaker;
  text: string;
  /** Topic banner shown above the box (Morr's four tips). */
  topic?: string;
  beat?: Beat;
}

export const SPEAKER_NAME: Record<Speaker, string> = {
  narration: '',
  king: '왕',
  me: '나',
  morr: '모르',
  gambler: '도박꾼',
};

export const STORY_SEEN_ID = 'story';

// One sentence per click (user 2026-11-27: "클릭하면 한 문장대화 사라지는 형식으로").
export const STORY: readonly StoryLine[] = [
  // ── 장면 1 · 왕의 방문 (밤)
  { speaker: 'narration', text: '변방의 낡은 대장간.' },
  { speaker: 'narration', text: '오늘부터 이곳이 당신의 일터다.' },
  { speaker: 'king', text: '네가 새로 온 대장장이냐.', beat: 'kingEnters' },
  { speaker: 'me', text: '…폐하?' },
  { speaker: 'king', text: '이 땅의 모든 대장간은 왕의 것이다.' },
  { speaker: 'king', text: '너는 빌려 쓸 뿐이지.' },
  { speaker: 'king', text: '그러니 5일마다 세금을 바쳐라.' },
  { speaker: 'king', text: '첫 수금은 5일 뒤다.' },
  { speaker: 'king', text: '못 내면?', beat: 'kingGrins' },
  { speaker: 'king', text: '…대장간도, 네 목숨도 내 것이다.' },
  { speaker: 'me', text: '(5일 안에… 세금을 벌어야 한다.)', beat: 'kingLeaves' },
  // ── 장면 2 · 모르의 요령 (아침)
  { speaker: 'morr', text: '허허, 왕이 다녀갔구먼.', beat: 'morning' },
  { speaker: 'morr', text: '처음인가? 요령 몇 가지만 알려 주지.' },
  { speaker: 'morr', topic: '① 무기 강화', text: '무기걸이에서 무기를 고르고 「강화」를 누르면 망치를 내려친다네.' },
  { speaker: 'morr', topic: '① 무기 강화', text: '성공하면 단계가 오르고, 실패하면 떨어지거나… 부서지지.' },
  { speaker: 'morr', topic: '① 무기 강화 · 체력', text: '망치질을 시작하면 체력이 조금씩 줄어든다네.' },
  { speaker: 'morr', topic: '① 무기 강화 · 체력', text: '바닥나면 그날 일은 끝이니 서두르게.' },
  { speaker: 'morr', topic: '② 무기 판매', text: '돈은 무기를 팔아서 번다네.' },
  { speaker: 'morr', topic: '② 무기 판매', text: '단계가 높을수록 값이 크게 뛰지.' },
  { speaker: 'morr', topic: '② 무기 판매', text: '부서지기 전에 파는 것도 실력이야.' },
  { speaker: 'morr', topic: '③ 밤의 스킬트리', text: '하루를 마치면 「다음 날」을 누르게.' },
  { speaker: 'morr', topic: '③ 밤의 스킬트리', text: '해가 지면 저녁 화면의 「스킬트리」에서 골드로 별을 새길 수 있다네.' },
  { speaker: 'morr', topic: '③ 밤의 스킬트리', text: '낮에는 구경만 할 수 있지.' },
  { speaker: 'morr', topic: '④ 수금일', text: '저녁마다 왕이 오는 날까지 며칠 남았는지 크게 보일 거야.', beat: 'stamp' },
  { speaker: 'morr', topic: '④ 수금일', text: '그 숫자가 0이 되는 밤에 세금을 낼 골드가 없으면… 알지?' },
  { speaker: 'me', text: '강화하고, 팔고, 밤에 배우고, 세금을 낸다.' },
  { speaker: 'me', text: '…해 보자.' },
];

// ───────────────────────── 상인 모르의 방문 (user 2026-11-27, script: docs/merchant-script.md)
// The first visit introduces the shop once; every later visit opens with a short greeting.

export const MERCHANT_FIRST_SEEN_ID = 'merchant-first';

export const MERCHANT_FIRST: readonly StoryLine[] = [
  { speaker: 'morr', text: '똑똑, 계신가?', beat: 'morning' },
  { speaker: 'morr', text: '허허, 아직 살아 있구먼.' },
  { speaker: 'me', text: '모르 씨?' },
  { speaker: 'morr', text: '나흘마다 이 길을 지나간다네.' },
  { speaker: 'morr', text: '오늘부터 자네 대장간에도 들르기로 했지.' },
  { speaker: 'morr', text: '쓸 만한 물건 몇 가지를 보여 주지.' },
  { speaker: 'morr', topic: '강화 보호석', text: '켜고 치면 하락이나 파괴가 나와도 단계를 지켜 준다네.' },
  { speaker: 'morr', topic: '행운석', text: '켜고 치면 파괴 확률이 절반으로 줄지.' },
  { speaker: 'morr', text: '어느 돌이든 한 번 휘두르면 사라지니, 높은 단계를 노릴 때 아껴 쓰게.' },
  { speaker: 'morr', topic: '무기보관함 열쇠', text: '무기걸이의 잠긴 칸을 열어 주지.' },
  { speaker: 'morr', topic: '스킬 초기화 서적', text: '스킬트리에 쓴 골드를 전부 돌려받을 수 있다네.' },
  { speaker: 'morr', text: '운이 좋으면 아주 귀한 물건도 들고 오지.' },
  { speaker: 'morr', text: '시간을 되돌리는 돌이라든가… 허허.' },
  { speaker: 'morr', text: '물론 공짜는 없네.' },
  { speaker: 'morr', text: '세금 낼 돈까지 털어 쓰진 말게나.' },
  { speaker: 'me', text: '…명심하죠.' },
  { speaker: 'morr', text: '오늘 하루는 문 앞에 있겠네.' },
  { speaker: 'morr', text: '「상인」 버튼을 누르면 언제든 들르게.' },
];

/** Which short greeting a later visit gets (one; the most pressing). */
export type MerchantGreeting = 'basic' | 'broke' | 'rent' | 'rare' | 'big';

export const MERCHANT_GREETINGS: Record<MerchantGreeting, readonly StoryLine[]> = {
  basic: [
    { speaker: 'morr', text: '나흘 만이구먼.', beat: 'morning' },
    { speaker: 'morr', text: '오늘도 물건을 좀 가져왔네.' },
    { speaker: 'morr', text: '「상인」 버튼을 누르면 보여 주지.' },
  ],
  broke: [
    { speaker: 'morr', text: '쇳조각 냄새가 나는군.', beat: 'morning' },
    { speaker: 'morr', text: '그새 하나 부숴 먹었나 보지?' },
    { speaker: 'morr', topic: '강화 보호석', text: '보호석을 켜고 쳤으면 그런 일은 없었을 텐데 말이야.' },
  ],
  rent: [
    { speaker: 'morr', text: '왕의 행렬이 이쪽으로 오고 있더군.', beat: 'morning' },
    { speaker: 'morr', text: '세금은 마련했나?' },
    { speaker: 'morr', text: '돈이 모자라면 오늘은 아무것도 사지 말게.' },
  ],
  rare: [
    { speaker: 'morr', text: '쉿, 오늘은 특별한 물건이 있네.', beat: 'morning' },
    { speaker: 'morr', topic: '시간 역행석', text: '직전 강화 한 번을 되돌리는 돌이지.' },
    { speaker: 'morr', topic: '시간 역행석', text: '부서진 무기도 되살린다네.' },
    { speaker: 'morr', text: '이런 건 자주 안 들어오니 잘 생각하게.' },
  ],
  big: [
    { speaker: 'morr', text: '오오, 그 무기 좀 보게.', beat: 'morning' },
    { speaker: 'morr', text: '이 근방에서 그런 물건은 처음 보는군.' },
    { speaker: 'morr', topic: '행운석', text: '이제 행운석이 필요할 걸세.' },
  ],
};

// ───────────────────────── 모르의 마법 가면 (user 2026-12-01): visits 4–7 lead up to 왕성 잠입 on DAY 30.
// No tunnel since 2026-12-01 ("대장장이가 정면돌파하는데 적들이 대장장이인 걸 알면 안 되니까 마법 가면과 갑옷"):
// she walks in through the front, under a magic mask that hides who she is, in armour Morr is having made.
// Visit n is DAY 4n (MERCHANT.every). Visit 5 unrolls the map.
// 2026-12-02 (user: "DAY 16에서 12에 상인의 왕 죽이기 대사 시작, DAY 20에 돌파하기 열리기"): visits 3–5 led up to
// the 돌파하기 on DAY 20 (now DAY 16, see below);
// visit 7 (DAY 28, about when land 3 is reached) the 상성 hint.
// 2026-12-07 (user: "왕국지도는 처음부터 볼수있게하고 day12에 모르가 가면 언급, day16부터 돌파하기"): the map hangs on
// the forge wall from DAY 1, so nobody unrolls it any more. Visit 3 (DAY 12) the plan and the mask, visit 4 (DAY 16)
// the mask is ready and 돌파하기 opens.
export const MERCHANT_PLOT: Record<number, readonly StoryLine[]> = {
  3: [
    { speaker: 'morr', text: '쉿… 문부터 닫게.', beat: 'morning' },
    { speaker: 'morr', text: '자네, 왕한테 세금 뜯기는 거 지긋지긋하지 않나?' },
    { speaker: 'me', text: '…매일 밤 꿈에 나옵니다. 왕관 쓴 채로.' },
    { speaker: 'morr', text: '허허, 나도 그렇다네. 세금은 날마다 불어나고… 이대로면 우리 둘 다 세금에 깔려 죽어.' },
    { speaker: 'morr', text: '그래서 말인데… 그 전에 정면으로 쳐들어가는 거야. 왕을 끝내러.' },
    { speaker: 'me', text: '대장장이가 칼 들고 왕성에요? 바로 잡혀가죠.' },
    { speaker: 'morr', text: '그러니까 이걸 쓰는 거지. 마법 가면. 쓰면 누구 눈에도 대장장이로 안 보여.' },
    { speaker: 'morr', text: '벽에 걸린 그 왕국 지도 있지? 가면 쓰고 그 길을 따라 왕좌까지 가는 거야.', beat: 'worldmap' },
    { speaker: 'morr', text: `가면이랑 몸에 맞는 갑옷을 준비하는 중이네. DAY ${STAGE_DAY}이면 다 될 걸세.` },
    { speaker: 'morr', text: '그때까지 제일 잘 드는 검을 벼려 두게. 자, 이 얘긴 못 들은 걸로 하고.' },
  ],
  4: [
    { speaker: 'morr', text: '드디어 가면이랑 갑옷이 나왔네!', beat: 'morning' },
    { speaker: 'morr', text: '거울 앞에서 써 봤는데, 나도 내가 누군지 못 알아보겠더군.' },
    { speaker: 'morr', text: '오늘 저녁부터 지도를 펴고 빨간 점을 누르게. 「돌파하기」라네.' },
    { speaker: 'morr', text: '왕을 빨리 끝낼수록 세금도 덜 뜯기는 거야. 서두르게.' },
    { speaker: 'morr', text: '보호석이랑 행운석도 넉넉히 챙기고… 허허, 마침 내가 팔고 있지.' },
    { speaker: 'me', text: '…장사 수완 하나는 왕 못지않으시네요.' },
  ],
  // the 상성 hint (2026-12-02, user: "상인이 상성이 필요할지도 라며 힌트는 줄 수 있고"): a nudge, never the table
  7: [
    { speaker: 'morr', text: '가면은 잘 맞던가? 허허, 다행이구먼.', beat: 'morning' },
    { speaker: 'morr', text: '그런데 말일세, 왕성으로 갈수록 땅마다 기운이 다르다더군.' },
    { speaker: 'morr', text: '어떤 놈들은 아무리 세게 내리쳐도 흠집만 난다지 뭔가.' },
    { speaker: 'me', text: '…그럼 어떻게 해요?' },
    { speaker: 'morr', text: '물은 불을 끄고, 불은 얼음을 녹이지. 상성이 필요할지도 모르겠어.' },
    { speaker: 'morr', text: '그 땅이 어떤 땅인지 잘 보고, 맞는 검을 골라 가게.' },
  ],
};

// ───────────────────────── the king's fall (2026-12-07, docs/FINAL_DIRECTION.md): right after 9-4 is cleared
export const KING_SLAIN_LINES: readonly StoryLine[] = [
  { speaker: 'king', text: '크억… 이, 이럴 수가… 세금도 제때 못 내던 대장장이 따위가…' },
  { speaker: 'me', text: '그 세금, 오늘로 끝이에요.' },
  { speaker: 'king', text: '내… 내 금고… 내 황금…' },
  { speaker: 'narration', text: '탐욕의 왕이 무너졌다. 왕궁의 금고가 열리고, 빼앗겼던 금화가 쏟아져 나온다.' },
  { speaker: 'morr', text: '허허허! 해냈구먼! 이제 이 나라엔 세금 걷으러 오는 놈이 없어.' },
  { speaker: 'morr', text: `DAY ${THRONE.endDay} 아침까지 실컷 망치질하게. 자네 검이 어디까지 오르는지 온 나라가 지켜볼 걸세.` },
];

// ───────────────────────── the kingdom map, the first time it is opened (2026-12-02, user: "왕국 지도 열릴 때 간단한 대화 컷신")
export const KINGDOM_MAP_SEEN_ID = 'kingdom-map-first';
export const KINGDOM_MAP_FIRST: readonly StoryLine[] = [
  { speaker: 'narration', text: '대장간 벽에 걸린 낡은 왕국 지도를 펼친다. 대장간에서 왕궁까지, 아홉 개의 땅이 길 하나로 이어져 있다.' },
  { speaker: 'me', text: '마을, 숲, 강, 광산, 협곡, 봉우리, 고원… 그리고 맨 꼭대기에 왕궁.' },
  { speaker: 'me', text: '안개에 덮인 곳은 아직 아무도 가 보지 못한 땅이랬지.' },
  { speaker: 'narration', text: '땅을 하나 돌파할 때마다 안개가 걷히고 다음 길이 드러난다.' },
  { speaker: 'me', text: '세금에 깔려 죽기 전에… 언젠가 이 길을 따라 왕에게 간다. 지역을 누르면 길이 자세히 보이겠지.' },
];

// ───────────────────────── 모르's counter hints (2026-12-03, user: "속성 무기 못 들고 가서 죽으면 다음 시도 때 모르가
// 힌트를 주기 … 각 탄별로 재미있게"): once per land, before the next try after losing it with the wrong sword.
// The counters (config/stages.ts LAND_NEEDS): 3 water ← lightning, 4 earth ← ice, 5 fire ← water,
// 6 ice ← fire, 7 lightning ← earth, 8 the guard ← the dog line, 9 the king ← the snake line.
export const COUNTER_HINT_SEEN = (land: number) => `counter-hint-${land}`;
export const COUNTER_HINTS: Record<number, readonly StoryLine[]> = {
  3: [
    { speaker: 'morr', text: '흠뻑 젖어서 돌아왔구먼. 물고기 놈들 비늘에 칼이 주르륵 미끄러졌지?' },
    { speaker: 'me', text: '베어도 베어도 꿈쩍을 안 해요…' },
    { speaker: 'morr', text: '비 오는 날 쇠꼬챙이 들고 들판에 서 있으면 어떻게 되는지 아나? 찌릿!' },
    { speaker: 'morr', topic: '물 ← 번개', text: '물에 사는 놈들한텐 번개가 약이지. 찌릿찌릿한 검을 들고 가 보게.' },
  ],
  4: [
    { speaker: 'morr', text: '이마에 혹이 났구먼. 광산 놈들, 돌덩이처럼 단단하지?' },
    { speaker: 'morr', text: '겨울에 장독이 왜 쩍 갈라지는지 아나? 물이 얼면서 바위도 쪼개거든.' },
    { speaker: 'morr', topic: '대지 ← 얼음', text: '얼음 검이면 바위 놈들도 쩍! 쩍! 갈라질 걸세.' },
  ],
  5: [
    { speaker: 'morr', text: '눈썹이 홀랑 탔구먼, 크크. 협곡 불놈들이 뜨겁던가?' },
    { speaker: 'me', text: '불에다 불을 들이대니까 더 활활 타더라고요…' },
    { speaker: 'morr', topic: '불 ← 물', text: '불은 불로 못 끄지. 물 한 바가지면 쉬익~ 임프 녀석들 목욕을 질색하거든.' },
  ],
  6: [
    { speaker: 'morr', text: '코끝이 꽁꽁 얼었구먼. 설인한테 뭘 들고 갔나?' },
    { speaker: 'morr', text: '얼음 덩어리한테 차가운 칼? 녀석들은 등 긁어 주는 줄 알았을 걸세.' },
    { speaker: 'morr', topic: '얼음 ← 불', text: '뜨끈한 불 검을 가져가게. 봉우리 눈이 다 녹아내릴 테니.' },
  ],
  7: [
    { speaker: 'morr', text: '머리카락이 전부 하늘로 솟았구먼! 번개 맞은 꼴이야.' },
    { speaker: 'morr', text: '피뢰침 알지? 번개는 결국 땅으로 떨어지게 돼 있어.' },
    { speaker: 'morr', topic: '번개 ← 대지', text: '대지의 검을 들면 번개도 땅속으로 쏙! 무서울 게 없지.' },
  ],
  8: [
    { speaker: 'morr', text: '성벽 근위대는 평범한 칼로는 안 되네. 녀석들, 왕한테 단단히 길들여졌거든.' },
    { speaker: 'morr', text: '그런데 말이야… 왕이 끼고 사는 개를 보면 꼬리를 내린다더군.' },
    { speaker: 'morr', topic: '근위대 ← 강아지 검', text: '왕이 던져 준 저주받은 강아지 검, 그걸 들고 가 보게. 멍!' },
  ],
  9: [
    { speaker: 'morr', text: '왕 앞에서 무릎이 꺾였구먼. 그 검으론 생채기 하나 안 나지.' },
    { speaker: 'morr', text: '왕궁 깃발마다 뱀이 그려진 거 봤나? 독은 독으로 다스리는 법.' },
    { speaker: 'morr', topic: '왕 ← 뱀 검', text: '저주받은 뱀 검을 쥐게. 그 검은 왕 앞에서만 이빨을 드러낸다네.' },
  ],
};

// ───────────────────────── after a stage (2026-12-02, user: "2-2 클리어하면 저주를 풀고 다리가 고쳐졌다 짧은 대화 컷신")
/** A short scene played once, right after a stage is first cleared (then the evening as usual). */
export const STAGE_CUTSCENES: Record<string, readonly StoryLine[]> = {
  '2-2': [
    { speaker: 'narration', text: '좀비 나무꾼들이 쓰러지자, 마을을 뒤덮던 초록 안개가 걷히기 시작한다.' },
    { speaker: 'me', text: '…안개가 걷힌다. 저주가 풀린 건가?' },
    { speaker: 'narration', text: '쓰러졌던 나무꾼들의 얼굴에 사람의 빛이 돌아온다.' },
    { speaker: 'narration', text: '"고, 고맙소… 왕의 징수관이 우리 마을에 걸어 둔 저주였소."' },
    { speaker: 'narration', text: '풀려난 나무꾼들이 연장을 들고 협곡으로 달려간다. 쿵, 쿵… 무너진 돌다리가 다시 이어진다.' },
    { speaker: 'me', text: '다리가 이어졌어. 이제 저 고목까지 건너갈 수 있겠어!' },
  ],
};

// ───────────────────────── 도박꾼의 카드 내기 (user 2026-11-27): the first evening it opens (DAY 7)
export const GAMBLER_SEEN_ID = 'gambler-first';

const GAMBLER_FIRST_HELLO: readonly StoryLine[] = [
  { speaker: 'narration', text: '해가 지자, 대장간 문 앞에 낯선 그림자가 앉아 있다.' },
  { speaker: 'gambler', text: '이봐, 대장장이 양반.' },
  { speaker: 'gambler', text: '망치질만으로 세금 대기 빠듯하지?' },
  { speaker: 'me', text: '…누구시오?' },
  { speaker: 'gambler', text: '떠돌이 도박꾼이지. 오늘부터 저녁마다 여기서 판을 열 거야.' },
];
/** When he already saved the smith from the king (user 2026-11-30). */
const GAMBLER_FIRST_AGAIN: readonly StoryLine[] = [
  { speaker: 'narration', text: '해가 지자, 대장간 문 앞에 낯익은 그림자가 앉아 있다.' },
  { speaker: 'gambler', text: '또 보는군, 대장장이.' },
  { speaker: 'gambler', text: '내가 왜 구해줬냐고..?' },
  { speaker: 'gambler', text: '사실… 내가 너의 아버지다..' },
  { speaker: 'gambler', text: 'ㅋㅋ 뻥이고.' },
  { speaker: 'gambler', text: '손님이 요즘 궁해서~ 죽는 것보단 낫지~' },
  { speaker: 'gambler', text: '자, 오늘부터 저녁마다 여기서 판을 열 거야.' },
];
/** The first evening the cards open (DAY 7): a stranger, or the gambler who saved you from the king. */
export function gamblerFirstLines(rescued: boolean): StoryLine[] {
  return [...(rescued ? GAMBLER_FIRST_AGAIN : GAMBLER_FIRST_HELLO), ...GAMBLER_FIRST_RULES];
}
const GAMBLER_FIRST_RULES: readonly StoryLine[] = [
  { speaker: 'gambler', topic: '운명의 카드', text: '카드는 두 장. 하나는 O, 하나는 X.', beat: 'cards' },
  { speaker: 'gambler', topic: '운명의 카드', text: '둘 중 하나를 고르고, 골드를 걸어.' },
  { speaker: 'gambler', topic: '운명의 카드', text: 'O가 나오면 건 돈의 두 배를 돌려주지.', beat: 'cardsFlip' },
  { speaker: 'gambler', topic: '운명의 카드', text: 'X면… 건 돈은 내 거고.' },
  { speaker: 'gambler', topic: '판돈', text: '한 번에 가진 골드의 절반까지만 걸 수 있어.' },
  { speaker: 'gambler', topic: '판돈', text: '판은 하루에 한 번. 저녁에 「카드 내기」를 누르면 돼.' },
  { speaker: 'me', text: '반반이면… 해볼 만한가.' },
  { speaker: 'gambler', text: '흐흐, 그게 다들 하는 소리지.' },
  { speaker: 'gambler', text: '세금 낼 돈까지 걸진 말라고.' },
];

// ───────────────────────── 도박꾼의 구원 (user 2026-11-30)
// The first rent the player cannot pay (up to day 10): at the collection the king is about to take the
// smith's life when the gambler cuts in and stakes the rent on a card ("죽기 직전에 도박꾼이 데려오는 느낌").
export const GAMBLER_KING_RESCUE: readonly StoryLine[] = [
  { speaker: 'narration', text: '…수금의 아침. 문이 부서지는 소리가 났다.' },
  { speaker: 'king', text: '세금을 받으러 왔다.', beat: 'kingEnters' },
  { speaker: 'me', text: '폐하, 조금만… 조금만 시간을…' },
  { speaker: 'king', text: '감히 세금을 못 내?', beat: 'kingGrins' },
  { speaker: 'king', text: '대장간도, 네 목숨도 이제 내 것이다.' },
  { speaker: 'narration', text: '왕의 손이 높이 들렸다—' },
  { speaker: 'gambler', text: '잠깐, 잠깐! 폐하, 그 목숨 제가 좀 걸어도 되겠습니까?', beat: 'gamblerEnters' },
  { speaker: 'king', text: '…도박꾼 놈이 감히.' },
  { speaker: 'gambler', topic: '구원의 카드', text: '이 친구 세금, 카드 한 판에 걸지요. O가 나오면 제가 대신 냅니다.', beat: 'cards' },
  { speaker: 'king', text: '…재미있군. 단, X가 나오면 그 자리에서 끝이다.' },
  { speaker: 'gambler', topic: '구원의 카드', text: '자, 대장장이. 한 장 골라. 판돈은 필요 없어.' },
];
// Both play on in the same room, the king still there (user 2026-12-01: "장면전환 없이 바로"): won → the
// morning forge, lost → the execution and the game-over screen.
export const GAMBLER_RESCUE_WON: readonly StoryLine[] = [
  { speaker: 'gambler', text: '보셨습니까, 폐하? O입니다.' },
  { speaker: 'king', text: '…흥. 운 좋은 놈이로군.' },
  { speaker: 'gambler', text: '약속대로 이 친구 세금은 제가 치르지요.' },
  { speaker: 'narration', text: '도박꾼이 묵직한 금화 주머니를 왕의 발치에 던졌다.' },
  { speaker: 'king', text: '세금만 들어온다면야, 누구 돈이든 상관없다.' },
  { speaker: 'king', text: '허나 대장장이, 다음 수금 날엔 네 손으로 내야 할 것이다.', beat: 'kingLeaves' },
  { speaker: 'gambler', text: '후후… 다음엔 내 도박장으로 와라.' },
  { speaker: 'gambler', text: '네 목숨값으로 한 판 더 해 보는 것도 나쁘지 않잖아?' },
];
export const GAMBLER_RESCUE_LOST: readonly StoryLine[] = [
  { speaker: 'gambler', text: '두 번 연속 X라니…' },
  { speaker: 'gambler', text: '죽는 게 운명이구나.' },
  { speaker: 'narration', text: '도박꾼은 어둠 속으로 사라졌다.', beat: 'gamblerLeaves' },
  { speaker: 'king', text: '…이제 방해꾼은 없다.', beat: 'kingGrins' },
  { speaker: 'king', text: '약속은 약속. 대장간도, 네 목숨도 거두어 가마.' },
  { speaker: 'narration', text: '왕의 손이 내려왔다—', beat: 'execute' },
];
export const GAMBLER_TRY_CARDS: readonly StoryLine[] = [
  { speaker: 'gambler', text: '내일 세금이 모자라 보이는군.' },
  { speaker: 'gambler', topic: '운명의 카드', text: '오늘 카드로 따면 살 수 있어. 판은 열려 있다고.' },
];
export function gamblerLoanLines(amount: number, days: number): StoryLine[] {
  return [
    { speaker: 'gambler', text: '이번엔 카드로 따도 모자라겠군. 내가 도와줄 순 없어.' },
    { speaker: 'gambler', topic: '도박꾼의 빚', text: `대신 빌려줄 순 있지. ${amount.toLocaleString()}G. 단 한 번이다.` },
    { speaker: 'gambler', topic: '도박꾼의 빚', text: `${days}일 안에 갚아. 못 갚으면… 알지?` },
  ];
}

/** The morning the loan comes due and the purse can pay it (user 2026-11-30: "빌린 돈은 가져가겠다!"). */
export function gamblerLoanPaidLines(amount: number): StoryLine[] {
  return [
    { speaker: 'gambler', text: '약속한 날이다, 대장장이.' },
    { speaker: 'gambler', topic: '도박꾼의 빚', text: '빌린 돈은 가져가겠다!' },
    { speaker: 'narration', text: `빌린 ${amount.toLocaleString()}G를 도박꾼에게 갚았다.` },
    { speaker: 'gambler', text: '흐흐, 다음에도 급하면 찾아오라고.', beat: 'gamblerLeaves' },
  ];
}

// ───────────────────────── 왕의 하사품 (user 2026-11-27): after a paid rent, before the three cards
export const KING_PERK_SEEN_ID = 'king-perk-first';

export const KING_PERK_FIRST: readonly StoryLine[] = [
  { speaker: 'narration', text: '금화를 세던 왕의 손이 멈춘다.', beat: 'kingEnters' },
  { speaker: 'king', text: '흠. 한 푼도 빠짐없군.' },
  { speaker: 'king', text: '제때 바치는 자는 드물지.' },
  { speaker: 'king', text: '그러니 상을 내리겠다.' },
  { speaker: 'me', text: '상…이요?' },
  { speaker: 'king', topic: '왕의 하사품', text: '세 장 중 하나를 골라라.', beat: 'perkCards' },
  { speaker: 'king', topic: '왕의 하사품', text: '고른 힘은 이번 판이 끝날 때까지 네 것이다.' },
  { speaker: 'king', topic: '왕의 하사품', text: '같은 하사품을 또 고르면 더 강해지지.' },
  { speaker: 'king', topic: '등급', text: '브론즈, 실버, 골드… 그리고 아주 드물게 무지갯빛.' },
  { speaker: 'king', topic: '등급', text: '세금을 낼수록 더 귀한 것이 섞여 나올 거다.' },
  { speaker: 'king', topic: '다시 뽑기', text: '마음에 안 들면 금화를 더 바쳐라. 다시 보여 주마.' },
  { speaker: 'king', text: '다음 세금도… 기대하지.', beat: 'kingGrins' },
];

// ───────────────────────── the king's mercy (user 2026-12-03): at the end of his 5th paid visit (about DAY 26) the
// forge's fresh weapons start at +10 (KING_GRADE); he says so once
export const KING_GRADE_SEEN_ID = 'king-grade-first';
export const KING_GRADE_LINES: readonly StoryLine[] = [
  { speaker: 'king', text: '무기 강화하기… 빡세지? 크크.', beat: 'kingEnters' },
  { speaker: 'king', text: '자비를 베풀도록 하겠다.' },
  { speaker: 'king', topic: '기본 지급 무기 +10', text: '이제 기본 지급 무기는 +10이다.', beat: 'kingGrins' },
  { speaker: 'king', text: '더 잘 만들어서, 세금 잘 내도록.' },
];

// ───────────────────────── 왕의 저주받은 무기 (user 2026-11-30): odd-numbered paid rents, before the 하사품 talk
export const KING_CURSED_SEEN_ID = 'king-cursed-first';

const CURSED_WORD: Record<SpecialLine, string> = { dog: '강아지 검', snake: '뱀 검' };

/**
 * The king hands over a cursed weapon. Short, and only the king speaks (user 2026-11-30: "주인공 말 안 해도
 *되니까 조금만 더 짧은 대사로").
 */
export function kingCursedLines(line: SpecialLine, first: boolean, waits: boolean): StoryLine[] {
  const name = SPECIAL_INFO[line].name;
  const rack: StoryLine[] = waits ? [{ speaker: 'king', text: '선반이 꽉 찼군. 내일 아침에 들여보내 주마.' }] : [];
  if (!first)
    return [
      { speaker: 'king', text: `덤이다. 「${name}」. 키워서 비싸게 팔아라.`, beat: 'kingEnters' },
      ...rack,
    ];
  return [
    { speaker: 'king', text: `덤이다. 보물고에서 굴러다니던 저주받은 ${CURSED_WORD[line]}.`, beat: 'kingEnters' },
    { speaker: 'king', topic: '저주받은 무기', text: '두드릴수록 저주가 힘이 되고, 모습도 기괴하게 커지지.' },
    { speaker: 'king', topic: '비싸게 팔린다', text: '귀족들이 환장하는 물건이다. 1.5배는 받을 거다.', beat: 'kingGrins' },
    ...rack,
  ];
}

/** A short talk for every later visit, picked by the rent's number. */
export const KING_PERK_SHORT: readonly (readonly StoryLine[])[] = [
  [
    { speaker: 'king', text: '이번에도 냈군.', beat: 'kingEnters' },
    { speaker: 'king', text: '상을 골라라.', beat: 'perkCards' },
  ],
  [
    { speaker: 'king', text: '흐흐… 아직 버티는가.', beat: 'kingEnters' },
    { speaker: 'king', text: '하사품이다. 하나만 가져가라.', beat: 'perkCards' },
  ],
  [
    { speaker: 'king', text: '금화 냄새가 좋군.', beat: 'kingEnters' },
    { speaker: 'king', text: '다음엔 더 비쌀 거다. 골라라.', beat: 'perkCards' },
  ],
  [
    { speaker: 'king', text: '제법이군, 대장장이.', beat: 'kingEnters' },
    { speaker: 'king', text: '오늘은 무엇이 나올지 보자.', beat: 'perkCards' },
  ],
];
