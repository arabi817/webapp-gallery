// 학생 전시관
import {
  isDemo, CLASS_COUNT, REACTIONS, COMMENT_MAX, COMMENT_COOLDOWN_SEC,
  TITLE_MAX, DESC_MAX, NAME_MAX, NUM_MAX, DEFAULT_SETTINGS, WORKS_PER_STUDENT,
} from "./config.js";
import { createBackend } from "./backend.js";
import {
  $, $$, esc, fmt, ICON, mountDemoBanner, toast, wireDialog, parseBannedWords, findBanned,
  workNo, clsBadge, timeAgo, countReactions, compressScreenshot, createThumbLoader,
  voteIds, toVoteMap, isClassOnly, normCode, CODE_RE, classCode, cleanUrl, slotIds, ownerOf,
  newWorkId, isLegacyWorkId, SLOT_KEYS, isAnon, artistName, artistLine, workBadge, hallRows, clockText,
} from "./common.js";

mountDemoBanner(`예시 모드예요. Firebase 설정을 넣기 전이라 이 기기에만 저장돼요. 예시 입장 코드: ${classCode(1)}(1반) ~ ${classCode(CLASS_COUNT)}(${CLASS_COUNT}반)`);
if (isDemo) $("#gateNote").textContent = `예시 입장 코드: ${classCode(1)}(1반) ~ ${classCode(CLASS_COUNT)}(${CLASS_COUNT}반)`;
$("#searchBox").insertAdjacentHTML("afterbegin", ICON.search);

const backend = await createBackend({ demoRole: "student" });
const { db, auth } = backend;
const thumbs = createThumbLoader(db);

const S = {
  user: null,
  member: null, // 입장할 때 적은 반, 번호, 이름 (선생님은 null)
  guest: false, // 선생님 구경 주소로 들어온 보기 전용 화면
  settings: { ...DEFAULT_SETTINGS },
  banned: parseBannedWords(DEFAULT_SETTINGS.bannedWords),
  works: null, hidden: {}, reactions: {}, comments: {}, myVotes: {}, reports: {},
  hall: undefined, // 명예의 전당 { at, items: { 작품id: 점수 } }. 아직 안 받았으면 undefined, 선생님이 껐으면 null
  mine: {}, // 내 새 작품 자리: { "1": 작품id, ... } (나만 읽을 수 있음)
  cls: Number(sessionStorage.getItem("gallery-cls") || 0),
  sort: sessionStorage.getItem("gallery-sort") || "new",
  query: "",
  seed: Number(sessionStorage.getItem("gallery-seed")) || Math.floor(Math.random() * 1e9),
  openId: null,
};
sessionStorage.setItem("gallery-seed", S.seed);
let unsubs = [];

/* ================= 입장: 반별 입장 코드 + 이 기기 전용 익명 계정 =================
   처음 한 번 우리 반 입장 코드와 번호, 이름을 넣으면 코드로 반을 알아내 members/{uid} 를 만들고,
   다음부터는 그 기기에서 바로 들어온다. 선생님 구글 계정(관리자)은 코드 없이 들어온다.
   secret/codes/{코드} = 반 은 코드를 아는 사람만 그 한 칸을 읽을 수 있다(목록은 못 봄). */
const gate = $("#gate"), appEl = $("#app"), gateErr = $("[data-gate-error]");
let current = null, joining = false;
/* 선생님 구경 주소(#teacher=열쇠): 입장 코드 없이 보기 전용으로 들어온다. 쓰기는 규칙이 막는다.
   열쇠는 주소창에 남기지 않는다 (교실 화면에 비치지 않게). 한 번 들어온 기기는 다음부터 열쇠 없이 들어온다 */
// 메신저를 거치면 = 가 %3D 로 바뀌거나 끝에 마침표, 괄호가 붙기도 해서 그것까지 받아 준다
const GUEST_HASH = /^#teacher(?:=|%3D)([A-Za-z0-9]{20})(?![A-Za-z0-9])/i;
const GUEST_GONE = "이 구경 주소는 이제 쓸 수 없어요. 전시관을 맡은 선생님께 새 주소를 받아 주세요.";
let guestKey = (location.hash.match(GUEST_HASH) || [])[1] || "";
let gateMsg = /^#teacher/i.test(location.hash) && !guestKey ? "선생님 구경 주소가 잘렸거나 바뀌었어요. 받은 주소를 처음부터 끝까지 복사해서 다시 열어 주세요." : "";
if (guestKey) history.replaceState(null, "", location.pathname + location.search);
addEventListener("hashchange", () => { if (GUEST_HASH.test(location.hash)) location.reload(); });
const denied = (e) => /permission/i.test(String((e && (e.code || e.message)) || ""));
async function guestIn(user) {
  const key = guestKey;
  guestKey = "";
  if (!key && !(await db.get("guests/" + user.uid).catch(() => null))) return false;
  try {
    if (key) await db.set("guests/" + user.uid, { key, at: db.TS });
    await db.get("settings"); // 선생님이 주소를 바꿨으면 여기서 막힌다
    return true;
  } catch (e) {
    if (!denied(e)) throw e;
    gateMsg = GUEST_GONE;
    return false;
  }
}
const HERO_LEAD = $(".hero-lead").textContent;
const HERO_LEAD_GUEST = "학생들이 제미나이 캔버스로 만든 웹앱을 전시하고 있어요. 작품을 누르고 '웹앱 열어보기'를 누르면 바로 써 볼 수 있어요.";
function showGate(msg = "") {
  gate.hidden = false;
  appEl.hidden = true;
  gateErr.textContent = msg;
}
function enter(user, member, guest = false) {
  if (current && current.uid === user.uid) return;
  if (current) stop(); // 다른 계정으로 바뀌었으면 이전 구독부터 끊는다
  current = user;
  S.member = member || null;
  S.guest = guest;
  document.body.classList.toggle("is-guest", guest);
  gate.hidden = true;
  appEl.hidden = false;
  $("#logoutBtn").hidden = !!user.anonymous && !guest; // 학생은 로그아웃하면 계정을 잃으니 버튼을 숨긴다
  $("#logoutBtn").textContent = guest ? "나가기" : "로그아웃";
  $("#meChip").hidden = !S.member && !guest;
  $("#meChip").textContent = guest ? "선생님 구경용" : S.member ? `${S.member.cls}반 ${S.member.num}번 ${S.member.name}` : "";
  $("#guestNote").hidden = !guest;
  $("#guestNote").innerHTML = guest ? `${ICON.eye}<span><strong>선생님 구경 화면이에요.</strong> 작품을 보기만 할 수 있어요. 투표, 스티커, 댓글은 학생만 해요.</span>` : "";
  $(".hero-lead").textContent = guest ? HERO_LEAD_GUEST : HERO_LEAD;
  start(user);
}
auth.onChange(async (user) => {
  if (!user) {
    if (current) { current = null; stop(); }
    if (guestKey) {
      try { await auth.signInAnon(); } // 끝나면 이 함수가 다시 불린다
      catch (e) { console.error(e); guestKey = ""; showGate(joinErrorText(e)); }
      return;
    }
    showGate(gateMsg);
    return;
  }
  if (joining || (current && current.uid === user.uid)) return;
  // 기다리는 사이 입장 처리가 끝났거나 계정이 바뀌었으면 이 결과는 버린다
  const stale = () => joining || (current && current.uid === user.uid) || !auth.current || auth.current.uid !== user.uid;
  let m = null, admin = false, guest = false;
  try {
    m = await db.get("members/" + user.uid);
    if (!m && !user.anonymous) admin = await auth.isAdmin(user);
    if (!m && user.anonymous) guest = await guestIn(user);
  } catch (e) {
    console.error(e);
    if (!stale()) showGate("입장 정보를 확인하지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.");
    return;
  }
  if (stale()) return;
  if (m || admin || guest) return enter(user, m, guest);
  if (!user.anonymous) { await auth.signOut(); return; } // 예전 구글 로그인은 정리하고 입장 화면으로
  showGate(gateMsg || gateErr.textContent); // 이미 떠 있는 안내(예: 코드가 틀렸어요)는 지우지 않는다
});
function joinErrorText(e) {
  const code = String((e && (e.code || e.message)) || "");
  if (code === "WRONG_CODE" || code.toUpperCase().includes("PERMISSION")) return "입장 코드가 맞지 않아요. 선생님이 알려 준 우리 반 코드를 다시 확인해 주세요.";
  if (code.includes("operation-not-allowed") || code.includes("admin-restricted-operation")) return "아직 입장 준비가 안 됐어요. 선생님께 알려 주세요.";
  if (code.includes("network-request-failed")) return "인터넷 연결이 잠깐 끊겼어요. 연결을 확인하고 다시 눌러 주세요.";
  if (code.includes("too-many-requests")) return "너무 여러 번 시도했어요. 1분 뒤에 다시 해 주세요.";
  return "입장하지 못했어요. 잠시 뒤 다시 눌러 주세요.";
}
$("#joinForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const code = normCode($("#jCode").value);
  const num = Number($("#jNum").value);
  const name = $("#jName").value.trim();
  const bad =
    !code ? ["#jCode", "입장 코드를 넣어 주세요."]
    : !CODE_RE.test(code) ? ["#jCode", "입장 코드는 영문과 숫자로 된 6~20자예요. 다시 확인해 주세요."]
    : !Number.isInteger(num) || num < 1 || num > NUM_MAX ? ["#jNum", `번호는 1부터 ${NUM_MAX} 사이로 넣어 주세요.`]
    : !name ? ["#jName", "이름을 넣어 주세요."]
    : name.length > NAME_MAX ? ["#jName", `이름은 ${NAME_MAX}자까지 넣을 수 있어요.`]
    : findBanned(name, S.banned) ? ["#jName", "이름에 쓸 수 없는 말이 들어 있어요."]
    : null;
  if (bad) { gateErr.textContent = bad[1]; $(bad[0]).focus(); return; }
  const btn = $("#joinBtn");
  gateErr.textContent = "";
  btn.disabled = true;
  btn.setAttribute("aria-busy", "true");
  joining = true;
  try {
    const user = auth.current || await auth.signInAnon();
    const cls = Number(await db.get("secret/codes/" + code)) || 0; // 코드로 반을 알아낸다
    if (!cls) throw Object.assign(new Error("WRONG_CODE"), { code: "WRONG_CODE" });
    const member = { code, cls, num, name, joinedAt: db.TS };
    await db.set("members/" + user.uid, member);
    joining = false;
    enter(user, { ...member, joinedAt: Date.now() });
    toast(`${cls}반 ${num}번 ${name} 학생, 환영해요`);
  } catch (err) {
    console.error(err);
    showGate(joinErrorText(err));
  } finally {
    joining = false;
    btn.disabled = false;
    btn.removeAttribute("aria-busy");
  }
});

/* ================= 시작과 끝 ================= */
function start(user) {
  S.user = user;
  db.enableAutoOffline();

  renderSkeleton();
  buildTabs();
  const onErr = (e) => {
    if (!S.guest || !denied(e)) return showLoadError(e);
    current = null; // 구경하는 사이에 선생님이 주소를 바꿨다
    stop();
    showGate(GUEST_GONE);
  };
  const sched = () => scheduleRender();
  unsubs = [
    db.listen("settings", (v) => {
      S.settings = { ...DEFAULT_SETTINGS, ...(v || {}) };
      S.banned = parseBannedWords(S.settings.bannedWords);
      sched();
    }, onErr),
    db.listen("works", (v) => { S.works = v || {}; sched(); }, onErr),
    db.listen("hidden", (v) => { S.hidden = v || {}; sched(); }, onErr),
    db.listen("reactions", (v) => { S.reactions = v || {}; sched(); }, onErr),
    db.listen("comments", (v) => { S.comments = v || {}; sched(); }, onErr),
    db.listen("votes/" + user.uid, (v) => { S.myVotes = v || {}; sched(); }, onErr),
    db.listen("mine/" + user.uid, (v) => { S.mine = v || {}; sched(); }, onErr),
    db.listen("hall", (v) => {
      if (S.hall === undefined && v && v.items && S.cls === 0) S.cls = HALL_TAB; // 전시관을 열면 명예의 전당부터 (보던 반이 있으면 그 반)
      S.hall = v;
      sched();
    }, (e) => { console.warn("명예의 전당을 읽지 못했어요", e); S.hall = null; sched(); }), // 없어도 전시관은 그대로 열린다
  ];
}
function stop() {
  unsubs.forEach((u) => u && u());
  unsubs = [];
  $("#detail").open && $("#detail").close();
  $("#upload").open && $("#upload").close();
  S.user = null;
  S.works = null;
  S.mine = {};
  S.hall = undefined;
  cardEls.clear();
  $("#grid").innerHTML = "";
  if ($("#heroHall")) $("#heroHall").innerHTML = "";
  heroHallSig = "";
}
$("#logoutBtn").addEventListener("click", async () => {
  if (S.guest) {
    const id = uid();
    gateMsg = "";
    current = null;
    stop();
    await db.remove("guests/" + id).catch(() => {});
  }
  auth.signOut();
});

/* 전시관 QR (교실 화면에 띄우는 용도) */
const qrSheet = $("#qrSheet");
wireDialog(qrSheet);
$("[data-close]", qrSheet).innerHTML = ICON.close;
$("#qrBtn").innerHTML = `${ICON.qr}QR`;
let qrLib = null;
const loadQrLib = () => qrLib || (qrLib = new Promise((ok, fail) => {
  if (window.QRCode) return ok();
  const s = document.createElement("script");
  s.src = "https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js";
  s.onload = () => ok();
  s.onerror = () => { qrLib = null; fail(new Error("QR_LIB")); };
  document.head.append(s);
}));
$("#qrBtn").addEventListener("click", async () => {
  const url = new URL(".", location.href).href;
  $("#qrBigUrl").textContent = url.replace(/^https?:\/\//, "").replace(/\/$/, "");
  qrSheet.showModal();
  if ($("#qrBig").dataset.url === url) return;
  try {
    await loadQrLib();
    $("#qrBig").innerHTML = "";
    new window.QRCode($("#qrBig"), { text: url, width: 512, height: 512, colorDark: "#15131c", colorLight: "#ffffff", correctLevel: window.QRCode.CorrectLevel.M });
    $("#qrBig").dataset.url = url;
  } catch {
    toast("QR을 만들지 못했어요. 인터넷 연결을 확인해 주세요");
  }
});

let rafId = 0;
function scheduleRender() {
  cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(() => {
    renderChrome();
    renderGrid();
    renderDetailLive();
  });
}

/* ================= 도우미 ================= */
const uid = () => S.user && S.user.uid;
// 내 작품들 (1명당 WORKS_PER_STUDENT 개까지): 예전 방식 작품(계정 id) + 새 작품(mine 자리)
const myIds = () => {
  if (!uid() || !S.works) return [];
  const ids = [...slotIds(uid()), ...SLOT_KEYS.map((k) => S.mine[k])];
  return [...new Set(ids)].filter((id) => id && S.works[id]);
};
const isMine = (id) => !!uid() && !!id && (myIds().includes(id) || (isLegacyWorkId(id) && ownerOf(id) === uid()));
const myWorks = () => myIds().map((id) => ({ id, ...S.works[id] }));
const myWork = () => myWorks()[0] || null;
// 새 작품을 둘 빈 자리 번호(1~3). 작품 id 는 늘 새로 뽑아서 예전 스티커·댓글이 붙지 않는다
// 자리 k 는 예전 방식 작품 k 번(계정 id, _2, _3)과 같은 자리라서, 둘 중 하나만 쓸 수 있다 (규칙도 같다)
const openSlot = () => SLOT_KEYS.find((k, i) => (!S.mine[k] || !S.works[S.mine[k]]) && !S.works[slotIds(uid())[i]]) || null;
const freeSlot = () => (S.works && myWorks().length < WORKS_PER_STUDENT ? openSlot() : null);
const validVotes = () => voteIds(S.myVotes).filter((w) => S.works && S.works[w]);
// 우리반만 공개는 2026-12-23 에 없앴다. 그 전에 우리반만으로 올린 작품은 고쳐서 저장하기 전까지 같은 반 학생에게만 보인다. 반은 내 작품의 반, 없으면 입장할 때 고른 반 (선생님은 관리 화면에서 모두 봐요)
const myCls = () => (myWork() && Number(myWork().cls)) || (S.member && Number(S.member.cls)) || 0;
const canSee = (w) => !!w && (isMine(w.id) || !isClassOnly(w) || (myCls() > 0 && Number(w.cls) === myCls()));
const commentCount = (id) => Object.keys(S.comments[id] || {}).length;
function allWorks() {
  return Object.entries(S.works || {})
    .map(([id, w]) => ({ id, ...w }))
    .filter((w) => (!S.hidden[w.id] || isMine(w.id)) && canSee(w));
}
// 반을 몰라서 못 보는 우리반만 작품 수 (입장 기록이 없는 선생님 계정일 때만)
const unseenClassOnly = () => myCls() ? 0
  : Object.entries(S.works || {}).filter(([id, w]) => !S.hidden[id] && isClassOnly(w)).length;
function hashRand(id) {
  let h = S.seed | 0;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 2654435761);
  return h >>> 0;
}
// 탭: -2 명예의 전당(선생님이 켰을 때만), 0 전체, -1 익명, 1~10 반. 익명 작품은 반을 저장하지 않아 반 탭에는 안 나오고 전체와 익명 탭에만 나온다
const ANON_TAB = -1, HALL_TAB = -2;
const tabName = (c) => (c === HALL_TAB ? "명예의 전당" : c === ANON_TAB ? "익명" : c ? c + "반" : "전체");
// 선생님이 점수를 비공개로 하면 items 는 진짜 점수가 아니라 순위에 맞춘 수다. 그때는 순위만 보여 준다
const hall = () => hallRows(S.hall && S.hall.items, S.works, S.hidden, S.reactions).map((r) => (S.hall.hideVotes ? { ...r, score: 0 } : r));
const inTab = (w, c) => !c || (c === ANON_TAB ? isAnon(w) : w.cls === c);
function listWorks() {
  const rank = S.cls === HALL_TAB ? new Map(hall().map((r, i) => [r.id, { i, rank: r.rank, tied: r.tied, score: r.score }])) : null;
  let list = rank ? allWorks().filter((w) => rank.has(w.id)).map((w) => ({ ...w, hall: rank.get(w.id) })) : allWorks().filter((w) => inTab(w, S.cls));
  const q = S.query.trim().toLowerCase();
  if (q) list = list.filter((w) => [w.title, artistName(w), w.desc, w.cls ? `${w.cls}반` : ""].some((x) => String(x || "").toLowerCase().includes(q)));
  if (rank) return list.sort((a, b) => a.hall.i - b.hall.i); // 명예의 전당은 늘 점수순
  const react = (w) => countReactions(S.reactions[w.id]).total;
  // 번호순: 익명 작품은 맨 뒤
  const byNum = (a, b) => isAnon(a) - isAnon(b) || (a.cls || 99) - (b.cls || 99) || (a.num || 99) - (b.num || 99);
  if (S.sort === "new") list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  if (S.sort === "popular") list.sort((a, b) => react(b) - react(a) || commentCount(b.id) - commentCount(a.id) || byNum(a, b));
  if (S.sort === "random") list.sort((a, b) => hashRand(a.id) - hashRand(b.id));
  if (S.sort === "number") list.sort(byNum);
  return list;
}
function writeErrorText(e) {
  const code = String((e && (e.code || e.message)) || "");
  if (code.toUpperCase().includes("PERMISSION")) return "지금은 할 수 없어요. 선생님이 이 기능을 잠시 닫았을 수 있어요.";
  return "저장하지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.";
}

/* ================= 위쪽: 내 투표 수, 상태, 올리기 버튼, 반 탭 ================= */
function renderChrome() {
  const s = S.settings;
  const used = validVotes().length;
  $("#voteLeft").innerHTML = `${ICON.star}<span>내 투표 <b>${used}</b>개</span>`;
  $("#statusLine").innerHTML = [
    ["작품 올리기", s.submitOpen], ["투표", s.votingOpen], ["댓글", s.commentsOpen],
  ].map(([t, on]) => `<li class="${on ? "" : "is-off"}"><i aria-hidden="true"></i>${t} <b>${on ? "열림" : "닫힘"}</b></li>`).join("");

  const n = myWorks().length;
  const full = n >= WORKS_PER_STUDENT;
  const btn = $("#uploadBtn");
  btn.innerHTML = full ? `${ICON.edit}내 작품 고치기` : `${ICON.upload}${n ? "작품 하나 더 올리기" : "내 작품 올리기"}`;
  btn.disabled = !s.submitOpen;
  $("#uploadHint").textContent = !s.submitOpen
    ? "지금은 작품을 올리거나 고칠 수 없어요"
    : !n ? `1명당 ${WORKS_PER_STUDENT}개까지 올릴 수 있어요`
    : full ? `${WORKS_PER_STUDENT}개를 다 올렸어요. 고치려면 내 작품을 눌러요`
    : `${WORKS_PER_STUDENT - n}개 더 올릴 수 있어요. 고치려면 내 작품을 눌러요`;

  const list = allWorks();
  const hallList = hall(), hallCount = hallList.length;
  renderHeroHall(hallList);
  if (S.cls === HALL_TAB && !hallCount && S.hall !== undefined && S.works) sessionStorage.setItem("gallery-cls", (S.cls = 0)); // 선생님이 내리면 전체로 돌아간다
  $(".sort-wrap").hidden = S.cls === HALL_TAB;
  $("#workCount").innerHTML = `${fmt(list.length)}<small>개</small>`;
  $$(".class-tab").forEach((t) => {
    const c = Number(t.dataset.cls);
    if (c === HALL_TAB && t.hidden === !!hallCount) {
      // 맨 앞에 탭이 생기면 줄이 옆으로 밀려 안 보일 수 있어, 맨 앞을 보고 있었다면 그 자리를 지킨다
      const box = $("#classTabs"), atStart = box.scrollLeft < 2;
      t.hidden = !hallCount;
      if (atStart) box.scrollLeft = 0;
    }
    $(".n", t).textContent = c === HALL_TAB ? "" : list.filter((w) => inTab(w, c)).length;
    t.setAttribute("aria-selected", String(c === S.cls));
    t.tabIndex = c === S.cls ? 0 : -1;
  });
}

// 점수를 비공개로 하면 점수라는 말 없이 순위 기준만 알려 준다
const hallRule = () => (S.hall && S.hall.hideVotes ? "투표 수와 스티커를 붙인 학생 수를 더해서 순위를 매겨요" : "점수 = 투표 수 + 스티커를 붙인 학생 수");
// 맨 위 큰 화면의 명예의 전당: 앞에서부터 세 작품을 그림과 함께 크게 보여 준다
let heroHallSig = "";
function renderHeroHall(rows) {
  let box = $("#heroHall");
  if (!box) {
    box = document.createElement("section");
    box.id = "heroHall";
    box.className = "hero-hall";
    box.setAttribute("aria-label", "명예의 전당");
    $(".hero > div").after(box);
  }
  const top = rows.slice(0, 3).map((r) => ({ ...r, w: S.works[r.id] }));
  $(".hero").classList.toggle("has-hall", !!top.length);
  box.hidden = !top.length;
  const sig = JSON.stringify([rows.length, hallRule(), top.map(({ id, score, rank, tied, w }) => [id, score, rank, tied, w.title, artistName(w), w.cls, w.updatedAt])]);
  if (sig === heroHallSig) return;
  heroHallSig = sig;
  box.innerHTML = `<div class="hall-head"><h2>${ICON.starFill}명예의 전당</h2>
      <button type="button" class="hall-more" data-hall-more>작품 ${rows.length}개 모두 보기${ICON.right}</button></div>
    <p class="hall-rule">${hallRule()}</p>
    <ol class="hall-list">${top.map(({ id, score, rank, tied, w }) => `<li><button type="button" class="hall-item${rank <= 3 ? " r" + rank : ""}" data-id="${esc(id)}">
      <span class="frame"><span class="thumb" data-uid="${esc(id)}" data-ver="${esc(w.updatedAt || 0)}"><img alt="" decoding="async"><span class="ph">${ICON.image}썸네일이 없어요</span></span>
        <span class="frame-rank${rank <= 3 ? " r" + rank : ""}">${tied ? "공동 " : ""}${rank}위</span></span>
      <span class="hall-text"><strong class="hall-title">${esc(w.title)}</strong>
        <span class="hall-artist">${isAnon(w) ? esc(artistName(w)) : `${w.cls}반 ${esc(artistName(w))}`}</span>
        ${score ? `<span class="hall-votes">${ICON.starFill}${fmt(score)}점</span>` : ""}</span></button></li>`).join("")}</ol>`;
  $$(".thumb", box).forEach((t) => thumbs.observe(t));
}
$(".hero").addEventListener("click", (e) => {
  const item = e.target.closest(".hall-item");
  if (item) return openDetail(item.dataset.id);
  if (!e.target.closest("[data-hall-more]")) return;
  S.cls = HALL_TAB; S.query = ""; $("#search").value = "";
  sessionStorage.setItem("gallery-cls", S.cls);
  renderChrome();
  renderGrid();
  $(".toolbar").scrollIntoView({ behavior: "smooth", block: "start" });
});

function buildTabs() {
  const box = $("#classTabs");
  const items = [HALL_TAB, 0, ANON_TAB, ...Array.from({ length: CLASS_COUNT }, (_, i) => i + 1)];
  box.innerHTML = items.map((c) =>
    `<button type="button" role="tab" class="class-tab" data-cls="${c}" aria-selected="${c === S.cls}" aria-controls="grid" ${c === HALL_TAB ? "hidden" : ""}>${c === HALL_TAB ? ICON.starFill : ""}${tabName(c)}<span class="n num"></span></button>`).join("");
}
$("#classTabs").addEventListener("click", (e) => {
  const t = e.target.closest(".class-tab");
  if (!t) return;
  S.cls = Number(t.dataset.cls);
  sessionStorage.setItem("gallery-cls", S.cls);
  renderChrome();
  renderGrid();
});
$("#classTabs").addEventListener("keydown", (e) => {
  if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
  const tabs = $$(".class-tab").filter((t) => !t.hidden);
  const i = tabs.indexOf(document.activeElement);
  const next = tabs[(i + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length];
  next.focus();
  next.click();
});
let searchT;
$("#search").addEventListener("input", (e) => {
  clearTimeout(searchT);
  searchT = setTimeout(() => { S.query = e.target.value; renderGrid(); }, 120);
});
$$('#sortSeg input').forEach((r) => {
  r.checked = r.value === S.sort;
  r.addEventListener("change", () => { S.sort = r.value; sessionStorage.setItem("gallery-sort", S.sort); renderGrid(); });
});
window.addEventListener("scroll", () => $("#topbar").classList.toggle("is-scrolled", scrollY > 8), { passive: true });

/* ================= 작품 격자 ================= */
const cardEls = new Map();

function renderSkeleton() {
  $("#grid").innerHTML = Array.from({ length: 6 }, () =>
    `<li class="work-card skeleton" aria-hidden="true"><div class="work-open"><div class="frame"></div><div class="label"><div class="bar w30"></div><div class="bar w60"></div><div class="bar w30"></div></div></div></li>`).join("");
}
function showLoadError(e) {
  console.error(e);
  cardEls.clear();
  $("#grid").innerHTML = `<li class="empty">
    <div class="empty-icon">${ICON.info}</div>
    <h2>전시관을 불러오지 못했어요</h2>
    <p>인터넷 연결을 확인하고 다시 시도해 주세요. 계속 안 되면 선생님께 알려 주세요.</p>
    <button type="button" class="dt-btn dt-btn--brand-weak" onclick="location.reload()">다시 시도하기</button></li>`;
}

function emptyHTML() {
  const q = S.query.trim();
  if (q) return `<li class="empty"><div class="empty-icon">${ICON.search}</div>
    <h2>'${esc(q)}'와 맞는 작품이 없어요</h2><p>제목이나 이름을 조금 다르게 적어 보거나, 반 탭을 "전체"로 바꿔 보세요.</p></li>`;
  const canUpload = !S.guest && S.settings.submitOpen && myWorks().length < WORKS_PER_STUDENT;
  return `<li class="empty"><div class="empty-icon">${ICON.grid}</div>
    <h2>${S.cls ? tabName(S.cls) + " 작품이 아직 없어요" : "아직 전시된 작품이 없어요"}</h2>
    <p>${S.cls === ANON_TAB ? "올릴 때 '익명으로 올리기'에 체크한 작품이 여기에 걸려요." : canUpload ? "첫 번째로 작품을 걸어 볼까요?" : "친구들이 작품을 올리면 여기에 걸려요."}</p>
    ${canUpload ? `<button type="button" class="dt-btn dt-btn--brand-weak" data-act="upload">내 작품 올리기</button>` : ""}</li>`;
}

function cardLabel(w, c, voted, mine, no) {
  return `<div class="label-top">${workBadge(w)}<span class="work-no">${no}</span>
      ${isClassOnly(w) ? `<span class="tag tag--scope">${ICON.lock}우리반만</span>` : ""}
      ${mine ? `<span class="tag tag--mine">내 작품</span>` : ""}
      ${S.hidden[w.id] ? `<span class="tag tag--hidden">선생님이 가린 작품</span>` : ""}</div>
    <h3 class="work-title">${esc(w.title)}</h3>
    <p class="work-artist">${esc(artistName(w))}</p>
    <p class="work-meta">${w.hall && w.hall.score ? `<span class="hall-votes">${ICON.starFill}${fmt(w.hall.score)}점</span>` : ""}<span>${ICON.heart}<span class="sr-only">반응</span>${fmt(c.total)}</span><span>${ICON.comment}<span class="sr-only">댓글</span>${fmt(commentCount(w.id))}</span></p>`;
}

function renderGrid() {
  if (!S.works || S.hall === undefined) return; // 명예의 전당이 있는지 알아야 어느 탭부터 보여 줄지 정한다
  const grid = $("#grid");
  const list = listWorks();
  const total = allWorks().length;
  const q = S.query.trim();
  $("#resultLine").textContent = S.cls === HALL_TAB && !q
    ? `작품 ${list.length}개, ${clockText((S.hall && S.hall.at) || 0)} 기준이에요. ${hallRule()} (여러 개 붙여도 한 명, 만든 사람은 빼고 세요)`
    : q || S.cls
    ? `${S.cls ? tabName(S.cls) + " " : ""}${q ? `'${q}' 찾은 ` : ""}작품 ${list.length}개`
    : `작품 ${total}개`;
  if (unseenClassOnly()) $("#resultLine").insertAdjacentHTML("beforeend",
    `<span class="result-note">${ICON.lock}우리반만 보이게 한 작품도 있어요. 내 작품을 올리면 우리 반 작품을 모두 볼 수 있어요</span>`);

  if (!list.length) {
    cardEls.clear();
    grid.innerHTML = emptyHTML();
    return;
  }
  grid.querySelectorAll(".empty, .skeleton").forEach((e) => e.remove());
  const keep = new Set();
  const votes = new Set(validVotes());
  list.forEach((w, i) => {
    const c = countReactions(S.reactions[w.id]);
    const mine = isMine(w.id);
    const voted = votes.has(w.id);
    let entry = cardEls.get(w.id);
    if (!entry) {
      const el = document.createElement("li");
      el.className = "work-card";
      el.dataset.id = w.id;
      el.innerHTML = `<button type="button" class="work-open">
        <div class="frame"><div class="thumb"><img alt="" decoding="async"><span class="ph">${ICON.image}썸네일이 없어요</span></div>
          <span class="frame-rank" hidden></span>
          <span class="frame-tag" hidden>${ICON.starFill}투표함</span></div>
        <div class="label"></div></button>`;
      entry = { el, sig: "", ver: "" };
      cardEls.set(w.id, entry);
    }
    const no = workNo(w, w.id, S.works);
    const sig = JSON.stringify([w.title, w.name, w.cls, w.num, w.scope, !!w.anon, no, c.total, commentCount(w.id), mine, !!S.hidden[w.id], w.hall]);
    if (entry.sig !== sig) {
      $(".label", entry.el).innerHTML = cardLabel(w, c, voted, mine, no);
      const who = isAnon(w) ? artistName(w) : `${w.cls}반 ${w.name}`;
      const rankEl = $(".frame-rank", entry.el);
      rankEl.hidden = !w.hall;
      rankEl.className = `frame-rank${w.hall && w.hall.rank <= 3 ? " r" + w.hall.rank : ""}`;
      rankEl.textContent = w.hall ? `${w.hall.tied ? "공동 " : ""}${w.hall.rank}위` : "";
      $(".work-open", entry.el).setAttribute("aria-label", `${w.hall ? `${w.hall.tied ? "공동 " : ""}${w.hall.rank}위, ${w.hall.score ? `${w.hall.score}점, ` : ""}` : ""}${who}, ${w.title}${isClassOnly(w) ? ", 우리반만 보는 작품" : ""}${mine ? ", 내 작품" : ""}, 반응 ${c.total}개, 댓글 ${commentCount(w.id)}개`);
      entry.el.classList.toggle("is-mine", mine);
      entry.sig = sig;
    }
    $(".frame-tag", entry.el).hidden = !voted;
    const ver = String(w.updatedAt || 0);
    if (entry.ver !== ver) {
      const t = $(".thumb", entry.el);
      t.className = "thumb";
      t.dataset.uid = w.id;
      t.dataset.ver = ver;
      $("img", t).removeAttribute("src");
      $("img", t).alt = `${w.title} 화면`;
      thumbs.observe(t);
      entry.ver = ver;
    }
    keep.add(w.id);
    if (grid.children[i] !== entry.el) grid.insertBefore(entry.el, grid.children[i] || null);
  });
  for (const [id, entry] of cardEls) if (!keep.has(id)) { entry.el.remove(); cardEls.delete(id); }
}

$("#grid").addEventListener("click", (e) => {
  if (e.target.closest('[data-act="upload"]')) return openUpload();
  const card = e.target.closest(".work-card:not(.skeleton)");
  if (card) openDetail(card.dataset.id);
});
$("#uploadBtn").addEventListener("click", () => openUpload());

/* ================= 작품 자세히 ================= */
const detail = $("#detail");
let reportsUnsub = null;
wireDialog(detail, {
  onClose() {
    reportsUnsub && reportsUnsub();
    reportsUnsub = null;
    const id = S.openId;
    S.openId = null;
    const card = cardEls.get(id);
    card && $(".work-open", card.el).focus({ preventScroll: true });
  },
});

function openDetail(id) {
  const w = S.works && S.works[id];
  if (!w || !canSee({ id, ...w })) return;
  S.openId = id;
  S.reports = {};
  const url = cleanUrl(w.url);
  const safeUrl = /^https:\/\//i.test(url) ? url : "";
  detail.innerHTML = `
    <div class="sheet-head">
      ${workBadge(w)}<span class="work-no">${workNo(w, id, S.works)}</span>
      <button type="button" class="icon-btn" data-close aria-label="닫기">${ICON.close}</button>
    </div>
    <div class="sheet-body">
      <div class="detail-grid">
        <div class="detail-main">
          <div class="frame frame--lg"><div class="thumb" data-uid="${esc(id)}" data-ver="${esc(w.updatedAt || 0)}"><img alt="${esc(w.title)} 화면"><span class="ph">${ICON.image}썸네일이 없어요</span></div></div>
          <div class="detail-label">
            <h2 class="detail-title" id="dTitle">${esc(w.title)}</h2>
            <p class="detail-artist">${esc(artistLine(w))}</p>
            ${isAnon(w) && isMine(id) ? `<p class="detail-scope">${ICON.lock}익명으로 올린 내 작품이에요. 누가 만들었는지는 선생님만 알아요</p>` : ""}
            ${isClassOnly(w) ? `<p class="detail-scope">${ICON.lock}${w.cls}반 친구들과 선생님만 볼 수 있는 작품이에요</p>` : ""}
            ${w.desc ? `<p class="detail-desc">${esc(w.desc)}</p>` : ""}
          </div>
        </div>
        <div class="detail-side">
          <section aria-labelledby="dStickerTitle">
            <h3 class="section-title" id="dStickerTitle">${S.guest ? "받은 스티커" : "스티커 붙이기"}</h3>
            <div class="stickers" id="dStickers"></div>
          </section>
          <section aria-labelledby="dCommentTitle">
            <h3 class="section-title" id="dCommentTitle">응원 댓글 <span class="n" id="dCommentN"></span></h3>
            <form class="comment-form" id="dForm" novalidate>
              <div class="field-wrap">
                <input id="dInput" maxlength="${COMMENT_MAX}" placeholder="따뜻한 응원을 남겨 주세요" aria-label="응원 댓글" aria-describedby="dErr" autocomplete="off" enterkeyhint="send">
                <div class="form-note"><span class="err" id="dErr" role="alert"></span><span class="num" id="dCount">0/${COMMENT_MAX}</span></div>
              </div>
              <button type="submit" class="dt-btn dt-btn--weak" id="dSend">남기기</button>
            </form>
            <p class="vote-hint comment-note">댓글은 친구들에게 '익명의 관람객'으로 보여요. 선생님은 누가 썼는지 볼 수 있어요.</p>
            <ul class="comments" id="dComments"></ul>
          </section>
        </div>
      </div>
    </div>
    <div class="sheet-foot detail-foot">
      <p class="vote-hint" id="dVoteHint"></p>
      <div class="detail-actions">
        <a class="dt-btn dt-btn--primary dt-btn--l" ${safeUrl ? `href="${esc(safeUrl)}"` : 'aria-disabled="true"'} target="_blank" rel="noopener noreferrer">웹앱 열어보기${ICON.external}</a>
        <button type="button" class="dt-btn dt-btn--outline dt-btn--l" id="dVote"></button>
      </div>
    </div>`;
  thumbs.paintNow($(".thumb", detail));
  $("#dVote").addEventListener("click", () => (isMine(id) ? editFromDetail(id) : toggleVote(id)));
  $("#dStickers").addEventListener("click", (e) => {
    const b = e.target.closest(".sticker");
    if (b) toggleReaction(id, b.dataset.key);
  });
  $("#dInput").addEventListener("input", (e) => {
    $("#dCount").textContent = `${e.target.value.length}/${COMMENT_MAX}`;
    $("#dErr").textContent = "";
  });
  $("#dForm").addEventListener("submit", (e) => { e.preventDefault(); sendComment(id); });
  $("#dComments").addEventListener("click", (e) => {
    const del = e.target.closest("[data-del]");
    const rep = e.target.closest("[data-report]");
    if (del) deleteComment(id, del.dataset.del);
    if (rep) reportComment(id, rep.dataset.report);
  });
  reportsUnsub = db.listen("reports/" + id, (v) => { S.reports = v || {}; renderComments(); });
  renderDetailLive();
  tickCooldown();
  detail.showModal();
  $(".sheet-body", detail).scrollTop = 0;
}

function renderDetailLive() {
  const id = S.openId;
  if (!id || !detail.open && !$("#dVote")) return;
  const w = S.works && S.works[id];
  if (!w || (S.hidden[id] && !isMine(id)) || !canSee({ id, ...w })) {
    if (detail.open) { detail.close(); toast("이 작품은 지금 볼 수 없어요"); }
    return;
  }
  // 투표 버튼
  const s = S.settings;
  const mine = isMine(id);
  const votes = validVotes();
  const voted = votes.includes(id);
  const vb = $("#dVote");
  vb.className = `dt-btn dt-btn--l ${mine ? "dt-btn--outline" : voted ? "vote-btn is-voted" : "vote-btn"}`;
  if (mine) vb.removeAttribute("aria-pressed"); else vb.setAttribute("aria-pressed", String(voted));
  vb.disabled = mine ? !s.submitOpen : !s.votingOpen;
  vb.innerHTML = mine ? `${ICON.edit}내 작품 고치기` : voted ? `${ICON.starFill}투표했어요` : `${ICON.star}투표하기`;
  $("#dVoteHint").textContent = S.guest ? "구경용 화면이라 보기만 할 수 있어요."
    : mine
    ? (s.submitOpen ? "제목, 소개, 링크, 스크린샷을 고칠 수 있어요. 내 작품에는 투표할 수 없어요." : "지금은 작품을 고칠 수 없어요. 내 작품에는 투표할 수 없어요.")
    : !s.votingOpen ? "지금은 투표 시간이 아니에요."
    : voted ? "한 번 더 누르면 투표를 취소해요."
    : "마음에 드는 작품이라면 몇 개든 투표할 수 있어요.";

  // 스티커
  const r = S.reactions[id] || {};
  const c = countReactions(r);
  $("#dStickers").innerHTML = REACTIONS.map(({ key, label }) => {
    const on = !!(r[key] && r[key][uid()]);
    return `<button type="button" class="sticker" ${S.guest ? "disabled" : ""} data-key="${key}" aria-pressed="${on}" aria-label="${label} ${c[key]}개">${ICON[key]}<span>${label}</span><span class="count">${fmt(c[key])}</span></button>`;
  }).join("");

  // 댓글 쓰기 가능 여부
  const input = $("#dInput");
  input.disabled = !s.commentsOpen;
  input.placeholder = s.commentsOpen ? "따뜻한 응원을 남겨 주세요" : "지금은 댓글을 쓸 수 없어요";
  tickCooldown();
  renderComments();
}

function renderComments() {
  const id = S.openId;
  const ul = $("#dComments");
  if (!id || !ul) return;
  const me = uid();
  const hideN = Number(S.settings.reportHideCount) || 3;
  const list = Object.entries(S.comments[id] || {})
    .map(([cid, c]) => ({ cid, ...c }))
    .sort((a, b) => (b.ts || 0) - (a.ts || 0));
  $("#dCommentN").textContent = list.length ? `${list.length}개` : "";
  if (!list.length) {
    ul.innerHTML = `<li class="vote-hint">아직 댓글이 없어요.${S.guest ? "" : " 첫 응원을 남겨 볼까요?"}</li>`;
    return;
  }
  ul.innerHTML = list.map((c) => {
    const reps = S.reports[c.cid] ? Object.keys(S.reports[c.cid]).length : 0;
    const hidden = reps >= hideN;
    const mine = c.uid === me;
    const reported = !!(S.reports[c.cid] && S.reports[c.cid][me]);
    let act = "";
    if (mine) act = `<button type="button" class="text-btn" data-del="${esc(c.cid)}">${ICON.trash}지우기</button>`;
    else if (!hidden) act = reported
      ? `<button type="button" class="text-btn" disabled>${ICON.flag}신고함</button>`
      : `<button type="button" class="text-btn" data-report="${esc(c.cid)}">${ICON.flag}신고</button>`;
    return `<li class="comment ${mine ? "is-mine" : ""} ${hidden ? "is-hidden" : ""}">
      <div class="comment-head"><span class="who">${mine ? "내 댓글" : "익명의 관람객"}</span><time datetime="${new Date(c.ts || 0).toISOString()}">${timeAgo(c.ts)}</time><span class="act">${act}</span></div>
      <p class="comment-text">${hidden ? "신고가 많아 가려진 댓글이에요" : esc(c.text)}</p></li>`;
  }).join("");
}

/* 자세히 보기에서 내 작품 고치기 */
function editFromDetail(id) {
  if (detail.open) detail.close();
  openUpload(id);
}

/* 투표 */
async function toggleVote(id) {
  if (!S.settings.votingOpen) return toast("지금은 투표 시간이 아니에요");
  if (isMine(id)) return toast("내 작품에는 투표할 수 없어요");
  const cur = validVotes();
  const has = cur.includes(id);
  const next = has ? cur.filter((x) => x !== id) : [...cur, id];
  const vb = $("#dVote");
  vb.disabled = true;
  try {
    await db.set("votes/" + uid(), next.length ? toVoteMap(next) : null);
    toast(has ? "투표를 취소했어요" : `투표했어요. 지금까지 ${next.length}개 작품에 투표했어요`);
  } catch (e) {
    toast(writeErrorText(e));
  } finally {
    renderDetailLive();
  }
}

/* 스티커 */
async function toggleReaction(id, key) {
  const on = !!(S.reactions[id] && S.reactions[id][key] && S.reactions[id][key][uid()]);
  try { await db.set(`reactions/${id}/${key}/${uid()}`, on ? null : true); }
  catch (e) { toast(writeErrorText(e)); }
}

/* 댓글 */
const cooldownKey = () => "gallery-last-comment-" + uid();
const cooldownLeft = () => {
  const last = Number(localStorage.getItem(cooldownKey()) || 0);
  return Math.max(0, Math.ceil((last + COMMENT_COOLDOWN_SEC * 1000 - Date.now()) / 1000));
};
let cooldownTimer;
function tickCooldown() {
  clearTimeout(cooldownTimer);
  const btn = $("#dSend");
  if (!btn) return;
  const left = cooldownLeft();
  btn.disabled = left > 0 || !S.settings.commentsOpen;
  btn.textContent = left > 0 ? `${left}초 뒤` : "남기기";
  if (left > 0) cooldownTimer = setTimeout(tickCooldown, 1000);
}
async function sendComment(id) {
  const input = $("#dInput"), err = $("#dErr"), btn = $("#dSend");
  const text = input.value.trim();
  const fail = (m) => { err.textContent = m; input.focus(); };
  if (!S.settings.commentsOpen) return fail("지금은 댓글을 쓸 수 없어요");
  if (!text) return fail("응원 한마디를 적어 주세요");
  if (text.length > COMMENT_MAX) return fail(`${COMMENT_MAX}자까지 쓸 수 있어요`);
  if (findBanned(text, S.banned)) return fail("쓰면 안 되는 말이 들어 있어요. 고운 말로 바꿔 주세요");
  const wait = cooldownLeft();
  if (wait > 0) return fail(`${wait}초 뒤에 다시 쓸 수 있어요`);
  btn.disabled = true;
  btn.setAttribute("aria-busy", "true");
  try {
    const key = db.newKey("comments/" + id);
    await db.set(`comments/${id}/${key}`, { uid: uid(), text, ts: db.TS });
    localStorage.setItem(cooldownKey(), String(Date.now()));
    input.value = "";
    $("#dCount").textContent = `0/${COMMENT_MAX}`;
    toast("응원을 남겼어요");
  } catch (e) {
    fail(writeErrorText(e));
  } finally {
    btn.removeAttribute("aria-busy");
    tickCooldown();
  }
}
async function deleteComment(id, cid) {
  const c = S.comments[id] && S.comments[id][cid];
  if (!c) return;
  try {
    await db.set(`comments/${id}/${cid}`, null);
    toast("댓글을 지웠어요", {
      action: "되돌리기",
      onAction: () => db.set(`comments/${id}/${cid}`, c).catch((e) => toast(writeErrorText(e))),
    });
  } catch (e) { toast(writeErrorText(e)); }
}
async function reportComment(id, cid) {
  try {
    await db.set(`reports/${id}/${cid}/${uid()}`, true);
    toast("신고했어요. 선생님이 확인할게요", {
      action: "되돌리기",
      onAction: () => db.set(`reports/${id}/${cid}/${uid()}`, null).catch(() => {}),
    });
  } catch (e) { toast(writeErrorText(e)); }
}

/* ================= 내 작품 올리기 ================= */
const upload = $("#upload");
let up = null; // { dirty, thumb }
upload.addEventListener("click", (e) => {
  if (e.target !== upload) return;
  // 입력하던 내용이 있으면 바깥을 눌러도 닫지 않고 흔들어 알린다
  if (up && up.dirty) shake();
  else upload.close();
});
upload.addEventListener("cancel", (e) => { if (up && up.dirty) { e.preventDefault(); shake(); } });
function shake() {
  upload.animate([{ transform: "translateX(0)" }, { transform: "translateX(-6px)" }, { transform: "translateX(6px)" }, { transform: "translateX(0)" }], { duration: 240 });
  toast("입력한 내용이 있어요. 닫으려면 닫기 버튼을 눌러 주세요");
}

function checkUrl(v) {
  let u;
  try { u = new URL(v); } catch { return { error: "링크를 다시 확인해 주세요. https:// 로 시작해야 해요" }; }
  if (u.protocol !== "https:") return { error: "https:// 로 시작하는 링크만 올릴 수 있어요" };
  if (v.length > 500) return { error: "링크가 너무 길어요. 공유 링크를 다시 복사해 주세요" };
  const h = u.hostname.toLowerCase();
  const ok = h === "g.co" || h === "goo.gle" || h === "google.com" || h.endsWith(".google.com") || h.endsWith(".usercontent.goog") || h.endsWith(".googleusercontent.com");
  return ok ? {} : { warn: "제미나이나 구글 사이트 링크가 아닌 것 같아요. 친구들이 열 수 있는 링크인지 한 번 더 확인해 주세요" };
}

// 작품을 다 올렸으면 내 작품 카드를 반짝여 알려 준다 (고치기는 카드를 눌러서)
function pointToMyWorks() {
  toast(`작품은 1명당 ${WORKS_PER_STUDENT}개까지예요. 고칠 작품을 누른 다음 '내 작품 고치기'를 눌러요`);
  S.cls = 0; S.query = ""; $("#search").value = "";
  sessionStorage.setItem("gallery-cls", "0");
  renderChrome();
  renderGrid();
  setTimeout(() => {
    const els = myWorks().map((w) => cardEls.get(w.id)).filter(Boolean).map((c) => c.el);
    if (!els.length) return;
    els[0].scrollIntoView({ block: "center", behavior: "smooth" });
    els.forEach((el) => { el.classList.add("is-flash"); setTimeout(() => el.classList.remove("is-flash"), 1600); });
  }, 250);
}

// id 를 주면 그 작품 고치기, 안 주면 빈 자리에 새 작품 올리기 (새 작품 id 는 무작위)
let opening = false;
async function openUpload(editId) {
  if (!S.works || upload.open || opening) return;
  if (!S.settings.submitOpen) return toast("지금은 작품을 올리거나 고칠 수 없어요");
  const editing = editId && isMine(editId) && S.works[editId] ? editId : null;
  const slot = editing ? null : freeSlot();
  if (!editing && !slot) return pointToMyWorks();
  const id = editing || newWorkId();
  const mine = editing ? S.works[editing] : null;
  // 익명 작품의 반·번호·이름은 작품 데이터에 없고, 나만 읽는 authors 에 있다
  let who = null;
  if (mine && isAnon(mine)) {
    opening = true;
    try { who = await db.get("authors/" + editing); } catch (e) { console.error(e); }
    finally { opening = false; }
    if (upload.open) return;
  }
  const count = myWorks().length;
  up = { id, slot, isNew: !editing, legacy: !!editing && isLegacyWorkId(editing), wasAnon: isAnon(mine), dirty: false, thumb: null, hasOldThumb: !!mine };
  const m = S.member || {};
  const first = myWorks().find((w) => !isAnon(w));
  const base = first || { cls: m.cls || "", num: m.num || "", name: (m.name || "").slice(0, NAME_MAX) };
  const v = mine ? { ...base, ...mine, ...(who || {}) } : { cls: base.cls, num: base.num, name: base.name, title: "", desc: "", url: "" };
  upload.innerHTML = `
    <div class="sheet-head"><h2 id="uTitle">${mine ? "내 작품 고치기" : count ? "작품 하나 더 올리기" : "내 작품 올리기"}</h2>
      <button type="button" class="icon-btn" id="uClose" aria-label="닫기">${ICON.close}</button></div>
    <form class="sheet-body form" id="uForm" novalidate>
      <p class="form-intro">작품은 1명당 ${WORKS_PER_STUDENT}개까지 올릴 수 있어요. ${mine ? "고친 내용은 바로 전시관에 반영돼요." : `올리면 바로 전시관에 걸리고 2학년 모두가 봐요. (${count + 1}번째 작품)`}</p>
      ${isClassOnly(mine) ? `<p class="scope-note">${ICON.lock}<span>지금은 우리 반만 보는 작품이에요. 저장하면 <strong>2학년 모두</strong>가 볼 수 있어요.</span></p>` : ""}
      <div class="field-row">
        <div class="field" data-f="cls"><label for="fCls">반</label>
          <select id="fCls" required><option value="">반 고르기</option>
            ${Array.from({ length: CLASS_COUNT }, (_, i) => `<option value="${i + 1}" ${Number(v.cls) === i + 1 ? "selected" : ""}>${i + 1}반</option>`).join("")}
          </select><p class="field-msg is-error"></p></div>
        <div class="field" data-f="num"><label for="fNum">번호</label>
          <input id="fNum" type="number" inputmode="numeric" min="1" max="${NUM_MAX}" value="${esc(v.num)}" placeholder="예: 7" required><p class="field-msg is-error"></p></div>
      </div>
      <div class="field" data-f="name"><label for="fName">이름</label>
        <input id="fName" maxlength="${NAME_MAX}" value="${esc(v.name)}" autocomplete="name" required><p class="field-msg is-error"></p></div>
      <div class="field" data-f="anon">
        <label class="check-row"><input type="checkbox" id="fAnon" ${isAnon(mine) ? "checked" : ""} aria-describedby="anonNote">
          <span><strong>반·번호·이름 숨기기 (익명으로 올리기)</strong>
          <span>친구들에게는 '익명의 작가'로 보여요. 누가 만들었는지는 선생님만 알 수 있어요.</span></span></label>
        <p class="field-msg is-warn" id="anonNote"></p></div>
      <div class="field" data-f="title"><label for="fTitle">작품 제목</label>
        <input id="fTitle" maxlength="${TITLE_MAX}" value="${esc(v.title)}" placeholder="예: 화산 폭발 시뮬레이터" required>
        <p class="field-help"><span class="field-msg is-error"></span><span class="counter" data-count="${TITLE_MAX}"></span></p></div>
      <div class="field" data-f="desc"><label for="fDesc">작품 소개</label>
        <textarea id="fDesc" maxlength="${DESC_MAX}" rows="3" placeholder="어떤 웹앱인지, 어떻게 쓰는지 짧게 알려 주세요">${esc(v.desc)}</textarea>
        <p class="field-help"><span class="field-msg is-error"></span><span class="counter" data-count="${DESC_MAX}"></span></p></div>
      <div class="field" data-f="url"><label for="fUrl">웹앱 링크</label>
        <input id="fUrl" type="url" inputmode="url" value="${esc(v.url)}" placeholder="https://gemini.google.com/share/..." autocapitalize="off" spellcheck="false" required>
        <p class="field-msg"></p></div>
      <div class="field" data-f="thumb"><span class="label-text" id="shotLabel">스크린샷</span>
        <label class="shot-picker ${mine ? "has-image" : ""}" id="shotPicker">
          <input type="file" accept="image/*" id="fShot" aria-labelledby="shotLabel">
          <img alt="" id="shotPreview" ${mine ? "" : "hidden"}>
          <span class="ph">${ICON.image}<strong>스크린샷 고르기</strong>웹앱 첫 화면을 캡처해서 올려 주세요</span>
          <span class="change">다른 사진 고르기</span>
        </label>
        <p class="field-help">위쪽을 기준으로 가로로 긴 모양(480×300)으로 잘라서 올려요.</p>
        <p class="field-msg is-error"></p></div>
      <div class="field" data-f="check">
        <label class="check-row"><input type="checkbox" id="fCheck">
          <span><strong>다른 사람도 열리는지 확인했어요</strong>
          <span>로그아웃한 창이나 친구 기기에서 링크를 열어 보세요. 공유를 켜야 친구들이 볼 수 있어요.</span></span></label>
        <p class="field-msg is-error"></p></div>
      ${mine ? `<div class="remove-line"><span>전시관에서 작품을 빼고 싶다면</span><button type="button" class="text-btn text-btn--danger" id="uRemove">${ICON.trash}작품 내리기</button></div>` : ""}
      <div id="removeArea"></div>
    </form>
    <div class="sheet-foot sheet-foot--pair">
      <button type="button" class="dt-btn dt-btn--weak dt-btn--l" id="uCancel">닫기</button>
      <button type="submit" form="uForm" class="dt-btn dt-btn--primary dt-btn--l" id="uSave">${mine ? "고친 내용 저장하기" : "전시하기"}</button>
    </div>`;

  if (mine) {
    thumbs.get(id, mine.updatedAt).then((d) => {
      if (d && !up.thumb) { $("#shotPreview").src = d; $("#shotPreview").hidden = false; }
      else if (!d) { $("#shotPicker").classList.remove("has-image"); up.hasOldThumb = false; }
    });
  }
  const form = $("#uForm");
  const anonHint = () => {
    const anon = $("#fAnon").checked;
    $("#anonNote").textContent = !anon ? ""
      : "제목·소개·스크린샷·웹앱 화면이나 링크 주소에 이름(별명)이 있으면 누군지 알 수 있어요."
        + (mine && !isAnon(mine) ? " 이름을 밝히고 올렸던 작품이라 그사이 본 친구는 알 수도 있어요." : "")
        + (up.legacy && !isAnon(mine) ? " 예전 방식으로 올린 작품이라 익명으로 바꾸면 지금까지 받은 스티커, 댓글, 투표는 없어져요." : "");
  };
  anonHint();
  $("#fAnon").addEventListener("change", anonHint);
  const counters = () => $$("[data-count]", form).forEach((c) => {
    const inp = c.closest(".field").querySelector("input, textarea");
    c.textContent = `${inp.value.length}/${c.dataset.count}`;
  });
  counters();
  form.addEventListener("input", (e) => {
    up.dirty = true;
    counters();
    const f = e.target.closest(".field");
    if (f && f.dataset.f !== "url" && f.dataset.f !== "anon") setMsg(f.dataset.f, "");
  });
  $("#fUrl").addEventListener("blur", () => {
    const val = cleanUrl($("#fUrl").value);
    if (val !== $("#fUrl").value) $("#fUrl").value = val;
    if (!val) return setMsg("url", "");
    const r = checkUrl(val);
    setMsg("url", r.error || r.warn || "", r.error ? "error" : "warn");
  });
  $("#fShot").addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setMsg("thumb", "");
    try {
      const data = await compressScreenshot(file);
      up.thumb = data;
      up.dirty = true;
      $("#shotPreview").src = data;
      $("#shotPreview").hidden = false;
      $("#shotPicker").classList.add("has-image");
    } catch {
      setMsg("thumb", "이 사진은 읽을 수 없어요. 다른 스크린샷을 골라 주세요");
    }
  });
  const close = () => { up.dirty = false; upload.close(); };
  $("#uClose").addEventListener("click", close);
  $("#uCancel").addEventListener("click", close);
  form.addEventListener("submit", (e) => { e.preventDefault(); saveWork(); });
  $("#uRemove") && $("#uRemove").addEventListener("click", askRemove);
  upload.showModal();
}

function setMsg(f, text, tone = "error") {
  const field = $(`.field[data-f="${f}"]`, upload);
  if (!field) return;
  const m = $(".field-msg", field);
  m.textContent = text;
  m.className = `field-msg ${tone === "warn" ? "is-warn" : "is-error"}`;
  field.classList.toggle("has-error", !!text && tone !== "warn");
}

async function saveWork() {
  if (!S.settings.submitOpen) return toast("지금은 작품을 올리거나 고칠 수 없어요");
  const val = (id) => $(id).value.trim();
  const data = {
    cls: Number(val("#fCls")), num: Number(val("#fNum")), name: val("#fName"),
    title: val("#fTitle"), desc: val("#fDesc"), url: cleanUrl(val("#fUrl")),
    scope: "all", // 모든 작품은 전학년 공개
  };
  const errs = {};
  if (!(data.cls >= 1 && data.cls <= CLASS_COUNT)) errs.cls = "반을 골라 주세요";
  if (!(Number.isInteger(data.num) && data.num >= 1 && data.num <= NUM_MAX)) errs.num = `번호는 1~${NUM_MAX} 사이로 적어 주세요`;
  if (!data.name) errs.name = "이름을 적어 주세요";
  else if (data.name.length > NAME_MAX) errs.name = `이름은 ${NAME_MAX}자까지 적을 수 있어요`;
  if (!data.title) errs.title = "작품 제목을 적어 주세요";
  if (data.desc.length > DESC_MAX) errs.desc = `소개는 ${DESC_MAX}자까지 쓸 수 있어요`;
  const u = data.url ? checkUrl(data.url) : { error: "웹앱 링크를 붙여 넣어 주세요" };
  if (u.error) errs.url = u.error;
  if (!up.thumb && !up.hasOldThumb) errs.thumb = "스크린샷을 골라 주세요";
  if (!$("#fCheck").checked) errs.check = "링크가 다른 사람에게도 열리는지 확인하고 체크해 주세요";
  for (const f of ["name", "title", "desc"]) {
    if (!errs[f] && findBanned(data[f], S.banned)) errs[f] = "쓰면 안 되는 말이 들어 있어요. 고운 말로 바꿔 주세요";
  }
  ["cls", "num", "name", "title", "desc", "thumb", "check"].forEach((f) => setMsg(f, errs[f] || ""));
  if (errs.url) setMsg("url", errs.url);
  else setMsg("url", u.warn || "", "warn");
  const first = Object.keys(errs)[0];
  if (first) {
    const field = $(`.field[data-f="${first}"]`, upload);
    field.scrollIntoView({ block: "center", behavior: "smooth" });
    const inp = field.querySelector("input, select, textarea");
    inp && inp.focus({ preventScroll: true });
    return;
  }
  // 고치는 사이에 선생님이 익명으로 바꾼 작품이면, 이 창의 이름으로 덮어쓰지 않는다
  if (!up.isNew && (!S.works[up.id] || isAnon(S.works[up.id]) !== up.wasAnon)) {
    up.dirty = false;
    upload.close();
    return toast("그사이 작품이 바뀌었어요. 작품을 다시 열어서 고쳐 주세요");
  }
  const btn = $("#uSave");
  btn.disabled = true;
  btn.setAttribute("aria-busy", "true");
  // 익명이면 친구들이 읽는 작품 데이터에 반·번호·이름을 넣지 않는다
  const anon = $("#fAnon").checked;
  const ident = { cls: data.cls, num: data.num, name: data.name };
  const pub = {
    title: data.title, desc: data.desc, url: data.url, scope: data.scope, updatedAt: db.TS,
    ...(anon ? { anon: true } : ident),
  };
  let wid = up.id;
  const isNew = up.isNew;
  try {
    const updates = {};
    if (up.legacy && anon) {
      // 예전 방식 작품(계정 id)을 익명으로 바꾸면 새 무작위 id 로 옮긴다. 계정 id 로는 누구인지 이어 맞출 수 있어서
      const k = String(slotIds(uid()).indexOf(wid) + 1); // 옮기는 예전 작품의 자리를 그대로 쓴다
      if (k === "0") throw new Error("NO_SLOT");
      const nid = newWorkId();
      const oldThumb = up.thumb || (await db.get("thumbs/" + wid));
      Object.assign(updates, {
        ["owners/" + nid]: uid(), [`mine/${uid()}/${k}`]: nid, ["works/" + nid]: pub, ["authors/" + nid]: ident,
        ["works/" + wid]: null, ["thumbs/" + wid]: null,
      });
      if (oldThumb) updates["thumbs/" + nid] = oldThumb;
      wid = nid;
    } else if (up.legacy) {
      updates["works/" + wid] = pub;
      if (up.thumb) updates["thumbs/" + wid] = up.thumb;
    } else {
      if (isNew) Object.assign(updates, { ["owners/" + wid]: uid(), [`mine/${uid()}/${up.slot}`]: wid });
      updates["works/" + wid] = pub;
      updates["authors/" + wid] = ident;
      if (up.thumb) updates["thumbs/" + wid] = up.thumb;
    }
    await db.update(updates);
    up.dirty = false;
    upload.close();
    toast((isNew ? "작품을 전시했어요." : "고친 내용을 저장했어요.") + (anon ? " 친구들에게는 '익명의 작가'로 보여요." : ""));
    S.cls = 0; S.query = ""; $("#search").value = "";
    sessionStorage.setItem("gallery-cls", "0");
    renderChrome();
    renderGrid();
    setTimeout(() => {
      const c = cardEls.get(wid);
      if (!c) return;
      c.el.scrollIntoView({ block: "center", behavior: "smooth" });
      c.el.classList.add("is-flash");
      setTimeout(() => c.el.classList.remove("is-flash"), 1600);
    }, 250);
  } catch (e) {
    toast(writeErrorText(e));
  } finally {
    btn.disabled = false;
    btn.removeAttribute("aria-busy");
  }
}

function askRemove() {
  const area = $("#removeArea");
  area.innerHTML = `<div class="inline-confirm" role="alertdialog" aria-labelledby="rmText">
    <p id="rmText"><strong>작품을 전시관에서 내릴까요?</strong><br>내린 작품은 친구들에게 보이지 않아요.</p>
    <div class="row"><button type="button" class="dt-btn dt-btn--weak" id="rmNo">닫기</button>
    <button type="button" class="dt-btn dt-btn--critical" id="rmYes">작품 내리기</button></div></div>`;
  area.scrollIntoView({ block: "center", behavior: "smooth" });
  $("#rmNo").addEventListener("click", () => (area.innerHTML = ""));
  $("#rmNo").focus({ preventScroll: true });
  $("#rmYes").addEventListener("click", async () => {
    $("#rmYes").disabled = true;
    try {
      const upd = { ["works/" + up.id]: null, ["thumbs/" + up.id]: null };
      if (!up.legacy) {
        upd["authors/" + up.id] = null;
        upd["owners/" + up.id] = null;
        for (const k of SLOT_KEYS) if (S.mine[k] === up.id) upd[`mine/${uid()}/${k}`] = null;
      }
      await db.update(upd);
      up.dirty = false;
      upload.close();
      toast("작품을 내렸어요");
    } catch (e) {
      toast(writeErrorText(e));
      $("#rmYes").disabled = false;
    }
  });
}
