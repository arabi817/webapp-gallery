// 교실 TV 화면: 작품 슬라이드쇼 + 실시간 투표 TOP 10 + 학생 접속 QR
import { isDemo, CLASS_COUNT, REACTIONS } from "./config.js";
import { createBackend } from "./backend.js";
import {
  $, $$, esc, fmt, ICON, mountDemoBanner, workNo, clsBadge, countReactions, assignRanks, scoreWorks, ownerOf, isClassOnly,
  createThumbLoader, bindGate, isAnon, artistName, artistLine, workBadge,
} from "./common.js";

mountDemoBanner("예시 모드예요. 이 기기에만 저장되고, 선생님 계정으로 들어가요.");
if (isDemo) {
  $("[data-signin]").textContent = "예시 선생님으로 로그인하기";
  $("#gateNote").textContent = "예시 모드에서는 로그인 없이 둘러볼 수 있어요";
}

const backend = await createBackend({ demoRole: "teacher" });
const { db, auth } = backend;
const thumbs = createThumbLoader(db);

const D = { works: {}, hidden: {}, reactions: {}, votes: {}, settings: {}, owners: {}, hall: {} };
const T = {
  cls: Number(localStorage.getItem("tv-cls") || 0),
  speed: Number(localStorage.getItem("tv-speed") || 10),
  playing: true,
  hideRank: localStorage.getItem("tv-hide-rank") === "1",
  id: null,
  elapsed: 0,
  last: 0,
  loaded: false,
};
let unsubs = [];

bindGate({ backend, gate: $("#gate"), app: $("#app"), requireAdmin: true, onSignedIn: start, onSignedOut: stop });

/* ================= 시작 ================= */
const got = new Set(); // 받은 자료. 점수 비공개인지 알기 전에 점수가 비치지 않게 순위판은 다 받은 뒤에 그린다
function start() {
  document.body.classList.add("is-live");
  const keys = ["works", "hidden", "reactions", "votes", "settings", "owners", "hall"];
  unsubs = keys.map((k) => db.listen(k, (v) => {
    D[k] = v || {};
    got.add(k);
    if (k === "works") T.loaded = true;
    schedule();
  }, (e) => console.error(e)));
  makeQR();
  requestAnimationFrame(loop);
}
function stop() { unsubs.forEach((u) => u && u()); unsubs = []; got.clear(); }

let raf = 0;
function schedule() {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(() => { renderSlide(false); renderBoard(); });
}

/* ================= 슬라이드 목록 ================= */
function slides() {
  return Object.entries(D.works || {})
    .map(([id, w]) => ({ id, ...w }))
    .filter((w) => !D.hidden[w.id] && (!T.cls || w.cls === T.cls) && (!isClassOnly(w) || w.cls === T.cls))
    .sort((a, b) => isAnon(a) - isAnon(b) || (a.cls || 99) - (b.cls || 99) || (a.num || 99) - (b.num || 99));
}
function currentIndex(list) {
  const i = list.findIndex((w) => w.id === T.id);
  return i < 0 ? 0 : i;
}
function go(step) {
  const list = slides();
  if (!list.length) return;
  const i = (currentIndex(list) + step + list.length) % list.length;
  T.id = list[i].id;
  T.elapsed = 0;
  renderSlide(true);
}

/* ================= 슬라이드 그리기 ================= */
let shownSig = "";
function renderSlide(animate) {
  const list = slides();
  const slide = $("#slide");
  if (!list.length) {
    T.id = null;
    shownSig = "";
    $("#slideCount").textContent = "";
    $("#slideLabel").innerHTML = "";
    slide.classList.add("is-empty-state");
    $(".slide-frame", slide).innerHTML = `<div class="slide-empty"><h2>${T.loaded ? (T.cls ? T.cls + "반 작품이 아직 없어요" : "아직 전시된 작품이 없어요") : "작품을 불러오는 중이에요"}</h2><p>오른쪽 QR을 찍어 작품을 올려 주세요</p></div>`;
    return;
  }
  if (slide.classList.contains("is-empty-state")) {
    slide.classList.remove("is-empty-state");
    $(".slide-frame", slide).innerHTML = `<div class="frame"><div class="thumb" id="slideThumb"><img alt=""><span class="ph"></span></div></div>`;
  }
  const i = currentIndex(list);
  const w = list[i];
  T.id = w.id;
  $("#slideCount").textContent = `${i + 1} / ${list.length}`;
  const r = countReactions(D.reactions[w.id]);
  const sig = JSON.stringify([w.id, w.title, w.name, w.desc, w.cls, w.num, w.updatedAt, r, !!w.anon]);
  if (sig === shownSig) return;
  const changedWork = !shownSig || JSON.parse(shownSig)[0] !== w.id || JSON.parse(shownSig)[6] !== w.updatedAt;
  shownSig = sig;

  const paint = () => {
    $("#slideLabel").innerHTML = `<div>
        <div class="label-top">${workBadge(w)}<span class="work-no">${workNo(w, w.id, D.works)}</span></div>
        <h1 class="slide-title">${esc(w.title)}</h1>
        <p class="slide-artist">${esc(artistLine(w))}</p>
        ${w.desc ? `<p class="slide-desc">${esc(w.desc)}</p>` : ""}
      </div>
      <div class="slide-react">
        <div class="total">${fmt(r.total)}<small>스티커</small></div>
        <div class="kinds">${REACTIONS.map((x) => `<span>${ICON[x.key]}<span class="sr-only">${x.label}</span>${r[x.key]}</span>`).join("")}</div>
      </div>`;
    if (changedWork) {
      const t = $("#slideThumb");
      t.className = "thumb";
      t.dataset.uid = w.id;
      t.dataset.ver = String(w.updatedAt || 0);
      $("img", t).removeAttribute("src");
      $("img", t).alt = `${w.title} 화면`;
      thumbs.paintNow(t);
      // 다음 작품 썸네일을 미리 받아 둔다
      const n = list[(i + 1) % list.length];
      thumbs.get(n.id, n.updatedAt);
    }
  };
  if (animate && changedWork && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    slide.classList.add("is-changing");
    setTimeout(() => { paint(); slide.classList.remove("is-changing"); }, 250);
  } else paint();
}

/* ================= 진행 막대와 자동 넘기기 ================= */
function loop(now) {
  const dt = T.last ? Math.min(now - T.last, 200) : 0;
  T.last = now;
  if (T.playing && T.id) {
    T.elapsed += dt;
    if (T.elapsed >= T.speed * 1000) go(1);
  }
  $("#prog").style.width = T.id ? `${Math.min(100, (T.elapsed / (T.speed * 1000)) * 100)}%` : "0%";
  requestAnimationFrame(loop);
}

/* ================= 조작 ================= */
function setPlaying(on) {
  T.playing = on;
  const b = $("#playBtn");
  b.innerHTML = on ? ICON.pause : ICON.play;
  b.setAttribute("aria-label", on ? "멈추기" : "다시 넘기기");
}
setPlaying(true);
$("#prevBtn").innerHTML = ICON.left;
$("#nextBtn").innerHTML = ICON.right;
$("#fsBtn").innerHTML = ICON.expand;
$("#prevBtn").addEventListener("click", () => go(-1));
$("#nextBtn").addEventListener("click", () => go(1));
$("#playBtn").addEventListener("click", () => setPlaying(!T.playing));
$("#fsBtn").addEventListener("click", toggleFullscreen);
function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {});
}
document.addEventListener("fullscreenchange", () => {
  $("#fsBtn").setAttribute("aria-label", document.fullscreenElement ? "전체 화면 끝내기" : "전체 화면");
});
document.addEventListener("keydown", (e) => {
  if ($("#app").hidden) return;
  if (e.target.closest("select, input, textarea")) return;
  if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
  else if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
  else if (e.key === " " || e.code === "Space") {
    if (e.target.closest("button")) return; // 버튼 위에서는 버튼 동작을 따른다
    e.preventDefault(); setPlaying(!T.playing);
  } else if (e.key === "f" || e.key === "F") toggleFullscreen();
});

$("#clsSel").innerHTML = `<option value="0">전체</option>` + Array.from({ length: CLASS_COUNT }, (_, i) => `<option value="${i + 1}">${i + 1}반</option>`).join("");
$("#clsSel").value = String(T.cls);
$("#clsSel").addEventListener("change", (e) => {
  T.cls = Number(e.target.value);
  localStorage.setItem("tv-cls", T.cls);
  T.elapsed = 0;
  T.id = null;
  renderSlide(true);
  renderBoard();
  e.target.blur();
});
$$('#speedSeg input').forEach((r) => {
  r.checked = Number(r.value) === T.speed;
  r.addEventListener("change", () => {
    T.speed = Number(r.value);
    localStorage.setItem("tv-speed", T.speed);
    r.blur();
  });
});

/* ================= 투표 순위판 ================= */
function setHideRank(on) {
  T.hideRank = on;
  localStorage.setItem("tv-hide-rank", on ? "1" : "0");
  $("#hideRankBtn").innerHTML = on ? `${ICON.eye}순위 공개하기` : `${ICON.eyeOff}순위 가리기`;
  renderBoard();
}
$("#hideRankBtn").addEventListener("click", () => setHideRank(!T.hideRank));

function renderBoard() {
  const open = D.settings && D.settings.votingOpen !== false;
  const vs = $("#voteState");
  vs.className = "vote-state" + (open ? "" : " is-off");
  vs.innerHTML = `<i aria-hidden="true"></i>${open ? "투표 중" : "투표 마감"}`;
  $("#boardTitle").textContent = `${T.cls ? T.cls + "반 " : ""}투표 + 스티커 TOP 10`;
  if (!$("#hideRankBtn").innerHTML) $("#hideRankBtn").innerHTML = T.hideRank ? `${ICON.eye}순위 공개하기` : `${ICON.eyeOff}순위 가리기`;

  const voters = Object.values(D.votes || {}).filter((v) => v && Object.keys(v).length).length;
  const ol = $("#rankList");
  ol.className = "rank-list";
  if (!["works", "hidden", "reactions", "votes", "settings", "owners", "hall"].every((k) => got.has(k))) { ol.innerHTML = ""; return; }
  if (T.hideRank) {
    ol.innerHTML = `<li class="rank-hidden">${ICON.lock}<strong>순위는 발표 때 공개해요</strong><span>지금까지 ${fmt(voters)}명이 투표했어요</span></li>`;
    return;
  }
  // 투표를 닫으면 전체 순위는 명예의 전당에 멈춰 둔 점수를 쓴다 (학생 화면과 같게)
  // 점수를 비공개로 했으면 TV 에도 순위만 보여 준다 (그때 hall/items 는 점수가 아니라 순위에 맞춘 수다)
  const hide = !!(D.hall.items && D.hall.hideVotes);
  const frozen = !open && !T.cls && D.hall.items;
  const pts = scoreWorks(D.works, D.votes, D.reactions, (id) => D.owners[id] || ownerOf(id));
  let rows = Object.entries(D.works || {})
    .filter(([id, w]) => !D.hidden[id] && (!isClassOnly(w) || w.cls === T.cls))
    .map(([id, w]) => ({ id, ...w, score: frozen ? D.hall.items[id] || 0 : pts[id].score, react: countReactions(D.reactions[id]).total }));
  if (T.cls) rows = rows.filter((r) => r.cls === T.cls);
  rows = rows.filter((r) => r.score > 0).sort((a, b) => b.score - a.score || b.react - a.react || (a.cls || 99) - (b.cls || 99) || (a.num || 99) - (b.num || 99));
  assignRanks(rows, "score");
  rows = rows.filter((r) => r.rank <= 10); // 10위가 공동이면 함께 보여 준다 (학생 화면과 같게)
  if (!rows.length) {
    ol.innerHTML = `<li class="rank-empty">아직 점수가 없어요. 첫 투표와 스티커를 기다리고 있어요.</li>`;
    return;
  }
  const max = rows[0].score || 1;
  ol.classList.toggle("is-hide", hide);
  ol.innerHTML = rows.map((r) => `<li class="rank-item ${r.rank <= 3 ? "top" : ""}">
      <span class="medal ${r.rank <= 3 ? "r" + r.rank : ""}" aria-label="${r.rank}위${r.tied ? " 공동" : ""}">${r.rank}</span>
      <span class="rank-name">${esc(r.title)}<small>${isAnon(r) ? esc(artistName(r)) : `${r.cls}반 ${esc(r.name)}`}</small></span>
      ${hide ? "" : `<span class="rank-votes">${r.score}<small>점</small></span>
      <span class="rank-bar"><i style="width:${Math.max(4, Math.round((r.score / max) * 100))}%"></i></span>`}
    </li>`).join("");
  fitBoard(ol);
}
// 자리가 모자라면 먼저 촘촘하게 놓고, 그래도 넘치면 아래 작품을 빼고 몇 개가 더 있는지 적는다
function fitBoard(ol) {
  const over = () => ol.scrollHeight > ol.clientHeight + 1 && getComputedStyle(ol).overflowY === "hidden";
  if (!over()) return;
  ol.classList.add("is-dense");
  if (!over()) return;
  const more = document.createElement("li");
  more.className = "rank-more";
  ol.append(more);
  const cut = [];
  do {
    const li = more.previousElementSibling;
    cut.push($(".medal", li).textContent);
    li.remove();
    const tied = cut.every((n) => n === cut[0]) && $(".medal", more.previousElementSibling).textContent === cut[0];
    more.textContent = `${tied ? `공동 ${cut[0]}위 ` : ""}작품 ${cut.length}개가 더 있어요`;
  } while (over() && ol.children.length > 2);
}
let fitTimer = 0;
addEventListener("resize", () => { clearTimeout(fitTimer); fitTimer = setTimeout(() => { if (!$("#app").hidden) renderBoard(); }, 150); });

/* ================= 학생 접속 QR ================= */
function makeQR() {
  const url = new URL("index.html", location.href).href;
  $("#qrUrl").textContent = url.replace(/^https?:\/\//, "");
  const draw = () => {
    if (!window.QRCode) return setTimeout(draw, 200);
    $("#qr").innerHTML = "";
    new window.QRCode($("#qr"), { text: url, width: 256, height: 256, colorDark: "#15131c", colorLight: "#ffffff", correctLevel: window.QRCode.CorrectLevel.M });
  };
  draw();
}
