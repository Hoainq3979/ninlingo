/* ==========================================================================
   Speech Engine (zh-CN TTS, Sequential Playback, SFX, Local MP3 Mini-Player)
   ========================================================================== */
import { S, save, markDay } from './state.js';

let zhVoice = null;
let claudeTts = null;
let seqToken = 0;

function pickVoice() {
  try {
    const vs = speechSynthesis.getVoices() || [];
    zhVoice =
      vs.find((v) => /zh[-_]CN/i.test(v.lang) && /Microsoft|Google|Xiaoxiao|Yunxi/i.test(v.name)) ||
      vs.find((v) => /zh[-_]CN/i.test(v.lang)) ||
      vs.find((v) => /^zh/i.test(v.lang)) ||
      null;
  } catch {
    /* ignore */
  }
}

try {
  pickVoice();
  if (typeof speechSynthesis !== 'undefined') {
    speechSynthesis.onvoiceschanged = pickVoice;
  }
  if (window.claude?.use) {
    window.claude.use('tts').then((t) => { claudeTts = t; }).catch(() => {});
  }
} catch {
  /* ignore */
}

export function stopSpeaking() {
  seqToken++;
  try { speechSynthesis.cancel(); } catch { /* ignore */ }
}

export async function say(text, rateOverride = null) {
  const clean = String(text || '')
    .replace(/[（(].*?[)）]/g, '')
    .replace(/[…/]/g, ' ')
    .trim();
  if (!clean) return;
  const rate = rateOverride || S.settings.rate || 0.85;

  if (typeof speechSynthesis !== 'undefined') {
    if (!zhVoice) pickVoice();
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(clean);
      if (zhVoice) {
        u.voice = zhVoice;
        u.lang = zhVoice.lang;
      } else {
        u.lang = 'zh-CN';
      }
      u.rate = rate;
      return await new Promise((resolve) => {
        u.onend = () => resolve(true);
        u.onerror = () => resolve(false);
        speechSynthesis.speak(u);
      });
    } catch {
      /* fall through */
    }
  }
  if (claudeTts) {
    try {
      await claudeTts.speak(clean, { language: 'zh-CN', rate: Math.max(0.7, rate) });
      return true;
    } catch {
      claudeTts = null;
    }
  }
  return false;
}

export async function playSequence(lines, onIndex = null, rateOverride = null) {
  const my = ++seqToken;
  for (let i = 0; i < lines.length; i++) {
    if (my !== seqToken) return;
    onIndex?.(i);
    await say(lines[i], rateOverride);
    if (my !== seqToken) return;
    await new Promise((r) => setTimeout(r, 380));
  }
  if (my === seqToken) onIndex?.(-1);
}

/* ---------- Web Audio Micro-SFX ---------- */
let audioCtx = null;
function getCtx() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function tone(freq, dur, type = 'sine', vol = 0.09, delay = 0) {
  if (!S.settings.sfx) return;
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  } catch {
    /* ignore */
  }
}

export const sfx = {
  ok() {
    tone(523.25, 0.11, 'triangle', 0.1, 0);
    tone(659.25, 0.16, 'triangle', 0.1, 0.08);
  },
  bad() {
    tone(220, 0.14, 'sawtooth', 0.06, 0);
    tone(175, 0.18, 'sawtooth', 0.05, 0.09);
  },
  zap() {
    tone(680, 0.07, 'sine', 0.09, 0);
    tone(980, 0.1, 'triangle', 0.08, 0.05);
  },
  win() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) =>
      tone(f, 0.18, 'triangle', 0.09, idx * 0.09)
    );
  },
};

/* ---------- Speech Recognition (Shadowing) ---------- */
export function getSpeechRecognition() {
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

/* ---------- Global MP3 Mini-Player ---------- */
let currentTrack = null;
const mp3Speeds = [0.75, 0.9, 1.0, 1.15, 1.25];
let mp3SpeedIdx = 2;

export function getCurrentTrack() {
  return currentTrack;
}

export function playTrack(track, onChange) {
  const playerWrap = document.getElementById('miniPlayer');
  const audio = document.getElementById('globalAudio');
  const titleEl = document.getElementById('miniTitle');
  const subEl = document.getElementById('miniSub');

  if (!S.caps.localMp3) {
    const id = /^[\w-]+$/.test(track.drive || '') ? track.drive : null;
    const url = id
      ? `https://drive.google.com/file/d/${id}/view`
      : S.audio.folder
      ? `https://drive.google.com/drive/folders/${S.audio.folder}`
      : null;
    if (url) window.open(url, '_blank', 'noopener');
    return false;
  }

  currentTrack = track;
  playerWrap.hidden = false;
  titleEl.textContent = track.t;
  subEl.textContent = track.l
    ? `Bài ${track.l}${track.p ? ` · trang ${track.p}` : ''}`
    : 'Phát triển Hán ngữ I';

  audio.src = `/mp3/${track.n}`;
  audio.playbackRate = mp3Speeds[mp3SpeedIdx];
  audio.play().catch(() => {});

  audio.onended = () => {
    S.prog.heard = S.prog.heard || {};
    S.prog.heard[track.n] = Date.now();
    markDay();
    save();
    onChange?.();
    if (!audio.loop) {
      const idx = S.audio.tracks.findIndex((t) => t.n === track.n);
      if (idx >= 0 && idx + 1 < S.audio.tracks.length) {
        playTrack(S.audio.tracks[idx + 1], onChange);
      }
    }
  };
  onChange?.();
  return true;
}

export function initMiniPlayer() {
  const playerWrap = document.getElementById('miniPlayer');
  const audio = document.getElementById('globalAudio');
  const speedBtn = document.getElementById('miniSpeedBtn');
  const loopBtn = document.getElementById('miniLoopBtn');
  const closeBtn = document.getElementById('miniCloseBtn');

  speedBtn.onclick = () => {
    mp3SpeedIdx = (mp3SpeedIdx + 1) % mp3Speeds.length;
    const r = mp3Speeds[mp3SpeedIdx];
    audio.playbackRate = r;
    speedBtn.textContent = r + 'x';
  };
  loopBtn.onclick = () => {
    audio.loop = !audio.loop;
    loopBtn.classList.toggle('on', audio.loop);
  };
  closeBtn.onclick = () => {
    audio.pause();
    currentTrack = null;
    playerWrap.hidden = true;
  };
}
