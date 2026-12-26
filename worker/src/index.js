/**
 * NinLingo Automatic Cloud Sync API (Cloudflare Worker)
 * - Zero manual GitHub DB setup for end users.
 * - Stores all accounts (keyed strictly by lowercase email), learner profiles,
 *   and per-learner progress inside the private GitHub repo Hoainq3979/ninlingo-db.
 * - GITHUB_DB_TOKEN and SESSION_SECRET live strictly in Cloudflare encrypted Secrets.
 */

const GH_API = 'https://api.github.com';
const SESSION_TTL_SEC = 60 * 60 * 24 * 60; // 60 days

/* ---------- Utilities ---------- */
function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function base64ToUtf8(b64) {
  const clean = String(b64 || '').replace(/\s+/g, '');
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder('utf-8').decode(bytes);
}

function b64UrlEncode(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64UrlDecodeToBytes(str) {
  const pad = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4);
  const bin = atob(pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function sha256Hex(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function hashPassword(password, salt) {
  return 'sha256:' + (await sha256Hex(`${salt}:${password}`));
}

function randomHex(len = 16) {
  const arr = new Uint8Array(len);
  crypto.getRandomValues(arr);
  return [...arr].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/* ---------- Signed Session Token (HMAC-SHA256) ---------- */
async function signSessionToken(email, secret) {
  const payload = {
    sub: normalizeEmail(email),
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SEC,
  };
  const payloadB64 = b64UrlEncode(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadB64)));
  return `${payloadB64}.${b64UrlEncode(sig)}`;
}

async function verifySessionToken(token, secret) {
  if (!token || !token.includes('.')) return null;
  const [payloadB64, sigB64] = token.split('.');
  if (!payloadB64 || !sigB64) return null;
  try {
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const sigBytes = b64UrlDecodeToBytes(sigB64);
    const ok = await crypto.subtle.verify('HMAC', key, sigBytes, new TextEncoder().encode(payloadB64));
    if (!ok) return null;
    const payload = JSON.parse(new TextDecoder('utf-8').decode(b64UrlDecodeToBytes(payloadB64)));
    if (!payload.sub || (payload.exp && payload.exp < Math.floor(Date.now() / 1000))) return null;
    return normalizeEmail(payload.sub);
  } catch {
    return null;
  }
}

/* ---------- Canonical Email-Keyed Store Helpers ---------- */
function mergeLearnerState(a = {}, b = {}) {
  const pa = a.prog || {}, pb = b.prog || {};
  const prog = {
    done: { ...(pa.done || {}), ...(pb.done || {}) },
    started: { ...(pa.started || {}), ...(pb.started || {}) },
    days: { ...(pa.days || {}), ...(pb.days || {}) },
    heard: { ...(pa.heard || {}), ...(pb.heard || {}) },
    quiz: { ...(pa.quiz || {}) },
  };
  for (const [k, v] of Object.entries(pb.quiz || {})) prog.quiz[k] = Math.max(prog.quiz[k] || 0, v);

  const srs = { ...(a.srs || {}) };
  for (const [k, v] of Object.entries(b.srs || {})) {
    if (!srs[k] || (v.u || 0) >= (srs[k].u || 0)) srs[k] = v;
  }

  const custMap = new Map((a.custom || []).map((x) => [x.id, x]));
  for (const x of b.custom || []) {
    if (!custMap.has(x.id) || (x.u || 0) >= (custMap.get(x.id).u || 0)) custMap.set(x.id, x);
  }

  const da = a.daily || {}, db = b.daily || {};
  const xpByDay = { ...(da.xpByDay || {}) };
  for (const [k, v] of Object.entries(db.xpByDay || {})) xpByDay[k] = Math.max(xpByDay[k] || 0, v);

  const tasksByDay = { ...(da.tasksByDay || {}) };
  for (const [k, v] of Object.entries(db.tasksByDay || {})) {
    tasksByDay[k] = { ...(tasksByDay[k] || {}), ...(v || {}) };
  }

  const gbA = da.gameBest || {}, gbB = db.gameBest || {};
  const gameBest = {
    shooter: Math.max(gbA.shooter || 0, gbB.shooter || 0),
    rain: Math.max(gbA.rain || 0, gbB.rain || 0),
    bee: Math.max(gbA.bee || 0, gbB.bee || 0),
    wordle: Math.max(gbA.wordle || 0, gbB.wordle || 0),
    battle: Math.max(gbA.battle || 0, gbB.battle || 0),
    match: gbA.match && gbB.match ? Math.min(gbA.match, gbB.match) : (gbA.match || gbB.match || 0),
  };

  const daily = {
    xpByDay,
    tasksByDay,
    mistakes: (db.mistakes && db.mistakes.length ? db.mistakes : da.mistakes) || [],
    grammarDone: { ...(da.grammarDone || {}), ...(db.grammarDone || {}) },
    radicalsDone: { ...(da.radicalsDone || {}), ...(db.radicalsDone || {}) },
    storiesSaved: { ...(da.storiesSaved || {}), ...(db.storiesSaved || {}) },
    storiesRead: { ...(da.storiesRead || {}), ...(db.storiesRead || {}) },
    writtenChars: { ...(da.writtenChars || {}), ...(db.writtenChars || {}) },
    phrasesDone: { ...(da.phrasesDone || {}), ...(db.phrasesDone || {}) },
    gameBest,
    examHistory: (db.examHistory || da.examHistory || []).slice(0, 20),
  };

  return {
    prog,
    srs,
    custom: [...custMap.values()],
    daily,
    settings: { ...(a.settings || {}), ...(b.settings || {}) },
  };
}

function normalizeStore(raw = { accounts: {}, states: {} }) {
  const accounts = {};
  const states = {};
  const oldToEmail = {};

  for (const [rawKey, acc] of Object.entries((raw && raw.accounts) || {})) {
    if (!acc || typeof acc !== 'object') continue;
    const email = normalizeEmail(acc.email || (rawKey.includes('@') ? rawKey : ''));
    if (!email || !email.includes('@')) continue;

    oldToEmail[rawKey] = email;
    if (acc.id) oldToEmail[acc.id] = email;
    oldToEmail[email] = email;

    const ex = accounts[email];
    const deleted = { ...((ex && ex.deletedLearners) || {}), ...(acc.deletedLearners || {}) };
    const lrMap = new Map();
    for (const l of (ex && ex.learners) || []) {
      if (l && l.id) lrMap.set(l.id, { ...l, ownerEmail: email });
    }
    for (const l of acc.learners || []) {
      if (!l || !l.id) continue;
      const prev = lrMap.get(l.id);
      if (!prev || (l.updatedAt || l.createdAt || 0) >= (prev.updatedAt || prev.createdAt || 0)) {
        lrMap.set(l.id, { ...(prev || {}), ...l, ownerEmail: email });
      }
    }

    const googleLinked = Boolean(
      (ex && ex.googleLinked) || acc.googleLinked || String(acc.authMode || '').startsWith('google')
    );

    accounts[email] = {
      id: email,
      email,
      picture: acc.picture || (ex && ex.picture) || '',
      authMode: acc.authMode || (ex && ex.authMode) || 'email_password',
      googleLinked,
      googleEmail: normalizeEmail(acc.googleEmail || (ex && ex.googleEmail) || (googleLinked ? email : '')),
      ...(acc.passwordHash || (ex && ex.passwordHash)
        ? {
            passwordSalt: acc.passwordSalt || (ex && ex.passwordSalt) || '',
            passwordHash: acc.passwordHash || (ex && ex.passwordHash) || '',
          }
        : {}),
      createdAt: Math.min(acc.createdAt || Date.now(), (ex && ex.createdAt) || acc.createdAt || Date.now()),
      lastLoginAt: Math.max(acc.lastLoginAt || 0, (ex && ex.lastLoginAt) || 0),
      ...(Object.keys(deleted).length ? { deletedLearners: deleted } : {}),
      learners: [...lrMap.values()].filter((l) => !deleted[l.id]),
    };
  }

  for (const [skey, st] of Object.entries((raw && raw.states) || {})) {
    const sep = skey.lastIndexOf(':');
    if (sep <= 0) continue;
    const oldId = skey.slice(0, sep);
    const lrId = skey.slice(sep + 1);
    const email = oldToEmail[oldId] || (oldId.includes('@') ? normalizeEmail(oldId) : '');
    if (!email || !lrId) continue;
    if (accounts[email]?.deletedLearners?.[lrId]) continue;
    const nk = `${email}:${lrId}`;
    states[nk] = states[nk] ? mergeLearnerState(states[nk], st) : st;
  }

  return { accounts, states };
}

function publicAccountView(store, email) {
  const acc = store.accounts[email];
  if (!acc) return null;
  const learners = (acc.learners || []).map((lr) => {
    const st = store.states[`${email}:${lr.id}`] || {};
    return {
      ...lr,
      ownerEmail: email,
      stats: {
        doneLessons: Object.keys((st.prog || {}).done || {}).length,
        srsCount: Object.keys(st.srs || {}).length,
        phrasesDone: Object.keys((st.daily || {}).phrasesDone || {}).length,
        daysCount: Object.keys((st.prog || {}).days || {}).length,
      },
    };
  });
  return {
    id: email,
    email,
    picture: acc.picture || '',
    authMode: acc.authMode || 'email_password',
    googleLinked: Boolean(acc.googleLinked),
    googleEmail: acc.googleEmail || '',
    hasPassword: Boolean(acc.passwordHash),
    createdAt: acc.createdAt || 0,
    lastLoginAt: acc.lastLoginAt || 0,
    learners,
  };
}

/* ---------- GitHub Private Repo Storage Layer ---------- */
function ghHeaders(token) {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'NinLingo-Sync-Worker/1.0',
    'Content-Type': 'application/json',
  };
}

async function readDb(env) {
  const owner = env.GITHUB_OWNER;
  const repo = env.GITHUB_REPO;
  const branch = env.GITHUB_BRANCH || 'main';
  const path = env.GITHUB_DB_PATH || 'db/accounts_store.json';
  const url = `${GH_API}/repos/${owner}/${repo}/contents/${path}?ref=${encodeURIComponent(branch)}&_t=${Date.now()}`;
  const res = await fetch(url, { headers: ghHeaders(env.GITHUB_DB_TOKEN), cf: { cacheTtl: 0 } });
  if (res.status === 404) {
    return { store: { accounts: {}, states: {} }, sha: null };
  }
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`GitHub DB read error (${res.status}): ${txt.slice(0, 120)}`);
  }
  const data = await res.json();
  const parsed = JSON.parse(base64ToUtf8(data.content || '') || '{"accounts":{},"states":{}}');
  return { store: normalizeStore(parsed), sha: data.sha || null };
}

async function mutateDb(env, message, mutator, maxRetries = 3) {
  const owner = env.GITHUB_OWNER;
  const repo = env.GITHUB_REPO;
  const branch = env.GITHUB_BRANCH || 'main';
  const path = env.GITHUB_DB_PATH || 'db/accounts_store.json';
  const url = `${GH_API}/repos/${owner}/${repo}/contents/${path}`;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const { store, sha } = await readDb(env);
    const result = await mutator(store);
    if (result && result.__abort) return result;

    const clean = normalizeStore(store);
    const body = {
      message,
      content: utf8ToBase64(JSON.stringify(clean)),
      branch,
      ...(sha ? { sha } : {}),
    };
    const res = await fetch(url, {
      method: 'PUT',
      headers: ghHeaders(env.GITHUB_DB_TOKEN),
      body: JSON.stringify(body),
    });
    if (res.status === 409 && attempt < maxRetries - 1) {
      continue;
    }
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`GitHub DB write error (${res.status}): ${txt.slice(0, 140)}`);
    }
    return { store: clean, result };
  }
  throw new Error('GitHub DB conflict retry limit exceeded');
}

/* ---------- CORS & HTTP Helpers ---------- */
function corsHeaders(request, env) {
  const origin = request.headers.get('Origin') || '';
  const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  let allowOrigin = allowed[0] || '*';
  if (
    origin &&
    (allowed.includes(origin) ||
      /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin) ||
      origin === `https://${String(env.GITHUB_OWNER || '').toLowerCase()}.github.io`)
  ) {
    allowOrigin = origin;
  }
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function jsonResp(request, env, data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...corsHeaders(request, env),
    },
  });
}

async function verifyGoogleCredential(credential) {
  // Verify with Google tokeninfo endpoint server-side
  const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
  if (!r.ok) throw new Error('Mã xác thực Google không hợp lệ hoặc đã hết hạn.');
  const info = await r.json();
  if (!info.email) throw new Error('Không lấy được email từ tài khoản Google.');
  return {
    email: normalizeEmail(info.email),
    picture: String(info.picture || ''),
  };
}

function findAccountEmail(store, email) {
  const clean = normalizeEmail(email);
  if (store.accounts[clean]) return clean;
  const found = Object.values(store.accounts).find(
    (a) => normalizeEmail(a.email) === clean || normalizeEmail(a.googleEmail) === clean
  );
  return found ? found.email : null;
}

/* ---------- Main Fetch Handler ---------- */
export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }

    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    try {
      if (path === '/' || path === '/health') {
        return jsonResp(request, env, {
          ok: true,
          service: 'ninlingo-api',
          dbConfigured: Boolean(env.GITHUB_DB_TOKEN && env.SESSION_SECRET),
          repo: `${env.GITHUB_OWNER}/${env.GITHUB_REPO}`,
        });
      }

      if (!env.GITHUB_DB_TOKEN || !env.SESSION_SECRET) {
        return jsonResp(request, env, { error: 'Server secrets not configured' }, 500);
      }

      const readBody = async () => {
        try {
          return await request.json();
        } catch {
          return {};
        }
      };

      /* ----- Public Auth Endpoints ----- */
      if (method === 'POST' && path === '/api/auth/register') {
        const body = await readBody();
        const email = normalizeEmail(body.email);
        const password = String(body.password || '');
        if (!email || !email.includes('@')) {
          return jsonResp(request, env, { error: 'Vui lòng nhập địa chỉ email hợp lệ.' }, 400);
        }
        if (password.length < 6) {
          return jsonResp(request, env, { error: 'Mật khẩu cần tối thiểu 6 ký tự.' }, 400);
        }

        const salt = randomHex(12);
        const pwHash = await hashPassword(password, salt);

        const out = await mutateDb(env, `auth: register ${email}`, (store) => {
          const existingKey = findAccountEmail(store, email);
          if (existingKey) {
            const ex = store.accounts[existingKey];
            if (ex.passwordHash) {
              return { __abort: true, status: 409, error: 'Email này đã được đăng ký. Vui lòng chuyển sang tab Đăng nhập.' };
            }
            ex.passwordSalt = salt;
            ex.passwordHash = pwHash;
            ex.lastLoginAt = Date.now();
            return { email: existingKey };
          }
          store.accounts[email] = {
            id: email,
            email,
            picture: '',
            authMode: 'email_password',
            googleLinked: false,
            googleEmail: '',
            passwordSalt: salt,
            passwordHash: pwHash,
            createdAt: Date.now(),
            lastLoginAt: Date.now(),
            learners: [],
          };
          return { email };
        });

        if (out.__abort) return jsonResp(request, env, { error: out.error }, out.status || 400);
        const accEmail = out.result.email;
        const token = await signSessionToken(accEmail, env.SESSION_SECRET);
        return jsonResp(request, env, { token, account: publicAccountView(out.store, accEmail) }, 201);
      }

      if (method === 'POST' && path === '/api/auth/login') {
        const body = await readBody();
        const email = normalizeEmail(body.email);
        const password = String(body.password || '');
        if (!email || !email.includes('@')) {
          return jsonResp(request, env, { error: 'Vui lòng nhập địa chỉ email hợp lệ.' }, 400);
        }
        if (!password) {
          return jsonResp(request, env, { error: 'Vui lòng nhập mật khẩu.' }, 400);
        }

        const { store } = await readDb(env);
        const key = findAccountEmail(store, email);
        if (!key) {
          return jsonResp(request, env, { error: 'Không tìm thấy tài khoản với email này. Hãy đăng ký mới hoặc đăng nhập bằng Google.' }, 404);
        }
        const acc = store.accounts[key];
        if (!acc.passwordHash) {
          return jsonResp(request, env, { error: 'Email này đang liên kết Google (chưa đặt mật khẩu). Hãy bấm "Đăng nhập bằng tài khoản Google".' }, 401);
        }
        const cand = await hashPassword(password, acc.passwordSalt || '');
        if (cand !== acc.passwordHash) {
          return jsonResp(request, env, { error: 'Mật khẩu không chính xác. Vui lòng kiểm tra lại.' }, 401);
        }

        const token = await signSessionToken(key, env.SESSION_SECRET);
        return jsonResp(request, env, { token, account: publicAccountView(store, key) });
      }

      if (method === 'POST' && path === '/api/auth/google') {
        const body = await readBody();
        const credential = String(body.credential || '').trim();
        let email = normalizeEmail(body.email);
        let picture = String(body.picture || '');
        let authMode = 'google_local';

        if (credential) {
          const info = await verifyGoogleCredential(credential);
          email = info.email;
          picture = info.picture || picture;
          authMode = 'google_oauth';
        }
        if (!email || !email.includes('@')) {
          return jsonResp(request, env, { error: 'Email Google không hợp lệ.' }, 400);
        }

        const out = await mutateDb(env, `auth: google ${email}`, (store) => {
          const existingKey = findAccountEmail(store, email);
          if (existingKey) {
            const ex = store.accounts[existingKey];
            ex.googleLinked = true;
            ex.googleEmail = email;
            if (picture) ex.picture = picture;
            if (authMode === 'google_oauth' || !ex.passwordHash) ex.authMode = authMode;
            ex.lastLoginAt = Date.now();
            return { email: existingKey };
          }
          store.accounts[email] = {
            id: email,
            email,
            picture,
            authMode,
            googleLinked: true,
            googleEmail: email,
            createdAt: Date.now(),
            lastLoginAt: Date.now(),
            learners: [],
          };
          return { email };
        });

        const accEmail = out.result.email;
        const token = await signSessionToken(accEmail, env.SESSION_SECRET);
        return jsonResp(request, env, { token, account: publicAccountView(out.store, accEmail) });
      }

      /* ----- Authenticated Endpoints (require Bearer session token) ----- */
      const authHeader = request.headers.get('Authorization') || '';
      const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const authedEmail = await verifySessionToken(bearer, env.SESSION_SECRET);
      if (!authedEmail) {
        return jsonResp(request, env, { error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' }, 401);
      }

      if (method === 'GET' && path === '/api/me') {
        const { store } = await readDb(env);
        const view = publicAccountView(store, authedEmail);
        if (!view) return jsonResp(request, env, { error: 'Không tìm thấy tài khoản.' }, 404);
        return jsonResp(request, env, { account: view });
      }

      if (method === 'POST' && path === '/api/me/link-google') {
        const body = await readBody();
        let gEmail = normalizeEmail(body.googleEmail);
        let gPic = String(body.picture || '');
        if (body.credential) {
          const info = await verifyGoogleCredential(String(body.credential));
          gEmail = info.email;
          gPic = info.picture || gPic;
        }
        if (!gEmail || !gEmail.includes('@')) {
          return jsonResp(request, env, { error: 'Email Google không hợp lệ.' }, 400);
        }
        const out = await mutateDb(env, `auth: link-google ${authedEmail}`, (store) => {
          const acc = store.accounts[authedEmail];
          if (!acc) return { __abort: true, status: 404, error: 'Không tìm thấy tài khoản.' };
          acc.googleLinked = true;
          acc.googleEmail = gEmail;
          if (gPic) acc.picture = gPic;
          return { ok: true };
        });
        if (out.__abort) return jsonResp(request, env, { error: out.error }, out.status || 400);
        return jsonResp(request, env, { account: publicAccountView(out.store, authedEmail) });
      }

      if (method === 'POST' && path === '/api/me/learners') {
        const body = await readBody();
        const name = String(body.name || '').trim();
        if (!name) return jsonResp(request, env, { error: 'Vui lòng nhập tên người học.' }, 400);
        const now = Date.now();
        const lrId = 'lr_' + now.toString(36) + randomHex(3);
        const learner = {
          id: lrId,
          ownerEmail: authedEmail,
          name,
          avatar: String(body.avatar || '🐼'),
          color: String(body.color || '#c83c3c'),
          roadmapId: String(body.roadmapId || 'fast-hsk12'),
          targetHsk: Number(body.targetHsk || 2),
          startLesson: Number(body.startLesson ?? 0),
          dailyGoal: Number(body.dailyGoal || 100),
          dailyPhrases: Number(body.dailyPhrases || 10),
          note: String(body.note || '').trim(),
          createdAt: now,
          updatedAt: now,
        };

        const out = await mutateDb(env, `learner: add ${name} (${authedEmail})`, (store) => {
          const acc = store.accounts[authedEmail];
          if (!acc) return { __abort: true, status: 404, error: 'Không tìm thấy tài khoản.' };
          acc.learners = [...(acc.learners || []), learner];
          if (body.initialState && typeof body.initialState === 'object') {
            store.states[`${authedEmail}:${lrId}`] = body.initialState;
          }
          return { learner };
        });
        if (out.__abort) return jsonResp(request, env, { error: out.error }, out.status || 400);
        return jsonResp(request, env, {
          learner: out.result.learner,
          account: publicAccountView(out.store, authedEmail),
        }, 201);
      }

      const lrMatch = path.match(/^\/api\/me\/learners\/([^/]+)$/);
      if (lrMatch) {
        const lrId = decodeURIComponent(lrMatch[1]);
        if (method === 'PUT') {
          const body = await readBody();
          const out = await mutateDb(env, `learner: update ${lrId} (${authedEmail})`, (store) => {
            const acc = store.accounts[authedEmail];
            if (!acc) return { __abort: true, status: 404, error: 'Không tìm thấy tài khoản.' };
            const target = (acc.learners || []).find((x) => x.id === lrId);
            if (!target) return { __abort: true, status: 404, error: 'Không tìm thấy người học.' };
            for (const k of ['name', 'avatar', 'color', 'roadmapId', 'targetHsk', 'startLesson', 'dailyGoal', 'dailyPhrases', 'note']) {
              if (body[k] !== undefined) target[k] = body[k];
            }
            target.updatedAt = Date.now();
            return { learner: target };
          });
          if (out.__abort) return jsonResp(request, env, { error: out.error }, out.status || 400);
          return jsonResp(request, env, {
            learner: out.result.learner,
            account: publicAccountView(out.store, authedEmail),
          });
        }
        if (method === 'DELETE') {
          const out = await mutateDb(env, `learner: delete ${lrId} (${authedEmail})`, (store) => {
            const acc = store.accounts[authedEmail];
            if (!acc) return { __abort: true, status: 404, error: 'Không tìm thấy tài khoản.' };
            acc.learners = (acc.learners || []).filter((x) => x.id !== lrId);
            acc.deletedLearners = { ...(acc.deletedLearners || {}), [lrId]: Date.now() };
            delete store.states[`${authedEmail}:${lrId}`];
            return { ok: true };
          });
          if (out.__abort) return jsonResp(request, env, { error: out.error }, out.status || 400);
          return jsonResp(request, env, { ok: true, account: publicAccountView(out.store, authedEmail) });
        }
      }

      const stMatch = path.match(/^\/api\/me\/learners\/([^/]+)\/state$/);
      if (stMatch) {
        const lrId = decodeURIComponent(stMatch[1]);
        if (method === 'GET') {
          const { store } = await readDb(env);
          const acc = store.accounts[authedEmail];
          if (!acc || !(acc.learners || []).some((x) => x.id === lrId)) {
            return jsonResp(request, env, { error: 'Không tìm thấy người học.' }, 404);
          }
          return jsonResp(request, env, { state: store.states[`${authedEmail}:${lrId}`] || {} });
        }
        if (method === 'PUT') {
          const body = await readBody();
          const incoming = body.state || {};
          const out = await mutateDb(env, `progress: ${lrId} (${authedEmail})`, (store) => {
            const acc = store.accounts[authedEmail];
            if (!acc || !(acc.learners || []).some((x) => x.id === lrId)) {
              return { __abort: true, status: 404, error: 'Không tìm thấy người học.' };
            }
            const key = `${authedEmail}:${lrId}`;
            store.states[key] = store.states[key] ? mergeLearnerState(store.states[key], incoming) : incoming;
            return { state: store.states[key] };
          });
          if (out.__abort) return jsonResp(request, env, { error: out.error }, out.status || 400);
          return jsonResp(request, env, { ok: true, state: out.result.state });
        }
      }

      return jsonResp(request, env, { error: 'Not found' }, 404);
    } catch (err) {
      return jsonResp(request, env, { error: err?.message || String(err) }, 500);
    }
  },
};
