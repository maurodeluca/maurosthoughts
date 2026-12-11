// DEAD_PIXEL.EXE — Firebase leaderboards (all-time and daily) and the score table UI.
import { initializeApp } from 'firebase/app';
import { get as dbGet, getDatabase, limitToLast, orderByChild, push as dbPush, query as dbQuery, ref as dbRef } from 'firebase/database';
import { S } from './state.js';

// ── Firebase setup ────────────────────────────────────────
// Named app: the site's thought playground uses the default Firebase app on the same page.
const dpApp = initializeApp({
  apiKey: "AIzaSyCwk7YWL0WJ0OouA7OW17reL9022lazYpQ",
  authDomain: "dead-pixel-line.firebaseapp.com",
  databaseURL: "https://dead-pixel-line-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "dead-pixel-line",
  storageBucket: "dead-pixel-line.firebasestorage.app",
  messagingSenderId: "970162498167",
  appId: "1:970162498167:web:88e74849ffe2367f83b472"
}, 'dead-pixel');
const db = getDatabase(dpApp);
const allTimeRef = dbRef(db, 'highscores');
const dailyRef = () => dbRef(db, 'daily/' + S.todayKey());
// Which board the current run (and the title screen) shows.
S.boardMode = 'all';
const boardRef = (mode = S.boardMode) => mode === 'daily' ? dailyRef() : allTimeRef;
S.escapeHtml = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));

// ── High score system (Firebase Realtime DB) ──────────────
const HS_MAX = 8;
let cachedScores = []; // local cache so UI is snappy

function loadScores(mode = S.boardMode) {
  // Only the top entries are fetched; the database keeps every run.
  const doFetch = dbGet(dbQuery(boardRef(mode), orderByChild('pts'), limitToLast(HS_MAX)));
  return doFetch.then(snap => {
    const arr = [];
    snap.forEach(child => {
      const v = child.val();
      if (v && typeof v === 'object') arr.push({ key: child.key, ...v });
    });
    arr.sort((a, b) => (b.pts||0) - (a.pts||0));
    cachedScores = arr.slice(0, HS_MAX);
    return cachedScores;
  }).catch(err => {
    console.warn('[HS] Firebase read FAILED:', err);
    return cachedScores;
  });
}

export function insertScore(initials, pts) {
  // Database rules accept new entries only (no edits or deletes), so there is no pruning here.
  return dbPush(boardRef(), {
    name: initials.toUpperCase(),
    pts,
    depth: S.currentLevel,
    date: Date.now()
  }).then(() => loadScores()).catch(err => {
    console.warn('Firebase write failed:', err);
    return cachedScores;
  });
}

export function getRunScore() {
  const base = S.currentLevel * 1000 + S.score * 100;
  const mult = S.runModifier ? S.runModifier.mult : 1;
  const bonusScore = (S.bonusObj && S.bonusObj.collected) ? 500 : 0;
  const terminalScore = S.visitedTerminals.size * 200;
  return Math.round((base + bonusScore + terminalScore) * mult);
}

export async function isHighScore(pts) {
  if (S.runUnranked) return false;
  const scores = await loadScores();
  return scores.length < HS_MAX || pts > (scores[scores.length - 1]?.pts || 0);
}

export function renderScoreTable(container, highlightPts, mode = S.boardMode) {
  // Show loading shimmer, then fetch
  container.innerHTML = '<div style="font-size:10px;letter-spacing:.15em;opacity:.3;color:var(--muted)">LOADING SCORES...</div>';
  loadScores(mode).then(scores => {
    if (scores.length === 0) {
      container.innerHTML = '<div style="font-size:10px;letter-spacing:.15em;opacity:.3;color:var(--muted)">'
        + (mode === 'daily' ? 'NO RUNS TODAY YET. BE THE FIRST.' : 'NO HIGH SCORES YET') + '</div>';
      return;
    }
    let html = '<table><tr><th>RNK</th><th>NAME</th><th>SCORE</th><th>DEPTH</th></tr>';
    const maxShow = Math.min(scores.length, HS_MAX);
    for (let i = 0; i < HS_MAX; i++) {
      if (i < maxShow) {
        const s = scores[i];
        const isNew = (s.pts === highlightPts && i === scores.findIndex(x => x.pts === highlightPts));
        const cls = isNew ? ' class="hs-new"' : '';
        html += `<tr><td class="hs-rank">${String(i+1).padStart(2,'0')}.</td><td${cls}>${S.escapeHtml(s.name)}</td><td${cls}>${String(Number(s.pts)||0).padStart(7,'0')}</td><td${cls}>LV${Number(s.depth)||0}</td></tr>`;
      } else {
        html += `<tr class="hs-empty"><td class="hs-rank">${String(i+1).padStart(2,'0')}.</td><td>---</td><td>0000000</td><td>LV0</td></tr>`;
      }
    }
    html += '</table>';
    container.innerHTML = html;
  });
}

export function showInitialsEntry(container, onDone) {
  const chars = ['A','A','A'];
  function render() {
    container.style.display = '';
    container.innerHTML = `
      <div class="hs-entry-label">NEW HIGH SCORE — ENTER INITIALS</div>
      <div class="hs-entry-input">
        ${chars.map((ch, i) => `<div class="hs-char" data-idx="${i}">${ch}</div>`).join('')}
        <button class="hs-confirm" id="hs-ok">OK</button>
      </div>
    `;
    container.querySelectorAll('.hs-char').forEach(el => {
      const idx = parseInt(el.dataset.idx);
      el.addEventListener('click', () => {
        let code = chars[idx].charCodeAt(0);
        code = code >= 90 ? 65 : code + 1; // wrap Z→A
        chars[idx] = String.fromCharCode(code);
        render();
      });
      el.addEventListener('contextmenu', e => {
        e.preventDefault();
        let code = chars[idx].charCodeAt(0);
        code = code <= 65 ? 90 : code - 1; // wrap A→Z
        chars[idx] = String.fromCharCode(code);
        render();
      });
    });
    document.getElementById('hs-ok').addEventListener('click', () => {
      container.style.display = 'none';
      onDone(chars.join(''));
    });
  }
  render();
}

