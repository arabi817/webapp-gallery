// 데이터 층: Firebase(Realtime Database + Auth)와 데모(localStorage)를 같은 모양으로 다룬다.
// 화면 코드는 db.listen / db.get / db.set / db.update / db.remove / auth.* 만 쓴다.
import {
  firebaseConfig, isDemo, adminEmails, SCHOOL_DOMAIN, FIREBASE_VERSION,
} from "./config.js";
import { slotIds, ownerOf, WORK_ID_RE, SLOT_KEYS } from "./common.js";

export const TS = { ".sv": "timestamp" };

const DEMO_ACCOUNTS = {
  student: { uid: "demo-me", email: "", name: "", emailVerified: false, anonymous: true },
  teacher: { uid: "demo-teacher", email: `teacher@${SCHOOL_DOMAIN}`, name: "담임 선생님", emailVerified: true },
};

// 데모에서만 쓰는 관리자 판별. 진짜 관리자는 database.rules.json 맨 위 줄의 이메일로 정해지고,
// 로그인한 뒤 관리자만 읽을 수 있는 곳을 읽어 보고 판별해요(auth.isAdmin). 그래서 공개 사이트에 이메일을 적지 않아요.
export function isAdminEmail(email) {
  if (!email) return false;
  const e = email.toLowerCase();
  if (isDemo && e === DEMO_ACCOUNTS.teacher.email) return true;
  return adminEmails.some((a) => a.toLowerCase() === e);
}

export async function createBackend({ demoRole = "student" } = {}) {
  return isDemo ? createDemoBackend(demoRole) : createFirebaseBackend();
}

/* ------------------------------------------------------------------ */
/*  Firebase                                                           */
/* ------------------------------------------------------------------ */
async function createFirebaseBackend() {
  const base = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/`;
  const [{ initializeApp }, A, D] = await Promise.all([
    import(base + "firebase-app.js"),
    import(base + "firebase-auth.js"),
    import(base + "firebase-database.js"),
  ]);
  const app = initializeApp(firebaseConfig);
  const auth = A.getAuth(app);
  const rtdb = D.getDatabase(app);
  auth.languageCode = "ko";

  const mapUser = (u) =>
    u ? { uid: u.uid, email: u.email || "", name: u.displayName || "", emailVerified: u.emailVerified, anonymous: !!u.isAnonymous } : null;

  // 리디렉트 로그인에서 돌아왔을 때 생긴 오류를 잡아 둔다
  let redirectError = null;
  A.getRedirectResult(auth).catch((e) => { redirectError = e; });

  // 무료 요금제는 동시 접속이 100개까지라서, 화면을 오래 안 보고 있으면 연결을 잠시 끊는다
  let offlineTimer = null;
  function enableAutoOffline(ms = 60000) {
    document.addEventListener("visibilitychange", () => {
      clearTimeout(offlineTimer);
      if (document.hidden) offlineTimer = setTimeout(() => D.goOffline(rtdb), ms);
      else D.goOnline(rtdb);
    });
  }

  return {
    mode: "firebase",
    auth: {
      onChange(cb) {
        return A.onAuthStateChanged(auth, (u) => cb(mapUser(u)));
      },
      get redirectError() { return redirectError; },
      get current() { return mapUser(auth.currentUser); },
      // 학생: 이 기기 전용 익명 계정. 로그아웃하거나 방문 기록을 지우면 다시 찾을 수 없어요.
      async signInAnon() { return mapUser((await A.signInAnonymously(auth)).user); },
      // 선생님: 구글 계정 (관리 화면, TV 화면)
      async signIn() {
        const provider = new A.GoogleAuthProvider();
        provider.setCustomParameters({ prompt: "select_account" });
        try {
          await A.signInWithPopup(auth, provider);
        } catch (e) {
          if (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment") {
            await A.signInWithRedirect(auth, provider);
            return;
          }
          if (e.code === "auth/popup-closed-by-user" || e.code === "auth/cancelled-popup-request") return;
          throw e;
        }
      },
      signOut: () => A.signOut(auth),
      // 관리자만 읽을 수 있는 /users 를 한 줄 읽어 본다. 막히면 관리자가 아니다.
      async isAdmin(u) {
        if (!u) return false;
        if (isAdminEmail(u.email)) return true;
        try {
          await D.get(D.query(D.ref(rtdb, "users"), D.limitToFirst(1)));
          return true;
        } catch (e) {
          if (/permission/i.test(String((e && (e.code || e.message)) || ""))) return false;
          throw e;
        }
      },
    },
    db: {
      listen(path, cb, onError) {
        return D.onValue(D.ref(rtdb, path), (s) => cb(s.val()), (e) => onError && onError(e));
      },
      async get(path) { return (await D.get(D.ref(rtdb, path))).val(); },
      set: (path, val) => D.set(D.ref(rtdb, path), val),
      update: (updates) => D.update(D.ref(rtdb), updates),
      remove: (path) => D.remove(D.ref(rtdb, path)),
      newKey: (path) => D.push(D.ref(rtdb, path)).key,
      TS: D.serverTimestamp(),
      enableAutoOffline,
    },
  };
}

/* ------------------------------------------------------------------ */
/*  데모: localStorage에 나무 모양 데이터를 두고 세 페이지가 함께 쓴다   */
/* ------------------------------------------------------------------ */
const DEMO_KEY = "yurak-gallery-demo-v6";
const DEMO_LOGIN_KEY = "yurak-gallery-demo-login-";

async function createDemoBackend(role) {
  const { buildDemoData } = await import("./demo-data.js");
  let tree = loadTree() || buildDemoData();
  saveTree();

  function loadTree() {
    try { return JSON.parse(localStorage.getItem(DEMO_KEY)); } catch { return null; }
  }
  function saveTree() {
    try { localStorage.setItem(DEMO_KEY, JSON.stringify(tree)); }
    catch (e) { console.warn("데모 저장 공간이 가득 찼어요", e); }
  }
  const split = (p) => String(p).split("/").filter(Boolean);
  function getAt(path) {
    let node = tree;
    for (const k of split(path)) {
      if (node == null || typeof node !== "object") return null;
      node = node[k];
    }
    return node === undefined ? null : node;
  }
  function resolveTS(v) {
    if (v && typeof v === "object") {
      if (v[".sv"] === "timestamp") return Date.now();
      const out = Array.isArray(v) ? [] : {};
      for (const [k, x] of Object.entries(v)) out[k] = resolveTS(x);
      return out;
    }
    return v;
  }
  function setAt(path, val) {
    const keys = split(path);
    if (!keys.length) { tree = val ?? {}; return; }
    val = resolveTS(val);
    const stack = [];
    let node = tree;
    for (let i = 0; i < keys.length - 1; i++) {
      if (node[keys[i]] == null || typeof node[keys[i]] !== "object") {
        if (val == null) return;
        node[keys[i]] = {};
      }
      stack.push([node, keys[i]]);
      node = node[keys[i]];
    }
    const last = keys[keys.length - 1];
    if (val == null || (typeof val === "object" && !Object.keys(val).length)) delete node[last];
    else node[last] = val;
    // 비어 버린 부모를 지운다 (Firebase와 같은 동작)
    for (let i = stack.length - 1; i >= 0; i--) {
      const [parent, k] = stack[i];
      if (parent[k] && typeof parent[k] === "object" && !Object.keys(parent[k]).length) delete parent[k];
      else break;
    }
  }

  const listeners = new Set();
  const overlaps = (a, b) => {
    const x = split(a), y = split(b);
    const n = Math.min(x.length, y.length);
    for (let i = 0; i < n; i++) if (x[i] !== y[i]) return false;
    return true;
  };
  function notify(paths) {
    for (const l of [...listeners]) {
      if (!canRead(l.path)) { listeners.delete(l); l.onError && l.onError(permission()); continue; }
      if (!paths || paths.some((p) => overlaps(p, l.path))) {
        const v = getAt(l.path);
        l.cb(v == null ? null : structuredClone(v));
      }
    }
  }
  window.addEventListener("storage", (e) => {
    if (e.key !== DEMO_KEY) return;
    tree = loadTree() || {};
    notify(null);
  });

  // 읽기 규칙 흉내: 입장한 학생, 관리 선생님, 구경 주소로 들어온 기기만 전시 데이터를 읽는다
  const GALLERY = ["settings", "works", "thumbs", "hidden", "hall", "reactions", "comments", "reports"];
  function canRead(path) {
    if (user && isAdminEmail(user.email)) return true;
    const root = split(path)[0];
    if (!GALLERY.includes(root)) return root !== "secret" || split(path).length === 3;
    const g = user && getAt("guests/" + user.uid);
    return !!user && (!!getAt("members/" + user.uid) || !!(g && g.key && g.key === getAt("secret/guestKey")));
  }
  // 데모용 간단한 규칙 흉내 (진짜 규칙은 database.rules.json). pending 은 한 번에 쓰는 다른 칸들
  function check(path, val, user, pending = { [path]: val }) {
    if (!user) throw permission();
    if (isAdminEmail(user.email)) return;
    const k = split(path);
    const s = getAt("settings") || {};
    const nv = (p) => (p in pending ? pending[p] : getAt(p)); // 쓰고 난 뒤의 값
    if (k[0] === "secret") throw permission();
    // 입장: 내 칸에, 선생님이 정한 반 코드와 그 코드의 반을 적어야 들어올 수 있다
    if (k[0] === "members") {
      const ok = k[1] === user.uid && k.length === 2 && val && typeof val.code === "string"
        && /^[A-Z0-9]{6,20}$/.test(val.code) && getAt("secret/codes/" + val.code) === val.cls;
      if (!ok) throw permission();
      return;
    }
    // 선생님 구경 주소: 내 칸에 맞는 열쇠를 적거나, 내 칸을 지우는 것만 된다
    if (k[0] === "guests") {
      const key = getAt("secret/guestKey");
      if (k[1] !== user.uid || k.length !== 2 || (val != null && (!key || val.key !== key))) throw permission();
      return;
    }
    if (!getAt("members/" + user.uid)) throw permission();
    // 작품: 예전 자리(계정 id) 이거나, owners 에 내 계정이 적힌 작품만
    if (k[0] === "works" || k[0] === "thumbs" || k[0] === "authors") {
      const byOwner = getAt("owners/" + k[1]) === user.uid || nv("owners/" + k[1]) === user.uid;
      const inSlot = SLOT_KEYS.some((n) => nv(`mine/${user.uid}/${n}`) === k[1]); // 내 자리(1~3)에 있는 작품만 쓸 수 있다
      // 예전 방식 id(계정 id)는 이미 있는 작품만 고치거나 지울 수 있다. 새 작품은 늘 무작위 id
      const legacy = k[0] !== "authors" && slotIds(user.uid).includes(k[1]) && getAt("works/" + k[1]) != null;
      if (!(byOwner && (val == null || inSlot)) && !legacy) throw permission();
      if (k[0] === "authors" && val == null && nv("works/" + k[1]) != null) throw permission(); // 작품이 남아 있으면 작가 기록은 못 지운다
      if (val != null && !s.submitOpen) throw permission();
      if (k[0] === "works" && val && val.anon === true
        && ("num" in val || "name" in val || "cls" in val || val.scope === "class" || !nv("authors/" + k[1]))) throw permission();
    }
    // 주인 기록: 새로 만들 때는 내 자리(mine)가 그 작품을 가리켜야 하고, 지울 때는 작품도 함께 지워야 한다
    if (k[0] === "owners") {
      const old = getAt(path);
      const make = old == null && val === user.uid && WORK_ID_RE.test(k[1]) && SLOT_KEYS.some((n) => nv(`mine/${user.uid}/${n}`) === k[1]);
      const drop = old === user.uid && val == null && nv("works/" + k[1]) == null && nv("authors/" + k[1]) == null;
      if (!make && !drop) throw permission();
    }
    // 내 작품 자리: 1~3번만, 그 자리의 예전 작품이 없어야 바꿀 수 있다
    if (k[0] === "mine") {
      const old = getAt(path);
      if (k[1] !== user.uid || k.length !== 3 || !SLOT_KEYS.includes(k[2])) throw permission();
      if (old != null && nv("works/" + old) != null) throw permission();
      if (val != null && !WORK_ID_RE.test(val)) throw permission();
      if (val != null && nv("works/" + slotIds(user.uid)[Number(k[2]) - 1]) != null) throw permission(); // 같은 번호의 예전 작품이 있으면 안 된다
    }
    if (k[0] === "votes") {
      if (k[1] !== user.uid) throw permission();
      if (!s.votingOpen) throw permission();
      const v = k.length === 2 ? val : null;
      if (v) {
        // 작품마다 true 한 칸, 내 작품과 없는 작품은 안 됨 (개수 제한 없음)
        if (Object.entries(v).some(([w, x]) => x !== true || ownerOf(w) === user.uid || getAt("owners/" + w) === user.uid || !getAt("works/" + w))) throw permission();
      }
    }
    if (k[0] === "comments" && val != null && !s.commentsOpen) throw permission();
    if (k[0] === "hidden" || k[0] === "settings" || k[0] === "hall") throw permission();
  }
  const permission = () => Object.assign(new Error("PERMISSION_DENIED"), { code: "PERMISSION_DENIED" });

  let user = null;
  try { if (localStorage.getItem(DEMO_LOGIN_KEY + role)) user = DEMO_ACCOUNTS[role]; } catch {}
  const authListeners = new Set();
  const emitAuth = () => authListeners.forEach((cb) => cb(user ? { ...user } : null));
  const wait = (ms = 60) => new Promise((r) => setTimeout(r, ms));

  return {
    mode: "demo",
    resetDemo() {
      tree = buildDemoData();
      saveTree();
      notify(null);
    },
    auth: {
      onChange(cb) { authListeners.add(cb); setTimeout(() => cb(user ? { ...user } : null), 0); return () => authListeners.delete(cb); },
      redirectError: null,
      get current() { return user ? { ...user } : null; },
      async signInAnon() {
        await wait(250);
        user = DEMO_ACCOUNTS.student;
        localStorage.setItem(DEMO_LOGIN_KEY + role, "1");
        emitAuth();
        return { ...user };
      },
      async signIn() {
        await wait(250);
        user = DEMO_ACCOUNTS[role];
        localStorage.setItem(DEMO_LOGIN_KEY + role, "1");
        emitAuth();
      },
      async signOut() {
        user = null;
        localStorage.removeItem(DEMO_LOGIN_KEY + role);
        emitAuth();
      },
      async isAdmin(u) { return !!u && isAdminEmail(u.email); },
    },
    db: {
      listen(path, cb, onError) {
        const l = { path, cb, onError };
        listeners.add(l);
        setTimeout(() => { if (listeners.has(l)) { if (!canRead(path)) { listeners.delete(l); onError && onError(permission()); return; } const v = getAt(path); cb(v == null ? null : structuredClone(v)); } }, 30);
        return () => listeners.delete(l);
      },
      async get(path) { await wait(40); if (!canRead(path)) throw permission(); const v = getAt(path); return v == null ? null : structuredClone(v); },
      async set(path, val) { await wait(); check(path, val, user); setAt(path, val); saveTree(); notify([path]); },
      async update(updates) {
        await wait();
        for (const [p, v] of Object.entries(updates)) check(p, v, user, updates);
        for (const [p, v] of Object.entries(updates)) setAt(p, v);
        saveTree();
        notify(Object.keys(updates));
      },
      async remove(path) { await wait(); check(path, null, user); setAt(path, null); saveTree(); notify([path]); },
      newKey() { return "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); },
      TS,
      enableAutoOffline() {},
    },
  };
}
