// ============================================================
// BLOG.JS
// Loads data/posts.json and renders the diary list on blog.html.
// Each post shows as a collapsed card (thumbnail + title + subtitle
// + date/location) that expands in place to show the full post
// when tapped. Posts render in the order they appear in the JSON
// file — newest first, so add new posts to the TOP of the array.
// ============================================================
document.addEventListener('DOMContentLoaded', () => {
  const list = document.getElementById('blog-list');
  if (!list) return;

  fetch('data/posts.json')
    .then(res => res.json())
    .then(posts => {
      list.innerHTML = '';
      posts.forEach(post => list.appendChild(renderPost(post)));
    })
    .catch(() => {
      list.innerHTML = '<p>Couldn\'t load posts right now.</p>';
    });
});

function renderPost(post) {
  const item = document.createElement('div');
  item.className = 'blog-item';

  const dateStr = formatDate(post.date);

  item.innerHTML = `
    ${post.image ? `<img class="blog-thumb" src="${post.image}" alt="${escapeAttr(post.title)}">` : ''}
    <div class="blog-main">
      <h3>${post.title}</h3>
      ${post.subtitle ? `<p class="blog-subtitle">${post.subtitle}</p>` : ''}
      <div class="blog-meta">${dateStr}${post.location ? ' · ' + post.location : ''}</div>
      <div class="blog-body"></div>
    </div>
  `;

  const body = item.querySelector('.blog-body');
  let loaded = false;

  // The whole card header (thumbnail, title, subtitle, date) toggles the
  // post open/closed. Clicks INSIDE the open post body (reading, tapping
  // the audio player, comments, links) must never collapse it.
  item.style.cursor = 'pointer';
  body.style.cursor = 'auto';
  item.addEventListener('click', (e) => {
    // composedPath() is a snapshot taken when the click happened, so it still
    // knows the tap was inside the post even if the tapped element has since
    // been swapped out of the page (which is what used to collapse the post).
    const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
    if (path.includes(body) || (e.target.closest && e.target.closest('.blog-body'))) return;
    if (!loaded) {
      // The post text is built first so the audio player can follow along in it
      // (highlighting the paragraph being read).
      const contentDiv = document.createElement('div');
      contentDiv.innerHTML = post.content || '';
      body.appendChild(buildReaderBar(post, contentDiv));
      body.appendChild(contentDiv);
      loadComments(body, post.slug);
      loaded = true;
    }
    body.classList.toggle('open');
  });

  return item;
}

// ============================================================
// AUDIO READER — uses the browser's built-in text-to-speech
// (Web Speech API): no cost, no account, no files to host. The
// voices on offer depend on the visitor's device/browser.
//
// How the narration works:
//  1. The post is split into blocks (headings, paragraphs, list items).
//  2. Each block is cleaned up for speech (units spelled out, dashes and
//     brackets turned into commas, "5–10" read as "5 to 10", etc.).
//  3. Blocks are split into sentences, and long sentences are split again
//     at commas so there is an audible breath there.
//  4. Pieces are spoken ONE AT A TIME, with a timed pause between them:
//     short after a comma, longer after a sentence, longest after a
//     paragraph or heading. The listener can pick Tight / Natural / Relaxed.
// ============================================================
let readerSession = 0;          // bumped on every new narration so stale events from an old one are ignored
let resetActiveReader = null;   // resets the UI of whichever post is currently narrating
let lastUserScroll = 0;         // when the visitor last scrolled by hand (auto-follow backs off for a few seconds)
let readerCssAdded = false;

const ICON_PLAY = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>';
const ICON_PAUSE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4.5" height="14" rx="1.2"/><rect x="13.5" y="5" width="4.5" height="14" rx="1.2"/></svg>';
const ICON_BACK = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 6l-6 6 6 6"/><path d="M19 6l-6 6 6 6"/></svg>';
const ICON_FWD = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 6l6 6-6 6"/><path d="M13 6l6 6-6 6"/></svg>';

// ---- pause lengths (milliseconds, at 1× speed, "Natural") -----------------
const GAPS = {
  clause: 170,        // after a comma break inside a long sentence
  sentence: 330,      // after a full stop inside a paragraph
  item: 520,          // after a list item / review line
  label: 240,         // after a small label such as "Cost" or "Highs"
  para: 900,          // after a paragraph
  headAfter: 650,     // after a heading
  headBefore: 350,    // extra breath before a heading starts
  intro: 1000         // after the title + subtitle
};
// scale = how much the pauses stretch; split = sentences longer than this are
// broken at commas (lower number = more audible comma breaks)
const PAUSE_PRESETS = {
  tight:   { label: 'Tight',   scale: 0.55, split: 230 },
  natural: { label: 'Natural', scale: 1,    split: 140 },
  relaxed: { label: 'Relaxed', scale: 1.5,  split: 85 }
};
const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const READER_PREFS_KEY = 'dbm.reader.v1';

function loadReaderPrefs() {
  try { return JSON.parse(localStorage.getItem(READER_PREFS_KEY)) || {}; } catch (e) { return {}; }
}
function saveReaderPrefs(patch) {
  try { localStorage.setItem(READER_PREFS_KEY, JSON.stringify(Object.assign(loadReaderPrefs(), patch))); } catch (e) { /* private mode: just don't remember */ }
}

// ---- text preparation -------------------------------------------------------
function cleanForSpeech(text) {
  return String(text)
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, '')      // emoji
    .replace(/\s*[:;]-?[)(]/g, '').replace(/\s*:-?D\b/g, '')            // :) :( ;) :D
    .replace(/[\[\]]/g, '')                                            // [square brackets]
    .replace(/\be\.g\.,?/gi, 'for example,')
    .replace(/\bi\.e\.,?/gi, 'that is,')
    .replace(/\betc\./gi, 'etcetera')
    .replace(/\bvs\.?/gi, 'versus')
    .replace(/(\d[\d,.]*)\s?km\b/gi, (m, n) => n + ' ' + (parseFloat(n.replace(/,/g, '')) === 1 ? 'kilometre' : 'kilometres'))
    .replace(/(\d[\d,.]*)\s?cm\b/gi, (m, n) => n + ' ' + (parseFloat(n.replace(/,/g, '')) === 1 ? 'centimetre' : 'centimetres'))
    .replace(/(\d[\d,.]*)\s?kg\b/gi, (m, n) => n + ' ' + (parseFloat(n.replace(/,/g, '')) === 1 ? 'kilogram' : 'kilograms'))
    .replace(/(\d[\d,.]*)\s?m\b(?![a-z])/g, (m, n) => n + ' ' + (parseFloat(n.replace(/,/g, '')) === 1 ? 'metre' : 'metres'))
    .replace(/(\d)\+/g, '$1 plus')
    .replace(/\bkm\b/gi, 'kilometres')
    .replace(/°\s?C\b/g, ' degrees Celsius')
    .replace(/(\d)\s?[–-]\s?(\d)/g, '$1 to $2')                         // 5–10 → 5 to 10
    .replace(/\s*[—–]\s*/g, ', ')                                        // dashes → a comma pause
    .replace(/\s*\(([^)]*)\)/g, ', $1,')                                 // (aside) → , aside,
    .replace(/&/g, ' and ')
    .replace(/\bA\/B\b/g, 'A B')
    .replace(/\s*\/\s*/g, ' or ')
    .replace(/,\s*,+/g, ',')
    .replace(/,\s*([.!?…])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

// Splits into sentences without breaking on decimals ("1.5 hours") or abbreviations ("Dr. Smith")
function splitSentences(text) {
  const SAFE = '\uE000';
  const protectedText = text.replace(/(\d)\.(\d)/g, '$1' + SAFE + '$2');
  const parts = protectedText.match(/[^.!?…]+(?:[.!?…]+["”')\]]*\s*|$)/g) || [protectedText];
  const out = [];
  parts.forEach(p => {
    const prev = out[out.length - 1];
    if (prev && /(?:\b(?:Mr|Mrs|Ms|Dr|St|No)\.|\b[A-Z]\.)\s*$/.test(prev)) out[out.length - 1] = prev + p;
    else out.push(p);
  });
  return out.map(s => s.split(SAFE).join('.').trim()).filter(s => /[A-Za-z0-9]/.test(s));
}

// Long sentences are broken at commas/semicolons/colons into pieces of a sensible
// size (never choppy 3-word fragments), and never longer than 220 characters
// (long utterances get cut off by some browsers).
function splitLong(sentence, threshold) {
  const HARD = 220, MIN = 30;
  if (sentence.length <= Math.min(threshold, HARD)) return [sentence];
  const clauses = sentence.match(/[^,;:]+[,;:]?\s*/g) || [sentence];
  const target = Math.min(HARD, Math.max(60, Math.round(threshold * 0.8)));
  const pieces = [];
  let cur = '';
  clauses.forEach(c => {
    if (cur && cur.length >= MIN && (cur + c).length > target) { pieces.push(cur.trim()); cur = ''; }
    cur += c;
  });
  if (cur.trim()) {
    if (pieces.length && cur.trim().length < MIN) pieces[pieces.length - 1] += ' ' + cur.trim();
    else pieces.push(cur.trim());
  }
  const out = [];
  pieces.forEach(p => {
    let rest = p;
    while (rest.length > HARD) {                      // cut into EQUAL halves/thirds so no stub like "Picchu." is left over
      const n = Math.ceil(rest.length / HARD), t = Math.ceil(rest.length / n);
      let cut = rest.lastIndexOf(' ', t);
      if (cut < 40) cut = t;
      out.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut);
    }
    if (rest.trim()) out.push(rest.trim());
  });
  return out;
}

function decodeBasicEntities(s) {
  return String(s || '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');
}

// Turns the open post into an ordered list of readable blocks.
function extractBlocks(post, root) {
  const blocks = [];
  const title = post.subtitle ? `${post.title}. ${post.subtitle}.` : `${post.title}.`;
  blocks.push({ kind: 'intro', text: decodeBasicEntities(title).replace(/([.!?])\.$/, '$1'), el: null });

  let scope = root;
  if (!scope) { scope = document.createElement('div'); scope.innerHTML = post.content || ''; }
  const els = scope.querySelectorAll('h2, h3, h4, h5, h6, p, li');
  Array.prototype.forEach.call(els, el => {
    if (el.closest && el.closest('.comments-wrap')) return;
    if (el.classList && el.classList.contains('eyebrow')) return;     // little labels like "on the trail"
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!/[A-Za-z0-9]/.test(text)) return;
    const tag = String(el.tagName || '').toLowerCase();
    const inReview = !!(el.closest && el.closest('.review-item'));
    const inReflections = !!(el.closest && el.closest('.joy-pain-grid'));
    let kind = 'para';
    if (/^h[2-6]$/.test(tag)) kind = (inReview || inReflections) ? 'label' : 'heading';
    else if (tag === 'li' || inReview) kind = 'item';
    blocks.push({ kind, text, el });
  });
  return blocks;
}

// Blocks → the actual pieces to speak, each with the pause that follows it.
function buildQueue(blocks, presetKey, rate) {
  const P = PAUSE_PRESETS[presetKey] || PAUSE_PRESETS.natural;
  const speedFactor = Math.max(0.8, Math.pow(rate || 1, 0.6));     // pauses shrink a little at higher speeds
  const g = ms => Math.round(ms * P.scale / speedFactor);
  const queue = [];
  blocks.forEach((b, bi) => {
    const sentences = splitSentences(cleanForSpeech(b.text));
    sentences.forEach((s, si) => {
      const pieces = splitLong(s, P.split);
      pieces.forEach((piece, pi) => {
        const lastPiece = pi === pieces.length - 1;
        const lastSentence = si === sentences.length - 1;
        queue.push({
          text: piece, block: bi, blockEnd: lastPiece && lastSentence,
          gap: g(lastPiece ? GAPS.sentence : GAPS.clause)
        });
      });
    });
  });
  queue.forEach((it, i) => {
    if (!it.blockEnd) return;
    const next = queue[i + 1] ? blocks[queue[i + 1].block] : null;
    const end = { intro: GAPS.intro, heading: GAPS.headAfter, label: GAPS.label, item: GAPS.item, para: GAPS.para }[blocks[it.block].kind] || GAPS.para;
    it.gap = next ? g(end + (next.kind === 'heading' ? GAPS.headBefore : 0)) : 0;
  });
  return queue;
}

// ---- voices -----------------------------------------------------------------
const NOVELTY_VOICE = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Deranged|Good News|Hysterical|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Junior|Kathy|Ralph|Princess)\b/i;
function rankVoice(v) {
  const n = v.name || '';
  const lang = String(v.lang || '').replace('_', '-').toLowerCase();
  const nav = (typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en-US').toLowerCase();
  let s = 0;
  if (NOVELTY_VOICE.test(n)) s -= 100;
  if (/premium|enhanced|natural|neural/i.test(n)) s += 60;
  if (/siri/i.test(n)) s += 45;
  if (/google/i.test(n)) s += 20;
  if (/\b(samantha|ava|allison|evan|nathan|tom|susan|zoe|karen|moira|serena|daniel|oliver|aria|jenny|guy|libby|sonia|clara)\b/i.test(n)) s += 15;
  if (/compact/i.test(n)) s -= 10;
  if (lang === nav) s += 8; else if (lang.slice(0, 2) === nav.slice(0, 2)) s += 3;
  if (v.default) s += 1;
  return s;
}
function prettyVoice(v) {
  const region = (String(v.lang || '').split(/[-_]/)[1] || '').toUpperCase();
  return region ? `${v.name} · ${region}` : v.name;
}

// ---- the player -------------------------------------------------------------
function injectReaderCss() {
  if (readerCssAdded) return;
  readerCssAdded = true;
  const st = document.createElement('style');
  st.textContent = `
.reader-skips{display:inline-flex;gap:.4rem;align-items:center}
.reader-skip{width:34px;height:34px;border-radius:50%;border:1px solid var(--color-line,#E0D6B8);background:var(--color-cream,#F5EDD6);color:var(--color-dark,#1C1C1A);display:grid;place-items:center;padding:0;cursor:pointer;transition:background .15s,opacity .15s}
.reader-skip svg{display:block}
.reader-skip:hover:not(:disabled){background:#fff}
.reader-skip:disabled{opacity:.35;cursor:default}
.reader-skip:focus-visible{outline:2px solid var(--color-forest,#4A7C59);outline-offset:2px}
.reader-pause-wrap{display:inline-flex;align-items:center;gap:.45rem}
.reading-now{background:rgba(212,168,67,.24);border-radius:6px;box-shadow:-.4rem 0 0 rgba(212,168,67,.24),.4rem 0 0 rgba(212,168,67,.24);transition:background .25s}
@media (max-width:560px){.reader-pause-wrap{width:100%}.reader-pause-wrap .reader-speeds{flex:1}}
@media (prefers-reduced-motion:reduce){.reading-now{transition:none}}
`;
  document.head.appendChild(st);
  const mark = () => { lastUserScroll = Date.now(); };
  window.addEventListener('wheel', mark, { passive: true });
  window.addEventListener('touchmove', mark, { passive: true });
}

function readerEl(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  if (tag === 'button') n.setAttribute('type', 'button');
  return n;
}

function buildReaderBar(post, contentRoot) {
  const bar = readerEl('div', 'reader-bar');

  if (!('speechSynthesis' in window)) {
    bar.innerHTML = '<p class="form-note">Audio playback isn\'t supported in this browser.</p>';
    return bar;
  }
  injectReaderCss();
  const synth = window.speechSynthesis;
  const prefs = loadReaderPrefs();

  let rate = SPEEDS.indexOf(prefs.rate) >= 0 ? prefs.rate : 1;
  let pauseKey = PAUSE_PRESETS[prefs.pauses] ? prefs.pauses : 'natural';
  let speaking = false, paused = false;
  let blocks = [], queue = [], idx = 0;
  let timer = null, watchdog = null, pendingNext = null, gapTarget = null, currentAdvance = null, currentLen = 0;
  let highlighted = null;

  // --- build the bar ---
  const playBtn = readerEl('button', 'reader-play');
  playBtn.setAttribute('aria-label', 'Listen to this post');
  const icPlay = readerEl('span', 'ic ic-play'); icPlay.innerHTML = ICON_PLAY;
  const icPause = readerEl('span', 'ic ic-pause'); icPause.innerHTML = ICON_PAUSE;
  playBtn.appendChild(icPlay); playBtn.appendChild(icPause);

  const info = readerEl('div', 'reader-info');
  info.appendChild(readerEl('span', 'reader-title', 'Listen to this post'));
  const status = readerEl('span', 'reader-status');
  const eq = readerEl('span', 'reader-eq'); eq.setAttribute('aria-hidden', 'true');
  eq.appendChild(readerEl('i')); eq.appendChild(readerEl('i')); eq.appendChild(readerEl('i'));
  const statusText = readerEl('span', 'reader-status-text', 'Read aloud');
  status.appendChild(eq); status.appendChild(statusText); info.appendChild(status);

  const skips = readerEl('div', 'reader-skips');
  const backBtn = readerEl('button', 'reader-skip'); backBtn.innerHTML = ICON_BACK; backBtn.setAttribute('aria-label', 'Back one paragraph');
  const fwdBtn = readerEl('button', 'reader-skip'); fwdBtn.innerHTML = ICON_FWD; fwdBtn.setAttribute('aria-label', 'Forward one paragraph');
  skips.appendChild(backBtn); skips.appendChild(fwdBtn);

  const controls = readerEl('div', 'reader-controls');
  const speedsWrap = readerEl('div', 'reader-speeds'); speedsWrap.setAttribute('role', 'group'); speedsWrap.setAttribute('aria-label', 'Playback speed');
  const pauseWrap = readerEl('div', 'reader-pause-wrap');
  pauseWrap.appendChild(readerEl('span', 'reader-voice-label', 'Pauses'));
  const pausesGroup = readerEl('div', 'reader-speeds'); pausesGroup.setAttribute('role', 'group'); pausesGroup.setAttribute('aria-label', 'Length of pauses');
  pauseWrap.appendChild(pausesGroup);
  const voiceWrap = readerEl('label', 'reader-voice-wrap');
  voiceWrap.appendChild(readerEl('span', 'reader-voice-label', 'Voice'));
  const voiceSelect = readerEl('select', 'reader-voice'); voiceSelect.setAttribute('aria-label', 'Reading voice');
  voiceWrap.appendChild(voiceSelect);
  controls.appendChild(speedsWrap); controls.appendChild(pauseWrap); controls.appendChild(voiceWrap);

  [playBtn, info, skips, controls].forEach(n => bar.appendChild(n));

  // --- UI state ---
  function setUI(state) {
    bar.classList.toggle('is-playing', state === 'playing');
    bar.classList.toggle('is-paused', state === 'paused');
    playBtn.setAttribute('aria-label', state === 'playing' ? 'Pause' : (state === 'paused' ? 'Resume' : 'Listen to this post'));
    statusText.textContent = state === 'playing' ? 'Now playing' : (state === 'paused' ? 'Paused' : 'Read aloud');
    backBtn.disabled = fwdBtn.disabled = (state === 'idle');
  }
  function clearHighlight() {
    if (highlighted && highlighted.classList) highlighted.classList.remove('reading-now');
    highlighted = null;
  }
  function highlight(bi) {
    const el = blocks[bi] && blocks[bi].el;
    if (el === highlighted) return;
    clearHighlight();
    if (!el || !el.classList) return;
    highlighted = el;
    el.classList.add('reading-now');
    // keep the paragraph in view, unless the visitor is scrolling by hand
    if (Date.now() - lastUserScroll < 3500 || !el.getBoundingClientRect) return;
    const r = el.getBoundingClientRect(), vh = window.innerHeight || 0;
    if (vh && (r.top < 70 || r.bottom > vh - 90) && el.scrollIntoView) {
      const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' });
    }
  }
  function stopTimers() {
    clearTimeout(timer); timer = null;
    clearTimeout(watchdog); watchdog = null;
    pendingNext = null;
  }
  function reset() {
    stopTimers();
    speaking = false; paused = false;
    clearHighlight();
    setUI('idle');
  }

  // --- the speaking loop: one piece at a time, with timed pauses between ---
  function armWatchdog(advance, len) {
    clearTimeout(watchdog);
    // safety net: if a browser never reports that a piece finished, move on anyway
    watchdog = setTimeout(advance, 6000 + (len * 160) / rate);
  }
  function speakItem(i, id) {
    if (id !== readerSession) return;
    if (i >= queue.length) { reset(); return; }
    idx = i;
    const it = queue[i];
    highlight(it.block);
    const u = new SpeechSynthesisUtterance(it.text);
    const voice = currentVoice();
    if (voice) { u.voice = voice; if (voice.lang) u.lang = voice.lang; }
    u.rate = rate;
    let finished = false;
    const advance = () => {
      if (finished) return;
      finished = true;
      clearTimeout(watchdog);
      if (id !== readerSession) return;
      scheduleNext(i, id);
    };
    u.onend = advance;
    u.onerror = (ev) => {
      if (id !== readerSession) return;
      const err = ev && ev.error;
      if (err === 'interrupted' || err === 'canceled') return;
      if (err === 'not-allowed') { synth.cancel(); reset(); return; }
      advance();
    };
    currentAdvance = advance; currentLen = it.text.length;
    armWatchdog(advance, it.text.length);
    synth.speak(u);
  }
  function scheduleNext(i, id) {
    gapTarget = i + 1;
    if (paused) { pendingNext = gapTarget; return; }
    const gap = queue[i].gap;
    if (gap <= 0) { speakItem(gapTarget, id); return; }
    timer = setTimeout(() => { timer = null; speakItem(gapTarget, id); }, gap);
  }
  function go(i) {
    if (paused) synth.resume();            // a paused engine would swallow the next utterance
    synth.cancel();
    stopTimers();
    if (resetActiveReader && resetActiveReader !== reset) resetActiveReader();
    resetActiveReader = reset;
    const id = ++readerSession;
    speaking = true; paused = false;
    setUI('playing');
    speakItem(i, id);                      // called straight from the tap, which phones require
  }
  function firstIndexOfBlock(bi) { return queue.findIndex(it => it.block === bi); }
  function startSpeaking() {
    blocks = extractBlocks(post, contentRoot);
    queue = buildQueue(blocks, pauseKey, rate);
    if (queue.length) go(0);
  }
  // after a speed / pause / voice change: carry on from the start of the current paragraph
  function restartHere() {
    if (!speaking) return;
    const curBlock = queue[idx] ? queue[idx].block : 0;
    queue = buildQueue(blocks, pauseKey, rate);
    const at = firstIndexOfBlock(curBlock);
    go(at >= 0 ? at : 0);
  }
  function skip(dir) {
    if (!speaking || !queue.length) return;
    const cur = queue[idx].block, start = firstIndexOfBlock(cur);
    let target = -1;
    if (dir < 0) {
      if (idx > start) target = start;                                  // 1st tap: back to the top of this paragraph
      else { for (let b = cur - 1; b >= 0 && target < 0; b--) target = firstIndexOfBlock(b); if (target < 0) target = 0; }
    } else {
      for (let b = cur + 1; b < blocks.length && target < 0; b++) target = firstIndexOfBlock(b);
      if (target < 0) { synth.cancel(); reset(); return; }              // skipped past the end
    }
    go(target);
  }
  function togglePlay() {
    if (!speaking) { startSpeaking(); return; }
    if (!paused) {
      synth.pause();
      paused = true;
      clearTimeout(watchdog);
      if (timer) { clearTimeout(timer); timer = null; pendingNext = gapTarget; }   // paused during a pause
      setUI('paused');
    } else {
      paused = false;
      setUI('playing');
      synth.resume();
      if (pendingNext !== null) { const n = pendingNext; pendingNext = null; speakItem(n, readerSession); }
      else if (currentAdvance) armWatchdog(currentAdvance, currentLen);
    }
  }

  // --- speed pills ---
  SPEEDS.forEach(r => {
    const b = readerEl('button', 'reader-speed' + (r === rate ? ' active' : ''), r + '×');
    b.addEventListener('click', () => {
      rate = r; saveReaderPrefs({ rate: r });
      Array.prototype.forEach.call(speedsWrap.children, x => x.classList.toggle('active', x === b));
      restartHere();
    });
    speedsWrap.appendChild(b);
  });
  // --- pause-length pills ---
  Object.keys(PAUSE_PRESETS).forEach(key => {
    const b = readerEl('button', 'reader-speed' + (key === pauseKey ? ' active' : ''), PAUSE_PRESETS[key].label);
    b.addEventListener('click', () => {
      pauseKey = key; saveReaderPrefs({ pauses: key });
      Array.prototype.forEach.call(pausesGroup.children, x => x.classList.toggle('active', x === b));
      restartHere();
    });
    pausesGroup.appendChild(b);
  });

  // --- voices: English only, best-sounding first ---
  let voiceList = [];
  function getVoices() {
    return synth.getVoices()
      .filter(v => /^en([-_]|$)/i.test(v.lang || ''))
      .map(v => ({ v, s: rankVoice(v) }))
      .sort((a, b) => b.s - a.s || String(a.v.name).localeCompare(String(b.v.name)))
      .map(x => x.v);
  }
  function currentVoice() { return voiceList.find(v => v.voiceURI === voiceSelect.value) || voiceList[0] || null; }
  function populateVoices() {
    voiceList = getVoices();
    if (!voiceList.length) { voiceWrap.style.display = 'none'; return; }
    voiceWrap.style.display = '';
    const wanted = voiceSelect.value || prefs.voice || '';
    voiceSelect.innerHTML = '';
    voiceList.forEach((v, i) => {
      const opt = document.createElement('option');
      opt.value = v.voiceURI;
      opt.textContent = (i === 0 ? '★ ' : '') + prettyVoice(v);
      voiceSelect.appendChild(opt);
    });
    voiceSelect.value = voiceList.some(v => v.voiceURI === wanted) ? wanted : voiceList[0].voiceURI;   // ★ = the best voice this device has
  }
  populateVoices();
  if (synth.addEventListener) synth.addEventListener('voiceschanged', populateVoices);
  voiceSelect.addEventListener('change', () => { saveReaderPrefs({ voice: voiceSelect.value }); restartHere(); });

  playBtn.addEventListener('click', togglePlay);
  backBtn.addEventListener('click', () => skip(-1));
  fwdBtn.addEventListener('click', () => skip(1));
  setUI('idle');

  return bar;
}

// ============================================================
// COMMENTS — powered by Giscus (free, uses GitHub Discussions, no
// tracking/ads). Configured with the real repo/category IDs from
// giscus.app, with a separate thread per post (matched by each
// post's slug). Nothing more to set up here — just make sure every
// new post you add has a unique "slug" in data/posts.json.
// ============================================================
const GISCUS_REPO = 'deathbedmemories/website';
const GISCUS_REPO_ID = 'R_kgDOUOnDxw';
const GISCUS_CATEGORY = 'Q&A';
const GISCUS_CATEGORY_ID = 'DIC_kwDOUOnDx84DHkm6';

function loadComments(body, slug) {
  const wrap = document.createElement('div');
  wrap.className = 'comments-wrap';
  body.appendChild(wrap);

  const script = document.createElement('script');
  script.src = 'https://giscus.app/client.js';
  script.setAttribute('data-repo', GISCUS_REPO);
  script.setAttribute('data-repo-id', GISCUS_REPO_ID);
  script.setAttribute('data-category', GISCUS_CATEGORY);
  script.setAttribute('data-category-id', GISCUS_CATEGORY_ID);
  script.setAttribute('data-mapping', 'specific');
  script.setAttribute('data-term', slug);
  script.setAttribute('data-strict', '0');
  script.setAttribute('data-reactions-enabled', '1');
  script.setAttribute('data-emit-metadata', '0');
  script.setAttribute('data-input-position', 'bottom');
  script.setAttribute('data-theme', 'preferred_color_scheme');
  script.setAttribute('data-lang', 'en');
  script.setAttribute('crossorigin', 'anonymous');
  script.async = true;
  wrap.appendChild(script);
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  if (isNaN(d)) return dateStr;
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

function escapeAttr(str) {
  return (str || '').replace(/"/g, '&quot;');
}
