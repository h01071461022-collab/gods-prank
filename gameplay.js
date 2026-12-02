// ============================================================
//  조작감 / 물리 / 판정 / 연출 켜고 끄기
//  (속도 단위: 1/60초당 픽셀, 시간 단위: 초)
// ============================================================
window.CFG = window.CFG || {};

CFG.play = {
  roundsToWin: 3,
  mapOrder: 'random',      // 'random' 또는 'cycle'(차례대로)
  countdown: 2.1,

  // 걷기
  walkSpeed: 3.4, walkAccel: .6, airAccel: .32,

  // 점프: 위로 holdTime초 꾹 밀고 있어야 뜀. 땅에 닿았으면 공중에서도 1번
  jump: { holdTime: .25, power: 15, airPower: 13, cooldown: .3 },

  // 중력: 올라갈 때 / 위로 밀며 올라갈 때 / 내려갈 때 / 활강할 때
  gravity: { up: .5, upHolding: .36, down: .4, glide: .14, maxFall: 12, maxGlide: 4 },
  glideThreshold: .85,     // 조이스틱을 이만큼(0~1) 위로 올려야 활강

  // 무기 조종
  aim: { damping: .2, maxSpeed: .18, restAngle: 1.37 }, // restAngle: 가만히 있을 때 무기 각도(아래쪽)

  // 무기 힘으로 몸이 끌려가는 정도
  weaponPush: { bySwing: .02, byHold: .05 },

  // 데미지
  damage: { minSpeed: 7, offset: 4, scale: 1, headMult: 1.4, max: 42 },

  // 세게 맞으면 흐물흐물 (데미지가 ragdollAt 이상)
  ragdollAt: 12, ragdollTime: .45, knockLimp: .34, knockSmall: .32,

  // 패링 (무기끼리 충돌)
  parry: { kick: 1.4, minKick: .1, maxKick: .26, bodyPush: .34, noDamageTime: .18 },

  // 컴퓨터
  ai: { skillChance: .35, swing: 1.2 },

  // 다리 흐물거림 (0에 가까울수록 더 흐물)
  legMuscle: { ground: .16, air: .035 },
};

// 연출 켜고 끄기 (폰이 버벅이면 무거운 것부터 false)
CFG.effects = {
  weaponTrail: true,    // 휘두를 때 궤적
  weaponGlow: true,     // 스킬 준비되면 무기 빛남 (제일 무거움)
  ghosts: true,         // 빠를 때 잔상
  speedLines: true,     // 공중 속도선
  shadows: true,        // 발밑 그림자
  rings: true,          // 점프·착지·타격 원
  hitStreaks: true,     // 타격 섬광 줄기
  cameraPunch: true,    // 맞을 때 화면 반동
  screenShake: true,
  koFlash: true,        // K.O. 때 화면 번쩍
  damageNumbers: true,
};
