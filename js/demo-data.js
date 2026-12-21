// 데모 모드 예시 데이터: 과학 주제 웹앱 13점, SVG 썸네일, 가짜 반응, 투표, 댓글
import { DEFAULT_SETTINGS, CLASS_COUNT } from "./config.js";
import { classCode } from "./common.js";

const svgUrl = (svg) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);

// 앱 화면처럼 보이는 썸네일 틀
function appShot({ bg, bar, ink, title, art, btn = "#ffffff", btnInk = ink }) {
  return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 300" width="480" height="300">
  <rect width="480" height="300" fill="${bg}"/>
  <rect width="480" height="44" fill="${bar}"/>
  <circle cx="22" cy="22" r="5" fill="${ink}" opacity=".35"/><circle cx="38" cy="22" r="5" fill="${ink}" opacity=".35"/>
  <text x="240" y="28" text-anchor="middle" font-family="Apple SD Gothic Neo, Malgun Gothic, sans-serif" font-size="16" font-weight="700" fill="${ink}">${title}</text>
  ${art}
  <rect x="164" y="248" width="152" height="34" rx="17" fill="${btn}"/>
  <text x="240" y="270" text-anchor="middle" font-family="Apple SD Gothic Neo, Malgun Gothic, sans-serif" font-size="14" font-weight="700" fill="${btnInk}">시작하기</text>
</svg>`);
}

const ART = {
  solar: `<circle cx="96" cy="146" r="46" fill="#ffc857"/><circle cx="96" cy="146" r="60" fill="#ffc857" opacity=".18"/>
    <g fill="none" stroke="#ffffff" stroke-opacity=".25"><ellipse cx="96" cy="146" rx="120" ry="44"/><ellipse cx="96" cy="146" rx="200" ry="74"/><ellipse cx="96" cy="146" rx="290" ry="100"/></g>
    <circle cx="214" cy="150" r="9" fill="#7fd1ff"/><circle cx="292" cy="118" r="14" fill="#ff9e7a"/><circle cx="380" cy="178" r="20" fill="#e6c79c"/><circle cx="380" cy="178" r="30" fill="none" stroke="#e6c79c" stroke-width="3" opacity=".7"/>`,
  volcano: `<path d="M80 236 L210 96 L270 96 L400 236 Z" fill="#8c5a4a"/><path d="M210 96 L270 96 L282 122 L258 112 L240 132 L222 110 L198 122 Z" fill="#ff6b4a"/>
    <circle cx="232" cy="74" r="18" fill="#ffffff" opacity=".8"/><circle cx="256" cy="62" r="14" fill="#ffffff" opacity=".65"/><circle cx="214" cy="60" r="11" fill="#ffffff" opacity=".55"/>
    <rect x="0" y="236" width="480" height="64" fill="#c9e7b8"/>`,
  periodic: (() => {
    const cols = ["#ffb4c6", "#ffd59e", "#b8e0ff", "#c8f0c4", "#e2d1ff"];
    let s = "";
    for (let r = 0; r < 4; r++) for (let c = 0; c < 9; c++) {
      if (r === 0 && c > 0 && c < 8) continue;
      s += `<rect x="${60 + c * 41}" y="${64 + r * 42}" width="36" height="36" rx="6" fill="${cols[(r + c) % 5]}"/>`;
    }
    return s + `<rect x="265" y="106" width="36" height="36" rx="6" fill="#6847d6"/><text x="283" y="130" text-anchor="middle" font-family="sans-serif" font-size="16" font-weight="700" fill="#fff">O</text>`;
  })(),
  leaf: `<circle cx="390" cy="86" r="26" fill="#ffd166"/><g stroke="#ffd166" stroke-width="4" stroke-linecap="round"><path d="M390 46v-8M352 86h-10M362 58l-7-7M418 58l7-7"/></g>
    <path d="M120 220 C120 120 220 80 300 96 C300 190 220 230 120 220 Z" fill="#5bbf7a"/><path d="M128 214 C180 170 230 140 290 104" stroke="#2f8f52" stroke-width="4" fill="none"/>
    <g font-family="sans-serif" font-size="15" font-weight="700"><text x="56" y="110" fill="#2f6f8f">CO₂</text><text x="330" y="200" fill="#2f8f52">O₂</text></g>`,
  water: `<path d="M110 92 a30 30 0 0 1 56 -10 a26 26 0 0 1 48 14 a22 22 0 0 1 -6 44 h-92 a24 24 0 0 1 -6 -48z" fill="#ffffff"/>
    <g stroke="#4a90d9" stroke-width="4" stroke-linecap="round"><path d="M130 160 l-6 18M160 160 l-6 18M190 160 l-6 18"/></g>
    <path d="M0 212 C80 196 160 228 240 212 S400 196 480 212 V300 H0 Z" fill="#4a90d9"/>
    <path d="M330 196 C360 140 380 110 400 96" stroke="#ffffff" stroke-width="3" stroke-dasharray="6 7" fill="none"/><path d="M392 92 l12 2 -4 11" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/>`,
  circuit: `<rect x="90" y="140" width="70" height="40" rx="6" fill="#3c3c58"/><rect x="160" y="152" width="8" height="16" fill="#3c3c58"/>
    <text x="125" y="166" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="700" fill="#ffd166">+ −</text>
    <path d="M125 140 V86 H340 V140 M125 180 V226 H340 V196" stroke="#ff8f6b" stroke-width="5" fill="none" stroke-linejoin="round"/>
    <circle cx="340" cy="164" r="34" fill="#fff3b0"/><circle cx="340" cy="164" r="52" fill="#fff3b0" opacity=".35"/><path d="M328 176 q12 -26 24 0" stroke="#d49b00" stroke-width="3" fill="none"/>`,
  stars: (() => {
    let s = "";
    const pts = [[90, 120], [150, 104], [206, 122], [254, 150], [320, 146], [350, 200], [282, 214]];
    s += `<polyline points="${pts.map((p) => p.join(",")).join(" ")} 254,150" fill="none" stroke="#c9b8ff" stroke-width="2" opacity=".8"/>`;
    for (const [x, y] of pts) s += `<circle cx="${x}" cy="${y}" r="5" fill="#ffffff"/>`;
    for (let i = 0; i < 40; i++) s += `<circle cx="${(i * 97) % 470 + 5}" cy="${(i * 53) % 180 + 56}" r="1.5" fill="#ffffff" opacity=".6"/>`;
    return s;
  })(),
  weather: ["맑음 12°", "구름 9°", "비 7°"].map((t, i) => `<rect x="${52 + i * 130}" y="74" width="116" height="150" rx="16" fill="#ffffff"/>
    ${i === 0 ? `<circle cx="${110}" cy="128" r="24" fill="#ffc857"/>` : ""}
    ${i === 1 ? `<path d="M212 140 a20 20 0 0 1 36 -10 a16 16 0 0 1 28 12 a14 14 0 0 1 -4 26 h-56 a14 14 0 0 1 -4 -28z" fill="#b9c6d8"/>` : ""}
    ${i === 2 ? `<path d="M342 128 a20 20 0 0 1 36 -10 a16 16 0 0 1 28 12 a14 14 0 0 1 -4 26 h-56 a14 14 0 0 1 -4 -28z" fill="#8aa3c4"/><g stroke="#4a90d9" stroke-width="3" stroke-linecap="round"><path d="M356 168l-4 10M372 168l-4 10M388 168l-4 10"/></g>` : ""}
    <text x="${110 + i * 130}" y="206" text-anchor="middle" font-family="Apple SD Gothic Neo, Malgun Gothic, sans-serif" font-size="16" font-weight="700" fill="#33415c">${t}</text>`).join(""),
  digest: `<ellipse cx="240" cy="150" rx="120" ry="96" fill="#ffe1e8"/>
    <path d="M200 70 C200 100 196 104 220 116 C270 140 290 150 262 172 C236 192 196 176 186 200 C176 222 230 226 270 212 C300 202 316 220 296 236" stroke="#ff7f9f" stroke-width="12" fill="none" stroke-linecap="round"/>
    <circle cx="236" cy="134" r="5" fill="#fff"/><circle cx="280" cy="190" r="4" fill="#fff"/>`,
  quake: (() => {
    let d = "M40 160";
    for (let x = 40; x <= 440; x += 8) {
      const a = x > 170 && x < 300 ? 70 * Math.sin((x - 170) / 130 * Math.PI) : 8;
      d += ` L${x} ${160 + (((x / 8) % 2) ? -a : a)}`;
    }
    let grid = "";
    for (let y = 70; y <= 230; y += 32) grid += `<path d="M40 ${y} H440" stroke="#d6dbe6"/>`;
    return grid + `<path d="${d}" stroke="#e85d75" stroke-width="3" fill="none" stroke-linejoin="round"/>`;
  })(),
  magnet: `<path d="M170 80 V160 a70 70 0 0 0 140 0 V80 h-44 V160 a26 26 0 0 1 -52 0 V80 Z" fill="#ff6b6b"/>
    <rect x="170" y="80" width="44" height="34" fill="#e9edf5"/><rect x="266" y="80" width="44" height="34" fill="#5b8def"/>
    <g fill="none" stroke="#9aa6bd" stroke-width="2" stroke-dasharray="5 6"><path d="M192 76 C192 30 288 30 288 76"/><path d="M192 76 C180 0 300 0 288 76"/></g>
    <g fill="#6b7280"><circle cx="110" cy="170" r="4"/><circle cx="96" cy="196" r="4"/><circle cx="384" cy="176" r="4"/><circle cx="370" cy="204" r="4"/></g>`,
  light: `<rect x="40" y="160" width="400" height="80" fill="#9fd3ff" opacity=".7"/>
    <path d="M110 70 L240 160" stroke="#ff4d6d" stroke-width="5"/><path d="M240 160 L300 236" stroke="#ff4d6d" stroke-width="5"/>
    <path d="M240 60 V250" stroke="#33415c" stroke-dasharray="6 6" stroke-width="2" opacity=".5"/>
    <rect x="86" y="58" width="34" height="20" rx="4" fill="#33415c" transform="rotate(34 103 68)"/>`,
  dna: (() => {
    let a = "M60 150", b = "M60 150", rungs = "";
    for (let x = 60; x <= 420; x += 6) {
      const y1 = 150 + 56 * Math.sin((x - 60) / 58), y2 = 150 - 56 * Math.sin((x - 60) / 58);
      a += ` L${x} ${y1.toFixed(1)}`; b += ` L${x} ${y2.toFixed(1)}`;
      if ((x - 60) % 24 === 0) rungs += `<path d="M${x} ${y1.toFixed(1)} V${y2.toFixed(1)}" stroke="${["#ff8fab", "#7cc6fe", "#ffd166", "#95d5b2"][((x - 60) / 24) % 4]}" stroke-width="4"/>`;
    }
    return rungs + `<path d="${a}" stroke="#6847d6" stroke-width="5" fill="none"/><path d="${b}" stroke="#b8467a" stroke-width="5" fill="none"/>`;
  })(),
};

const WORKS = [
  ["s01", 1, 3, "김서연", "태양계 행성 여행", "행성을 누르면 크기, 온도, 하루 길이를 알려 줘요. 지구에서 출발해서 해왕성까지 여행해 보세요.", "solar", { bg: "#1d1b3a", bar: "#2a2752", ink: "#ffffff", btn: "#ffc857", btnInk: "#1d1b3a" }],
  ["s02", 1, 12, "이지우", "화산 폭발 시뮬레이터", "마그마의 끈적임과 가스 양을 바꾸면 화산이 어떻게 터지는지 볼 수 있어요.", "volcano", { bg: "#ffe3d8", bar: "#ffcdb8", ink: "#5a2b1f", btn: "#ff6b4a", btnInk: "#ffffff" }],
  ["s03", 2, 5, "박하은", "주기율표 원소 퀴즈", "원소 기호를 보고 이름을 맞혀요. 틀린 문제는 다시 풀 수 있게 모아 둬요.", "periodic", { bg: "#f6f3ff", bar: "#e9e2ff", ink: "#3b2a7a", btn: "#6847d6", btnInk: "#ffffff" }],
  ["s04", 3, 8, "최민서", "광합성 실험실", "빛의 세기와 이산화탄소 양을 조절하면서 산소가 얼마나 생기는지 실험해요.", "leaf", { bg: "#eaf7e6", bar: "#d4efcd", ink: "#245c36" }],
  ["s05", 3, 21, "정윤아", "물의 순환 여행", "물방울 친구를 따라 증발, 응결, 강수 과정을 차례로 지나가요.", "water", { bg: "#dff1ff", bar: "#c8e6ff", ink: "#1d4f80" }],
  ["s06", 4, 2, "강수아", "전기 회로 만들기", "전지와 전구, 스위치를 끌어다 놓고 직렬과 병렬 회로를 비교해요.", "circuit", { bg: "#fff8e6", bar: "#ffefc2", ink: "#5b4300", btn: "#3c3c58", btnInk: "#ffffff" }],
  ["s07", 5, 17, "조예린", "오늘 밤 별자리 찾기", "날짜와 시간을 고르면 그 시각 부산 하늘에 보이는 별자리를 보여 줘요.", "stars", { bg: "#14163a", bar: "#1f2250", ink: "#ffffff", btn: "#c9b8ff", btnInk: "#14163a" }],
  ["s08", 6, 9, "윤지민", "날씨 일기 예보관", "기압과 습도 그림을 보고 내일 날씨를 예보해요. 맞히면 예보관 등급이 올라가요.", "weather", { bg: "#eef3fb", bar: "#dbe5f5", ink: "#33415c" }],
  ["s09", 7, 14, "장하린", "소화 기관 탐험", "음식이 입에서 큰창자까지 가는 길을 따라가며 소화 효소를 모아요.", "digest", { bg: "#fff3f6", bar: "#ffe1e8", ink: "#7a2840", btn: "#ff7f9f", btnInk: "#ffffff" }],
  ["s10", 8, 6, "임채원", "지진파 관측소", "P파와 S파가 도착한 시간 차이로 진원까지 거리를 계산해 봐요.", "quake", { bg: "#f7f8fb", bar: "#e8ebf2", ink: "#33415c" }],
  ["s11", 9, 11, "한소율", "자석의 힘 놀이터", "자석 두 개를 움직이며 끌어당기는 힘과 밀어내는 힘을 눈으로 확인해요.", "magnet", { bg: "#f4f6fb", bar: "#e3e8f3", ink: "#2b3550" }],
  ["s12", 10, 4, "오다인", "빛의 굴절 실험", "레이저 각도를 바꾸면 물속에서 빛이 얼마나 꺾이는지 보여 줘요.", "light", { bg: "#f2f8ff", bar: "#dcecff", ink: "#1d3a5c" }],
  ["s13", 10, 19, "서유나", "DNA 이중 나선 만들기", "염기를 짝지어 나선을 완성해요. A는 T와, G는 C와 짝이에요.", "dna", { bg: "#fbf7ff", bar: "#efe6ff", ink: "#3b2a7a" }],
];

const VOTER_NAMES = ["문가은", "배수빈", "신하윤", "권나연", "황보미", "안채은", "송지아", "류다현", "전서아", "홍예나", "고은채", "남윤서", "노하람", "도연우", "명소희", "백시은", "석지유", "엄태희", "유가윤", "진세아"];

const COMMENTS = [
  "와 진짜 잘 만들었다", "설명이 친절해서 이해가 잘 돼요", "색감이 너무 예뻐요", "버튼 누르는 게 재밌어요",
  "과학 시간에 쓰고 싶어요", "아이디어 최고예요", "그림이 귀여워요", "다음 단계도 만들어 주세요",
  "퀴즈 다 맞혔어요", "이거 보고 처음 알았어요", "움직이는 게 신기해요", "디자인 깔끔하다",
];

function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 우리반만 보이게 한 예시 작품 (3반 최민서, 7반 장하린)
const CLASS_ONLY = ["s04", "s09"];

export function buildDemoData() {
  const r = rng(20261203);
  const now = Date.now();
  const H = 3600 * 1000;
  const d = {
    settings: { ...DEFAULT_SETTINGS },
    secret: { codes: Object.fromEntries(Array.from({ length: CLASS_COUNT }, (_, i) => [classCode(i + 1), i + 1])) },
    members: {}, works: {}, thumbs: {}, reactions: {}, votes: {}, comments: {}, reports: {}, hidden: {},
  };

  WORKS.forEach(([uid, cls, num, name, title, desc, art, pal], i) => {
    d.members[uid] = { code: classCode(cls), cls, num, name, joinedAt: now - (i * 5 + 3) * H };
    d.works[uid] = {
      title, desc, name, cls, num,
      url: `https://gemini.google.com/share/demo${uid}${i}a7`,
      scope: CLASS_ONLY.includes(uid) ? "class" : "all",
      updatedAt: now - (i * 5 + 1) * H,
    };
    d.thumbs[uid] = appShot({ ...pal, title, art: ART[art] });
  });
  VOTER_NAMES.forEach((name, i) => {
    const uid = "v" + String(i + 1).padStart(2, "0");
    const cls = (i % 10) + 1, num = 20 + i;
    d.members[uid] = { code: classCode(cls), cls, num, name, joinedAt: now - i * H };
  });

  const everyone = [...WORKS.map((w) => w[0]), ...VOTER_NAMES.map((_, i) => "v" + String(i + 1).padStart(2, "0"))];
  const clsOf = Object.fromEntries([...WORKS.map((w) => [w[0], w[1]]), ...VOTER_NAMES.map((_, i) => ["v" + String(i + 1).padStart(2, "0"), (i % 10) + 1])]);
  // 우리반만 작품은 같은 반 학생만 보고 반응한다
  const sees = (u, w) => !CLASS_ONLY.includes(w) || clsOf[u] === clsOf[w];
  const workIds = WORKS.map((w) => w[0]);
  const keys = ["like", "fire", "idea", "fun", "pretty"];
  // 인기에 차이가 나도록 작품마다 가중치를 준다
  const weight = Object.fromEntries(workIds.map((w, i) => [w, [0.55, 0.3, 0.45, 0.2, 0.35, 0.25, 0.5, 0.15, 0.3, 0.2, 0.25, 0.4, 0.35][i]]));

  for (const w of workIds) {
    for (const k of keys) {
      for (const u of everyone) {
        if (u === w || !sees(u, w)) continue;
        if (r() < weight[w] * (k === "like" ? 0.9 : 0.4)) {
          (d.reactions[w] ??= {})[k] ??= {};
          d.reactions[w][k][u] = true;
        }
      }
    }
  }
  for (const u of everyone) {
    if (r() < 0.25) continue; // 아직 투표 안 한 사람
    const picks = workIds.filter((w) => w !== u && sees(u, w)).sort((a, b) => r() * weight[b] - r() * weight[a]).slice(0, 1 + Math.floor(r() * 8));
    d.votes[u] = Object.fromEntries(picks.map((w) => [w, true]));
  }
  let c = 0;
  for (const w of workIds) {
    const n = Math.floor(weight[w] * 8 * r()) + 1;
    for (let j = 0; j < n; j++) {
      const author = everyone[Math.floor(r() * everyone.length)];
      if (author === w || !sees(author, w)) continue;
      const id = "c" + String(++c).padStart(3, "0");
      (d.comments[w] ??= {})[id] = { uid: author, text: COMMENTS[Math.floor(r() * COMMENTS.length)], ts: now - Math.floor(r() * 40) * H - j * 60000 };
    }
  }
  // 익명으로 올린 예시 작품 1개 (3반 신하윤). 작품 데이터에는 이름이 없고, 선생님만 보는 칸에 따로 있다
  const anonId = "wAnonDemoExample00001";
  d.works[anonId] = {
    title: "산과 염기 색깔 마법", desc: "용액을 골라 지시약을 떨어뜨리면 색이 바뀌어요. 어떤 용액이 산성인지 맞혀 보세요.",
    url: "https://gemini.google.com/share/demoanon01", scope: "all", anon: true, updatedAt: now - 2 * H,
  };
  d.thumbs[anonId] = appShot({ bg: "#fff6e9", bar: "#ffe9c7", ink: "#5b3a00", btn: "#e07a2f", btnInk: "#ffffff", title: "산과 염기 색깔 마법", art: ART.water });
  d.owners = { [anonId]: "v03" };
  d.authors = { [anonId]: { cls: 3, num: 22, name: "신하윤" } };
  d.mine = { v03: { 1: anonId } };
  (d.reactions[anonId] = {}).like = { v01: true, s05: true, v08: true };
  // 신고가 많아 가려진 댓글 1개
  d.comments.s02 ??= {};
  d.comments.s02.c900 = { uid: "v07", text: "이거 완전 별로임 ㅋㅋ 누가 봐도 대충 함", ts: now - 3 * H };
  d.reports.s02 = { c900: { v01: true, v02: true, s05: true } };
  return d;
}
