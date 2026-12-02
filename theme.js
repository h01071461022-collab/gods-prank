// ============================================================
//  테마: 색깔, 글꼴, 캐릭터 생김새
//  여기 숫자랑 색만 바꾸면 게임 전체 느낌이 바뀜
// ============================================================
window.CFG = window.CFG || {};

CFG.theme = {
  // 외곽선(잉크) 색: 캐릭터, 섬, 글자 테두리에 공통으로 쓰임
  ink: '#1b1530',

  // 강조색: 버튼 글씨, 승리 글자, "준비됨" 표시, 강한 타격 숫자
  accent: '#ffd23f',

  // 화면 글씨 기본색
  uiText: '#ffffff',

  // 글꼴 (구글 폰트 이름). 바꾸면 fontsUrl도 같이 바꿔야 함
  fontTitle: "'Black Han Sans', sans-serif",
  fontBody: "'Gowun Dodum', sans-serif",
  fontsUrl: 'https://fonts.googleapis.com/css2?family=Black+Han+Sans&family=Gowun+Dodum&display=swap',

  // 메뉴 버튼 색
  button: '#ff5a36',
  buttonAlt: '#6a3df0',

  // 플레이어 / 상대 (이름은 config/text.js)
  players: [
    { color: '#ff5a36' },   // 나
    { color: '#7a4dff' },   // 컴퓨터
  ],

  // 졸라맨 생김새 (단위: 게임 속 픽셀)
  character: {
    hip: 58,          // 땅에서 골반까지 높이
    neck: 52,         // 골반에서 목까지
    head: 71,         // 골반에서 머리 중심까지
    headR: 16.5,      // 머리 반지름
    chest: 40,        // 골반에서 무기 잡는 가슴 높이까지
    grip: 24,         // 가슴에서 손(무기 잡는 점)까지 거리
    gripGap: 13,      // 두 손 사이 간격
    upperArm: 23, foreArm: 23,
    thigh: 32, shin: 32,
    limbWidth: 9.5,   // 팔다리 색 부분 굵기
    outline: 2.75,    // 외곽선 두께 (한쪽)
    eyes: true,       // 눈 표시
    eyeR: 5, pupilR: 2.6,
    stance: [-22, 24], // 가만히 서 있을 때 두 발 위치 (앞뒤)
  },

  // 머리 위 스킬 게이지
  gauge: { width: 48, height: 5, gap: 36 },
};
