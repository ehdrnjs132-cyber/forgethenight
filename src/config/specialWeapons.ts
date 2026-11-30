// The king's cursed weapons (user 2026-11-30): a dog line and a snake line, 50 forms each, one per level
// (+0 … +49; higher levels keep the last form). The king hands one out, picked at random, at every
// odd-numbered rent payment (1st, 3rd, 5th …). They fight like a sword but sell for more.
// Art: tools/art/gen-specials.cjs → public/assets/specials/<line>_<nn>.webp

export const SPECIAL_LINES = ['dog', 'snake'] as const;
export type SpecialLine = (typeof SPECIAL_LINES)[number];

export interface SpecialForm {
  name: string;
  /** English look for the image prompt. */
  look: string;
}

export const SPECIAL_INFO: Record<SpecialLine, { name: string; theme: string; glow: number }> = {
  dog: { name: '저주받은 강아지검', theme: 'a silly but heroic weapon line themed on a cute dog (puppy faces, paws, bones, wagging tails, fluffy fur)', glow: 0xffc24a },
  snake: { name: '저주받은 뱀검', theme: 'a menacing weapon line themed on a snake (scales, fangs, cobra hoods, coils, dripping green venom)', glow: 0x5dff6a },
};

/** Sale price multiplier for a cursed weapon ("왕의 저주받은 무기는 더 비싸게 팔린다"). */
export const SPECIAL_SELL_MUL = 1.5;

/** Odd-numbered rent payments hand one out (1st, 3rd, 5th …). */
export const specialGrantDue = (rentsPaid: number) => rentsPaid % 2 === 1;

const f = (name: string, look: string): SpecialForm => ({ name, look });

export const SPECIAL_FORMS: Record<SpecialLine, readonly SpecialForm[]> = {
  dog: [
    // +0..9 humble
    f('씹던 뼈다귀', 'a chewed dog bone tied with a red ribbon used as a club'),
    f('뼈다귀 몽둥이', 'a big bone club wrapped with a red cloth grip and a little gold name tag'),
    f('멍멍 단검', 'a short dagger with a tiny puppy face on the pommel'),
    f('발바닥 단검', 'a short blade with three paw prints stamped on it'),
    f('목줄 채찍검', 'a short sword whose grip is a red leash with a dangling bell'),
    f('강아지 머리검', 'a plain sword with a smiling puppy head as the pommel and a bone crossguard'),
    f('꼬리 흔드는 검', 'a sword whose blade curves like a wagging tail, with motion lines'),
    f('테니스공 검', 'a sword with a green tennis ball stuck on the tip'),
    f('개껌 장검', 'a longsword with a twisted chew-stick blade'),
    f('멍뭉이 롱소드', 'a sturdy longsword with floppy ear shaped guards and a paw pommel'),
    // +10..19 heroic
    f('리트리버 대검', 'a golden-retriever greatsword, fluffy golden fur along the blade edge'),
    f('시바 이빨검', 'a curved blade shaped like a shiba fang, orange and cream colours'),
    f('비글 사냥검', 'a hunting sword with a beagle head guard and a brown-white blade'),
    f('웰시코기 단단검', 'a short wide blade with stubby corgi legs as the guard'),
    f('푸들 레이피어', 'an elegant rapier with a curly poodle-fur hand guard and a pink bow'),
    f('허스키 서리검', 'a frosty blade with husky blue eyes on the guard and snow fur'),
    f('불독 철퇴검', 'a thick heavy blade with a grumpy bulldog face on the guard and spiked collar'),
    f('닥스훈트 장창검', 'an extremely long thin blade shaped like a dachshund body'),
    f('달마시안 점박이검', 'a white blade with black dalmatian spots and a red collar guard'),
    f('충견의 기사검', 'a knight sword with a loyal dog crest shield guard and gold trim'),
    // +20..29 legendary
    f('늑대개 갑옷검', 'a large armored blade with a howling wolf-dog head guard and spiked collar'),
    f('케르베로스 송곳니', 'a big blade with three dog heads on the guard, flames in their mouths'),
    f('천둥 짖음검', 'a giant blade crackling with lightning shaped like a bark sound wave'),
    f('황금 개목걸이검', 'a huge sword wrapped in a giant gold studded collar, gems on every stud'),
    f('공 던지기 대검', 'a giant blade surrounded by orbiting tennis balls leaving trails'),
    f('뼈다귀 왕의 검', 'a huge regal sword made of polished giant bones with a crown pommel'),
    f('멍멍 용사검', 'a heroic winged dog-knight greatsword with a flowing red cape tied to the grip'),
    f('달빛 늑대검', 'a silver moon greatsword with a howling wolf silhouette and moonlight glow'),
    f('개썰매 질주검', 'a huge icy blade with a team of tiny sled dogs running along its edge'),
    f('충성의 성검', 'a radiant holy greatsword with a dog head emblem, golden light rays'),
    // +30..39 mythic
    f('천상의 코기검', 'an absurdly big divine blade with a corgi with angel wings sitting on the guard'),
    f('은하 시바검', 'a colossal sword with a galaxy blade and a glowing shiba head guard'),
    f('뼈다귀 성운검', 'a giant cosmic bone sword with nebula clouds and tiny bones orbiting'),
    f('천 마리의 꼬리검', 'a colossal blade made of a thousand wagging golden tails'),
    f('짖음의 신검', 'a mythic blade releasing giant rainbow bark shockwaves'),
    f('케르베로스 왕검', 'a colossal three-headed hellhound greatsword wreathed in blue fire'),
    f('황금 리트리버 신검', 'a huge glowing golden-fur blade with a halo and feathered wings'),
    f('펜리르의 아가리', 'an enormous blade shaped like the gaping jaws of a giant mythic wolf, chains broken'),
    f('발바닥 태양검', 'a gigantic blade with a giant glowing paw-print sun on the guard'),
    f('멍신의 대검', 'a gigantic divine greatsword with a dog-god statue guard and choir of light'),
    // +40..49 ultimate
    f('초월 멍멍검', 'an absurdly gigantic transcendent dog sword, rainbow fur blade, multiple halos'),
    f('우주견의 성검', 'a world-sized cosmic sword with a space-helmet dog guard and planets orbiting'),
    f('무한 꼬리검', 'an infinite spiral of wagging tails forming a gigantic glowing blade'),
    f('개들의 왕관검', 'a colossal sword topped by a giant jewelled crown with dog ears, gold everywhere'),
    f('천계 시바 신검', 'a heavenly shiba-god greatsword with six wings, sun disc and clouds'),
    f('별빛 뼈다귀 신검', 'a starlight bone sword the size of a tower, constellation paw prints'),
    f('견신 강림검', 'a gigantic sword with a giant smiling dog god face rising from it, radiant'),
    f('차원 짖음검', 'a reality-bending blade cracking space with a colossal bark, purple rifts'),
    f('궁극 멍멍 초진화검', 'the ultimate super-evolved divine dog sword, overwhelmingly huge, golden fur galaxy blade, winged halo shiba guard, bones and paws orbiting like planets'),
    f('궁극의 초 궁극 멍신검', 'the most absurdly ultimate dog-god sword beyond all limits, an entire universe of golden fur and stars, dozens of halos, infinite wings, a cosmic shiba head with a crown, overwhelming light'),
  ],
  snake: [
    // +0..9 humble
    f('뱀 모양 막대기', 'a twisted wooden stick shaped like a small snake with leaves'),
    f('독사 송곳', 'a short spike shaped like a single snake fang'),
    f('비늘 단검', 'a short dagger with a green scale-patterned blade'),
    f('꼬리 채찍검', 'a short sword whose grip ends in a coiled snake tail'),
    f('뱀눈 단검', 'a dagger with a glowing yellow snake eye in the guard'),
    f('독니 단검', 'a curved dagger with a snake head guard and two fangs'),
    f('허물 장검', 'a sword wrapped in a pale shed snakeskin'),
    f('구불구불 검', 'a wavy blade that slithers like a snake'),
    f('녹색 독검', 'a sword dripping small drops of green venom'),
    f('코브라 장검', 'a longsword with a cobra hood shaped crossguard'),
    // +10..19 heroic
    f('맹독 크리스', 'a wavy kris blade with emerald scales and dripping venom'),
    f('방울뱀 대검', 'a greatsword whose pommel is a rattlesnake rattle'),
    f('비단뱀 조임검', 'a broad blade with a python coiled tightly around it'),
    f('살모사 사냥검', 'a sleek hunting blade with a viper head guard and zigzag pattern'),
    f('바다뱀 물결검', 'a blue-green wavy sea-serpent blade with fins'),
    f('사막 독사검', 'a sand-coloured curved scimitar with a horned desert viper guard'),
    f('쌍독니 대검', 'a large blade forked at the tip like two fangs'),
    f('메두사의 시선검', 'a blade with a medusa face guard and snake hair'),
    f('독무 장검', 'a longsword trailing a cloud of green poison mist'),
    f('뱀 기사의 검', 'a knight sword with a coiled serpent crest and gold trim'),
    // +20..29 legendary
    f('쌍두사 대검', 'a huge greatsword with two serpent heads coiling around the blade'),
    f('바실리스크 송곳니', 'a big blade shaped like a basilisk fang with a stone-grey crown guard'),
    f('나가의 왕검', 'a regal naga sword with a cobra hood of gold and gems'),
    f('독룡 비늘검', 'a giant blade covered in dragon-snake scales with poison glow'),
    f('뱀 허물 갑주검', 'a huge armored blade layered with shed scales like plate armor'),
    f('케찰코아틀 깃털검', 'a feathered serpent greatsword with rainbow plumes'),
    f('저주의 뱀왕검', 'a dark cursed sword with a crowned snake skull guard and purple venom'),
    f('천 개의 비늘검', 'a huge blade made of a thousand overlapping emerald scales'),
    f('맹독 폭풍검', 'a giant blade spinning a tornado of green venom'),
    f('사신 코브라검', 'a menacing giant cobra blade with a skull pattern hood'),
    // +30..39 mythic
    f('히드라 대검', 'an absurdly big blade with five hydra heads rising from the guard'),
    f('요르문간드 조각', 'a colossal blade made from a piece of the world serpent, ocean waves'),
    f('독의 성운검', 'a cosmic poison sword with green nebula and serpent constellations'),
    f('비늘 태풍검', 'a gigantic spiralling blade made of whirling serpent coils'),
    f('뱀신의 송곳니', 'an enormous divine fang sword glowing with ancient runes'),
    f('아포피스의 그림자', 'a colossal shadow-serpent blade swallowing light, dark purple aura'),
    f('황금 코브라 신검', 'a huge golden cobra-god greatsword with a sun disc behind the hood'),
    f('독룡왕의 검', 'a gigantic poison-dragon king sword with horns and wings of scales'),
    f('영원의 우로보로스', 'a giant ring-shaped blade of a snake eating its own tail, infinite glow'),
    f('뱀신의 대검', 'a gigantic divine serpent-god greatsword with a temple-carved guard'),
    // +40..49 ultimate
    f('초월 독사검', 'an absurdly gigantic transcendent viper sword, aurora venom, multiple crowns'),
    f('세계뱀의 검', 'a world-sized sword formed by the world serpent coiling around a planet'),
    f('만두사 신검', 'a colossal sword with ten thousand tiny serpent heads forming the blade'),
    f('독의 왕관검', 'a colossal sword topped by a giant crown of cobra hoods and emeralds'),
    f('천계 나가 신검', 'a heavenly naga-god greatsword with six arms of serpents and halos'),
    f('별을 삼킨 뱀검', 'a serpent blade the size of a tower swallowing a star, galaxy scales'),
    f('뱀신 강림검', 'a gigantic sword with a giant crowned serpent god face rising from it'),
    f('차원 독니검', 'a reality-bending fang sword tearing space with green rifts'),
    f('궁극 독사 초진화검', 'the ultimate super-evolved world-serpent sword, overwhelmingly huge, many-headed crowned dragon-snake coiling the galaxy blade, venom aurora'),
    f('궁극의 초 궁극 뱀신검', 'the most absurdly ultimate serpent-god sword beyond all limits, an entire universe of emerald coils and stars, infinite heads, a cosmic crowned cobra, overwhelming green light'),
  ],
};

export function specialForm(line: SpecialLine, level: number): SpecialForm {
  const forms = SPECIAL_FORMS[line];
  return forms[Math.max(0, Math.min(forms.length - 1, Math.floor(level)))];
}

export const specialTexture = (line: SpecialLine, i: number) => `special-${line}-${String(i).padStart(2, '0')}`;
