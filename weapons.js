// ============================================================
//  무기 목록
//  - type: 'blade'(칼 모양) / 'pole'(창 모양) / 'flail'(사슬 철퇴)
//  - skillType: 'dash'(돌진) / 'throw'(던지기) / 'spin'(회전)
//  새 무기를 추가하려면 아래 항목 하나를 복사해서 이름과 숫자만 바꾸면 됨
//  (라운드마다 이 목록에서 랜덤으로 뽑힘)
// ============================================================
window.CFG = window.CFG || {};

CFG.weapons = {
  sword: {
    name: '검', skill: '돌진 베기',
    type: 'blade', skillType: 'dash',
    damage: 1.0,        // 데미지 배율
    reach: 120,         // 컴퓨터가 "닿는다"고 판단하는 거리
    cooldown: 3.2,      // 스킬 충전 시간(초)
    length: 64,         // 손에서 칼끝까지
    back: 14,           // 손잡이 길이 (손 뒤로)
    thickness: 6,       // 충돌 두께
    stiffness: .05,     // 조이스틱 따라가는 힘 (클수록 빠릿함)
    hitAt: [.45, .75, 1], // 날에서 데미지가 들어가는 위치 (0=손, 1=끝)
    colors: { blade: '#e9f1f8', handle: '#5a3a2a', guard: '#f2b632' },
    dash: { speed: 19, time: .24, damageMult: 1.5 },
  },

  spear: {
    name: '창', skill: '창 던지기',
    type: 'pole', skillType: 'throw',
    damage: .9, reach: 155, cooldown: 3.6,
    length: 76, back: 42, thickness: 5, stiffness: .04,
    hitAt: [.8, 1],
    colors: { shaft: '#b7793f', head: '#e9f1f8' },
    throw: { speed: 25, damage: 22 },
  },

  flail: {
    name: '철퇴', skill: '회전 폭풍',
    type: 'flail', skillType: 'spin',
    damage: 1.1, reach: 130, cooldown: 4.2,
    chain: [13, 13, 13], chainEnd: 16,   // 사슬 마디 길이
    ballR: 11, ballMass: 2.5, spikes: 8,
    colors: { ball: '#4a4f5e', chain: '#c7ccd6' },
    spin: { radius: 62, speed: .42, time: 1.1, damageMult: 1.5 },
  },
};
