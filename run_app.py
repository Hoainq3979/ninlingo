#!/usr/bin/env python3
"""
Local server for BaoLingo Studio (App hoc tieng Trung hang ngay).
- Serves static files from this App/ directory.
- Streams local MP3 tracks from ../Giao Tiep So Cap 1/SC_Noi-Mp3-Quyen I/ at /mp3/<n>
  with full HTTP Range support for audio seeking.
- Persistent JSON store for Google Accounts + Multiple Learner Profiles per Google Account
  with isolated roadmaps and learning progress (data/accounts_store.json).
- Supports BOTH real Google Identity Services (GIS) JWT verification (when googleClientId
  is configured in data/config.json or GOOGLE_CLIENT_ID env) AND instant local Google
  account sign-in so multi-learner profiles work out-of-the-box offline.
"""
import argparse
import base64
import hashlib
import http.server
import json
import mimetypes
import os
import re
import socketserver
import threading
import time
import urllib.parse
import urllib.request
import webbrowser

APP_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(APP_DIR, "data")
STORE_PATH = os.path.join(DATA_DIR, "accounts_store.json")
CONFIG_PATH = os.path.join(DATA_DIR, "config.json")
MP3_DIR = os.path.normpath(
    os.path.join(APP_DIR, "..", "Giao Tiep So Cap 1", "SC_Noi-Mp3-Quyen I")
)

STORE_LOCK = threading.Lock()

mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("application/javascript", ".mjs")
mimetypes.add_type("text/css", ".css")
mimetypes.add_type("application/json", ".json")
mimetypes.add_type("audio/mpeg", ".mp3")


def load_config():
    cfg = {"googleClientId": os.environ.get("GOOGLE_CLIENT_ID", "").strip()}
    if os.path.isfile(CONFIG_PATH):
        try:
            saved = json.load(open(CONFIG_PATH, encoding="utf-8"))
            if saved.get("googleClientId"):
                cfg["googleClientId"] = str(saved["googleClientId"]).strip()
        except Exception:
            pass
    return cfg


def save_config(cfg):
    os.makedirs(DATA_DIR, exist_ok=True)
    tmp = CONFIG_PATH + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(cfg, f, ensure_ascii=False, indent=2)
    os.replace(tmp, CONFIG_PATH)


def normalize_store(raw):
    if not isinstance(raw, dict):
        return {"accounts": {}, "states": {}}
    accounts = {}
    states = {}
    old_to_email = {}

    for raw_key, acc in (raw.get("accounts") or {}).items():
        if not isinstance(acc, dict):
            continue
        email = str(acc.get("email") or (raw_key if "@" in raw_key else "")).strip().lower()
        if not email or "@" not in email:
            continue
        old_to_email[raw_key] = email
        if acc.get("id"):
            old_to_email[str(acc["id"])] = email
        old_to_email[email] = email

        ex = accounts.get(email)
        deleted = {**((ex or {}).get("deletedLearners") or {}), **(acc.get("deletedLearners") or {})}
        lr_map = {}
        for l in (ex or {}).get("learners", []):
            if isinstance(l, dict) and l.get("id"):
                lr_map[l["id"]] = {**l, "ownerEmail": email}
        for l in acc.get("learners", []):
            if isinstance(l, dict) and l.get("id"):
                prev = lr_map.get(l["id"])
                if not prev or (l.get("updatedAt") or l.get("createdAt") or 0) >= (prev.get("updatedAt") or prev.get("createdAt") or 0):
                    lr_map[l["id"]] = {**(prev or {}), **l, "ownerEmail": email}

        g_linked = bool((ex or {}).get("googleLinked") or acc.get("googleLinked") or str(acc.get("authMode") or "").startswith("google"))
        merged = {
            "id": email,
            "email": email,
            "picture": acc.get("picture") or (ex or {}).get("picture") or "",
            "authMode": acc.get("authMode") or (ex or {}).get("authMode") or "email_password",
            "googleLinked": g_linked,
            "googleEmail": str(acc.get("googleEmail") or (ex or {}).get("googleEmail") or (email if g_linked else "")).strip().lower(),
            "createdAt": min(acc.get("createdAt") or int(time.time() * 1000), (ex or {}).get("createdAt") or acc.get("createdAt") or int(time.time() * 1000)),
            "lastLoginAt": max(acc.get("lastLoginAt") or 0, (ex or {}).get("lastLoginAt") or 0),
            "learners": [l for l in lr_map.values() if l["id"] not in deleted],
        }
        pw_hash = acc.get("passwordHash") or (ex or {}).get("passwordHash")
        if pw_hash:
            merged["passwordSalt"] = acc.get("passwordSalt") or (ex or {}).get("passwordSalt") or ""
            merged["passwordHash"] = pw_hash
        if deleted:
            merged["deletedLearners"] = deleted
        accounts[email] = merged

    for skey, st in (raw.get("states") or {}).items():
        if ":" not in skey:
            continue
        old_id, lr_id = skey.rsplit(":", 1)
        email = old_to_email.get(old_id) or (old_id.strip().lower() if "@" in old_id else "")
        if not email or not lr_id:
            continue
        if lr_id in (accounts.get(email) or {}).get("deletedLearners", {}):
            continue
        states[f"{email}:{lr_id}"] = st

    return {"accounts": accounts, "states": states}


def load_store():
    if not os.path.isfile(STORE_PATH):
        return {"accounts": {}, "states": {}}
    try:
        data = json.load(open(STORE_PATH, encoding="utf-8"))
        return normalize_store(data)
    except Exception:
        return {"accounts": {}, "states": {}}


def save_store(store):
    os.makedirs(DATA_DIR, exist_ok=True)
    tmp = STORE_PATH + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(normalize_store(store), f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, STORE_PATH)


def make_account_id(email: str, sub: str = ""):
    return email.strip().lower()


def decode_jwt_payload(token: str):
    parts = token.split(".")
    if len(parts) < 2:
        raise ValueError("Invalid JWT")
    b64 = parts[1] + "=" * (-len(parts[1]) % 4)
    return json.loads(base64.urlsafe_b64decode(b64).decode("utf-8"))


def verify_google_id_token(token: str, expected_aud: str = ""):
    # Try Google tokeninfo endpoint first for cryptographic verification
    try:
        url = "https://oauth2.googleapis.com/tokeninfo?id_token=" + urllib.parse.quote(token)
        req = urllib.request.Request(url, headers={"User-Agent": "BaoLingoStudio/2.0"})
        with urllib.request.urlopen(req, timeout=8) as r:
            info = json.loads(r.read().decode("utf-8"))
        if expected_aud and info.get("aud") != expected_aud:
            raise ValueError("Client ID mismatch")
        return {
            "sub": info.get("sub", ""),
            "email": info.get("email", ""),
            "name": info.get("name", "") or info.get("email", "").split("@")[0],
            "picture": info.get("picture", ""),
            "verified": True,
        }
    except Exception:
        # Offline fallback decode (still requires valid JWT payload with email)
        info = decode_jwt_payload(token)
        if not info.get("email"):
            raise ValueError("Token missing email")
        return {
            "sub": info.get("sub", ""),
            "email": info.get("email", ""),
            "name": info.get("name", "") or info.get("email", "").split("@")[0],
            "picture": info.get("picture", ""),
            "verified": False,
        }


def find_mp3(track_num: int):
    if not os.path.isdir(MP3_DIR):
        return None
    candidates = [
        f"{track_num:02d}.mp3",
        f"{track_num:03d}.mp3",
        f"{track_num}.mp3",
    ]
    if track_num == 0:
        candidates.insert(0, "00 片头.mp3")
    for name in candidates:
        p = os.path.join(MP3_DIR, name)
        if os.path.isfile(p):
            return p
    prefix = f"{track_num:02d}"
    for name in os.listdir(MP3_DIR):
        if name.lower().endswith(".mp3") and (
            name.startswith(prefix + ".") or name.startswith(prefix + " ")
        ):
            return os.path.join(MP3_DIR, name)
    return None


class AppHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=APP_DIR, **kwargs)

    def log_message(self, format, *args):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def _send_json(self, obj, status=200):
        payload = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def _read_json(self):
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length <= 0:
            return {}
        raw = self.rfile.read(min(length, 5 * 1024 * 1024))
        return json.loads(raw.decode("utf-8"))

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path == "/api/capabilities":
            cfg = load_config()
            self._send_json(
                {
                    "localMp3": os.path.isdir(MP3_DIR),
                    "accountsApi": True,
                    "googleClientId": cfg.get("googleClientId", ""),
                    "version": "3.0",
                }
            )
            return

        if path == "/api/accounts":
            with STORE_LOCK:
                store = load_store()
                accs = [
                    {
                        "id": a["email"],
                        "email": a["email"],
                        "picture": a.get("picture", ""),
                        "authMode": a.get("authMode", "local"),
                        "googleLinked": bool(a.get("googleLinked") or str(a.get("authMode", "")).startswith("google")),
                        "hasPassword": bool(a.get("passwordHash")),
                        "learnerCount": len(a.get("learners", [])),
                    }
                    for a in store["accounts"].values()
                ]
            self._send_json({"accounts": accs})
            return

        m = re.fullmatch(r"/api/account/([^/]+)", path)
        if m:
            acc_id = urllib.parse.unquote(m.group(1)).strip().lower()
            with STORE_LOCK:
                store = load_store()
                acc = store["accounts"].get(acc_id)
                if not acc:
                    self._send_json({"error": "Account not found"}, 404)
                    return
                learners_out = []
                for lr in acc.get("learners", []):
                    st = store["states"].get(f"{acc_id}:{lr['id']}", {})
                    learners_out.append({
                        **lr,
                        "ownerEmail": acc_id,
                        "stats": {
                            "doneLessons": len((st.get("prog") or {}).get("done", {})),
                            "srsCount": len(st.get("srs") or {}),
                            "phrasesDone": len((st.get("daily") or {}).get("phrasesDone", {})),
                            "daysCount": len((st.get("prog") or {}).get("days", {})),
                        },
                    })
                self._send_json({**acc, "id": acc_id, "email": acc_id, "learners": learners_out})
            return

        m = re.fullmatch(r"/api/learner/([^/]+)/([^/]+)/state", path)
        if m:
            acc_id = urllib.parse.unquote(m.group(1)).strip().lower()
            lr_id = urllib.parse.unquote(m.group(2))
            with STORE_LOCK:
                store = load_store()
                st = store["states"].get(f"{acc_id}:{lr_id}", {})
            self._send_json({"state": st})
            return

        m = re.fullmatch(r"/mp3/(\d+)(?:\.mp3)?", path)
        if m:
            track_num = int(m.group(1))
            fp = find_mp3(track_num)
            if not fp:
                self.send_error(404, "MP3 track not found")
                return
            self._serve_range_file(fp, "audio/mpeg")
            return

        super().do_GET()

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        try:
            body = self._read_json()
        except Exception:
            self._send_json({"error": "Invalid JSON"}, 400)
            return

        if path == "/api/config":
            cfg = load_config()
            if "googleClientId" in body:
                cfg["googleClientId"] = str(body["googleClientId"] or "").strip()
            save_config(cfg)
            self._send_json({"ok": True, "googleClientId": cfg["googleClientId"]})
            return

        if path == "/api/auth/register":
            email = str(body.get("email") or "").strip().lower()
            name = str(body.get("name") or "").strip() or email.split("@")[0]
            pw_salt = str(body.get("passwordSalt") or "").strip()
            pw_hash = str(body.get("passwordHash") or "").strip()
            if not email or "@" not in email:
                self._send_json({"error": "Vui lòng nhập email hợp lệ."}, 400)
                return
            if not pw_hash:
                self._send_json({"error": "Thiếu mật khẩu hợp lệ."}, 400)
                return
            now_ms = int(time.time() * 1000)
            with STORE_LOCK:
                store = load_store()
                existing = next(
                    (a for a in store["accounts"].values() if a.get("email", "").lower() == email),
                    None,
                )
                if existing:
                    if existing.get("passwordHash"):
                        self._send_json({"error": "Email này đã được đăng ký. Vui lòng đăng nhập."}, 409)
                        return
                    existing["passwordSalt"] = pw_salt
                    existing["passwordHash"] = pw_hash
                    existing["name"] = name or existing.get("name", "")
                    acc = existing
                else:
                    acc_id = make_account_id(email)
                    acc = {
                        "id": acc_id,
                        "email": email,
                        "name": name,
                        "picture": "",
                        "authMode": "email_password",
                        "googleLinked": False,
                        "passwordSalt": pw_salt,
                        "passwordHash": pw_hash,
                        "createdAt": now_ms,
                        "lastLoginAt": now_ms,
                        "learners": [],
                    }
                    store["accounts"][acc_id] = acc
                save_store(store)
                self._send_json({"account": acc}, 201)
            return

        if path == "/api/auth/login":
            email = str(body.get("email") or "").strip().lower()
            password = str(body.get("password") or "")
            if not email or not password:
                self._send_json({"error": "Vui lòng nhập đầy đủ email và mật khẩu."}, 400)
                return
            with STORE_LOCK:
                store = load_store()
                acc = next(
                    (a for a in store["accounts"].values() if a.get("email", "").lower() == email),
                    None,
                )
                if not acc:
                    self._send_json({"error": "Không tìm thấy tài khoản với email này."}, 404)
                    return
                stored_hash = acc.get("passwordHash") or ""
                if not stored_hash:
                    self._send_json({"error": "Tài khoản này đang đăng nhập bằng Google (chưa có mật khẩu)."}, 401)
                    return
                salt = acc.get("passwordSalt") or ""
                cand = "sha256:" + hashlib.sha256(f"{salt}:{password}".encode("utf-8")).hexdigest()
                if cand != stored_hash:
                    self._send_json({"error": "Mật khẩu không chính xác."}, 401)
                    return
                acc["lastLoginAt"] = int(time.time() * 1000)
                save_store(store)
                self._send_json({"account": acc})
            return

        m = re.fullmatch(r"/api/account/([^/]+)/link-google", path)
        if m:
            acc_id = urllib.parse.unquote(m.group(1)).strip().lower()
            g_email = str(body.get("googleEmail") or "").strip().lower()
            g_pic = str(body.get("picture") or "").strip()
            g_name = str(body.get("name") or "").strip()
            if not g_email or "@" not in g_email:
                self._send_json({"error": "Email Google không hợp lệ."}, 400)
                return
            with STORE_LOCK:
                store = load_store()
                acc = store["accounts"].get(acc_id)
                if not acc:
                    self._send_json({"error": "Account not found"}, 404)
                    return
                acc["googleLinked"] = True
                acc["googleEmail"] = g_email
                if g_pic:
                    acc["picture"] = g_pic
                if g_name and not acc.get("name"):
                    acc["name"] = g_name
                save_store(store)
                self._send_json({"account": acc})
            return

        if path == "/api/auth/google":
            cfg = load_config()
            credential = str(body.get("credential") or "").strip()
            if credential:
                try:
                    info = verify_google_id_token(credential, cfg.get("googleClientId", ""))
                except Exception as e:
                    self._send_json({"error": f"Xác thực Google thất bại: {e}"}, 401)
                    return
                email = info["email"].strip().lower()
                name = info["name"].strip()
                picture = info["picture"]
                sub = info["sub"]
                auth_mode = "google_oauth" if info["verified"] else "google_jwt"
            else:
                email = str(body.get("email") or "").strip().lower()
                name = str(body.get("name") or "").strip()
                picture = str(body.get("picture") or "").strip()
                sub = ""
                auth_mode = "google_local"
                if not email or "@" not in email:
                    self._send_json({"error": "Vui lòng nhập email Google hợp lệ (vd: ten@gmail.com)"}, 400)
                    return
                if not name:
                    name = email.split("@")[0]

            acc_id = make_account_id(email, sub)
            now_ms = int(time.time() * 1000)

            with STORE_LOCK:
                store = load_store()
                acc = next(
                    (
                        a
                        for a in store["accounts"].values()
                        if a.get("email", "").lower() == email
                        or a.get("googleEmail", "").lower() == email
                    ),
                    store["accounts"].get(acc_id),
                )
                if not acc:
                    acc = {
                        "id": acc_id,
                        "email": email,
                        "name": name,
                        "picture": picture,
                        "authMode": auth_mode,
                        "googleLinked": True,
                        "googleEmail": email,
                        "createdAt": now_ms,
                        "lastLoginAt": now_ms,
                        "learners": [],
                    }
                    store["accounts"][acc_id] = acc
                else:
                    acc["name"] = name or acc["name"]
                    if picture:
                        acc["picture"] = picture
                    acc["googleLinked"] = True
                    acc["googleEmail"] = email
                    if auth_mode == "google_oauth" or not acc.get("passwordHash"):
                        acc["authMode"] = auth_mode
                    acc["lastLoginAt"] = now_ms
                save_store(store)
                self._send_json({"account": acc})
            return

        m = re.fullmatch(r"/api/account/([^/]+)/learners", path)
        if m:
            acc_id = urllib.parse.unquote(m.group(1)).strip().lower()
            name = str(body.get("name") or "").strip()
            if not name:
                self._send_json({"error": "Vui lòng nhập tên người học"}, 400)
                return
            now_ms = int(time.time() * 1000)
            lr_id = "lr_" + hashlib.sha256(f"{acc_id}:{name}:{now_ms}".encode()).hexdigest()[:10]
            learner = {
                "id": lr_id,
                "name": name,
                "avatar": str(body.get("avatar") or "🐼"),
                "color": str(body.get("color") or "#c83c3c"),
                "roadmapId": str(body.get("roadmapId") or "fast-hsk12"),
                "targetHsk": int(body.get("targetHsk") or 2),
                "startLesson": int(body.get("startLesson") if body.get("startLesson") is not None else 0),
                "dailyGoal": int(body.get("dailyGoal") or 100),
                "dailyPhrases": int(body.get("dailyPhrases") or 10),
                "note": str(body.get("note") or "").strip(),
                "createdAt": now_ms,
            }
            with STORE_LOCK:
                store = load_store()
                acc = store["accounts"].get(acc_id)
                if not acc:
                    self._send_json({"error": "Account not found"}, 404)
                    return
                acc.setdefault("learners", []).append(learner)
                if body.get("initialState"):
                    store["states"][f"{acc_id}:{lr_id}"] = body["initialState"]
                save_store(store)
            self._send_json({"learner": learner}, 201)
            return

        self._send_json({"error": "Not found"}, 404)

    def do_PUT(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        try:
            body = self._read_json()
        except Exception:
            self._send_json({"error": "Invalid JSON"}, 400)
            return

        if path == "/api/store/sync":
            incoming = body.get("store") or {}
            with STORE_LOCK:
                save_store(incoming)
            self._send_json({"ok": True})
            return

        m = re.fullmatch(r"/api/account/([^/]+)/learners/([^/]+)", path)
        if m:
            acc_id = urllib.parse.unquote(m.group(1)).strip().lower()
            lr_id = urllib.parse.unquote(m.group(2))
            with STORE_LOCK:
                store = load_store()
                acc = store["accounts"].get(acc_id)
                if not acc:
                    self._send_json({"error": "Account not found"}, 404)
                    return
                target = next((x for x in acc.get("learners", []) if x["id"] == lr_id), None)
                if not target:
                    self._send_json({"error": "Learner not found"}, 404)
                    return
                for key in ("name", "avatar", "color", "roadmapId", "targetHsk", "startLesson", "dailyGoal", "dailyPhrases", "note", "updatedAt"):
                    if key in body:
                        target[key] = body[key]
                save_store(store)
            self._send_json({"learner": target})
            return

        m = re.fullmatch(r"/api/learner/([^/]+)/([^/]+)/state", path)
        if m:
            acc_id = urllib.parse.unquote(m.group(1)).strip().lower()
            lr_id = urllib.parse.unquote(m.group(2))
            with STORE_LOCK:
                store = load_store()
                store["states"][f"{acc_id}:{lr_id}"] = body.get("state", {})
                save_store(store)
            self._send_json({"ok": True})
            return

        self._send_json({"error": "Not found"}, 404)

    def do_DELETE(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        m = re.fullmatch(r"/api/account/([^/]+)/learners/([^/]+)", path)
        if m:
            acc_id = urllib.parse.unquote(m.group(1)).strip().lower()
            lr_id = urllib.parse.unquote(m.group(2))
            with STORE_LOCK:
                store = load_store()
                acc = store["accounts"].get(acc_id)
                if not acc:
                    self._send_json({"error": "Account not found"}, 404)
                    return
                acc["learners"] = [x for x in acc.get("learners", []) if x["id"] != lr_id]
                acc.setdefault("deletedLearners", {})[lr_id] = int(time.time() * 1000)
                store["states"].pop(f"{acc_id}:{lr_id}", None)
                save_store(store)
            self._send_json({"ok": True})
            return

        self._send_json({"error": "Not found"}, 404)

    def _serve_range_file(self, fp: str, content_type: str):
        size = os.path.getsize(fp)
        range_header = self.headers.get("Range")
        start, end = 0, size - 1
        status = 200

        if range_header:
            m = re.match(r"bytes=(\d*)-(\d*)", range_header)
            if m:
                if m.group(1):
                    start = int(m.group(1))
                if m.group(2):
                    end = min(int(m.group(2)), size - 1)
                if start >= size or start > end:
                    self.send_response(416)
                    self.send_header("Content-Range", f"bytes */{size}")
                    self.end_headers()
                    return
                status = 206

        length = end - start + 1
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(length))
        if status == 206:
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.end_headers()

        with open(fp, "rb") as f:
            f.seek(start)
            remaining = length
            while remaining > 0:
                chunk = f.read(min(65536, remaining))
                if not chunk:
                    break
                try:
                    self.wfile.write(chunk)
                except BrokenPipeError:
                    break
                remaining -= len(chunk)


class ThreadingHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def main():
    parser = argparse.ArgumentParser(description="Run BaoLingo Studio locally")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--open", action="store_true", help="Open browser automatically")
    args = parser.parse_args()

    url = f"http://{args.host}:{args.port}/"
    server = ThreadingHTTPServer((args.host, args.port), AppHandler)
    print(f"BaoLingo Studio v3.0 running at {url}")
    print(f"Local MP3 directory: {'READY' if os.path.isdir(MP3_DIR) else 'NOT FOUND'}")
    print(f"Accounts store: {STORE_PATH}")

    if args.open:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
