// ============================================================
//  음악 / 소리
//  - 음악 파일을 바꾸려면 audio 폴더에 mp3를 넣고 경로만 바꾸면 됨
//  - loop 값: 반복할 길이(초). 파일 전체를 반복하려면 0
//  - 지금 들어있는 곡은 tools/make_music.py 로 직접 작곡·합성한 오리지널
// ============================================================
window.CFG = window.CFG || {};

CFG.audio = {
  opening: { file: 'opening.mp3' },
  menu:    { file: 'menu.mp3',   loop: 19.2 },
  battle:  { file: 'battle.mp3', loop: 25.6 },
  musicVolume: .55,
  sfxVolume: 1,
  pauseDuck: .3,          // 일시정지 중 음악 크기 비율
};

// 오프닝 연출 (시간 단위: 초, 오프닝 음악 박자에 맞춰져 있음)
CFG.intro = {
  enabled: true,
  skippable: true,        // 터치하면 건너뛰기
  weapons: ['sword', 'sword'],
  eyes: [.4, .7, 1.0],    // 신들이 눈 뜨는 순간 (왼쪽, 가운데, 오른쪽)
  drop: 1.4,              // 태양신이 졸라맨을 떨어뜨림
  land1: 2.6,             // 첫째 착지
  land2: 2.9,             // 둘째 착지
  clash: 4.6,             // 칼 부딪힘 + 번개
  title: 5.4,             // 제목 쾅 + 신들 웃음
  end: 9.5,
  heaven: ['#1a0f3d', '#4b2a7a'],   // 오프닝 하늘 위쪽 색
};

// 위에서 내려다보는 신들 (오프닝에 등장)
CFG.gods = [
  { name: '폭풍의 신', type: 'storm', x: -560, y: -230, size: 1,
    skin: ['#8aa6c8', '#4d6688'], eye: '#8ff7ff', hair: '#eef4ff' },
  { name: '태양신', type: 'sun', x: 0, y: -300, size: 1.25,
    skin: ['#ffd76a', '#e39a2d'], eye: '#fffbe0', hair: '#ffb93b' },
  { name: '장난의 신', type: 'trick', x: 560, y: -230, size: 1,
    skin: ['#b58af0', '#6b3fae'], eye: '#ff9be3', hair: '#3a1f63' },
];
