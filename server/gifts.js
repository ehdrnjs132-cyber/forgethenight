// Gifts for particular players (user 2026-12-02: compensation after the gambler-loan bug). Each gift goes
// into the player's current run the next time their game is open and signed in, once: the game keeps the
// ids it has taken (records.gifts) and the server marks them claimed (u.giftsClaimed).
//
//   id        unique, never reused
//   uid       the player's account id (ranking / profile)
//   godHammer 신의 망치 charges added to the current run
//   gold      gold added to the current run (2026-12-03)
//   note      the line shown with the gift (Korean; the game translates it in English mode)
export const GIFTS = [
  {
    id: 'rachel-loan-bug-2026-12-02',
    uid: '5af16b482a59f273',
    godHammer: 3,
    note: '도박꾼 대출 오류로 억울하게 처형된 일에 대한 보상입니다.',
  },
  // 2026-12-03 (user: "철정에게 300억 주고 헹구르르미에게 30만 원 줘")
  { id: 'chuljeong-gold-2026-12-03', uid: '06f1cc443e8c4d8e', gold: 30_000_000_000, note: '운영자가 보낸 선물입니다.' },
  { id: 'hengurrrumi-gold-2026-12-03', uid: '8f9a96b5c7441982', gold: 300_000, note: '운영자가 보낸 선물입니다.' },
  // the first one was claimed by a game from before gold gifts and the gold was lost: sent again
  { id: 'hengurrrumi-gold-2026-12-03-b', uid: '8f9a96b5c7441982', gold: 300_000, note: '운영자가 보낸 선물입니다.' },
];
