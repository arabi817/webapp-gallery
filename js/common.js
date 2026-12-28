// 세 페이지가 함께 쓰는 도구: 아이콘, 토스트, 확인창, 금지어, 썸네일 압축과 캐시, 순위 계산
import { isDemo, REACTIONS, ENTRY_CODE_PREFIX, WORKS_PER_STUDENT } from "./config.js";

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// 링크 안의 띄어쓰기·줄바꿈은 지운다 (주소를 손으로 칠 때 섞여 들어가면 404가 나요)
export const cleanUrl = (s) => String(s ?? "").replace(/\s+/g, "");
export const fmt = (n) => Number(n || 0).toLocaleString("ko-KR");

/* ---------------- 선 아이콘 (24px, 굵기 1.8, 끝 둥글게) ---------------- */
const svg = (d, fill = "none") =>
  `<svg class="ic" viewBox="0 0 24 24" width="24" height="24" fill="${fill}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;
const STAR = '<path d="m12 3.6 2.55 5.2 5.75.84-4.16 4.05.98 5.72L12 16.7l-5.12 2.7.98-5.72L3.7 9.64l5.75-.84z"/>';
export const ICON = {
  star: svg(STAR),
  starFill: svg(STAR, "currentColor"),
  flag: svg('<path d="M5 21V4.5M5 4.5h11.5l-2 4 2 4H5"/>'),
  trash: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>'),
  external: svg('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
  logout: svg('<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H4"/>'),
  edit: svg('<path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17v3zM14.5 7.5l2 2"/>'),
  qr: svg('<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.5v2.5H14zM17.5 17.5H20V20h-2.5zM14 20h1M20 14v1"/>'),
  upload: svg('<path d="M12 16V4m0 0-5 5m5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>'),
  image: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>'),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  left: svg('<path d="m15 6-6 6 6 6"/>'),
  right: svg('<path d="m9 6 6 6-6 6"/>'),
  play: svg('<path d="M7 5v14l12-7z"/>'),
  pause: svg('<path d="M8 5v14M16 5v14"/>'),
  expand: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  comment: svg('<path d="M4 5h16v11H9.5L4 20z"/>'),
  heart: svg('<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z"/>'),
  eye: svg('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>'),
  eyeOff: svg('<path d="M3 3l18 18M10.6 5.6A9 9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.7 3.4M6.5 6.9C4 8.6 2.5 12 2.5 12S6 18.5 12 18.5a8.7 8.7 0 0 0 4.1-1M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'),
  download: svg('<path d="M12 4v12m0 0-5-5m5 5 5-5M4 20h16"/>'),
  check: svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5v.01"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  link: svg('<path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"/>'),
  grid: svg('<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>'),
  tv: svg('<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>'),
  // 반응 스티커
  like: svg('<path d="M7.5 11v9h-3v-9zM7.5 11l3.6-6.6a1.9 1.9 0 0 1 3.5 1.3L13.8 10h5a2 2 0 0 1 2 2.3l-1.1 6A2 2 0 0 1 17.7 20H7.5"/>'),
  fire: svg('<path d="M12 21a6.5 6.5 0 0 0 6.5-6.5c0-4.6-3.4-6.6-4.4-10.5-1.6 1.9-2.4 3.6-2.6 5.4-1-.9-1.6-2-1.9-3.4C7.6 8 5.5 10.6 5.5 14.5A6.5 6.5 0 0 0 12 21z"/><path d="M12 21a2.7 2.7 0 0 1-2.7-2.7c0-1.8 1.6-2.7 2.7-4.3 1.1 1.6 2.7 2.5 2.7 4.3A2.7 2.7 0 0 1 12 21z"/>'),
  idea: svg('<path d="M9.5 18h5M10.5 21h3M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.1V16h5v-.1c0-.8.4-1.6 1.1-2.1A6 6 0 0 0 12 3z"/>'),
  fun: svg('<circle cx="12" cy="12" r="9"/><path d="M7.5 13.5h9a4.5 4.5 0 0 1-9 0zM8 9.8q1.2-1.6 2.4 0M13.6 9.8q1.2-1.6 2.4 0"/>'),
  pretty: svg('<path d="M12 3a9 9 0 1 0 0 18c1 0 1.6-.7 1.6-1.5 0-1.1-.9-1.4-.9-2.4 0-1 .8-1.7 1.8-1.7H17a4 4 0 0 0 4-4C21 6.7 17 3 12 3z"/><circle cx="7.5" cy="11.5" r="1.1"/><circle cx="10" cy="7.6" r="1.1"/><circle cx="14.6" cy="7.6" r="1.1"/>'),
};

/* ---------------- 데모 안내 띠 ---------------- */
export function mountDemoBanner(text) {
  if (!isDemo) return;
  const b = document.createElement("div");
  b.className = "demo-banner";
  b.setAttribute("role", "note");
  b.innerHTML = `${ICON.info}<p>${text}</p>`;
  document.body.prepend(b);
}

/* ---------------- 토스트, 스낵바 ---------------- */
let toastTimer;
export function toast(message, { action, onAction, tone } = {}) {
  let region = $(".toast-region");
  if (!region) {
    region = document.createElement("div");
    region.className = "toast-region";
    region.setAttribute("aria-live", "polite");
    document.body.append(region);
  }
  // 대화상자가 열려 있으면 그 안에 띄워야 뒤 막 위로 보인다
  const openDlg = $$("dialog[open]").pop();
  if (openDlg && region.parentElement !== openDlg) openDlg.append(region);
  if (!openDlg && region.parentElement !== document.body) document.body.append(region);

  clearTimeout(toastTimer);
  region.innerHTML = `<div class="toast ${tone ? "toast--" + tone : ""}" role="status"><p>${esc(message)}</p>${action ? `<button type="button" class="toast-action">${esc(action)}</button>` : ""}</div>`;
  const el = region.firstElementChild;
  requestAnimationFrame(() => el.classList.add("is-in"));
  if (action) $(".toast-action", el).addEventListener("click", () => { hide(); onAction && onAction(); });
  function hide() {
    el.classList.remove("is-in");
    setTimeout(() => el.remove(), 200);
  }
  toastTimer = setTimeout(hide, action ? 5000 : 3000);
}

/* ---------------- 화면 안 확인창 ---------------- */
export function confirmDialog({ title, body = "", confirmLabel, danger = false }) {
  return new Promise((resolve) => {
    const d = document.createElement("dialog");
    d.className = "confirm";
    d.setAttribute("aria-labelledby", "confirmTitle");
    d.innerHTML = `<h2 id="confirmTitle" class="confirm-title">${esc(title)}</h2>
      ${body ? `<p class="confirm-body">${esc(body)}</p>` : ""}
      <div class="confirm-actions">
        <button type="button" class="dt-btn dt-btn--weak dt-btn--l" value="no">닫기</button>
        <button type="button" class="dt-btn ${danger ? "dt-btn--critical" : "dt-btn--primary"} dt-btn--l" value="yes">${esc(confirmLabel)}</button>
      </div>`;
    document.body.append(d);
    let result = false;
    d.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (b) { result = b.value === "yes"; d.close(); }
      else if (e.target === d) d.close();
    });
    d.addEventListener("close", () => { d.remove(); resolve(result); });
    d.showModal();
    $('button[value="no"]', d).focus();
  });
}

/* ---------------- 대화상자 공통: 뒤 막 누르면 닫기 ---------------- */
export function wireDialog(d, { onClose } = {}) {
  d.addEventListener("click", (e) => {
    if (e.target === d || e.target.closest("[data-close]")) d.close();
  });
  if (onClose) d.addEventListener("close", onClose);
}

/* ---------------- 금지어 ---------------- */
export const normalizeText = (s) => String(s || "").toLowerCase().replace(/[^a-z가-힣ㄱ-ㅎㅏ-ㅣ]/g, "");
export function parseBannedWords(str) {
  return [...new Set(String(str || "").split(/[,\n]/).map(normalizeText).filter(Boolean))];
}
export function findBanned(text, list) {
  const t = normalizeText(text);
  return t ? list.find((w) => t.includes(w)) || null : null;
}

/* ---------------- 반 색, 작품 번호, 시간 ---------------- */
/* 익명 작품: 작품 데이터(works)에는 반·번호·이름을 넣지 않고 anon: true 만 둔다.
   누가 만들었는지는 선생님만 읽을 수 있는 authors/{작품id}, owners/{작품id} 에 따로 둔다. */
export const ANON_ARTIST = "익명의 작가";
export const isAnon = (w) => !!w && w.anon === true;
export const artistName = (w) => (isAnon(w) ? ANON_ARTIST : String((w && w.name) || ""));
export const artistLine = (w) => (isAnon(w) ? ANON_ARTIST : `2학년 ${w.cls}반 ${w.num}번 ${w.name}`);

// 작품 번호: 반·번호 네 자리. 같은 학생의 작품이 여럿이면 둘째부터 -2, -3.
// 익명 작품은 무작위 작품 id 앞 네 글자로 "No. 익명-K7Q2" (누구 것인지 드러나지 않음)
const noCache = new WeakMap();
function noSuffixes(works) {
  let m = noCache.get(works);
  if (m) return m;
  m = {};
  const groups = {};
  for (const [id, w] of Object.entries(works || {})) {
    if (!w || isAnon(w)) continue;
    (groups[`${w.cls}-${w.num}`] ??= []).push(id);
  }
  const order = (id) => (isLegacyWorkId(id) ? Number(String(id).split("_")[1]) || 1 : 10);
  for (const ids of Object.values(groups)) {
    ids.sort((a, b) => order(a) - order(b) || (a < b ? -1 : a > b ? 1 : 0));
    ids.forEach((id, i) => (m[id] = i ? "-" + (i + 1) : ""));
  }
  noCache.set(works, m);
  return m;
}
export const workNo = (w, id = w.id, works = null) => {
  if (isAnon(w)) return `No. 익명-${String(id || "").slice(1, 5).toUpperCase()}`;
  const legacySlot = isLegacyWorkId(id) ? String(id || "").split("_")[1] : "";
  const sfx = works ? noSuffixes(works)[id] ?? "" : legacySlot ? "-" + legacySlot : "";
  return `No. ${String(w.cls).padStart(2, "0")}${String(w.num).padStart(2, "0")}${sfx}`;
};
export const clsBadge = (cls, extra = "") => `<span class="cls-badge cls-${cls} ${extra}">${cls}반</span>`;
export const workBadge = (w, extra = "") => (isAnon(w) ? `<span class="cls-badge cls-anon ${extra}">익명</span>` : clsBadge(w.cls, extra));
export function timeAgo(ts) {
  if (!ts) return "";
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 60) return "방금";
  if (s < 3600) return `${Math.floor(s / 60)}분 전`;
  if (s < 86400) return `${Math.floor(s / 3600)}시간 전`;
  const d = new Date(ts), now = new Date();
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "어제";
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}
export function clockText(ts) {
  const d = new Date(ts);
  return `${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/* ---------------- 반응, 순위 ---------------- */
export function countReactions(r) {
  const out = { total: 0 };
  for (const { key } of REACTIONS) {
    out[key] = r && r[key] ? Object.keys(r[key]).length : 0;
    out.total += out[key];
  }
  return out;
}
// 공동 순위: 12, 9, 9, 7 → 1, 2, 2, 4
export function assignRanks(rows, key) {
  let rank = 0, prev = null;
  rows.forEach((r, i) => {
    if (r[key] !== prev) { rank = i + 1; prev = r[key]; }
    r.rank = rank;
  });
  const n = {};
  rows.forEach((r) => (n[r.rank] = (n[r.rank] || 0) + 1));
  rows.forEach((r) => (r.tied = n[r.rank] > 1));
  return rows;
}
/* 투표는 votes/{uid} = { 작품id: true, ... } 로 담는다. 작품마다 한 표씩, 개수 제한은 없다.
   예전 방식(s1~s5 칸에 작품id를 담은 데이터)도 그대로 읽는다. */
export const voteIds = (v) => [...new Set(Object.entries(v || {})
  .map(([k, x]) => (x === true ? k : typeof x === "string" ? x : null)).filter(Boolean))];
export const toVoteMap = (ids) => Object.fromEntries(ids.map((id) => [id, true]));
export function tallyVotes(votes, works) {
  const t = {};
  for (const v of Object.values(votes || {})) for (const w of voteIds(v)) if (works[w]) t[w] = (t[w] || 0) + 1;
  return t;
}
/* 점수 = 표 수 + 스티커를 붙인 학생 수. 스티커를 여러 개 붙여도 한 학생은 1점이고,
   만든 사람이 자기 작품에 붙인 스티커는 세지 않는다. ownerUid(작품id) 는 선생님 화면만 알 수 있다 */
export function scoreWorks(works, votes, reactions, ownerUid) {
  const t = tallyVotes(votes, works);
  return Object.fromEntries(Object.keys(works || {}).map((id) => {
    const r = (reactions && reactions[id]) || {}, me = ownerUid(id);
    const cheers = new Set(REACTIONS.flatMap(({ key }) => Object.keys(r[key] || {}))).size
      - (REACTIONS.some(({ key }) => r[key] && r[key][me]) ? 1 : 0);
    return [id, { votes: t[id] || 0, cheers, score: (t[id] || 0) + cheers }];
  }));
}
/* 명예의 전당: 투표는 본인과 선생님만 읽을 수 있어서, 선생님 관리 화면이 센 점수만 hall/items/{작품id} 에 공개한다.
   점수 HALL_TOP 위까지이고, 마지막 순위가 공동이면 함께 넣는다 */
export const HALL_TOP = 10;
export function hallRows(items, works, hidden, reactions) {
  const rows = Object.entries(items || {})
    .filter(([id, n]) => works && works[id] && !(hidden && hidden[id]) && !isClassOnly(works[id]) && n > 0)
    .map(([id, score]) => ({ id, score, react: countReactions(reactions && reactions[id]).total }))
    .sort((a, b) => b.score - a.score || b.react - a.react || (a.id < b.id ? -1 : 1));
  return assignRanks(rows, "score").filter((r) => r.rank <= HALL_TOP);
}
/* 작품 id
   - 새 작품: "w" + 무작위 20글자. 계정 id 와 이어지지 않아서, 데이터를 직접 읽어도 누구 작품인지 알 수 없다.
     내 작품 목록은 나만 읽는 mine/{계정id}/{1~3}, 주인 기록은 선생님만 읽는 owners/{작품id} 에 둔다.
   - 예전 작품: 계정 id 그대로, 둘째부터 "계정id_2", "계정id_3" (이미 올린 작품은 그대로 둔다) */
export const WORK_ID_RE = /^w[A-Za-z0-9]{20}$/;
export function newWorkId() {
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  return "w" + Array.from(bytes, (b) => abc[b % abc.length]).join("");
}
/* 선생님 구경 주소: 전시관 주소 끝에 #teacher=열쇠. 열쇠는 secret/guestKey 에 있고, 맞는 열쇠를 낸 기기만 보기 전용으로 들어온다 */
export const newGuestKey = () => newWorkId().slice(1);
export const guestUrl = (key) => new URL("./#teacher=" + key, location.href).href;
export const isLegacyWorkId = (id) => !WORK_ID_RE.test(String(id || ""));
export const slotIds = (uid) => Array.from({ length: WORKS_PER_STUDENT }, (_, i) => (i ? `${uid}_${i + 1}` : String(uid)));
export const SLOT_KEYS = Array.from({ length: WORKS_PER_STUDENT }, (_, i) => String(i + 1));
// 예전 작품 id 에서만 주인을 알 수 있다. 새 작품은 owners 를 봐야 한다(선생님만)
export const ownerOf = (wid) => (isLegacyWorkId(wid) ? String(wid || "").split("_")[0] : "");
/* 공개 범위: scope 가 "class" 면 같은 반 학생과 선생님만 본다. 값이 없으면 전학년 */
export const isClassOnly = (w) => !!w && w.scope === "class";
export const SCOPE_LABEL = { class: "우리반만", all: "전학년" };

/* ---------------- 스크린샷 압축: 480×300, 위쪽 기준으로 자르기, webp(안 되면 jpeg) ---------------- */
export async function compressScreenshot(file, { w = 480, h = 300, maxChars = 61440 } = {}) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error("이미지를 읽지 못했어요"));
      i.src = url;
    });
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const sw = w / scale, sh = h / scale;
    const sx = (img.naturalWidth - sw) / 2; // 가로는 가운데
    const sy = 0;                            // 세로는 위쪽 기준
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
    const type = c.toDataURL("image/webp", 0.8).startsWith("data:image/webp") ? "image/webp" : "image/jpeg";
    let out = "";
    for (const q of [0.86, 0.78, 0.7, 0.62, 0.54, 0.46, 0.38, 0.3]) {
      out = c.toDataURL(type, q);
      if (out.length <= maxChars) break;
    }
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/* ---------------- 썸네일: 보일 때만 불러오고, 메모리와 IndexedDB에 캐시 ---------------- */
const IDB_NAME = isDemo ? "yurak-gallery-demo" : "yurak-gallery";
let idbP;
function idb() {
  if (!("indexedDB" in window)) return Promise.resolve(null);
  idbP ??= new Promise((res) => {
    const r = indexedDB.open(IDB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("thumbs");
    r.onsuccess = () => res(r.result);
    r.onerror = () => res(null);
  });
  return idbP;
}
async function idbGet(key) {
  const db = await idb();
  if (!db) return null;
  return new Promise((res) => {
    const q = db.transaction("thumbs").objectStore("thumbs").get(key);
    q.onsuccess = () => res(q.result || null);
    q.onerror = () => res(null);
  });
}
async function idbSet(key, val) {
  const db = await idb();
  if (!db) return;
  try { db.transaction("thumbs", "readwrite").objectStore("thumbs").put(val, key); } catch {}
}

export function createThumbLoader(db) {
  const mem = new Map(); // uid -> { ver, promise }
  function get(uid, ver) {
    ver = String(ver || 0);
    const hit = mem.get(uid);
    if (hit && hit.ver === ver) return hit.promise;
    const promise = (async () => {
      const cached = await idbGet(uid);
      if (cached && cached.ver === ver) return cached.data;
      const data = await db.get("thumbs/" + uid).catch(() => null);
      if (data) idbSet(uid, { ver, data });
      return data;
    })();
    mem.set(uid, { ver, promise });
    return promise;
  }
  async function paint(el) {
    const { uid, ver } = el.dataset;
    const img = el.querySelector("img");
    const data = await get(uid, ver);
    if (el.dataset.ver !== ver) return; // 그사이 바뀌었으면 버린다
    if (data) {
      img.onload = () => el.classList.add("is-loaded");
      img.src = data;
      if (img.complete) el.classList.add("is-loaded");
    } else {
      el.classList.add("is-empty");
    }
  }
  const io = "IntersectionObserver" in window
    ? new IntersectionObserver((entries) => {
        for (const e of entries) if (e.isIntersecting) { io.unobserve(e.target); paint(e.target); }
      }, { rootMargin: "400px 0px" })
    : null;
  return {
    get,
    observe(el) { io ? io.observe(el) : paint(el); },
    paintNow: paint,
  };
}

/* 입장 코드는 띄어쓰기를 빼고 영문은 대문자로 맞춘다 (관리 화면과 학생 화면이 같은 규칙을 써야 해요)
   코드는 영문 대문자와 숫자 6~20자. 데이터베이스 규칙도 같은 모양만 받는다 */
export const normCode = (s) => String(s || "").replace(/\s+/g, "").toUpperCase();
export const CODE_RE = /^[A-Z0-9]{6,20}$/;
export const classCode = (cls) => ENTRY_CODE_PREFIX + String(cls).padStart(2, "0");

/* ---------------- 로그인 문 (선생님용: 관리 화면, TV 화면) ---------------- */
export function authErrorText(e) {
  const code = e && (e.code || e.message) || "";
  if (code.includes("unauthorized-domain")) return "이 주소에서는 아직 로그인할 수 없어요. 선생님께 알려 주세요.";
  if (code.includes("network-request-failed")) return "인터넷 연결이 잠깐 끊겼어요. 연결을 확인하고 다시 눌러 주세요.";
  if (code.includes("popup-blocked")) return "로그인 창이 막혔어요. 팝업을 허용하고 다시 눌러 주세요.";
  if (code.includes("too-many-requests")) return "로그인을 너무 여러 번 했어요. 1분 뒤에 다시 해 주세요.";
  return "로그인하지 못했어요. 잠시 뒤 다시 눌러 주세요.";
}

export function bindGate({ backend, gate, app, requireAdmin = false, onSignedIn, onSignedOut }) {
  const btn = $("[data-signin]", gate);
  const err = $("[data-gate-error]", gate);
  btn.addEventListener("click", async () => {
    err.textContent = "";
    btn.disabled = true;
    btn.setAttribute("aria-busy", "true");
    try { await backend.auth.signIn(); }
    catch (e) { console.error(e); err.textContent = authErrorText(e); }
    finally { btn.disabled = false; btn.removeAttribute("aria-busy"); }
  });
  if (backend.auth.redirectError) err.textContent = authErrorText(backend.auth.redirectError);

  let current = null;
  backend.auth.onChange(async (user) => {
    if (!user) {
      gate.hidden = false;
      app.hidden = true;
      if (current) { current = null; onSignedOut && onSignedOut(); }
      return;
    }
    // 학생으로 입장한 기기: 로그아웃하면 학생 입장 기록이 영영 사라지니 건드리지 않는다
    if (user.anonymous) {
      gate.hidden = false;
      app.hidden = true;
      err.textContent = "이 기기는 학생으로 입장해 있어요. 선생님 계정으로 로그인하면 이 기기의 학생 입장 기록이 사라져요.";
      if (current) { current = null; onSignedOut && onSignedOut(); }
      return;
    }
    let admin = false;
    try { admin = await backend.auth.isAdmin(user); }
    catch (e) {
      console.error(e);
      err.textContent = "선생님 계정인지 확인하지 못했어요. 인터넷 연결을 확인하고 다시 로그인해 주세요.";
      await backend.auth.signOut();
      return;
    }
    if (requireAdmin && !admin) {
      err.textContent = `${user.email} 계정은 선생님 계정이 아니에요. 관리자로 등록한 계정으로 로그인해 주세요.`;
      await backend.auth.signOut();
      return;
    }
    if (current && current.uid === user.uid) return;
    current = user;
    gate.hidden = true;
    app.hidden = false;
    onSignedIn && onSignedIn(user, admin);
  });
}

/* ---------------- CSV (엑셀에서 한글이 안 깨지게 BOM) ---------------- */
export function downloadCSV(filename, rows) {
  const cell = (v) => {
    const s = String(v ?? "");
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const text = "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
