// Gifts for particular players (user 2026-12-02: compensation after the gambler-loan bug). Each gift goes
// into the player's current run the next time their game is open and signed in, once: the game keeps the
// ids it has taken (records.gifts) and the server marks them claimed (u.giftsClaimed).
//
//   id        unique, never reused
//   uid       the player's account id (ranking / profile)
//   godHammer 신의 망치 charges added to the current run
//   note      the line shown with the gift (Korean; the game translates it in English mode)
export const GIFTS = [
  {
    id: 'rachel-loan-bug-2026-12-02',
    uid: '5af16b482a59f273',
    godHammer: 3,
    note: '도박꾼 대출 오류로 억울하게 처형된 일에 대한 보상입니다.',
  },
];
