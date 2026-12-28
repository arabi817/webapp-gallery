// 관리자 화면
import { isDemo, CLASS_COUNT, REACTIONS, DEFAULT_SETTINGS, DEFAULT_BANNED_WORDS } from "./config.js";
import { createBackend } from "./backend.js";
import {
  $, $$, esc, fmt, ICON, mountDemoBanner, toast, confirmDialog, parseBannedWords, workNo, clsBadge,
  clockText, countReactions, assignRanks, tallyVotes, createThumbLoader, bindGate, downloadCSV,
  voteIds, isClassOnly, SCOPE_LABEL, normCode, CODE_RE, classCode, cleanUrl, ownerOf, isAnon,
  isLegacyWorkId, newWorkId, slotIds, SLOT_KEYS, HALL_TOP, hallRows, scoreWorks, newGuestKey, guestUrl,
} from "./common.js";

mountDemoBanner("예시 모드예요. 이 기기에만 저장되고, 선생님 계정으로 들어가요.");
if (isDemo) {
  $("[data-signin]").textContent = "예시 선생님으로 로그인하기";
  $("#gateNote").textContent = "예시 모드에서는 로그인 없이 둘러볼 수 있어요";
}

const backend = await createBackend({ demoRole: "teacher" });
const { db, auth } = backend;
const thumbs = createThumbLoader(db);

const D = { settings: null, secret: {}, members: {}, users: {}, works: {}, hidden: {}, reactions: {}, votes: {}, comments: {}, reports: {}, owners: {}, authors: {}, mine: {}, hall: null, guests: {} };
const loaded = new Set(); // 한 번이라도 받아 온 데이터
let hallTimer = 0; // 명예의 전당 새 순위 올리기 예약
const UI = {
  tab: "comments", cFilter: "all", cQuery: "", cSel: null,
  wClass: 0, wQuery: "", wSel: null, vClass: 0, bannedDirty: false, codeDirty: false,
};
let unsubs = [];

bindGate({ backend, gate: $("#gate"), app: $("#app"), requireAdmin: true, onSignedIn: start, onSignedOut: stop });
$("#logoutBtn").addEventListener("click", () => auth.signOut());

async function start(user) {
  $("#meEmail").textContent = user.email;
  $("#demoArea").hidden = !isDemo;
  // 처음 로그인할 때 settings가 없으면 기본값을 만든다
  try {
    const s = await db.get("settings");
    if (!s) await db.set("settings", { ...DEFAULT_SETTINGS });
    else {
      const missing = Object.fromEntries(Object.entries(DEFAULT_SETTINGS).filter(([k]) => s[k] === undefined).map(([k, v]) => ["settings/" + k, v]));
      if (Object.keys(missing).length) await db.update(missing);
    }
  } catch (e) {
    console.error(e);
    toast("설정을 불러오지 못했어요. 보안 규칙의 관리자 이메일을 확인해 주세요");
  }
  const keys = ["settings", "secret", "members", "users", "works", "hidden", "reactions", "votes", "comments", "reports", "owners", "authors", "mine", "hall", "guests"];
  // syncHall 은 이 창이 가려져 있어도 돌아야 해서 화면 그리기(schedule)와 따로 부른다
  unsubs = keys.map((k) => db.listen(k, (v) => { loaded.add(k); D[k] = k === "settings" ? { ...DEFAULT_SETTINGS, ...(v || {}) } : v || {}; schedule(); syncHall(); },
    (e) => { console.error(e); $("#summaryText").textContent = "데이터를 불러오지 못했어요. 보안 규칙에 선생님 이메일이 들어 있는지 확인해 주세요."; }));
  selectTab(location.hash.slice(1) || "comments");
}
function stop() { unsubs.forEach((u) => u && u()); unsubs = []; loaded.clear(); clearTimeout(hallTimer); hallTimer = 0; }

let raf = 0;
function schedule() {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(renderAll);
}
function renderAll() {
  if (!D.settings) return;
  renderSummary();
  if (UI.tab === "comments") renderComments();
  if (UI.tab === "works") renderWorks();
  if (UI.tab === "votes") renderVotes();
  if (UI.tab === "settings") renderSettings();
}

/* ================= 탭 ================= */
function selectTab(tab) {
  if (!["comments", "works", "votes", "settings"].includes(tab)) tab = "comments";
  UI.tab = tab;
  $$(".admin-tabs [data-tab]").forEach((b) => {
    const on = b.dataset.tab === tab;
    b.setAttribute("aria-selected", String(on));
    b.tabIndex = on ? 0 : -1;
  });
  $$(".panel").forEach((p) => (p.hidden = p.id !== "p-" + tab));
  history.replaceState(null, "", "#" + tab);
  renderAll();
}
$(".admin-tabs").addEventListener("click", (e) => {
  const b = e.target.closest("[data-tab]");
  if (b) selectTab(b.dataset.tab);
});

/* ================= 도우미 ================= */
// 학생은 입장할 때 적은 반, 번호, 이름(members)으로 알아본다. users 는 예전 구글 로그인 기록
const memberText = (m) => `${m.cls}반 ${m.num}번 ${m.name}`;
// 작품 주인: 새 작품은 owners(선생님만 읽음), 예전 작품은 작품 id 가 곧 계정 id
const ownerUid = (wid) => D.owners[wid] || ownerOf(wid);
// 선생님 화면용 작품: 익명 작품도 authors 에 적힌 반·번호·이름을 채워서 본다 (anon 표시는 그대로)
const full = (wid) => { const w = D.works[wid]; return w ? { ...w, ...(D.authors[wid] || {}) } : null; };
const workerText = (w) => (w && w.name ? `${w.cls}반 ${w.num}번 ${w.name}` : "이름 모름");
const anonTag = (w) => (isAnon(w) ? `<span class="tag tag--anon">익명</span>` : "");
function who(uid) {
  const w = D.works[uid], m = D.members[uid], u = D.users[uid];
  const label = w ? `${w.cls}반 ${w.num}번 ${w.name}` : m ? memberText(m) : (u && u.name) || "이름 모름";
  return { label, email: acctNote(uid) };
}
// 작품에 적은 이름과 입장할 때 적은 이름이 다를 때만 덧붙여 보여 준다
function acctNote(wid) {
  const w = full(wid), m = D.members[ownerUid(wid)], u = D.users[ownerUid(wid)];
  if (m) return w && memberText(m) !== workerText(w) ? `입장: ${memberText(m)}` : "";
  return (u && u.email) || "";
}
function acctFull(wid) {
  const m = D.members[ownerUid(wid)], u = D.users[ownerUid(wid)];
  if (m) return `${memberText(m)} (${clockText(m.joinedAt || 0)} 입장)`;
  return (u && u.email) || "";
}
function allComments() {
  const out = [];
  for (const [wid, cs] of Object.entries(D.comments || {})) {
    for (const [cid, c] of Object.entries(cs || {})) {
      const reps = D.reports[wid] && D.reports[wid][cid] ? Object.keys(D.reports[wid][cid]).length : 0;
      out.push({ wid, cid, ...c, reps });
    }
  }
  return out.sort((a, b) => (b.ts || 0) - (a.ts || 0));
}
const hideN = () => Number(D.settings.reportHideCount) || 3;
function writeError(e) {
  console.error(e);
  toast("저장하지 못했어요. 인터넷 연결과 보안 규칙을 확인해 주세요");
}

/* ================= 요약 한 문장 + 투표 참여 막대 ================= */
function renderSummary() {
  const works = Object.keys(D.works).length;
  const hiddenN = Object.keys(D.hidden).filter((w) => D.works[w]).length;
  const comments = allComments();
  const reported = comments.filter((c) => c.reps > 0).length;
  let reactions = 0;
  for (const w of Object.keys(D.works)) reactions += countReactions(D.reactions[w]).total;
  $("#summaryText").innerHTML =
    `작품 ${fmt(works)}개${hiddenN ? `(숨김 ${hiddenN}개)` : ""}, 댓글 ${fmt(comments.length)}개, 반응 ${fmt(reactions)}개가 모였어요.` +
    (reported ? ` <span class="warn">신고된 댓글 ${reported}개</span>를 확인해 주세요.` : "") +
    (Object.keys(codeMap()).length ? "" : ` <span class="warn">학생 입장 코드</span>를 아직 정하지 않았어요. 운영 설정에서 정해 주세요.`);
  $("#tabDot").hidden = !reported;
  const voters = Object.values(D.votes).filter((v) => v && Object.keys(v).length).length;
  const people = Math.max(Object.keys({ ...D.users, ...D.members }).length, voters);
  $("#voteRateText").textContent = `투표 참여 ${fmt(voters)} / ${fmt(people)}명`;
  const pct = people ? Math.round((voters / people) * 100) : 0;
  $("#voteRateBar i").style.width = pct + "%";
  $("#voteRateBar").setAttribute("aria-valuenow", pct);
  $("#voteRateBar").setAttribute("aria-valuemin", 0);
  $("#voteRateBar").setAttribute("aria-valuemax", 100);
}

/* ================= 댓글 관리 ================= */
function renderComments() {
  const all = allComments();
  const reported = all.filter((c) => c.reps > 0);
  $("#cAllN").textContent = all.length;
  $("#cRepN").textContent = reported.length;
  $$("[data-cfilter]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.cfilter === UI.cFilter)));
  let list = UI.cFilter === "reported" ? reported : all;
  const q = UI.cQuery.trim().toLowerCase();
  if (q) list = list.filter((c) => {
    const w = D.works[c.wid] || {};
    const a = who(c.uid);
    return [c.text, w.title, a.label, a.email].some((x) => String(x || "").toLowerCase().includes(q));
  });
  if (UI.cSel && !list.some((c) => c.wid + "/" + c.cid === UI.cSel)) UI.cSel = null;
  const ul = $("#cList");
  if (!list.length) {
    ul.innerHTML = `<li class="detail-empty">${q ? `'${esc(q)}'와 맞는 댓글이 없어요` : UI.cFilter === "reported" ? "신고된 댓글이 없어요" : "아직 댓글이 없어요"}</li>`;
    return;
  }
  const countBy = {};
  all.forEach((c) => (countBy[c.uid] = (countBy[c.uid] || 0) + 1));
  ul.innerHTML = list.map((c) => {
    const w = D.works[c.wid];
    const a = who(c.uid);
    const key = c.wid + "/" + c.cid;
    const hid = c.reps >= hideN();
    return `<li class="c-row ${UI.cSel === key ? "is-selected" : ""}" tabindex="0" data-key="${esc(key)}" aria-selected="${UI.cSel === key}">
      <div class="c-main"><p class="c-text">${esc(c.text)}</p>
        <p class="c-work">${w ? `${esc(workerText(full(c.wid)))}${isAnon(w) ? "(익명)" : ""}의 「${esc(w.title)}」` : "지운 작품"}</p></div>
      <div class="c-author"><span>${esc(a.label)}</span><span class="email">${esc(a.email)}</span></div>
      <span class="c-rep ${hid ? "is-hidden" : ""}">${c.reps ? `신고 ${c.reps}${hid ? " 가림" : ""}` : ""}</span>
      <time class="c-time">${clockText(c.ts || 0)}</time>
      <div class="c-actions">
        ${c.reps ? `<button type="button" class="dt-btn dt-btn--weak dt-btn--xs" data-act="unreport">신고 해제</button>` : ""}
        <button type="button" class="dt-btn dt-btn--weak dt-btn--xs" data-act="all">이 학생 댓글 모두 삭제 ${countBy[c.uid]}</button>
        <button type="button" class="dt-btn dt-btn--critical dt-btn--xs" data-act="delete">삭제</button>
      </div></li>`;
  }).join("");
}
$$("[data-cfilter]").forEach((b) => b.addEventListener("click", () => { UI.cFilter = b.dataset.cfilter; renderComments(); }));
$("#cSearch").addEventListener("input", (e) => { UI.cQuery = e.target.value; renderComments(); });
$("#cList").addEventListener("click", (e) => {
  const row = e.target.closest(".c-row");
  if (!row) return;
  const [wid, cid] = row.dataset.key.split("/");
  const act = e.target.closest("[data-act]");
  if (!act) {
    UI.cSel = UI.cSel === row.dataset.key ? null : row.dataset.key;
    $$(".c-row").forEach((r) => { const on = r.dataset.key === UI.cSel; r.classList.toggle("is-selected", on); r.setAttribute("aria-selected", String(on)); });
    return;
  }
  if (act.dataset.act === "delete") deleteComments([[wid, cid]], "댓글을 지웠어요");
  if (act.dataset.act === "all") {
    const uid = D.comments[wid][cid].uid;
    const mine = allComments().filter((c) => c.uid === uid).map((c) => [c.wid, c.cid]);
    deleteComments(mine, `${who(uid).label} 학생의 댓글 ${mine.length}개를 지웠어요`);
  }
  if (act.dataset.act === "unreport") unreport(wid, cid);
});
$("#cList").addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && e.target.classList.contains("c-row")) { e.preventDefault(); e.target.click(); }
});
async function deleteComments(pairs, msg) {
  const updates = {}, backup = {};
  for (const [w, c] of pairs) {
    updates[`comments/${w}/${c}`] = null;
    updates[`reports/${w}/${c}`] = null;
    backup[`comments/${w}/${c}`] = D.comments[w] && D.comments[w][c] ? D.comments[w][c] : null;
    backup[`reports/${w}/${c}`] = D.reports[w] && D.reports[w][c] ? D.reports[w][c] : null;
  }
  try {
    await db.update(updates);
    UI.cSel = null;
    toast(msg, { action: "되돌리기", onAction: () => db.update(backup).then(() => toast("되돌렸어요")).catch(writeError) });
  } catch (e) { writeError(e); }
}
async function unreport(w, c) {
  const backup = D.reports[w] && D.reports[w][c];
  try {
    await db.remove(`reports/${w}/${c}`);
    toast("신고를 해제했어요", { action: "되돌리기", onAction: () => db.set(`reports/${w}/${c}`, backup).catch(writeError) });
  } catch (e) { writeError(e); }
}

/* ================= 작품 관리 ================= */
$("#wClass").innerHTML = `<option value="0">전체 반</option>` + Array.from({ length: CLASS_COUNT }, (_, i) => `<option value="${i + 1}">${i + 1}반</option>`).join("");
$("#wClass").addEventListener("change", (e) => { UI.wClass = Number(e.target.value); renderWorks(); });
$("#wSearch").addEventListener("input", (e) => { UI.wQuery = e.target.value; renderWorks(); });

const scores = () => scoreWorks(D.works, D.votes, D.reactions, ownerUid);
function workRows() {
  const pts = scores();
  return Object.entries(D.works).map(([id, w]) => {
    const r = countReactions(D.reactions[id]);
    return { id, ...full(id), react: r, comments: Object.keys(D.comments[id] || {}).length, ...pts[id], hidden: !!D.hidden[id], email: acctNote(id), acct: acctFull(id) };
  });
}
// 우리반만 공개는 2026-12-23 에 없앴다. 그 전에 우리반만으로 올린 작품은 선생님이 익명으로 바꿔 전학년에 건다
const classOnlyIds = () => Object.keys(D.works).filter((id) => isClassOnly(D.works[id]));
$("#wScopeNote").addEventListener("click", () => {
  const ids = classOnlyIds();
  if (!ids.length) return;
  UI.wSel = ids[(ids.indexOf(UI.wSel) + 1) % ids.length];
  renderWorks();
  if (window.innerWidth < 1024) $("#wDetail").scrollIntoView({ behavior: "smooth", block: "start" });
});
const wRowEls = new Map();
function renderWorks() {
  const left = classOnlyIds().length;
  $("#wScopeNote").hidden = !left;
  $("#wScopeNote").innerHTML = left ? `${ICON.lock}<span>우리반만 보이는 작품이 <strong>${left}개</strong> 있어요. 눌러서 하나씩 보기</span>` : "";
  let rows = workRows().sort((a, b) => (a.cls || 99) - (b.cls || 99) || (a.num || 99) - (b.num || 99));
  if (UI.wClass) rows = rows.filter((r) => r.cls === UI.wClass);
  const q = UI.wQuery.trim().toLowerCase();
  if (q) rows = rows.filter((r) => [r.title, r.name, r.email, r.desc].some((x) => String(x || "").toLowerCase().includes(q)));
  const ul = $("#wList");
  if (!rows.length) {
    wRowEls.clear();
    ul.innerHTML = `<li class="detail-empty">${q ? `'${esc(q)}'와 맞는 작품이 없어요` : "아직 올라온 작품이 없어요"}</li>`;
  } else {
    ul.querySelectorAll(".detail-empty").forEach((e) => e.remove());
    const keep = new Set();
    rows.forEach((r, i) => {
      let ent = wRowEls.get(r.id);
      if (!ent) {
        const li = document.createElement("li");
        li.className = "w-row";
        li.tabIndex = 0;
        li.dataset.id = r.id;
        li.innerHTML = `<div class="mini-frame"><div class="thumb"><img alt="" decoding="async"><span class="ph"></span></div></div><div class="w-body"></div><div class="w-stats"></div>`;
        ent = { li, ver: "" };
        wRowEls.set(r.id, ent);
      }
      $(".w-body", ent.li).innerHTML = `<p class="w-title">${esc(r.title)}${anonTag(r)}${isClassOnly(r) ? `<span class="tag tag--scope">${ICON.lock}우리반만</span>` : ""}${r.hidden ? `<span class="tag tag--hidden">숨김</span>` : ""}</p>
        <p class="w-sub">${esc(workerText(r))} <span class="muted">${esc(r.email)}</span></p>`;
      $(".w-stats", ent.li).innerHTML = `<span>반응 <b>${r.react.total}</b></span><span>댓글 <b>${r.comments}</b></span><span>득표 <b>${r.votes}</b></span>`;
      ent.li.classList.toggle("is-selected", UI.wSel === r.id);
      ent.li.setAttribute("aria-selected", String(UI.wSel === r.id));
      const ver = String(r.updatedAt || 0);
      if (ent.ver !== ver) {
        const t = $(".thumb", ent.li);
        t.className = "thumb"; t.dataset.uid = r.id; t.dataset.ver = ver;
        thumbs.observe(t);
        ent.ver = ver;
      }
      keep.add(r.id);
      if (ul.children[i] !== ent.li) ul.insertBefore(ent.li, ul.children[i] || null);
    });
    for (const [id, ent] of wRowEls) if (!keep.has(id)) { ent.li.remove(); wRowEls.delete(id); }
  }
  renderWorkDetail();
}
$("#wList").addEventListener("click", (e) => {
  const li = e.target.closest(".w-row");
  if (!li) return;
  UI.wSel = li.dataset.id;
  renderWorks();
  if (window.innerWidth < 1024) $("#wDetail").scrollIntoView({ behavior: "smooth", block: "start" });
});
$("#wList").addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && e.target.classList.contains("w-row")) { e.preventDefault(); e.target.click(); }
});

let detailVer = "";
function renderWorkDetail() {
  const box = $("#wDetail");
  const id = UI.wSel;
  const w = id && full(id);
  if (!w) {
    detailVer = "";
    box.innerHTML = `<div class="detail-empty">왼쪽에서 작품을 고르면 여기에서 자세히 보고 숨기거나 지울 수 있어요</div>`;
    return;
  }
  const r = countReactions(D.reactions[id]);
  const votes = tallyVotes(D.votes, D.works)[id] || 0;
  const comments = Object.keys(D.comments[id] || {}).length;
  const hidden = !!D.hidden[id];
  const ver = id + ":" + (w.updatedAt || 0);
  const keepThumb = detailVer === ver ? $(".detail-card .frame", box) : null;
  box.innerHTML = `<article class="detail-card">
    <div class="detail-head">
      <div class="detail-name"><div class="label-top">${w.cls ? clsBadge(w.cls) : ""}<span class="work-no">${workNo(D.works[id], id, D.works)}</span>${anonTag(w)}${hidden ? `<span class="tag tag--hidden">학생 화면에서 숨김</span>` : ""}</div>
        <h2>${esc(w.title)}</h2></div>
      <div class="detail-buttons">
        <button type="button" class="dt-btn dt-btn--weak dt-btn--s" id="wHide">${hidden ? ICON.eye + "다시 보이기" : ICON.eyeOff + "숨기기"}</button>
        <button type="button" class="dt-btn dt-btn--critical dt-btn--s" id="wDelete">${ICON.trash}완전 삭제</button>
      </div>
    </div>
    <div class="frame-slot"></div>
    <dl class="info">
      <dt>만든 사람</dt><dd>${esc(workerText(w))}${isAnon(w) ? `<br><span class="muted">익명으로 올렸어요. 학생 화면과 TV에는 '익명의 작가'로 보여요</span>` : ""}</dd>
      <dt>공개 범위</dt><dd>${isClassOnly(w) ? `우리반만 (${w.cls}반 학생과 선생님)` : "전학년"}</dd>
      <dt>입장 정보</dt><dd>${esc(acctFull(id) || "알 수 없음")}</dd>
      <dt>링크</dt><dd><a href="${esc(/^https:\/\//.test(cleanUrl(w.url)) ? cleanUrl(w.url) : "#")}" target="_blank" rel="noopener noreferrer">${esc(w.url)}</a></dd>
      <dt>소개</dt><dd>${esc(w.desc || "없음")}</dd>
      <dt>올린 시각</dt><dd class="num">${clockText(w.updatedAt || 0)}</dd>
      <dt>반응</dt><dd><div class="sticker-stats">${REACTIONS.map((x) => `<span>${ICON[x.key]}${x.label} ${r[x.key]}</span>`).join("")}</div></dd>
      <dt>득표, 댓글</dt><dd>득표 ${votes}표, 댓글 ${comments}개</dd>
    </dl>
    ${isClassOnly(w) ? `<div class="scope-move">
      <p>지금은 ${w.cls}반 학생과 선생님만 보는 작품이에요. 익명으로 공개하면 반·번호·이름은 자동으로 숨겨져요. 스크린샷, 웹앱 화면, 댓글에 이름이 남아 있는지는 직접 확인해 주세요.</p>
      ${nameHits(id).length ? `<p class="scope-warn">${nameHits(id).join(", ")}에 만든 사람 이름이 들어 있어요</p>` : ""}
      ${ownComment(id) ? `<p class="scope-warn">만든 사람이 직접 쓴 댓글이 있어요. 읽고 누군지 드러나면 지워 주세요</p>` : ""}
      <button type="button" class="dt-btn dt-btn--primary" id="wOpenAnon">익명으로 전학년에 공개</button></div>` : ""}</article>`;
  const slot = $(".frame-slot", box);
  if (keepThumb) slot.replaceWith(keepThumb);
  else {
    slot.outerHTML = `<div class="frame"><div class="thumb" data-uid="${esc(id)}" data-ver="${esc(w.updatedAt || 0)}"><img alt="${esc(w.title)} 화면"><span class="ph">${ICON.image}썸네일이 없어요</span></div></div>`;
    thumbs.paintNow($(".detail-card .thumb", box));
  }
  detailVer = ver;
  $("#wHide").addEventListener("click", async () => {
    try {
      await db.set("hidden/" + id, hidden ? null : true);
      toast(hidden ? "학생 화면에 다시 보여요" : "학생 화면에서 숨겼어요");
    } catch (e) { writeError(e); }
  });
  $("#wDelete").addEventListener("click", () => fullDelete(id));
  if ($("#wOpenAnon")) $("#wOpenAnon").addEventListener("click", () => openAsAnon(id));
}

// 만든 사람 이름(성을 뺀 이름도)이 글자로 들어 있는 곳. 스크린샷 속 글자는 알 수 없어 선생님이 직접 본다
function nameHits(id) {
  const w = full(id);
  const name = String((w && w.name) || "").replace(/\s/g, "");
  if (name.length < 2) return [];
  const keys = name.length >= 3 ? [name, name.slice(1)] : [name];
  const has = (t) => { const s = String(t || "").replace(/\s/g, ""); return keys.some((k) => s.includes(k)); };
  const comments = Object.values(D.comments[id] || {}).map((c) => c && c.text);
  return [["제목", has(w.title)], ["소개", has(w.desc)], ["댓글", comments.some(has)]].filter(([, hit]) => hit).map(([label]) => label);
}

const ownComment = (id) => Object.values(D.comments[id] || {}).some((c) => c && c.uid === ownerUid(id));

// 우리반만 작품을 익명으로 바꿔 전학년에 건다. 스티커, 댓글, 투표는 그대로 옮긴다
async function openAsAnon(id) {
  if (!isClassOnly(D.works[id])) return;
  const hits = nameHits(id);
  const ok = await confirmDialog({
    title: `「${D.works[id].title}」을 익명으로 전학년에 공개할까요?`,
    body: `2학년 모두에게 '익명의 작가' 작품으로 보여요. 스티커, 댓글, 투표는 그대로 남아요.${hits.length ? ` ${hits.join(", ")}에 만든 사람 이름이 들어 있어서 누군지 알 수 있어요.` : ""}`,
    confirmLabel: "익명으로 공개하기",
  });
  if (!ok) return;
  try {
    const thumb = await db.get("thumbs/" + id);
    const w = D.works[id]; // 묻는 사이에 학생이 고치거나 지웠을 수 있어 다시 본다
    if (!isClassOnly(w)) return toast("그사이 작품이 바뀌었어요. 다시 확인해 주세요");
    const { cls, num, name, title, desc = "", url, updatedAt } = w;
    const pub = { title, desc, url, updatedAt, scope: "all", anon: true }; // 공개해도 되는 칸만 골라 담는다
    const ident = { cls, num, name };
    if (!isLegacyWorkId(id)) {
      await db.update({ ["works/" + id]: pub, ["authors/" + id]: ident });
    } else {
      // 예전 작품은 id 가 계정 id 라서, 누구인지 이어 맞출 수 없게 새 무작위 id 로 옮긴다
      const owner = ownerUid(id), ids = slotIds(owner), mine = D.mine[owner] || {};
      const free = (k) => !mine[k] || !D.works[mine[k]];
      const own = String(ids.indexOf(id) + 1);
      const slot = free(own) ? own : SLOT_KEYS.find((k, i) => free(k) && !D.works[ids[i]]);
      if (!slot) return toast("이 학생은 작품 자리가 꽉 차서 바꾸지 못했어요");
      const nid = newWorkId();
      const updates = {
        ["owners/" + nid]: owner, [`mine/${owner}/${slot}`]: nid, ["works/" + nid]: pub, ["authors/" + nid]: ident,
        ["works/" + id]: null, ["thumbs/" + id]: null,
      };
      if (thumb) updates["thumbs/" + nid] = thumb;
      for (const k of ["reactions", "comments", "reports", "hidden"]) {
        if (D[k][id]) Object.assign(updates, { [`${k}/${nid}`]: D[k][id], [`${k}/${id}`]: null });
      }
      // 투표는 새 작품이 먼저 있어야 규칙을 통과해서 따로 옮긴다
      const moved = {};
      for (const [u, v] of Object.entries(D.votes)) {
        if (!voteIds(v).includes(id)) continue;
        for (const [k, x] of Object.entries(v)) if (k === id || x === id) moved[`votes/${u}/${k}`] = null;
        moved[`votes/${u}/${nid}`] = true;
      }
      await db.update(updates);
      UI.wSel = nid;
      if (Object.keys(moved).length) {
        try { await db.update(moved); }
        catch (e) {
          console.error(e);
          return toast("익명으로 공개했지만 투표는 옮기지 못했어요", {
            action: "다시 옮기기", onAction: () => db.update(moved).then(() => toast("투표도 옮겼어요")).catch(writeError),
          });
        }
      }
    }
    toast("익명으로 전학년에 공개했어요");
    renderWorks();
  } catch (e) { writeError(e); }
}

async function fullDelete(id) {
  const w = D.works[id];
  const owner = D.owners[id];
  if (!w) return;
  const voters = Object.entries(D.votes).filter(([, v]) => voteIds(v).includes(id)).map(([u]) => u);
  const comments = Object.keys(D.comments[id] || {}).length;
  const r = countReactions(D.reactions[id]).total;
  const ok = await confirmDialog({
    title: `「${w.title}」을 완전히 지울까요?`,
    body: `작품, 썸네일과 함께 댓글 ${comments}개, 반응 ${r}개, 신고, 투표 ${voters.length}표가 모두 지워져요. 지운 뒤에는 되돌릴 수 없어요.`,
    confirmLabel: "완전히 지우기",
    danger: true,
  });
  if (!ok) return;
  const updates = {
    ["works/" + id]: null, ["thumbs/" + id]: null, ["hidden/" + id]: null,
    ["reactions/" + id]: null, ["comments/" + id]: null, ["reports/" + id]: null,
    ["owners/" + id]: null, ["authors/" + id]: null,
  };
  if (owner) for (const [k, x] of Object.entries(D.mine[owner] || {})) if (x === id) updates[`mine/${owner}/${k}`] = null;
  for (const u of voters) for (const [k, x] of Object.entries(D.votes[u] || {})) if (k === id || x === id) updates[`votes/${u}/${k}`] = null;
  try {
    await db.update(updates);
    UI.wSel = null;
    toast(`「${w.title}」을 지웠어요`);
  } catch (e) { writeError(e); }
}

/* ================= 투표 결과 ================= */
$("#vChips").innerHTML = [0, ...Array.from({ length: CLASS_COUNT }, (_, i) => i + 1)]
  .map((c) => `<button type="button" class="dt-chip dt-chip--s" data-vcls="${c}" aria-pressed="${c === 0}">${c ? c + "반" : "전체"}</button>`).join("");
$("#vChips").addEventListener("click", (e) => {
  const b = e.target.closest("[data-vcls]");
  if (!b) return;
  UI.vClass = Number(b.dataset.vcls);
  $$("[data-vcls]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  renderVotes();
});
function rankedRows(cls) {
  let rows = workRows();
  if (cls) rows = rows.filter((r) => r.cls === cls);
  rows.sort((a, b) => b.score - a.score || b.react.total - a.react.total || (a.cls || 99) - (b.cls || 99) || (a.num || 99) - (b.num || 99));
  return assignRanks(rows, "score");
}
/* 명예의 전당: 켜 두면 학생 전시관에 점수 순위 탭이 생긴다. 누가 투표했는지는 공개하지 않는다.
   점수를 비공개로 하면(hideVotes) 점수 대신 순위에 맞춘 수(등수가 높을수록 큰 수)만 내보낸다. 학생이 데이터를 직접 읽어도 점수를 알 수 없다.
   스티커는 투표를 닫아도 붙일 수 있어서, 투표를 닫으면 순위를 그때 그대로 멈춘다 */
const hallItems = (items, hide) => {
  const rows = hallRows(items, D.works, D.hidden, D.reactions);
  return Object.fromEntries(rows.map((r) => [r.id, hide ? rows.length - r.rank + 1 : r.score]));
};
const hallNow = (hide) => hallItems(Object.fromEntries(Object.entries(scores()).map(([id, s]) => [id, s.score])), hide);
const hallFrozen = () => !D.settings.votingOpen;
const hallOn = () => !!(D.hall && D.hall.items);
const HALL_HIDE_KEY = "gallery-hall-hide-votes"; // 꺼져 있을 때 고른 값은 이 컴퓨터에만 기억한다
const hallHide = () => (hallOn() ? !!D.hall.hideVotes : localStorage.getItem(HALL_HIDE_KEY) === "1");
const hallData = (hide) => ({ at: db.TS, items: hallNow(hide), ...(hide ? { hideVotes: true } : {}) });
const sameItems = (a, b) => { const x = Object.keys(a || {}), y = Object.keys(b || {}); return x.length === y.length && x.every((k) => a[k] === b[k]); };
const hallReady = () => ["settings", "votes", "works", "hidden", "reactions", "owners", "hall"].every((k) => loaded.has(k));
// 지금 점수로 다시 올린다. 공개/비공개 선택(hideVotes)은 건드리지 않는다. 점수가 있는 작품이 없으면 내린다
async function hallPush() {
  const items = hallNow(hallHide());
  if (sameItems(items, D.hall.items)) return;
  if (Object.keys(items).length) await db.update({ "hall/at": db.TS, "hall/items": items });
  else await db.set("hall", null);
}
// 관리 화면을 열어 둔 동안 순위가 바뀌면 5초 뒤에 새 순위를 올린다 (투표가 몰려도 한 번만 쓰게)
function syncHall() {
  if (hallTimer || !hallReady() || !hallOn() || hallFrozen() || sameItems(hallNow(hallHide()), D.hall.items)) return;
  hallTimer = setTimeout(async () => {
    let wait = 0;
    try {
      if (hallReady() && hallOn() && !hallFrozen()) await hallPush();
    } catch (e) { console.error(e); wait = 60000; } // 실패하면 1분 뒤에 다시 해 본다
    const again = () => { hallTimer = 0; syncHall(); }; // 쓰는 사이에 들어온 투표나 스티커가 있으면 한 번 더
    if (wait) hallTimer = setTimeout(again, wait); else again();
  }, 5000);
}
function renderHallBox() {
  const on = hallOn(), hide = hallHide(), focused = document.activeElement && document.activeElement.id;
  const frozen = on && hallFrozen(), old = frozen && hallReady() && !sameItems(hallNow(hide), D.hall.items);
  $("#hallBox").innerHTML = `<div><strong>명예의 전당 ${on ? "공개 중" : "꺼짐"}</strong>
      <p>${on ? `작품 ${Object.keys(D.hall.items).length}개, ${clockText(D.hall.at || 0)} 기준이에요. ${frozen ? "투표를 닫아서 순위가 멈춰 있어요." : "이 관리 화면을 열어 두면 새 투표와 스티커가 저절로 반영돼요."}`
        : `켜면 학생 전시관 맨 앞에 점수 ${HALL_TOP}위까지 보여요. 누가 투표했는지는 보이지 않아요.`}</p>
      ${old ? `<p>아래 표의 지금 점수와 달라요. <button type="button" class="text-btn" id="hallRefresh">지금 점수로 맞추기</button></p>` : ""}
      <label class="hall-votes-row"><input type="checkbox" role="switch" id="hallVotes" ${hide ? "" : "checked"}>
        <span>점수 공개 <small>${hide ? "비공개예요. 학생에게는 순위만 보여요" : "공개예요. 학생에게 순위와 점수가 보여요"}</small></span></label></div>
    <button type="button" class="dt-btn dt-btn--s ${on ? "dt-btn--weak" : "dt-btn--primary"}" id="hallBtn">${on ? "학생 화면에서 숨기기" : "학생에게 공개하기"}</button>`;
  if (focused === "hallVotes" || focused === "hallBtn") $("#" + focused).focus({ preventScroll: true });
}
// 투표를 닫을 때의 점수는 공개 중인 명예의 전당에만 남는다. 꺼져 있었거나 점수를 숨겼으면 지금 점수로 다시 센다
const NO_HALL = "아직 투표나 스티커가 없어서 공개할 순위가 없어요";
const confirmRecount = () => confirmDialog({
  title: "지금 점수로 순위를 다시 세어 공개할까요?",
  body: "투표를 닫은 뒤에 붙은 스티커까지 들어가서, 닫을 때와 점수나 순위가 다를 수 있어요.",
  confirmLabel: "지금 점수로 공개하기",
});
$("#hallBox").addEventListener("change", async (e) => {
  if (e.target.id !== "hallVotes") return;
  const hide = !e.target.checked;
  if (!hallReady()) { renderHallBox(); return toast("투표를 불러오는 중이에요. 잠시 뒤 다시 눌러 주세요"); }
  try {
    if (hallOn()) {
      e.target.disabled = true;
      let data = hallData(hide);
      if (hallFrozen()) {
        // 멈춘 순위를 지킨다. 비공개일 때는 진짜 점수를 내보내지 않았으니, 다시 공개하려면 지금 점수로 세야 한다
        if (hide) data = { ...data, at: D.hall.at, items: hallItems(D.hall.items, true) };
        else if (!(await confirmRecount())) return renderHallBox();
        else data = hallData(false); // 물어보는 사이에 바뀐 점수까지 넣는다
        if (!Object.keys(data.items).length) { renderHallBox(); return toast(NO_HALL); }
      }
      await db.set("hall", data);
      toast(hide ? "점수를 숨겼어요. 학생에게는 순위만 보여요" : "학생에게 점수도 보여 줘요");
    }
    localStorage.setItem(HALL_HIDE_KEY, hide ? "1" : "0");
  } catch (err) { writeError(err); }
  renderHallBox();
});
$("#hallBox").addEventListener("click", async (e) => {
  if (e.target.closest("#hallRefresh")) {
    try { await hallPush(); toast("지금 점수로 순위를 맞췄어요"); } catch (err) { writeError(err); }
    return;
  }
  if (!e.target.closest("#hallBtn")) return;
  if (!hallReady()) return toast("투표를 불러오는 중이에요. 잠시 뒤 다시 눌러 주세요");
  try {
    if (hallOn()) { await db.set("hall", null); return toast("명예의 전당을 학생 화면에서 숨겼어요"); }
    if (!Object.keys(hallNow(hallHide())).length) return toast(NO_HALL);
    if (hallFrozen() && !(await confirmRecount())) return;
    const data = hallData(hallHide());
    if (!Object.keys(data.items).length) return toast(NO_HALL);
    await db.set("hall", data);
    toast("학생 전시관에 명예의 전당을 공개했어요");
  } catch (err) { writeError(err); }
});
function renderVotes() {
  renderHallBox();
  const rows = rankedRows(UI.vClass);
  const voters = Object.values(D.votes).filter((v) => v && Object.keys(v).length).length;
  const used = Object.values(tallyVotes(D.votes, D.works)).reduce((a, b) => a + b, 0);
  $("#vNote").textContent = `점수는 표 수에 스티커를 붙인 학생 수를 더한 값이에요. 스티커를 여러 개 붙여도 한 학생은 1점이고, 만든 사람이 붙인 스티커는 세지 않아요. 점수가 같으면 공동 순위예요. 지금까지 ${voters}명이 ${used}표를 줬어요.` + (UI.vClass ? ` ${UI.vClass}반 작품끼리 비교한 순위예요.` : "");
  if (!rows.length) {
    $("#vTable").innerHTML = `<tbody><tr><td class="muted" style="height:6rem;text-align:center">${UI.vClass ? UI.vClass + "반 작품이 아직 없어요" : "아직 올라온 작품이 없어요"}</td></tr></tbody>`;
    return;
  }
  $("#vTable").innerHTML = `<thead><tr><th>순위</th><th>작품</th><th>만든 사람</th><th class="r">점수</th><th class="r">득표</th><th class="r">스티커 준 학생</th>
    ${REACTIONS.map((x) => `<th class="r">${x.label}</th>`).join("")}<th class="r">반응 합계</th><th class="r">댓글</th></tr></thead>
    <tbody>${rows.map((r) => `<tr>
      <td class="rank">${r.rank}위${r.tied ? "<small>공동</small>" : ""}</td>
      <td class="t" title="${esc(r.title)}">${esc(r.title)}${isClassOnly(r) ? ` <span class="tag tag--scope">우리반만</span>` : ""}${r.hidden ? ` <span class="tag tag--hidden">숨김</span>` : ""}</td>
      <td>${esc(workerText(r))}${anonTag(r)}</td>
      <td class="r votes">${r.score}</td><td class="r">${r.votes}</td><td class="r">${r.cheers}</td>
      ${REACTIONS.map((x) => `<td class="r muted">${r.react[x.key]}</td>`).join("")}
      <td class="r">${r.react.total}</td><td class="r muted">${r.comments}</td></tr>`).join("")}</tbody>`;
}
$("#csvBtn").addEventListener("click", () => {
  const overall = rankedRows(0);
  const classRank = {};
  for (let c = 1; c <= CLASS_COUNT; c++) rankedRows(c).forEach((r) => (classRank[r.id] = r.rank));
  const head = ["전체 순위", "반 순위", "반", "번호", "이름", "익명", "작품 제목", "점수", "득표", "스티커 준 학생", ...REACTIONS.map((x) => x.label), "반응 합계", "댓글 수", "공개 범위", "숨김", "링크", "입장 정보"];
  const body = overall.map((r) => [r.rank, classRank[r.id], r.cls, r.num, r.name, isAnon(r) ? "익명" : "", r.title, r.score, r.votes, r.cheers, ...REACTIONS.map((x) => r.react[x.key]), r.react.total, r.comments, SCOPE_LABEL[isClassOnly(r) ? "class" : "all"], r.hidden ? "숨김" : "", r.url, r.acct]);
  const d = new Date();
  downloadCSV(`웹앱전시관_투표결과_${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}.csv`, [head, ...body]);
  toast("CSV 파일을 내려받았어요");
});

/* ================= 운영 설정 ================= */
const SWITCHES = [
  ["submitOpen", "작품 올리기", "학생이 작품을 올리고 고칠 수 있어요"],
  ["commentsOpen", "댓글 쓰기", "학생이 응원 댓글을 남길 수 있어요"],
  ["votingOpen", "투표", "학생이 작품마다 한 표씩, 개수 제한 없이 투표할 수 있어요. 끄면 명예의 전당 순위도 멈춰요"],
];
$("#switches").innerHTML = SWITCHES.map(([k, t, s]) => `<label class="switch-row">
  <div><p class="row-title">${t}</p><p class="row-sub" id="sw-${k}-sub">${s}</p></div>
  <input type="checkbox" role="switch" class="dt-switch-l" data-key="${k}" aria-describedby="sw-${k}-sub"></label>`).join("");
$("#switches").addEventListener("change", async (e) => {
  const k = e.target.dataset.key;
  if (!k) return;
  const on = e.target.checked;
  const name = SWITCHES.find((x) => x[0] === k)[1];
  try {
    await db.set("settings/" + k, on);
    toast(`${name}${k === "votingOpen" ? "를" : "를"} ${on ? "켰어요" : "껐어요"}`);
  } catch (err) { e.target.checked = !on; writeError(err); return; }
  // 투표를 닫는 순간까지의 점수를 명예의 전당에 넣고 멈춘다
  if (k === "votingOpen" && !on && hallReady() && hallOn()) hallPush().catch(writeError);
});
$$('#hideSeg input').forEach((r) => r.addEventListener("change", async () => {
  try { await db.set("settings/reportHideCount", Number(r.value)); toast(`신고 ${r.value}개부터 가려요`); }
  catch (e) { writeError(e); }
}));
/* 학생 입장 코드 (반별): secret/codes/{코드} = 반. 코드가 곧 반을 정한다 */
const codeMap = () => (D.secret && D.secret.codes) || {};
function codeOfClass() {
  const out = {};
  for (const [code, cls] of Object.entries(codeMap())) out[cls] = code;
  return out;
}
$("#codeFill").textContent = `${classCode(1)}~${classCode(CLASS_COUNT)} 형식으로 채우기`;
$("#codeGrid").innerHTML = Array.from({ length: CLASS_COUNT }, (_, i) => `<label class="code-row">
  <span class="code-cls">${i + 1}반</span>
  <input data-cls="${i + 1}" maxlength="20" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="코드 없음" aria-label="${i + 1}반 입장 코드">
  <span class="code-n" id="codeN${i + 1}"></span></label>`).join("");
function renderEntryCode() {
  const byCls = codeOfClass();
  const members = Object.values(D.members || {});
  $("#memberCount").textContent = `입장한 학생 ${fmt(members.length)}명`;
  for (let c = 1; c <= CLASS_COUNT; c++) {
    if (!UI.codeDirty) $(`#codeGrid input[data-cls="${c}"]`).value = byCls[c] || "";
    $("#codeN" + c).textContent = `${members.filter((m) => Number(m.cls) === c).length}명`;
  }
  const missing = Array.from({ length: CLASS_COUNT }, (_, i) => i + 1).filter((c) => !byCls[c]);
  const sub = $("#entryCodeSub");
  sub.classList.toggle("is-warn", missing.length === CLASS_COUNT);
  sub.textContent = missing.length === CLASS_COUNT
    ? "아직 입장 코드가 없어서 학생이 들어올 수 없어요. 코드를 정하고 저장해 주세요."
    : "학생은 처음 한 번 우리 반 코드와 번호, 이름을 넣고 들어와요. 코드로 반이 정해지고, 코드를 바꿔도 이미 들어온 학생은 그대로 들어와요."
      + (missing.length ? ` 코드가 없는 반(${missing.map((c) => c + "반").join(", ")})은 들어올 수 없어요.` : "");
  $("#entryCodeSave").disabled = !UI.codeDirty;
  $("#entryCodeState").textContent = UI.codeDirty ? "저장하지 않은 내용이 있어요" : "";
}
$("#codeGrid").addEventListener("input", () => { UI.codeDirty = true; renderEntryCode(); });
$("#codeFill").addEventListener("click", () => {
  for (const i of document.querySelectorAll("#codeGrid input")) i.value = classCode(Number(i.dataset.cls));
  UI.codeDirty = true;
  renderEntryCode();
  toast("형식대로 채웠어요. 저장해야 적용돼요");
});
$("#entryCodeSave").addEventListener("click", async () => {
  const map = {};
  for (const i of document.querySelectorAll("#codeGrid input")) {
    const code = normCode(i.value), cls = Number(i.dataset.cls);
    if (!code) continue;
    if (!CODE_RE.test(code)) { i.focus(); return toast(`${cls}반 코드는 띄어쓰기 없이 영문과 숫자 6~20자로 정해 주세요`); }
    if (map[code]) { i.focus(); return toast(`${map[code]}반과 ${cls}반의 코드가 같아요. 반마다 다르게 정해 주세요`); }
    map[code] = cls;
  }
  try {
    await db.set("secret/codes", Object.keys(map).length ? map : null);
    UI.codeDirty = false;
    renderEntryCode();
    toast(`입장 코드 ${Object.keys(map).length}개를 저장했어요`);
  } catch (e) { writeError(e); }
});

/* 선생님 구경 주소: 열쇠(secret/guestKey)가 있으면 그 주소로 들어온 기기가 보기 전용으로 들어온다.
   열쇠를 바꾸거나 없애면 전에 들어온 기기도 막힌다 */
const guestKeyNow = () => (D.secret && D.secret.guestKey) || "";
function renderGuest() {
  const key = guestKeyNow();
  $("#guestOn").hidden = !key;
  $("#guestMake").hidden = !!key;
  $("#guestUrl").value = key ? guestUrl(key) : "";
  $("#guestCount").textContent = key ? `들어온 기기 ${fmt(Object.values(D.guests).filter((g) => g && g.key === key).length)}대` : "";
}
async function setGuestKey(key, done) {
  try { await db.update({ "secret/guestKey": key, guests: null }); toast(done); }
  catch (e) { writeError(e); }
}
$("#guestMake").addEventListener("click", () => setGuestKey(newGuestKey(), "구경 주소를 만들었어요. 복사해서 보내 주세요"));
$("#guestCopy").addEventListener("click", async () => {
  const box = $("#guestUrl");
  try { await navigator.clipboard.writeText(box.value); toast("주소를 복사했어요. 메신저에 붙여 넣어 주세요"); }
  catch { box.focus(); box.select(); toast("주소를 골라 뒀어요. Ctrl + C 를 눌러 복사해 주세요"); }
});
$("#guestNew").addEventListener("click", async () => {
  const ok = await confirmDialog({
    title: "새 구경 주소로 바꿀까요?",
    body: "전에 보낸 주소는 쓸 수 없게 되고, 이미 들어온 선생님도 새 주소를 받아야 볼 수 있어요.",
    confirmLabel: "새 주소로 바꾸기",
  });
  if (ok) setGuestKey(newGuestKey(), "새 주소로 바꿨어요. 다시 복사해서 보내 주세요");
});
$("#guestOff").addEventListener("click", async () => {
  const ok = await confirmDialog({
    title: "구경 주소를 없앨까요?",
    body: "보낸 주소로 아무도 들어올 수 없게 돼요. 학생 입장에는 영향이 없고, 나중에 새 주소를 만들 수 있어요.",
    confirmLabel: "주소 없애기", danger: true,
  });
  if (ok) setGuestKey(null, "구경 주소를 없앴어요");
});

function renderSettings() {
  renderEntryCode();
  renderGuest();
  const s = D.settings;
  $$("#switches [data-key]").forEach((i) => (i.checked = !!s[i.dataset.key]));
  $$('#hideSeg input').forEach((r) => (r.checked = Number(r.value) === Number(s.reportHideCount)));
  $("#hideText").textContent = `신고가 ${s.reportHideCount}개 모이면 학생 화면에서 그 댓글을 가려요`;
  if (!UI.bannedDirty) $("#banned").value = String(s.bannedWords || "").split(/\s*,\s*/).filter(Boolean).join(", ");
  updateBannedState();
}
function updateBannedState() {
  const n = parseBannedWords($("#banned").value).length;
  $("#bannedCount").textContent = `${n}개`;
  $("#bannedSave").disabled = !UI.bannedDirty;
  $("#bannedState").textContent = UI.bannedDirty ? "저장하지 않은 내용이 있어요" : "";
}
$("#banned").addEventListener("input", () => { UI.bannedDirty = true; updateBannedState(); });
$("#bannedReset").addEventListener("click", () => {
  $("#banned").value = DEFAULT_BANNED_WORDS.join(", ");
  UI.bannedDirty = true;
  updateBannedState();
  toast("기본 목록을 넣었어요. 저장해야 적용돼요");
});
$("#bannedSave").addEventListener("click", async () => {
  const words = String($("#banned").value).split(/[,\n]/).map((w) => w.trim()).filter(Boolean);
  const unique = [...new Set(words)].join(", ");
  if (unique.length > 10000) return toast("금지어가 너무 많아요. 10,000자 안으로 줄여 주세요");
  try {
    await db.set("settings/bannedWords", unique);
    UI.bannedDirty = false;
    renderSettings();
    toast(`금지어 ${parseBannedWords(unique).length}개를 저장했어요`);
  } catch (e) { writeError(e); }
});
$("#demoReset").addEventListener("click", async () => {
  const ok = await confirmDialog({
    title: "예시 데이터를 처음으로 되돌릴까요?",
    body: "지금까지 올린 작품, 반응, 투표, 댓글이 사라지고 예시 13점으로 돌아가요.",
    confirmLabel: "초기화하기",
    danger: true,
  });
  if (!ok) return;
  backend.resetDemo();
  UI.cSel = UI.wSel = null;
  toast("예시 데이터를 처음으로 되돌렸어요");
});
