// =====================================================================
//  웹앱 전시관 설정 (이 파일 하나만 고치면 돼요)
//  Firebase 값이 비어 있거나 YOUR_로 시작하면 "데모 모드"로 실행돼요.
//  데모 모드는 예시 데이터를 이 기기(localStorage)에만 저장해요.
// =====================================================================

// 1) Firebase 콘솔 > 프로젝트 설정 > 내 앱(웹)에서 복사한 값
export const firebaseConfig = {
  apiKey: "AIzaSyBaeGkhiv1wmEfjqPsvUx_CtGWi78cGF0U",
  authDomain: "yurak-webapp-gallery.firebaseapp.com",
  databaseURL: "https://yurak-webapp-gallery-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "yurak-webapp-gallery",
  appId: "1:175264405658:web:eb9e0e9cab7099a47de723",
};

// 2) 학생 입장 방식: 구글 로그인 없이, 선생님이 정한 '입장 코드'와 반·번호·이름을 넣고 들어와요.
//    한 번 들어오면 그 기기가 곧 그 학생의 계정이 돼요(Firebase 익명 로그인).
//    Firebase 콘솔 > Authentication > 로그인 방법에서 '익명'을 켜 두어야 해요.
//    입장 코드는 반마다 하나씩, 관리 화면 > 운영 설정에서 정해요. 코드가 곧 반을 정해요.
//    선생님(관리 화면, TV 화면)은 지금처럼 구글 계정으로 로그인해요.
export const SCHOOL_DOMAIN = "yurak.ms.kr"; // 예시 모드의 가짜 선생님 이메일에만 써요
// 관리 화면 '형식대로 채우기' 버튼이 쓰는 앞부분: 학교(YURAK) + 연도(26) + 학년(2), 뒤에 반 두 자리
//  → 1반 YURAK26201, 2반 YURAK26202, … 10반 YURAK26210 (예시 모드도 이 코드를 써요)
export const ENTRY_CODE_PREFIX = "YURAK262";

// 3) 관리자(선생님)는 database.rules.json 맨 위 줄에 적은 이메일로 정해져요.
//    이 파일은 공개 사이트에 그대로 올라가니 여기에는 이메일을 적지 않아도 돼요(비워 두기).
export const adminEmails = [];

// 4) 전시관 기본값
export const SCHOOL_NAME = "유락여자중학교";
export const GALLERY_TITLE = "유락여중 웹앱 전시관";
export const CLASS_COUNT = 10;
export const COMMENT_MAX = 50;
export const COMMENT_COOLDOWN_SEC = 10;
export const TITLE_MAX = 30;
export const DESC_MAX = 150;
export const NAME_MAX = 10;
export const NUM_MAX = 40;
// 1명당 올릴 수 있는 작품 수. 바꾸면 database.rules.json 의 works·thumbs·votes 규칙도 같은 수로 고쳐야 해요
export const WORKS_PER_STUDENT = 3;

// 반응 스티커 5종 (키는 데이터베이스 규칙과 같아야 해요)
export const REACTIONS = [
  { key: "like", label: "좋아요" },
  { key: "fire", label: "대박" },
  { key: "idea", label: "아이디어" },
  { key: "fun", label: "재밌어요" },
  { key: "pretty", label: "예뻐요" },
];

// 기본 금지어 (관리 페이지에서 고칠 수 있어요)
// 비교할 때 소문자로 바꾸고 한글, 영문 말고는 모두 지운 뒤 찾아요. "시1발", "시 발"도 걸러져요.
export const DEFAULT_BANNED_WORDS = [
  "시발", "씨발", "씨바", "씨빨", "씌발", "쓰발", "ㅅㅂ", "ㅆㅂ", "슈발",
  "병신", "븅신", "빙신", "ㅂㅅ", "ㅄ",
  "개새끼", "개새기", "개색기", "개색히", "개세끼", "새끼", "ㅅㄲ",
  "좆", "존나", "졸라", "존내", "ㅈㄴ",
  "지랄", "ㅈㄹ", "염병", "엠창", "느금", "니애미", "니미", "애미", "애비",
  "미친놈", "미친년", "미친새", "또라이", "돌아이", "등신", "찐따", "애자",
  "꺼져", "ㄲㅈ", "닥쳐", "ㄷㅊ", "썅", "쌍년", "개년", "빡대가리",
  "섹스", "야동", "자살해",
  "fuck", "fxck", "shit", "bitch", "sex", "porn",
];

export const DEFAULT_SETTINGS = {
  submitOpen: true,
  commentsOpen: true,
  votingOpen: true,
  reportHideCount: 3,
  bannedWords: DEFAULT_BANNED_WORDS.join(", "),
};

// Firebase SDK 버전 (gstatic CDN)
export const FIREBASE_VERSION = "12.12.0";

export const isDemo = Object.values(firebaseConfig).some(
  (v) => !v || String(v).includes("YOUR_")
);
