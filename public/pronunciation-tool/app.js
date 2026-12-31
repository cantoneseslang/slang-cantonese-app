/* Wv & Fx minimal clone */

// -------------------- TTS Endpoint --------------------
const PRONUNCIATION_TTS_ENDPOINT = "/api/pronunciation-tts";

// -------------------- Constants --------------------
const FXRATE_CONST = 30;
const VOICED_SEG_THRESHOLD = 0.025;
const VOICED_MIN_SILENCE_MS = 60;
const VOICED_MIN_SEGMENT_MS = 40;
const MANUAL_SEG_PROXIMITY = 0.05;
const MANUAL_SEG_MIN_GAP = 0.03;

const ENV_SMOOTH_MS = 5;
const ENV_START_THRESHOLD = 0.12;
const ENV_STOP_THRESHOLD = 0.08;
const ENV_MIN_SEGMENT_MS = 80;
const ENV_VALLEY_RATIO = 0.35;
const ENV_VALLEY_MIN_MS = 35;
const ENV_PREPAD_MS = 20;
const ENV_POSTPAD_MS = 20;
const ENV_MERGE_GAP_MS = 30;

const PITCH_FRAME_LEFT = 0.2;
const PITCH_FRAME_RIGHT = 0.8;
const PITCH_WINDOW_PAD = 1.18;
const PITCH_WINDOW_MIN = 0.38;
const PITCH_WINDOW_MAX = 0.72;
const TONE_BAND_HZ_PAD = 5.6;
const TONE_BAND_HALF_RATIO = 0.0237;
const TONE_DISPLAY_RATIO = 1.6;
const TONE_DISPLAY_PAD = 0.18;

function toneBandStrokeWidth(canvas) {
  return Math.max(8, Math.round(canvas.height * TONE_BAND_HALF_RATIO)) * 2;
}

function addRoundedPolyline(ctx, pts) {
  if (!pts || pts.length < 2) {
    return;
  }
  const draw = CanvasRenderingContext2D.prototype;
  draw.moveTo.call(ctx, pts[0].x, pts[0].y);
  if (pts.length === 2) {
    draw.lineTo.call(ctx, pts[1].x, pts[1].y);
    return;
  }
  const radius = Math.max(ctx.lineWidth * 1.35, 28);
  for (let i = 1; i < pts.length - 1; i += 1) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];
    const inX = curr.x - prev.x;
    const inY = curr.y - prev.y;
    const outX = next.x - curr.x;
    const outY = next.y - curr.y;
    const inLen = Math.hypot(inX, inY) || 1;
    const outLen = Math.hypot(outX, outY) || 1;
    const corner = Math.min(radius, inLen * 0.48, outLen * 0.48);
    draw.lineTo.call(ctx, curr.x - (inX / inLen) * corner, curr.y - (inY / inLen) * corner);
    draw.quadraticCurveTo.call(
      ctx,
      curr.x,
      curr.y,
      curr.x + (outX / outLen) * corner,
      curr.y + (outY / outLen) * corner
    );
  }
  draw.lineTo.call(ctx, pts[pts.length - 1].x, pts[pts.length - 1].y);
}

function strokeRoundedPolyline(ctx, pts) {
  if (!pts || pts.length < 2) {
    return;
  }
  CanvasRenderingContext2D.prototype.beginPath.call(ctx);
  addRoundedPolyline(ctx, pts);
  CanvasRenderingContext2D.prototype.stroke.call(ctx);
}

let VST = 0.7;
let ENT = -35;
let SRATE = 48000;

let context;
let playbackCtx = null;
let micUsedSincePlayback = false;
let playActiveCtx = null;
let recording = false;
let recAutoStopTimer = null;
let userRecordingReady = false;
let recSession = 0;
let micErrorTitle = "";
let micErrorMessage = "";
let recVoiceStarted = false;
let recLiveLevel = 0;
let recLiveRedrawAt = 0;
let analyzingRecording = false;
let recCaptured = [];
let recTotalSamples = 0;
let recMaxAmplitude = 0;
let mic = null;
let proc = null;
let cstream = null;

let fsignal = new Float32Array(0);
let fstack = [[0, 1]];
let ffx = new Float32Array(0);
let fvs = new Float32Array(0);
let fen = new Float32Array(0);
let fxinterp = new Float32Array(0);
let fxstyle = [];
let fxrange = { fmin: 62.5, fmax: 500 };

let txlist = [];
let txrate = 0;
let txw = null;

let audioBuf = null;
let playNode = null;
let playStart = 0;
let playAt = 0;
let playing = false;
let quizSfxEls = { match: null, miss: null };
let quizSfxUnlocked = { match: false, miss: false };
let quizSfxArming = { match: false, miss: false };
let quizSfxBytes = { match: null, miss: null };
let quizSfxTimer = null;
let quizSfxOutCtx = null;
let yellowSlangSeq = 0;
const QUIZ_SFX_URL = {
  match: "assets/quiz-correct.mp3?v=match-delay-01b",
  miss: "assets/quiz-wrong.mp3?v=match-delay-01b"
};

let playMarkerTime = null;
let playMarkerRAF = null;

let pitchPoints = [];
let autoSegments = [];
let manualSegments = [];
let manualMode = false;
let autoSegmentsDirty = true;

// ================== 練習モード関連 ==================
let practiceMode = false;
let voiceConfirmMode = false;
let waveformVisible = false;
let pitchDotsVisible = false;
let practiceGender = null;
let currentGroupIndex = 0;
let currentPracticeWord = null;
let referenceDrawWord = null;
const CANTONESE_TONE_STORE_KEY = "cantoneseToneCache_v1";

const pronunciationQuota = {
  enabled: false,
  isPaid: true,
  allowed: true,
  testAllowed: true,
  remaining: -1,
  dailyCount: 0,
  dailyLimit: 5,
  membershipType: "free"
};

function renderQuotaBanner() {
  if (typeof document === "undefined") {
    return;
  }
  const banner = document.getElementById("quotaBanner");
  const textEl = document.getElementById("quotaBannerText");
  const btnEl = document.getElementById("btnQuotaUpgrade");
  if (!banner || !textEl) {
    return;
  }
  if (!pronunciationQuota.enabled) {
    banner.hidden = true;
    return;
  }
  banner.hidden = false;
  banner.classList.toggle("is-paid", Boolean(pronunciationQuota.isPaid));
  banner.classList.toggle("is-limit", !pronunciationQuota.isPaid && !pronunciationQuota.allowed);
  if (pronunciationQuota.isPaid) {
    const label = pronunciationQuota.membershipType === "lifetime" ? "🏆 ゴールド会員" : "🥈 シルバー会員";
    textEl.textContent = `${label}：無制限`;
    if (btnEl) {
      btnEl.hidden = true;
    }
  } else {
    textEl.textContent = `🥉 ブロンズ会員：本日あと ${pronunciationQuota.remaining} / ${pronunciationQuota.dailyLimit} 回`;
    if (btnEl) {
      btnEl.hidden = false;
    }
  }
}

function openUpgradeModal(reason) {
  if (typeof document === "undefined") {
    return;
  }
  const modal = document.getElementById("upgradeModal");
  const titleEl = document.getElementById("upgradeModalTitle");
  const descEl = document.getElementById("upgradeModalDesc");
  if (!modal) {
    window.location.href = "/?open=pricing&plan=subscription";
    return;
  }
  if (reason === "test_paid_only") {
    if (titleEl) titleEl.textContent = "10項目テストは有料会員限定です";
    if (descEl) {
      descEl.textContent = "シルバー会員（月額 ¥1,980）またはゴールド会員（年額 ¥19,800）にアップグレードすると、10項目連続テストも通常の発音チェックも無制限でお使いいただけます。";
    }
  } else {
    if (titleEl) titleEl.textContent = "本日の無料発音チェック（5回）に達しました";
    if (descEl) {
      descEl.textContent = "ブロンズ会員（無料）は1日5回まで練習できます（毎日0時にリセット）。シルバー・ゴールド会員なら発音チェックも10項目連続テストも無制限です。";
    }
  }
  modal.hidden = false;
}

function closeUpgradeModal() {
  if (typeof document === "undefined") {
    return;
  }
  const modal = document.getElementById("upgradeModal");
  if (modal) {
    modal.hidden = true;
  }
}

function applyQuotaPayload(data) {
  if (!data || typeof data !== "object") {
    return;
  }
  pronunciationQuota.enabled = true;
  pronunciationQuota.isPaid = Boolean(data.isPaid);
  pronunciationQuota.allowed = data.allowed !== false;
  pronunciationQuota.testAllowed = Boolean(data.testAllowed);
  pronunciationQuota.remaining = typeof data.remaining === "number" ? data.remaining : -1;
  pronunciationQuota.dailyCount = typeof data.dailyCount === "number" ? data.dailyCount : 0;
  pronunciationQuota.dailyLimit = typeof data.dailyLimit === "number" && data.dailyLimit > 0 ? data.dailyLimit : 5;
  pronunciationQuota.membershipType = String(data.membershipType || "free");
  renderQuotaBanner();
}

async function initPronunciationQuota() {
  if (typeof window === "undefined" || typeof fetch !== "function") {
    return;
  }
  const loc = window.location;
  if (!loc || loc.protocol === "file:" || loc.port === "8000") {
    return;
  }
  try {
    const closeBtn = document.getElementById("btnCloseUpgradeModal");
    if (closeBtn) {
      closeBtn.onclick = closeUpgradeModal;
    }
    const modal = document.getElementById("upgradeModal");
    if (modal) {
      modal.onclick = (event) => {
        if (event.target === modal) closeUpgradeModal();
      };
    }
    const upgradeChip = document.getElementById("btnQuotaUpgrade");
    if (upgradeChip) {
      upgradeChip.onclick = () => openUpgradeModal("daily_limit");
    }
    const res = await fetch("/api/pronunciation/quota", { credentials: "same-origin" });
    if (res.status === 401) {
      window.location.replace(`/login?redirect=${encodeURIComponent(loc.pathname + loc.search)}`);
      return;
    }
    if (!res.ok) {
      return;
    }
    const data = await res.json();
    if (data && data.devBypass) {
      return;
    }
    applyQuotaPayload(data);
  } catch (err) {
    /* ignore in offline/local preview */
  }
}

async function recordPronunciationUsage(payload) {
  if (!pronunciationQuota.enabled || typeof fetch !== "function") {
    return;
  }
  try {
    const res = await fetch("/api/pronunciation/quota", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(payload || {})
    });
    if (res.status === 401) {
      window.location.replace(`/login?redirect=${encodeURIComponent(window.location.pathname)}`);
      return;
    }
    const data = await res.json().catch(() => null);
    if (data) {
      applyQuotaPayload(data);
    }
    if (res.status === 403) {
      openUpgradeModal((data && data.reason) || "daily_limit");
    }
  } catch (err) {
    /* noop */
  }
}

const testMode = {
  active: false,
  running: false,
  finished: false,
  rowKind: 1,
  groupIndex: 0,
  words: [],
  index: 0,
  results: [],
  startPerfMs: 0,
  elapsedMs: 0,
  lastDurations: { 1: null, 2: null },
  timerId: null,
  advanceTimerId: null
};

function formatTestDuration(ms) {
  if (!(ms >= 0) || !Number.isFinite(ms)) {
    return "--.-秒";
  }
  const sec = ms / 1000;
  if (sec < 60) {
    return `${sec.toFixed(1)}秒`;
  }
  const min = Math.floor(sec / 60);
  const rem = (sec - min * 60).toFixed(1).padStart(4, "0");
  return `${min}:${rem}`;
}

function syncTestTimerDom() {
  [1, 2].forEach((kind) => {
    const timeEl = typeof document !== "undefined" ? document.getElementById(`testTimeRow${kind}`) : null;
    if (!timeEl) {
      return;
    }
    const isThis = testMode.active && testMode.rowKind === kind;
    if (isThis && testMode.running) {
      const nowMs = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
      const liveMs = Math.max(0, nowMs - testMode.startPerfMs);
      timeEl.textContent = formatTestDuration(liveMs);
      timeEl.classList.add("is-running");
      timeEl.classList.remove("is-done");
    } else if (isThis && testMode.finished) {
      timeEl.textContent = formatTestDuration(testMode.elapsedMs);
      timeEl.classList.remove("is-running");
      timeEl.classList.add("is-done");
    } else if (testMode.lastDurations[kind] != null) {
      timeEl.textContent = formatTestDuration(testMode.lastDurations[kind]);
      timeEl.classList.remove("is-running");
      timeEl.classList.add("is-done");
    } else {
      timeEl.textContent = "--.-秒";
      timeEl.classList.remove("is-running", "is-done");
    }
  });
}

function syncRecButtonDisplay() {
  if (!el || !el.rec) {
    return;
  }
  const busy = Boolean(recording || analyzingRecording);
  const showPromptArrow = !busy && !userRecordingReady && !(testMode.active && testMode.running);
  el.rec.classList.toggle("is-prompting", showPromptArrow);
  el.rec.classList.toggle("is-test-mode", Boolean(testMode.active));
  el.rec.classList.toggle("is-recording", busy);
  if (!testMode.active) {
    if (analyzingRecording) {
      el.rec.textContent = "判定中";
      return;
    }
    el.rec.textContent = recording ? (recVoiceStarted ? "録音中" : "どうぞ") : "録音";
    return;
  }
  if (!testMode.running) {
    el.rec.textContent = "テスト";
    return;
  }
  el.rec.textContent = analyzingRecording ? "判定中" : (recording ? "録音中" : "テスト");
}

function resetAudioFramesForQuestion() {
  fsignal = new Float32Array(0);
  fstack = [[0, 1]];
  ffx = new Float32Array(0);
  fvs = new Float32Array(0);
  fen = new Float32Array(0);
  fxinterp = new Float32Array(0);
  fxstyle = [];
  autoSegments = [];
  autoSegmentsDirty = true;
  audioBuf = null;
  userRecordingReady = false;
}

function selectTestQuestion(index) {
  const word = testMode.words[index];
  if (!word) {
    return;
  }
  testMode.index = index;
  currentPracticeWord = word;
  referenceDrawWord = word;
  yellowSlangSeq += 1;
  stopPracticeAudio();
  resetAudioFramesForQuestion();
  refFsignal = new Float32Array(0);
  refFfx = new Float32Array(0);
  refFvs = new Float32Array(0);
  refFen = new Float32Array(0);
  refAutoSegments = [];
  seedInstantReferencePreview(word);
  renderPracticeWords();
  dographs();
}

function resolveTestTargetGroupIndex(rowKind) {
  const groups = getActivePracticeGroups();
  if (!groups.length) {
    return -1;
  }
  const cur = groups[currentGroupIndex];
  const isRow2 = Boolean(cur && cur.row === 2);
  if ((rowKind === 2 && isRow2) || (rowKind === 1 && !isRow2)) {
    return currentGroupIndex;
  }
  return groups.findIndex((g) => (rowKind === 2 ? Boolean(g && g.row === 2) : !(g && g.row === 2)));
}

function exitTestMode(options) {
  const silent = Boolean(options && options.silent);
  if (testMode.timerId) {
    clearInterval(testMode.timerId);
    testMode.timerId = null;
  }
  if (testMode.advanceTimerId) {
    clearTimeout(testMode.advanceTimerId);
    testMode.advanceTimerId = null;
  }
  if (recording) {
    testMode.running = false;
    stopRecording();
  }
  testMode.active = false;
  testMode.running = false;
  testMode.finished = false;
  testMode.words = [];
  testMode.index = 0;
  testMode.results = [];
  if (el && el.practicePanel && el.practicePanel.classList) {
    el.practicePanel.classList.remove("is-test-mode");
  }
  syncRecButtonDisplay();
  syncTestTimerDom();
  if (!silent) {
    renderGroupTabs();
    renderPracticeWords();
    dographs();
    if (el && el.status) {
      el.status.textContent = "練習モード：単語を選んでください";
    }
  }
}

function enterTestMode(rowKind) {
  if (pronunciationQuota.enabled && !pronunciationQuota.testAllowed) {
    openUpgradeModal("test_paid_only");
    return;
  }
  const groups = getActivePracticeGroups();
  const targetIdx = resolveTestTargetGroupIndex(rowKind);
  if (targetIdx < 0 || !groups[targetIdx] || !groups[targetIdx].words || !groups[targetIdx].words.length) {
    return;
  }
  if (testMode.active && testMode.rowKind === rowKind && !testMode.finished) {
    exitTestMode();
    return;
  }
  exitTestMode({ silent: true });
  clearMicError();
  currentGroupIndex = targetIdx;
  if (currentLanguage === "mandarin" && practiceGender) {
    rebuildMandarinToneBands(practiceGender, targetIdx);
  }
  testMode.active = true;
  testMode.running = false;
  testMode.finished = false;
  testMode.rowKind = rowKind;
  testMode.groupIndex = targetIdx;
  testMode.words = groups[targetIdx].words.slice();
  testMode.index = 0;
  testMode.results = [];
  testMode.elapsedMs = 0;
  if (el && el.practicePanel && el.practicePanel.classList) {
    el.practicePanel.classList.add("is-test-mode");
  }
  renderGroupTabs();
  selectTestQuestion(0);
  syncRecButtonDisplay();
  syncTestTimerDom();
  if (el && el.status) {
    el.status.textContent = `テスト準備完了（全${testMode.words.length}問）：下の「テスト」ボタンを押すとスタートします`;
  }
  log(`テストモード準備（${groups[targetIdx].name}・全${testMode.words.length}問）`);
}

function startTestRun(preopenedMicPromise, resumePromise) {
  if (!testMode.active) {
    return;
  }
  if (testMode.finished) {
    testMode.finished = false;
    testMode.results = [];
    selectTestQuestion(0);
  }
  testMode.running = true;
  testMode.startPerfMs = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
  testMode.elapsedMs = 0;
  if (testMode.timerId) {
    clearInterval(testMode.timerId);
  }
  testMode.timerId = setInterval(syncTestTimerDom, 100);
  syncRecButtonDisplay();
  syncTestTimerDom();
  log(`テスト開始（全${testMode.words.length}問）`);
  startRecording(preopenedMicPromise, resumePromise);
}

function computeTestSummary() {
  const total = testMode.words.length || testMode.results.length || 1;
  let scoreSum = 0;
  let matchCount = 0;
  let closeCount = 0;
  let missCount = 0;
  testMode.results.forEach((r) => {
    if (r.verdict === "match") {
      scoreSum += 100;
      matchCount += 1;
    } else if (r.verdict === "close") {
      scoreSum += 50;
      closeCount += 1;
    } else {
      missCount += 1;
    }
  });
  const score = Math.round(scoreSum / total);
  return { total, score, matchCount, closeCount, missCount };
}

function finishTestMode() {
  clearMicError();
  if (testMode.timerId) {
    clearInterval(testMode.timerId);
    testMode.timerId = null;
  }
  if (testMode.advanceTimerId) {
    clearTimeout(testMode.advanceTimerId);
    testMode.advanceTimerId = null;
  }
  const nowMs = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
  testMode.elapsedMs = Math.max(0, nowMs - testMode.startPerfMs);
  testMode.lastDurations[testMode.rowKind] = testMode.elapsedMs;
  testMode.running = false;
  testMode.finished = true;
  const summary = computeTestSummary();
  syncRecButtonDisplay();
  syncTestTimerDom();
  renderPracticeWords();
  dographs();
  if (el && el.status) {
    el.status.textContent = `テスト完了！ ${summary.score}点 / 100点（所要時間 ${formatTestDuration(testMode.elapsedMs)}）`;
  }
  log(`テスト終了: ${summary.score}点（バッチリ:${summary.matchCount} おしい:${summary.closeCount} 直し:${summary.missCount}） 所要:${formatTestDuration(testMode.elapsedMs)}`);
  playQuizVerdictSfx(summary.score >= 70 ? "match" : "miss");
  void recordPronunciationUsage({
    action: "test_complete",
    language: currentLanguage,
    mode: "test",
    targetText: testMode.rowKind || "test",
    passed: summary.score >= 70,
    score: summary.score,
    durationMs: Math.round(testMode.elapsedMs)
  });
}

function handleTestRecordingOutcome(resultObj) {
  if (!testMode.active || !testMode.running) {
    return;
  }
  clearMicError();
  const word = testMode.words[testMode.index];
  const verdict = (resultObj && resultObj.verdict) || "miss";
  testMode.results[testMode.index] = {
    word,
    verdict,
    title: (resultObj && resultObj.title) || "声を取り直そう"
  };
  renderPracticeWords();
  dographs();
  if (testMode.advanceTimerId) {
    clearTimeout(testMode.advanceTimerId);
  }
  testMode.advanceTimerId = setTimeout(() => {
    testMode.advanceTimerId = null;
    if (!testMode.active || !testMode.running) {
      return;
    }
    const nextIdx = testMode.index + 1;
    if (nextIdx >= testMode.words.length) {
      finishTestMode();
      return;
    }
    selectTestQuestion(nextIdx);
    startRecording();
  }, 1650);
}

function loadPersistedCantoneseTones() {
  try {
    const raw = localStorage.getItem(CANTONESE_TONE_STORE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object") {
      ["male", "female"].forEach((g) => {
        if (parsed[g] && typeof parsed[g] === "object") {
          Object.keys(parsed[g]).forEach((k) => {
            if (!toneContourByLang.cantonese[g][k] && parsed[g][k] && Array.isArray(parsed[g][k].points)) {
              toneContourByLang.cantonese[g][k] = parsed[g][k];
            }
          });
        }
      });
    }
  } catch (error) {}
}

function savePersistedCantoneseTones() {
  try {
    localStorage.setItem(CANTONESE_TONE_STORE_KEY, JSON.stringify(toneContourByLang.cantonese));
  } catch (error) {}
}

let toneContourByLang = {
  cantonese: { male: {}, female: {} },
  mandarin: { male: {}, female: {} }
};
loadPersistedCantoneseTones();
let toneContourByGender = toneContourByLang.cantonese;
let referenceAudioBlob = null;
let refFsignal = new Float32Array(0);
let refFfx = new Float32Array(0);
let refFvs = new Float32Array(0);
let refFen = new Float32Array(0);
let refFxinterp = new Float32Array(0);
let refAutoSegments = [];
let txwRef = null;
let toneContourCache = {};
let tonePrefetchPromise = null;
let decodeAudioCtx = null;
let practiceAudioEl = null;
let practiceAudioNode = null;
let referenceRequestSeq = 0;
const RECORD_PITCH_COLOR = "#D4A017";

const FX_SCALE_ANCHORS = [
  { freq: 0, pos: 0 },
  { freq: 60, pos: 0.05 },
  { freq: 70, pos: 0.2 },
  { freq: 80, pos: 0.35 },
  { freq: 90, pos: 0.5 },
  { freq: 100, pos: 0.65 },
  { freq: 120, pos: 0.8 },
  { freq: 150, pos: 0.9 },
  { freq: 170, pos: 0.95 },
  { freq: 200, pos: 1.0 },
  { freq: 250, pos: 1.1 },
  { freq: 300, pos: 1.2 },
  { freq: 400, pos: 1.3 },
  { freq: 600, pos: 1.4 },
  { freq: 1000, pos: 1.5 }
];

function frequencyToScale(freq) {
  const clamped = Math.max(0, freq);
  for (let i = 1; i < FX_SCALE_ANCHORS.length; i += 1) {
    const curr = FX_SCALE_ANCHORS[i];
    const prev = FX_SCALE_ANCHORS[i - 1];
    if (clamped <= curr.freq) {
      const span = curr.freq - prev.freq || 1;
      const ratio = (clamped - prev.freq) / span;
      return prev.pos + ratio * (curr.pos - prev.pos);
    }
  }
  return FX_SCALE_ANCHORS[FX_SCALE_ANCHORS.length - 1].pos;
}

function findVoicedTimeRange(fxArr, vsArr, enArr) {
  if (!fxArr || !vsArr || !enArr) {
    return null;
  }
  const len = Math.min(fxArr.length, vsArr.length, enArr.length);
  let start = null;
  let end = null;
  for (let i = 0; i < len; i += 1) {
    if (vsArr[i] > VST && enArr[i] > ENT) {
      const time = i / FXRATE_CONST;
      if (start === null) {
        start = time;
      }
      end = time;
    }
  }
  if (start === null) {
    return null;
  }
  return { start, end };
}

function findPitchValueRange(fxArr) {
  if (!fxArr || !fxArr.length) {
    return null;
  }
  let start = null;
  let end = null;
  for (let i = 0; i < fxArr.length; i += 1) {
    if (fxArr[i] > 0) {
      const time = i / FXRATE_CONST;
      if (start === null) {
        start = time;
      }
      end = time;
    }
  }
  if (start === null) {
    return null;
  }
  if (end <= start) {
    end = start + 1 / FXRATE_CONST;
  }
  return { start, end };
}

function findSignalEnergyRange(signal, options) {
  if (!signal || !signal.length) {
    return null;
  }
  const multiSyllable = Boolean(options && options.multiSyllable);
  const hop = Math.max(1, Math.floor(SRATE * 0.01));
  const levels = [];
  let peak = 0;
  for (let i = 0; i < signal.length; i += hop) {
    let sum = 0;
    const limit = Math.min(signal.length, i + hop);
    for (let j = i; j < limit; j += 1) {
      sum += signal[j] * signal[j];
    }
    const rms = Math.sqrt(sum / (limit - i));
    levels.push(rms);
    if (rms > peak) {
      peak = rms;
    }
  }
  if (peak <= 1e-6) {
    return null;
  }

  const sorted = levels.slice().sort((a, b) => a - b);
  const noise = sorted[Math.floor(sorted.length * 0.3)] || 0;
  peak = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.98))] || peak;
  const startThresh = Math.max(noise * (multiSyllable ? 2.0 : 1.8), peak * (multiSyllable ? 0.18 : 0.15));
  const stopThresh = Math.max(noise * (multiSyllable ? 1.5 : 1.4), peak * (multiSyllable ? 0.12 : 0.08));

  const rawIslands = [];
  let i = 0;
  while (i < levels.length) {
    if (levels[i] < startThresh) {
      i += 1;
      continue;
    }
    const from = i;
    i += 1;
    while (i < levels.length && levels[i] >= stopThresh) {
      i += 1;
    }
    rawIslands.push({ from, to: i - 1 });
  }
  if (!rawIslands.length) {
    return null;
  }
  const minIslandBins = multiSyllable ? 3 : 1;
  let islands = rawIslands.filter((seg) => (seg.to - seg.from + 1) >= minIslandBins);
  if (!islands.length) {
    islands = rawIslands;
  }

  const mergeGapBins = multiSyllable ? 32 : 15;
  const merged = [{ from: islands[0].from, to: islands[0].to }];
  for (let k = 1; k < islands.length; k += 1) {
    const prev = merged[merged.length - 1];
    if (islands[k].from - prev.to - 1 <= mergeGapBins) {
      prev.to = islands[k].to;
    } else {
      merged.push({ from: islands[k].from, to: islands[k].to });
    }
  }
  merged.forEach((island) => {
    let energy = 0;
    for (let k = island.from; k <= island.to; k += 1) {
      energy += levels[k] * levels[k];
    }
    island.energy = energy;
  });
  let best = merged[0];
  let bestIdx = 0;
  for (let k = 1; k < merged.length; k += 1) {
    if (merged[k].energy > best.energy) {
      best = merged[k];
      bestIdx = k;
    }
  }
  let spanFrom = best.from;
  let spanTo = best.to;
  if (multiSyllable && merged.length > 1) {
    const neighborGap = 35;
    const minNeighborEnergy = best.energy * 0.35;
    for (let k = bestIdx - 1; k >= 0; k -= 1) {
      if (spanFrom - merged[k].to <= neighborGap && merged[k].energy >= minNeighborEnergy) {
        spanFrom = merged[k].from;
      } else {
        break;
      }
    }
    for (let k = bestIdx + 1; k < merged.length; k += 1) {
      if (merged[k].from - spanTo <= neighborGap && merged[k].energy >= minNeighborEnergy) {
        spanTo = merged[k].to;
      } else {
        break;
      }
    }
  }

  const pad = 0.02;
  return {
    start: Math.max(0, (spanFrom * hop) / SRATE - pad),
    end: Math.min(signal.length / SRATE, ((spanTo + 1) * hop) / SRATE + pad)
  };
}

function getRecordedDisplaySpan() {
  return findSignalEnergyRange(fsignal, { multiSyllable: isActiveMultiSyllableContext() })
    || findVoicedTimeRange(ffx, fvs, fen)
    || findPitchValueRange(ffx);
}

function mergeNearbySpans(left, right, gapSec) {
  if (!left) {
    return right;
  }
  if (!right) {
    return left;
  }
  if (right.end < left.start - gapSec || right.start > left.end + gapSec) {
    return left;
  }
  return {
    start: Math.min(left.start, right.start),
    end: Math.max(left.end, right.end)
  };
}

function getPitchDisplaySpan() {
  const energy = findSignalEnergyRange(fsignal);
  const pitch = findPitchValueRange(ffx) || findVoicedTimeRange(ffx, fvs, fen);
  return mergeNearbySpans(energy, pitch, 0.12) || energy || pitch;
}

function getPitchLayout() {
  const recorded = findVoicedTimeRange(ffx, fvs, fen);
  const reference = findVoicedTimeRange(refFfx, refFvs, refFen);
  const range = recorded || reference;
  const onset = range ? range.start : 0;
  const contourSec = range ? Math.max(0.2, range.end - range.start) : 0.45;

  let cachedSec = 0;
  Object.keys(toneContourCache).forEach((key) => {
    const pts = toneContourCache[key] && toneContourCache[key].points;
    if (pts && pts.length) {
      cachedSec = Math.max(cachedSec, pts[pts.length - 1].relTime);
    }
  });
  const displaySec = Math.max(contourSec, cachedSec);

  return {
    onset,
    windowSec: Math.min(
      PITCH_WINDOW_MAX,
      Math.max(PITCH_WINDOW_MIN, displaySec * PITCH_WINDOW_PAD)
    ),
    bandSec: displaySec
  };
}

function contourFreqExtrema(entry) {
  if (!entry || !entry.points || !entry.points.length) {
    return null;
  }
  const freqs = entry.points.map((p) => p.freq).filter((f) => f > 0);
  if (!freqs.length) {
    return null;
  }
  return { min: Math.min(...freqs), max: Math.max(...freqs) };
}

function contourStoreFreqRange(store) {
  if (!store) {
    return null;
  }
  const high = contourFreqExtrema(store.si1) || contourFreqExtrema(store.ma1);
  const low = contourFreqExtrema(store.si6) || contourFreqExtrema(store.ma4) || contourFreqExtrema(store.ma3);
  if (!high || !low) {
    return null;
  }

  let lo = low.min;
  let hi = high.max;
  Object.keys(store).forEach((key) => {
    if (key === "toneSamples" || key === "toneSampleIds" || key === "groupSamples" || key === "groupSampleIds") {
      return;
    }
    const ext = contourFreqExtrema(store[key]);
    if (!ext) {
      return;
    }
    lo = Math.min(lo, ext.min);
    hi = Math.max(hi, ext.max);
  });

  lo -= TONE_BAND_HZ_PAD;
  hi += TONE_BAND_HZ_PAD;

  const mid = Math.sqrt(Math.max(1, lo) * Math.max(lo + 1, hi));
  if (hi / Math.max(lo, 1) < TONE_DISPLAY_RATIO) {
    lo = mid / Math.sqrt(TONE_DISPLAY_RATIO);
    hi = mid * Math.sqrt(TONE_DISPLAY_RATIO);
  }

  const pad = (hi - lo) * TONE_DISPLAY_PAD;
  lo = Math.max(60, lo - pad);
  hi = Math.min(450, hi + Math.min(8, TONE_BAND_HZ_PAD));
  if (hi - lo < 80) {
    const center = (hi + lo) / 2;
    lo = Math.max(60, center - 40);
    hi = Math.max(lo + 80, center + 40);
  }
  return { min: lo, max: hi };
}

function mapYFromFreqRange(freq, range, canvasHeight) {
  const scaleMin = frequencyToScale(range.min);
  const scaleMax = frequencyToScale(range.max);
  const denom = Math.max(1e-6, scaleMax - scaleMin);
  const normalized = (frequencyToScale(freq) - scaleMin) / denom;
  const clamped = Math.min(1, Math.max(0, normalized));
  return canvasHeight * (1 - clamped);
}

function mandarinYFromAnchors(freq, anchors) {
  if (!anchors || anchors.length < 2) {
    return 0.5;
  }
  if (freq >= anchors[0].freq) {
    return anchors[0].y;
  }
  const last = anchors[anchors.length - 1];
  if (freq <= last.freq) {
    return last.y;
  }
  for (let i = 0; i < anchors.length - 1; i += 1) {
    const top = anchors[i];
    const bot = anchors[i + 1];
    if (freq <= top.freq && freq >= bot.freq) {
      const span = Math.max(1e-6, top.freq - bot.freq);
      return top.y + ((bot.y - top.y) * (top.freq - freq)) / span;
    }
  }
  return last.y;
}

function mandarinPackedMapY(canvasHeight, fallbackMapY) {
  if (typeof canonicalMandarinLevels === "function") {
    const lv = canonicalMandarinLevels();
    const scale = typeof autoCalibrationScale === "function" ? autoCalibrationScale() : 1;
    const lo = Math.max(60, lv.L1 * scale * 0.88);
    const hi = lv.L5 * scale * 1.12;
    const span = Math.max(1e-6, hi - lo);
    const topPad = 0.06;
    const botPad = 0.07;
    return (freq) => {
      const t = (freq - lo) / span;
      const yNorm = topPad + (1 - t) * (1 - topPad - botPad);
      return canvasHeight * Math.min(1, Math.max(0, yNorm));
    };
  }
  return fallbackMapY;
}

function syncPitchGraphHeight() {
  const graph = document.getElementById("pgraph");
  if (!graph) {
    return;
  }
  graph.style.height = "";
}

function squeezeHzBand(mapY, lo, hi, keepRatio) {
  const yHi = mapY(hi);
  const yLo = mapY(lo);
  const span = yLo - yHi;
  if (!(span > 1) || !(keepRatio > 0) || keepRatio >= 1) {
    return mapY;
  }
  const kept = span * keepRatio;
  const removed = span - kept;
  const band = hi - lo;
  return (freq) => {
    if (freq >= hi) {
      return mapY(freq);
    }
    if (freq <= lo) {
      return mapY(freq) - removed;
    }
    return yHi + ((hi - freq) / band) * kept;
  };
}

function confirmPackedMapY(mapY) {
  if (!voiceConfirmMode || currentLanguage === "mandarin" || !mapY) {
    return mapY;
  }
  const canvas = document.getElementById("pcanvas");
  if (typeof frozenCantoneseConfirmMapY === "function" && canvas) {
    const locked = frozenCantoneseConfirmMapY(canvas.height, practiceGender);
    if (locked) {
      return locked;
    }
  }
  return mapY;
}

function getMobilePackedToneRange() {
  const scale = autoCalibrationScale();
  if (currentLanguage === "mandarin" && typeof canonicalMandarinLevels === "function") {
    const lv = canonicalMandarinLevels();
    const lo = Math.max(60, lv.L1 * scale * 0.96);
    const hi = Math.min(450, Math.max(lo + 30, lv.L5 * scale * 1.04));
    return { min: lo, max: hi };
  }
  if (currentLanguage !== "mandarin" && typeof canonicalCantoneseLevels === "function") {
    const lv = canonicalCantoneseLevels();
    const lo = Math.max(60, lv.L1 * scale * 0.96);
    const hi = Math.min(450, Math.max(lo + 25, lv.L5 * scale * 1.03));
    return { min: lo, max: hi };
  }
  return null;
}

function mobilePackedToneMapY(canvasHeight, range, fallbackMapY) {
  if (!range || !(canvasHeight > 0)) {
    return fallbackMapY;
  }
  const lo = range.min;
  const hi = range.max;
  const span = Math.max(1e-6, hi - lo);
  const topPad = 0.075;
  const botPad = 0.075;
  return (freq) => {
    const t = (freq - lo) / span;
    const yNorm = topPad + (1 - t) * (1 - topPad - botPad);
    return canvasHeight * Math.min(1, Math.max(0, yNorm));
  };
}

function linkedMaleMapY(canvasHeight, fallbackMapY) {
  const store = toneContourCache && Object.keys(toneContourCache).length
    ? toneContourCache
    : toneContourByGender.male;
  const range = contourStoreFreqRange(store);
  if (!range || !fallbackMapY) {
    return fallbackMapY;
  }
  const scale = autoCalibrationScale();
  const lo = Math.max(60, range.min * scale);
  const hi = range.max * scale;
  const span = Math.max(1e-6, hi - lo);
  const topPad = 0.04;
  const botPad = 0.05;
  return (freq) => {
    const t = (freq - lo) / span;
    const yNorm = topPad + (1 - t) * (1 - topPad - botPad);
    return canvasHeight * Math.min(1, Math.max(0, yNorm));
  };
}

function genderPackedCeiling(fallbackMax) {
  if (practiceGender !== "male" && practiceGender !== "female") {
    return fallbackMax;
  }
  const store = toneContourByGender[practiceGender];
  const top = store && (contourFreqExtrema(store.si1) || contourFreqExtrema(store.ma1));
  const hint = currentLanguage === "mandarin"
    ? (practiceGender === "male" ? 180 : 290)
    : (practiceGender === "male" ? 135 : 255);
  const voiceTop = top ? top.max : hint;
  return Math.min(fallbackMax, Math.max(voiceTop, hint) + 6);
}

function getToneDisplayFreqRange() {
  if (voiceConfirmMode && currentLanguage !== "mandarin" && typeof frozenCantoneseToneHeightRange === "function") {
    const locked = frozenCantoneseToneHeightRange(practiceGender);
    if (locked) {
      return locked;
    }
  }
  if (currentLanguage !== "mandarin") {
    const scale = autoCalibrationScale();
    const base = contourStoreFreqRange(toneContourCache)
      || (practiceGender === "female" ? { min: 130, max: 260 } : { min: 55, max: 162 });
    let lo = Math.max(60, base.min * scale - 8);
    let hi = Math.min(480, base.max * scale + 10);
    if (voiceConfirmMode && ffx && ffx.length) {
      for (let i = 0; i < ffx.length; i += 1) {
        if (ffx[i] > 0) {
          lo = Math.min(lo, Math.max(60, ffx[i] - 8));
          hi = Math.max(hi, Math.min(480, ffx[i] + 10));
        }
      }
    }
    if (scale === 1 && practiceGender === "male" && lo >= 50 && hi <= 150) {
      return { min: 60, max: 150 };
    }
    return { min: lo, max: Math.max(lo + 20, hi) };
  }
  if (currentLanguage === "mandarin" && typeof canonicalMandarinLevels === "function") {
    const lv = canonicalMandarinLevels();
    const scale = autoCalibrationScale();
    const lo = Math.max(60, Math.floor(lv.L1 * scale * 0.86));
    const hi = Math.min(480, Math.ceil(lv.L5 * scale * 1.14));
    return { min: lo, max: Math.max(lo + 30, hi) };
  }
  const range = contourStoreFreqRange(toneContourCache);
  if (!range) {
    return null;
  }
  let lo = range.min;
  let hi = genderPackedCeiling(range.max);
  if (currentLanguage === "mandarin" && practiceGender !== "male") {
    hi = 290;
  }
  return { min: lo, max: hi };
}

function medianFreq(points) {
  const freqs = (points || []).map((p) => p.freq).filter((f) => f > 0).sort((a, b) => a - b);
  if (!freqs.length) {
    return null;
  }
  const mid = Math.floor(freqs.length / 2);
  return freqs.length % 2 ? freqs[mid] : (freqs[mid - 1] + freqs[mid]) / 2;
}

function coreAverageFreq(points) {
  if (!points || points.length < 2) {
    return null;
  }
  return medianFreq(points);
}

function getJyutpingTone(jyutping) {
  const match = String(jyutping || "").match(/([1-6])\s*$/);
  return match ? Number(match[1]) : null;
}

function getJyutpingTones(jyutping) {
  return String(jyutping || "")
    .trim()
    .split(/\s+/)
    .map((tok) => {
      const m = tok.match(/([1-6])\s*$/);
      return m ? Number(m[1]) : null;
    })
    .filter((tone) => tone !== null);
}

function getPinyinTones(pinyinPh) {
  return String(pinyinPh || "")
    .trim()
    .split(/\s+/)
    .map((tok) => {
      const m = tok.match(/([0-5])\s*$/);
      if (!m) {
        return null;
      }
      const n = Number(m[1]);
      return n === 5 ? 0 : n;
    })
    .filter((tone) => tone !== null);
}

function getWordTones(word) {
  if (!word) {
    return [];
  }
  if (Array.isArray(word.tones) && word.tones.length) {
    return word.tones.slice();
  }
  if (typeof currentLanguage !== "undefined" && currentLanguage === "mandarin") {
    const pTones = getPinyinTones(word.pinyinPh);
    if (pTones.length) {
      return pTones;
    }
    if (word.tone != null) {
      return [word.tone];
    }
  }
  const tones = getJyutpingTones(word.jyutping || word.toneKey);
  if (tones.length) {
    return tones;
  }
  return word.tone != null ? [word.tone] : [];
}

function isMultiSyllableWord(word) {
  return getWordTones(word).length >= 2;
}

function isActiveMultiSyllableContext(word) {
  if (typeof voiceConfirmMode !== "undefined" && voiceConfirmMode) {
    return false;
  }
  return isMultiSyllableWord(word || (typeof referenceDrawWord !== "undefined" && referenceDrawWord) || (typeof currentPracticeWord !== "undefined" && currentPracticeWord));
}

function pointAxis(point) {
  if (point.relTime != null) {
    return point.relTime;
  }
  if (point.x != null) {
    return point.x;
  }
  return 0;
}

function classifyToneLine(points, jyutping) {
  const tone = getJyutpingTone(jyutping);
  if (tone === 2 || tone === 5) {
    return "rising";
  }
  if (tone === 4 || tone === 6) {
    return "falling";
  }
  if (tone === 1 || tone === 3) {
    return "level";
  }
  if (!points || points.length < 2) {
    return "level";
  }
  const count = Math.max(1, Math.floor(points.length / 3));
  const firstAvg = points.slice(0, count).reduce((sum, p) => sum + p.freq, 0) / count;
  const lastAvg = points.slice(-count).reduce((sum, p) => sum + p.freq, 0) / count;
  if (firstAvg > 0 && ((lastAvg - firstAvg) / firstAvg) * 100 > 3) {
    return "rising";
  }
  if (firstAvg > 0 && ((firstAvg - lastAvg) / firstAvg) * 100 > 3) {
    return "falling";
  }
  return "level";
}

function fallingFreqAt(points, at) {
  const count = Math.max(1, Math.floor(points.length / 3));
  const startFreq = medianFreq(points.slice(0, count));
  const endFreq = medianFreq(points.slice(-count));
  const a = pointAxis(points[0]);
  const b = pointAxis(points[points.length - 1]);
  if (!(startFreq > 0) || !(endFreq > 0) || Math.abs(b - a) < 1e-9) {
    return startFreq || endFreq || 0;
  }
  const t = Math.max(0, Math.min(1, (at - a) / (b - a)));
  return startFreq * Math.pow(endFreq / startFreq, t);
}

function trimContourEdgeOutliers(points) {
  if (!points || points.length < 4) {
    return points || [];
  }
  const body = points.filter((point) => point && point.freq > 0);
  const ratio = (a, b) => (a > b ? a / b : b / a);
  while (body.length >= 4 && ratio(body[0].freq, body[1].freq) > 1.35) {
    body.shift();
  }
  while (body.length >= 4 && ratio(body[body.length - 1].freq, body[body.length - 2].freq) > 1.35) {
    body.pop();
  }
  return body.length >= 2 ? body : points;
}

function solveLinear3x3(m, rhs) {
  const det = (
    m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1])
    - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0])
    + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0])
  );
  if (Math.abs(det) < 1e-12) {
    return null;
  }
  const rep = (col) => {
    const c = m.map((row, r) => row.map((v, j) => (j === col ? rhs[r] : v)));
    return (
      c[0][0] * (c[1][1] * c[2][2] - c[1][2] * c[2][1])
      - c[0][1] * (c[1][0] * c[2][2] - c[1][2] * c[2][0])
      + c[0][2] * (c[1][0] * c[2][1] - c[1][1] * c[2][0])
    ) / det;
  };
  return [rep(0), rep(1), rep(2)];
}

function fitLogQuadraticFreqAt(points, at) {
  const clean = trimContourEdgeOutliers(points).filter((p) => p && p.freq > 0);
  if (!clean.length) {
    return 0;
  }
  if (clean.length < 4) {
    return fallingFreqAt(clean, at);
  }
  const a = pointAxis(clean[0]);
  const b = pointAxis(clean[clean.length - 1]);
  const span = b - a;
  if (Math.abs(span) < 1e-9) {
    return medianFreq(clean) || clean[0].freq;
  }
  let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0;
  let y0 = 0, y1 = 0, y2 = 0;
  let minF = Infinity;
  let maxF = -Infinity;
  clean.forEach((p) => {
    const t = Math.max(0, Math.min(1, (pointAxis(p) - a) / span));
    const y = Math.log(p.freq);
    const t2 = t * t;
    s0 += 1;
    s1 += t;
    s2 += t2;
    s3 += t2 * t;
    s4 += t2 * t2;
    y0 += y;
    y1 += y * t;
    y2 += y * t2;
    if (p.freq < minF) minF = p.freq;
    if (p.freq > maxF) maxF = p.freq;
  });
  const coeffs = solveLinear3x3([[s0, s1, s2], [s1, s2, s3], [s2, s3, s4]], [y0, y1, y2]);
  if (!coeffs) {
    return fallingFreqAt(clean, at);
  }
  const t = Math.max(0, Math.min(1, (at - a) / span));
  const predicted = Math.exp(coeffs[0] + coeffs[1] * t + coeffs[2] * t * t);
  return Math.max(minF * 0.92, Math.min(maxF * 1.08, predicted));
}

function risingShape(points) {
  if (!points || points.length < 2) {
    return null;
  }
  const fitted = points.map((p) => fitLogQuadraticFreqAt(points, pointAxis(p)));
  let peakIdx = 0;
  for (let i = 1; i < fitted.length; i += 1) {
    if (fitted[i] > fitted[peakIdx]) {
      peakIdx = i;
    }
  }
  let troughIdx = 0;
  for (let i = 0; i <= peakIdx; i += 1) {
    if (fitted[i] < fitted[troughIdx]) {
      troughIdx = i;
    }
  }
  if (troughIdx >= peakIdx) {
    troughIdx = 0;
    peakIdx = points.length - 1;
  }
  return {
    troughIdx,
    peakIdx,
    startFreq: fitted[troughIdx],
    endFreq: fitted[peakIdx]
  };
}

function risingFreqAt(points, point) {
  if (!points || points.length < 2) {
    return point.freq;
  }
  return fitLogQuadraticFreqAt(points, pointAxis(point));
}

function styledFreqAt(points, point, jyutping) {
  const style = classifyToneLine(points, jyutping);
  if (style === "rising") {
    return risingFreqAt(points, point);
  }
  if (style === "falling") {
    return fallingFreqAt(points, pointAxis(point));
  }
  return coreAverageFreq(points);
}

function toneTemplateId(jyutping) {
  const tone = getJyutpingTone(jyutping);
  return tone ? `si${tone}` : null;
}

function toneAlignMap(points, jyutping) {
  const centersForContour = calibrationCenters();
  const contourTone = getJyutpingTone(jyutping);
  if (centersForContour && points && points.length >= 2 && [2, 4, 5].includes(contourTone)) {
    const srcStart = points[0].freq;
    const srcEnd = points[points.length - 1].freq;
    const ranges = {
      2: [centersForContour.low, centersForContour.high],
      4: [centersForContour.mid, centersForContour.low * 0.92],
      5: [centersForContour.low, centersForContour.mid]
    };
    const [dstStart, dstEnd] = ranges[contourTone];
    if (srcStart > 0 && srcEnd > 0 && Math.abs(Math.log(srcEnd / srcStart)) > 0.05) {
      return (freq) => {
        const t = Math.log(freq / srcStart) / Math.log(srcEnd / srcStart);
        const clamped = Math.max(-0.2, Math.min(1.2, t));
        return dstStart * Math.pow(dstEnd / dstStart, clamped);
      };
    }
  }
  const base = toneAlignMapRaw(points, jyutping);
  let ratio = calibrationRatio();
  const centers = calibrationCenters();
  if (centers) {
    const tone = getJyutpingTone(jyutping);
    const refId = { 1: "si1", 3: "si3", 6: "si6" }[tone];
    const mine = { 1: centers.high, 3: centers.mid, 6: centers.low }[tone];
    const ref = refId ? templateLevelFreq(refId) : templateLevelFreq("si3");
    const myMid = mine || centers.mid;
    if (ref > 0 && myMid > 0) {
      ratio = myMid / ref;
    }
  }
  if (ratio === 1) {
    return base;
  }
  return (freq) => base(freq) * ratio;
}

function representativeStyledFreq(points, jyutping) {
  if (!points || points.length < 2) {
    return null;
  }
  const freqs = points
    .map((point) => styledFreqAt(points, point, jyutping))
    .filter((freq) => freq > 0);
  if (!freqs.length) {
    return null;
  }
  return freqs.reduce((sum, freq) => sum + freq, 0) / freqs.length;
}

function canonicalCantoneseLevels() {
  const si1 = templateLevelFreq("si1");
  const si3 = templateLevelFreq("si3");
  const si6 = templateLevelFreq("si6");
  const si4Entry = toneContourCache.si4;
  const si4Pts = si4Entry && si4Entry.points ? si4Entry.points.map((p) => p.freq).filter((f) => f > 0) : [];
  const si4Min = si4Pts.length ? Math.min.apply(null, si4Pts) : null;

  const isFem = practiceGender === "female";
  const L3 = si3 > 0 ? si3 : (isFem ? 197 : 99);
  const L5Raw = si1 > 0 ? si1 : L3 * Math.pow(2, 3.6 / 12);
  const L5 = Math.min(L3 * Math.pow(2, 4.1 / 12), Math.max(L3 * Math.pow(2, 2.8 / 12), L5Raw));
  const L1Raw = si4Min > 0 ? si4Min : L3 * Math.pow(2, -5.2 / 12);
  const L1 = Math.max(L3 * Math.pow(2, -5.5 / 12), Math.min(L3 * Math.pow(2, -4.2 / 12), L1Raw));
  const L2Raw = si6 > 0 ? si6 : L3 * Math.pow(2, -2.3 / 12);
  const L2 = Math.min(L3 * Math.pow(2, -1.6 / 12), Math.max(L3 * Math.pow(2, -2.8 / 12), Math.max(L1 * Math.pow(2, 2.0 / 12), L2Raw)));
  return { L5, L3, L2, L1 };
}

function canonicalCantoneseFreqAt(tone, t) {
  const u = Math.max(0, Math.min(1, t));
  const { L5, L3, L2, L1 } = canonicalCantoneseLevels();
  if (tone === 1) {
    return L5;
  }
  if (tone === 2) {
    // 陰上 (35): 3声付近からスタートし、1声の高さ(5)まで一気に上がる
    const start = L3 * 0.96;
    return start * Math.pow(L5 / start, Math.pow(u, 1.35));
  }
  if (tone === 3) {
    return L3;
  }
  if (tone === 4) {
    // 陽平 (21): 低い2から最下部1まで下降
    return L2 * Math.pow(L1 / L2, u);
  }
  if (tone === 5) {
    // 陽上 (23): 低い2(6声付近)からスタートし、3声の高さで止まる
    const target = L3 * 0.98;
    const dip = Math.sin(Math.PI * Math.min(1, u * 1.6)) * (u < 0.625 ? -0.025 : 0);
    return L2 * Math.pow(target / L2, Math.pow(u, 1.15)) * (1 + dip);
  }
  if (tone === 6) {
    return L2;
  }
  return L3;
}

function canonicalMandarinLevels() {
  const isFem = practiceGender === "female";
  const L3 = isFem ? 210 : 128;
  const L5 = L3 * Math.pow(2, 4.2 / 12);
  const L4 = L3 * Math.pow(2, 2.2 / 12);
  const L2 = L3 * Math.pow(2, -2.5 / 12);
  const L1 = L3 * Math.pow(2, -5.2 / 12);
  return { L5, L4, L3, L2, L1 };
}

function canonicalMandarinFreqAt(tone, t, options) {
  const u = Math.max(0, Math.min(1, t));
  const { L5, L3, L2, L1 } = canonicalMandarinLevels();
  if (tone === 1) {
    return L5;
  }
  if (tone === 2) {
    const start = L3 * 0.96;
    return start * Math.pow(L5 / start, Math.pow(u, 1.25));
  }
  if (tone === 3) {
    const halfThird = Boolean(options && options.halfThird);
    if (halfThird) {
      const s = L2 * 1.02;
      return s * Math.pow(L1 / s, Math.pow(u, 0.85));
    }
    const bottomU = 0.5;
    if (u <= bottomU) {
      return L2 * Math.pow(L1 / L2, Math.pow(u / bottomU, 0.9));
    }
    const endTarget = L2 * 1.14;
    return L1 * Math.pow(endTarget / L1, Math.pow((u - bottomU) / (1 - bottomU), 1.1));
  }
  if (tone === 4) {
    return L5 * Math.pow(L1 / L5, Math.pow(u, 0.92));
  }
  const midLow = L3 * 0.94;
  return midLow * Math.pow(0.93, u);
}

function mandarinToneColorTheme(tone) {
  if (tone === 2) {
    return {
      bandFill: "rgba(253, 164, 175, 0.28)",
      bandLine: "rgba(244, 114, 136, 0.48)",
      refLine: "#F994A6",
      label: "rgba(190, 65, 92, 0.80)",
      cardBg: "rgba(253, 164, 175, 0.22)",
      cardBorder: "rgba(244, 114, 136, 0.46)",
      cardHover: "#F43F5E",
      activeBg: "#EB6B82"
    };
  }
  if (tone === 3) {
    return {
      bandFill: "rgba(196, 181, 253, 0.28)",
      bandLine: "rgba(139, 92, 246, 0.48)",
      refLine: "#A78BFA",
      label: "rgba(109, 40, 217, 0.80)",
      cardBg: "rgba(196, 181, 253, 0.22)",
      cardBorder: "rgba(139, 92, 246, 0.45)",
      cardHover: "#8B5CF6",
      activeBg: "#8B6CEB"
    };
  }
  if (tone === 4) {
    return {
      bandFill: "rgba(125, 211, 252, 0.30)",
      bandLine: "rgba(56, 189, 248, 0.50)",
      refLine: "#72C4FA",
      label: "rgba(3, 105, 161, 0.80)",
      cardBg: "rgba(125, 211, 252, 0.24)",
      cardBorder: "rgba(56, 189, 248, 0.48)",
      cardHover: "#0EA5E9",
      activeBg: "#3B9EEB"
    };
  }
  if (tone === 0) {
    return {
      bandFill: "rgba(148, 163, 184, 0.20)",
      bandLine: "rgba(100, 116, 139, 0.42)",
      refLine: "#94A3B8",
      label: "rgba(71, 85, 105, 0.80)",
      cardBg: "rgba(148, 163, 184, 0.16)",
      cardBorder: "rgba(100, 116, 139, 0.40)",
      cardHover: "#64748B",
      activeBg: "#64748B"
    };
  }
  return {
    bandFill: "rgba(134, 239, 172, 0.28)",
    bandLine: "rgba(34, 197, 94, 0.45)",
    refLine: "#68D39B",
    label: "rgba(21, 128, 61, 0.80)",
    cardBg: "rgba(134, 239, 172, 0.22)",
    cardBorder: "rgba(34, 197, 94, 0.42)",
    cardHover: "#22C55E",
    activeBg: "#34B87A"
  };
}

function canonicalFreqAtForLang(tone, t, options) {
  if (currentLanguage === "mandarin") {
    return canonicalMandarinFreqAt(tone, t, options);
  }
  return canonicalCantoneseFreqAt(tone, t);
}

function toneColorThemeForLang(tone) {
  if (currentLanguage === "mandarin") {
    return mandarinToneColorTheme(tone);
  }
  return cantoneseToneColorTheme(tone);
}

function cantoneseToneColorTheme(tone) {
  // 1,3,6 平: イエロー / 2,5 上がる: コーラルピンク / 4 下がる: ミントグリーン
  if (tone === 2 || tone === 5) {
    return {
      bandFill: "rgba(253, 164, 175, 0.28)",
      bandLine: "rgba(244, 114, 136, 0.48)",
      refLine: "#F994A6",
      label: "rgba(190, 65, 92, 0.78)",
      cardBg: "rgba(253, 164, 175, 0.22)",
      cardBorder: "rgba(244, 114, 136, 0.46)",
      cardHover: "#F43F5E",
      activeBg: "#EB6B82"
    };
  }
  if (tone === 4) {
    return {
      bandFill: "rgba(134, 239, 172, 0.28)",
      bandLine: "rgba(34, 197, 94, 0.45)",
      refLine: "#68D39B",
      label: "rgba(21, 128, 61, 0.80)",
      cardBg: "rgba(134, 239, 172, 0.22)",
      cardBorder: "rgba(34, 197, 94, 0.42)",
      cardHover: "#22C55E",
      activeBg: "#34B87A"
    };
  }
  return {
    bandFill: "rgba(254, 240, 138, 0.34)",
    bandLine: "rgba(234, 179, 8, 0.50)",
    refLine: "#FACC15",
    label: "rgba(180, 118, 8, 0.88)",
    cardBg: "rgba(254, 240, 138, 0.28)",
    cardBorder: "rgba(234, 179, 8, 0.48)",
    cardHover: "#EAB308",
    activeBg: "#D99B06"
  };
}

function canonicalCantoneseTargetSpan(tone) {
  return {
    start: canonicalCantoneseFreqAt(tone, 0),
    end: canonicalCantoneseFreqAt(tone, 1)
  };
}

function toneAlignMapRaw(points, jyutping) {
  const identity = (freq) => freq;
  const templateId = toneTemplateId(jyutping);
  if (!templateId || !points || points.length < 2) {
    return identity;
  }
  const entry = toneContourCache[templateId];
  const tone = getJyutpingTone(jyutping);
  const useCanonical = !voiceConfirmMode && currentLanguage !== "mandarin" && tone >= 1 && tone <= 6;
  if (!useCanonical && (!entry || !entry.points || entry.points.length < 2)) {
    return identity;
  }
  const canon = useCanonical ? canonicalCantoneseTargetSpan(tone) : null;

  const style = classifyToneLine(points, jyutping);
  if (style === "rising") {
    const source = risingShape(points);
    const target = useCanonical
      ? { startFreq: canon.start, endFreq: canon.end }
      : risingShape(entry.points);
    if (
      source &&
      target &&
      source.endFreq > source.startFreq + 0.5 &&
      target.endFreq > target.startFreq + 0.5
    ) {
      const srcSpan = source.endFreq - source.startFreq;
      return (freq) =>
        target.startFreq + ((freq - source.startFreq) / srcSpan) * (target.endFreq - target.startFreq);
    }
    const srcAvg = representativeStyledFreq(points, jyutping);
    const dstAvg = useCanonical
      ? (canon.start + canon.end) / 2
      : representativeStyledFreq(entry.points, templateId);
    const delta = srcAvg == null || dstAvg == null ? 0 : dstAvg - srcAvg;
    return (freq) => freq + delta;
  }

  const srcStart = styledFreqAt(points, points[0], jyutping);
  const srcEnd = styledFreqAt(points, points[points.length - 1], jyutping);
  const dstStart = useCanonical ? canon.start : styledFreqAt(entry.points, entry.points[0], templateId);
  const dstEnd = useCanonical ? canon.end : styledFreqAt(entry.points, entry.points[entry.points.length - 1], templateId);
  if (!(srcStart > 0) || !(dstStart > 0)) {
    return identity;
  }

  if (useCanonical && tone === 6) {
    return () => canon.start;
  }

  if (style === "level" || !(srcEnd > 0) || !(dstEnd > 0)) {
    const source = representativeStyledFreq(points, jyutping);
    const target = useCanonical ? (canon.start + canon.end) / 2 : representativeStyledFreq(entry.points, templateId);
    const delta = source == null || target == null ? 0 : target - source;
    return (freq) => freq + delta;
  }

  const srcSpan = srcEnd - srcStart;
  if (Math.abs(srcSpan) < 0.5) {
    return (freq) => freq + (dstStart - srcStart);
  }
  return (freq) => dstStart + ((freq - srcStart) / srcSpan) * (dstEnd - dstStart);
}

function getPitchOnset() {
  return getPitchLayout().onset;
}

function isMobilePitchCanvas(canvasWidth, dpr) {
  return canvasWidth < Math.round(700 * (dpr || 1));
}

function getPitchFrame(canvasWidth) {
  const dpr = window.devicePixelRatio || 1;
  if (isMobilePitchCanvas(canvasWidth, dpr)) {
    const left = Math.round(canvasWidth * 0.41);
    const rightNeed = Math.round(88 * dpr);
    const right = Math.max(left + Math.round(80 * dpr), canvasWidth - rightNeed);
    return { left, right, width: Math.max(1, right - left) };
  }
  const toneFont = Math.round(38 * dpr);
  const captionW = toneFont * 7.2;
  const minCardW = Math.round(280 * dpr);
  const leftNeed = Math.round(16 * dpr) + minCardW + Math.round(28 * dpr) + captionW + Math.round(16 * dpr);
  const numberW = Math.round(44 * dpr);
  const degreeW = Math.round(52 * dpr);
  const toneLabelW = toneFont * 2.2;
  const rightNeed = numberW + degreeW + toneLabelW + Math.round(18 * dpr);
  const right = Math.min(canvasWidth * 0.94, canvasWidth - rightNeed);
  const maxLeftForCurve = Math.max(canvasWidth * 0.34, right - canvasWidth * 0.38);
  const desiredLeft = Math.max(canvasWidth * 0.50, Math.min(canvasWidth * 0.56, leftNeed));
  const left = Math.min(maxLeftForCurve, desiredLeft);
  return { left, right, width: Math.max(1, right - left) };
}

function spanOfTimes(times) {
  if (!times || !times.length) {
    return null;
  }
  let start = Infinity;
  let end = -Infinity;
  times.forEach((time) => {
    if (time < start) {
      start = time;
    }
    if (time > end) {
      end = time;
    }
  });
  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    return null;
  }
  if (end <= start) {
    end = start + 0.05;
  }
  return { start, end };
}

function getPitchTimeSpan() {
  return getRecordedDisplaySpan()
    || findVoicedTimeRange(refFfx, refFvs, refFen)
    || { start: 0, end: 1 };
}

function timeToFrameX(time, span, canvasWidth) {
  const frame = getPitchFrame(canvasWidth);
  if (!span) {
    return Math.floor(frame.left);
  }
  const progress = (time - span.start) / Math.max(1e-6, span.end - span.start);
  const clamped = Math.min(1, Math.max(0, progress));
  return Math.floor(frame.left + clamped * frame.width);
}

function timeToX(time, canvasWidth, span) {
  return timeToFrameX(time, span || getPitchTimeSpan(), canvasWidth);
}

function xToTime(x, canvasWidth) {
  const span = getPitchTimeSpan();
  const frame = getPitchFrame(canvasWidth);
  const progress = (x - frame.left) / frame.width;
  return span.start + progress * (span.end - span.start);
}

function extractMandarinContour(fxArr) {
  const raw = [];
  if (!fxArr || !fxArr.length) {
    return raw;
  }
  for (let i = 0; i < fxArr.length; i += 1) {
    if (fxArr[i] > 0) {
      raw.push({ time: i / FXRATE_CONST, freq: fxArr[i] });
    }
  }
  if (!raw.length) {
    return raw;
  }
  const t0 = raw[0].time;
  return raw.map((p) => ({ relTime: p.time - t0, freq: p.freq }));
}

function mandarinPointTime(point) {
  if (point.time != null) {
    return point.time;
  }
  return point.relTime;
}

function threePointFreqSlope(points) {
  let sumT = 0;
  let sumF = 0;
  let sumTT = 0;
  let sumTF = 0;
  points.forEach((point) => {
    const t = mandarinPointTime(point);
    sumT += t;
    sumF += point.freq;
    sumTT += t * t;
    sumTF += t * point.freq;
  });
  const n = points.length;
  const den = n * sumTT - sumT * sumT;
  if (Math.abs(den) < 1e-12) {
    return 0;
  }
  return (n * sumTF - sumT * sumF) / den;
}

function stripMandarinTailCollapse(points) {
  if (!points || points.length < 3) {
    return points || [];
  }
  let end = points.length;
  while (end > 3) {
    const last = points[end - 1];
    const prev = points[end - 2];
    if (!last || last.freq <= 0 || last.freq < 140 || (prev && last.freq < prev.freq * 0.72)) {
      end -= 1;
      continue;
    }
    break;
  }
  return points.slice(0, end);
}

function mandarinT4Skip(groupIndex, gender = practiceGender) {
  if (currentLanguage !== "mandarin") {
    return 0;
  }
  const idx = groupIndex == null ? currentGroupIndex : groupIndex;
  const skips = gender === "female"
    ? [3, 2, 1, 1, 2, 2]
    : gender === "male"
      ? [2, 2, 1, 1, 2, 2]
      : null;
  if (!skips) {
    return 0;
  }
  return skips[idx] || 0;
}

function skipMandarinT4Onset(points, tone, groupIndex, gender = practiceGender) {
  if (tone !== 4 || !points || points.length < 3) {
    return points;
  }
  const skip = mandarinT4Skip(groupIndex, gender);
  if (skip <= 0) {
    return points;
  }
  if (points.length - skip < 2) {
    return points.slice(-2);
  }
  return points.slice(skip);
}

function mandarinFemaleT4DropLast(groupIndex) {
  if (currentLanguage !== "mandarin" || practiceGender !== "female") {
    return 0;
  }
  const idx = groupIndex == null ? currentGroupIndex : groupIndex;
  return idx === 0 || idx === 3 ? 1 : 0;
}

function dropMandarinFemaleT4Tail(points, tone, groupIndex) {
  if (tone !== 4 || !points || points.length < 3) {
    return points;
  }
  const drop = mandarinFemaleT4DropLast(groupIndex);
  if (drop <= 0) {
    return points;
  }
  if (points.length - drop < 2) {
    return points.slice(0, 2);
  }
  return points.slice(0, -drop);
}

function prepareMandarinT4Points(points, tone, groupIndex, gender = practiceGender) {
  let next = skipMandarinT4Onset(points, tone, groupIndex, gender);
  return dropMandarinFemaleT4Tail(next, tone, groupIndex);
}

function mandarinMaleT2SkipFifth(groupIndex, gender = practiceGender) {
  if (currentLanguage !== "mandarin" || gender !== "male") {
    return false;
  }
  const idx = groupIndex == null ? currentGroupIndex : groupIndex;
  return idx === 0 || idx === 1 || idx === 3;
}

function skipMandarinMaleT2Fifth(points, tone, groupIndex, gender = practiceGender) {
  if (tone !== 2 || !points || points.length < 6 || !mandarinMaleT2SkipFifth(groupIndex, gender)) {
    return points;
  }
  return points.slice(0, 4).concat(points.slice(5));
}

function mandarinMaleT3StraightTail(groupIndex, gender = practiceGender) {
  if (currentLanguage !== "mandarin" || gender !== "male") {
    return false;
  }
  const idx = groupIndex == null ? currentGroupIndex : groupIndex;
  return idx === 0 || idx === 2 || idx === 5;
}

function shapeMandarinMaleT3Points(points, groupIndex, gender = practiceGender) {
  if (!mandarinMaleT3StraightTail(groupIndex, gender) || !points || points.length < 6) {
    return null;
  }
  const end = points[points.length - 1];
  const usable = points.slice(0, -1);
  if (usable.length < 4) {
    return null;
  }
  const p2 = usable[usable.length - 2];
  const p4 = usable[usable.length - 4];
  const dt = mandarinPointTime(p2) - mandarinPointTime(p4);
  const slope = Math.abs(dt) < 1e-12 ? 0 : (p2.freq - p4.freq) / dt;
  const body = usable.slice(0, -1);
  if (body.length < 2) {
    return null;
  }
  const last = body[body.length - 1];
  return {
    body,
    tip: {
      time: end.time,
      originalTime: end.originalTime,
      relTime: end.relTime,
      freq: last.freq + slope * (mandarinPointTime(end) - mandarinPointTime(last))
    }
  };
}

function prepareMandarinTonePoints(points, tone, groupIndex, gender = practiceGender) {
  let next = prepareMandarinT4Points(points, tone, groupIndex, gender);
  return skipMandarinMaleT2Fifth(next, tone, groupIndex, gender);
}

function contourToBandPoints(src) {
  const t0 = src[0].relTime != null ? src[0].relTime : 0;
  const t1 = src[src.length - 1].relTime != null ? src[src.length - 1].relTime : 1;
  const span = Math.max(1e-6, t1 - t0);
  return src.map((p) => ({
    relTime: ((p.relTime != null ? p.relTime : 0) - t0) / span,
    freq: p.freq
  }));
}

function extractMandarinVoicedContour(fxArr, signal) {
  if (!fxArr || !fxArr.length) {
    return [];
  }
  const segments = signal && signal.length
    ? computeEnergySegmentsForSignal(signal, SRATE)
    : [];
  const segs = segments.length
    ? segments
    : [{ start: 0, end: Math.max(1, fxArr.length) * SRATE / FXRATE_CONST }];
  const points = [];
  segs.forEach((seg) => {
    const segStart = seg.start / SRATE;
    const segEnd = seg.end / SRATE;
    for (let i = 0; i < fxArr.length; i += 1) {
      if (fxArr[i] <= 0) {
        continue;
      }
      const originalTime = i / FXRATE_CONST;
      if (originalTime < segStart || originalTime > segEnd) {
        continue;
      }
      points.push({ time: originalTime, freq: fxArr[i] });
    }
  });
  if (points.length < 2) {
    return extractMandarinContour(fxArr);
  }
  const t0 = points[0].time;
  return points.map((p) => ({
    relTime: p.time - t0,
    freq: p.freq,
    time: p.time
  }));
}

function findMandarinGroupIndex(word) {
  if (!word || typeof mandarinPracticeGroups === "undefined") {
    return currentGroupIndex;
  }
  const sid = word.pinyinPh || (word.chinese + ":" + getWordTone(word));
  for (let i = 0; i < mandarinPracticeGroups.length; i += 1) {
    const words = mandarinPracticeGroups[i].words || [];
    for (let j = 0; j < words.length; j += 1) {
      const other = words[j];
      const otherId = other.pinyinPh || (other.chinese + ":" + getWordTone(other));
      if (otherId === sid) {
        return i;
      }
    }
  }
  return currentGroupIndex;
}

function mandarin123DropCount(tone, groupIndex, gender) {
  if (currentLanguage !== "mandarin") {
    return 1;
  }
  const g = gender || practiceGender;
  const idx = groupIndex == null ? currentGroupIndex : groupIndex;
  if (g === "female" && idx === 1) {
    return 2;
  }
  if (g === "male" && tone === 1 && idx === 4) {
    return 2;
  }
  return 1;
}

function shapeMandarin123Points(points, tone, dropOverride, groupIndex, gender) {
  if (tone === 0) {
    points = stripMandarinTailCollapse(points);
  }
  if (tone === 3) {
    const maleT3 = shapeMandarinMaleT3Points(points, groupIndex, gender);
    if (maleT3) {
      return maleT3;
    }
  }
  if ((tone !== 0 && tone !== 1 && tone !== 2 && tone !== 3) || !points || points.length < 3) {
    return { body: points || [], tip: null };
  }
  const wanted = dropOverride != null ? dropOverride : mandarin123DropCount(tone, groupIndex, gender);
  const dropCount = points.length - wanted >= 3 ? wanted : 1;
  if (points.length < dropCount + 2) {
    return { body: points, tip: null };
  }
  const end = points[points.length - 1];
  const body = points.slice(0, -dropCount);
  if (body.length < 2) {
    return { body, tip: null };
  }
  const last = body[body.length - 1];
  const slope = threePointFreqSlope(body.slice(-3));
  const t0 = mandarinPointTime(last);
  const t1 = mandarinPointTime(end);
  const tip = {
    time: end.time,
    originalTime: end.originalTime,
    relTime: end.relTime,
    freq: last.freq + slope * (t1 - t0)
  };
  return { body, tip };
}

function mandarinShapedPointList(points, tone, dropOverride, groupIndex, gender) {
  const shaped = shapeMandarin123Points(points, tone, dropOverride, groupIndex, gender);
  if (shaped.tip) {
    return shaped.body.concat(shaped.tip);
  }
  return shaped.body;
}

function extractVoicedContour(fxArr, vsArr, enArr, loose) {
  const raw = [];
  if (!fxArr || !vsArr || !enArr) {
    return raw;
  }
  const len = Math.min(fxArr.length, vsArr.length, enArr.length);
  for (let i = 0; i < len; i += 1) {
    if (vsArr[i] > VST && enArr[i] > ENT && fxArr[i] > 0) {
      raw.push({ time: i / FXRATE_CONST, freq: fxArr[i] });
    }
  }
  if (raw.length < 2 && loose) {
    raw.length = 0;
    for (let i = 0; i < len; i += 1) {
      if (fxArr[i] > 0) {
        raw.push({ time: i / FXRATE_CONST, freq: fxArr[i] });
      }
    }
  }
  if (!raw.length) {
    return raw;
  }
  const t0 = raw[0].time;
  return raw.map((p) => ({ relTime: p.time - t0, freq: p.freq }));
}

function isBandToneKey(key) {
  if (!key) {
    return false;
  }
  if (currentLanguage === "mandarin") {
    return /^ma[0-4]$/.test(key);
  }
  return /^si[1-6]$/.test(key);
}

function wordToneKey(word) {
  if (!word) {
    return "";
  }
  if (word.toneKey) {
    return word.toneKey;
  }
  if (currentLanguage === "mandarin" && word.tone === 0) {
    return "ma0";
  }
  return word.jyutping || "";
}

function isMandarinToneSample(word) {
  const tone = getWordTone(word);
  return tone === 0 || (tone >= 1 && tone <= 4);
}

function normalizeContourPoints(points) {
  if (!points || !points.length) {
    return [];
  }
  if (points.length >= 2) {
    return points;
  }
  return [
    { relTime: 0, freq: points[0].freq },
    { relTime: 0.12, freq: points[0].freq }
  ];
}

function getActivePracticeGroups() {
  if (currentLanguage === "mandarin" && typeof mandarinPracticeGroups !== "undefined") {
    return mandarinPracticeGroups;
  }
  return typeof practiceGroups !== "undefined" ? practiceGroups : [];
}

function storeContourPoints(target, jyutping, fxArr, vsArr, enArr) {
  if (!target || !jyutping || !isBandToneKey(jyutping) || target[jyutping]) {
    return;
  }
  let points = extractVoicedContour(fxArr, vsArr, enArr);
  if (points.length < 2) {
    return;
  }
  const mid = median(points.map((point) => point.freq));
  const cleaned = points.filter((point) => point.freq >= mid * 0.7);
  if (cleaned.length >= 2) {
    points = cleaned;
  }
  target[jyutping] = { label: jyutping, points };
}

function cacheToneContour(jyutping, fxArr, vsArr, enArr) {
  storeContourPoints(toneContourCache, jyutping, fxArr, vsArr, enArr);
}

function buildPitchFramesFromTxlist(signal, txlist, txrate, offsetSec = 0) {
  const lengthSeconds = signal.length / SRATE;
  const frameCount = Math.floor(FXRATE_CONST * lengthSeconds);
  const frameTable = Array.from({ length: frameCount }, () => []);
  let time = offsetSec || 0;
  for (let i = 0; i < txlist.length; i += 1) {
    const period = txlist[i] / txrate;
    const freq = 1 / period;
    if (freq >= 62.5 && freq <= 500) {
      const idx = Math.round(FXRATE_CONST * time);
      if (idx >= 0 && idx < frameCount) {
        frameTable[idx].push(freq);
      }
    }
    time += period;
  }

  const ffxOut = new Float32Array(frameCount);
  const fvsOut = new Float32Array(frameCount);
  const fenOut = new Float32Array(frameCount);
  const energyWindowSamples = Math.floor(0.01 * SRATE);

  for (let i = 0; i < frameCount; i += 1) {
    if (frameTable[i].length === 0) {
      ffxOut[i] = 0;
      fvsOut[i] = 0;
      fenOut[i] = -100;
      continue;
    }
    const sortedFreqs = frameTable[i].slice().sort((a, b) => a - b);
    ffxOut[i] = sortedFreqs[Math.floor(sortedFreqs.length / 2)];
    fvsOut[i] = 1;
    const centerSample = Math.floor((i / FXRATE_CONST) * SRATE);
    const startSample = Math.max(0, centerSample - Math.floor(energyWindowSamples / 2));
    const endSample = Math.min(signal.length, centerSample + Math.ceil(energyWindowSamples / 2));
    let sumSquares = 0;
    let count = 0;
    for (let s = startSample; s < endSample; s += 1) {
      sumSquares += signal[s] * signal[s];
      count += 1;
    }
    if (count > 0) {
      const rms = Math.sqrt(sumSquares / count);
      fenOut[i] = rms > 0 ? 20 * Math.log10(rms) : -100;
    } else {
      fenOut[i] = -100;
    }
  }

  return { ffx: ffxOut, fvs: fvsOut, fen: fenOut };
}

let sharedTxReaperWorker = null;
let txReaperQueue = Promise.resolve();

function getTxReaperWorker() {
  if (typeof Worker === "undefined") {
    return null;
  }
  if (!sharedTxReaperWorker) {
    sharedTxReaperWorker = new Worker("workers/txreaper.js");
  }
  return sharedTxReaperWorker;
}

function warmupTxReaperWorker() {
  try {
    getTxReaperWorker();
  } catch (err) {
    /* noop */
  }
}

function analyzeAudioToFrames(audioData, options) {
  const fxmin = (options && options.fxmin) || 50;
  const fxmax = (options && options.fxmax) || 500;
  const decimation = 3;
  let cropEnd = audioData.length;
  if (audioData.length > SRATE * 1.4) {
    const span = findSignalEnergyRange(audioData, { multiSyllable: isActiveMultiSyllableContext() });
    if (span && span.end > span.start) {
      const rawEnd = Math.min(audioData.length, Math.ceil((span.end + 0.40) * SRATE));
      if (rawEnd >= Math.floor(SRATE * 0.4) && rawEnd < audioData.length * 0.85) {
        cropEnd = rawEnd;
      }
    }
  }
  const srcView = cropEnd < audioData.length
    ? audioData.subarray(0, cropEnd)
    : audioData;
  const offsetSec = 0;
  const reducedLength = Math.floor(srcView.length / decimation);
  const reducedSignal = new Float32Array(reducedLength);
  const filter = new Filter();
  filter.design(filter.LOW_PASS, 4, SRATE / decimation, SRATE / decimation, SRATE);
  for (let i = 0; i < reducedLength; i += 1) {
    filter.sample(srcView[decimation * i]);
    filter.sample(srcView[decimation * i + 1]);
    reducedSignal[i] = filter.sample(srcView[decimation * i + 2]);
  }
  const payloadLength = Math.min(reducedSignal.length, MAX_DOTX_SAMPLES);
  const payload = payloadLength === reducedSignal.length
    ? reducedSignal
    : reducedSignal.slice(0, payloadLength);

  const runTask = () => new Promise((resolve) => {
    const worker = getTxReaperWorker();
    if (!worker) {
      resolve(null);
      return;
    }
    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      worker.onmessage = null;
      worker.onerror = null;
      resolve(val);
    };
    worker.onmessage = (event) => {
      if (!event.data || event.data.error) {
        finish(null);
        return;
      }
      finish(buildPitchFramesFromTxlist(audioData, event.data.txlist, event.data.srate, offsetSec));
    };
    worker.onerror = () => {
      try {
        worker.terminate();
      } catch (err) {
        /* noop */
      }
      if (sharedTxReaperWorker === worker) {
        sharedTxReaperWorker = null;
      }
      finish(null);
    };
    try {
      worker.postMessage({
        signal: payload,
        srate: SRATE / decimation,
        fxmin,
        fxmax,
        fxthresh: -35,
        dblfilt: true
      }, [payload.buffer]);
    } catch (err) {
      finish(null);
    }
  });

  const next = txReaperQueue.then(runTask, runTask);
  txReaperQueue = next.catch(() => null);
  return next;
}

function practiceSpeakText(word) {
  if (!word) {
    return "";
  }
  return word.tts || word.chinese || "";
}

function slangYellowWordSlot(word, groupIndex) {
  const g = groupIndex == null ? currentGroupIndex : groupIndex;
  const groups = typeof getActivePracticeGroups === "function" ? getActivePracticeGroups() : [];
  const words = (groups[g] && groups[g].words) || [];
  let idx = words.indexOf(word);
  if (idx < 0 && word) {
    idx = words.findIndex((item) => item.jyutping === word.jyutping && item.chinese === word.chinese);
  }
  return idx;
}

function slangYellowMp3Url(word, groupIndex) {
  const n = (groupIndex == null ? currentGroupIndex : groupIndex) + 1;
  const idx = slangYellowWordSlot(word, groupIndex);
  const slot = idx >= 0 ? String(idx + 1).padStart(2, "0") : "01";
  return `voices/slang/p${n}-${slot}-${word.jyutping}.mp3`;
}

async function applyYellowFromSlangMp3(word, groupIndex) {
  if (!word || !word.jyutping) {
    return false;
  }
  const seq = ++yellowSlangSeq;
  const url = slangYellowMp3Url(word, groupIndex);
  try {
    const response = await fetch(url);
    if (!response.ok) {
      log(`クローン音声なし: ${url}`);
      return false;
    }
    const blob = await response.blob();
    const audioData = await analyzeBlobAudio(blob);
    if (seq !== yellowSlangSeq || recording || userRecordingReady) {
      return false;
    }
    if (!audioData || !audioData.length) {
      log(`クローン音声の解析失敗: ${url}`);
      return false;
    }
    fsignal = audioData;
    fstack = [[0, audioData.length / SRATE]];
    await applyRecordingPitch(audioData, audioData, { playSfx: false, slangSeq: seq });
    // 発声確認では黄線と同じクローン音声を鳴らす（TTSの短い音ではなく実発音）
    if (voiceConfirmMode && seq === yellowSlangSeq && !recording) {
      const played = await playBlobViaWebAudio(blob, word.chinese || word.jyutping);
      log(played ? `${word.chinese}を再生完了（クローン）` : `${word.chinese}の再生失敗（クローン）`);
      if (played) {
        el.status.textContent = "参考音声の再生完了";
      }
    }
    return countPositivePitch(ffx) >= 2;
  } catch (error) {
    log(`クローン音声読み込み失敗: ${error && error.message ? error.message : error}`);
    return false;
  }
}

function getWordTone(word) {
  if (word && word.tone != null) {
    return word.tone;
  }
  return getJyutpingTone(word && (word.jyutping || word.toneKey));
}

function toneLabelText(tone, word) {
  if (word && word.toneLabel) {
    return word.toneLabel;
  }
  if (Array.isArray(tone)) {
    if (tone.length >= 2) {
      return tone.map((t) => (t === 0 ? "軽声" : `${t}声`)).join("＋");
    }
    tone = tone[0];
  }
  if (tone === 0) {
    return "軽声";
  }
  if (tone >= 1 && tone <= 6) {
    return `${["", "一", "二", "三", "四", "五", "六"][tone]}声`;
  }
  return "";
}

function syncActiveContourStore() {
  const lang = currentLanguage === "mandarin" ? "mandarin" : "cantonese";
  if (!toneContourByLang[lang]) {
    toneContourByLang[lang] = { male: {}, female: {} };
  }
  toneContourByGender = toneContourByLang[lang];
  if (practiceGender) {
    if (!toneContourByGender[practiceGender]) {
      toneContourByGender[practiceGender] = {};
    }
    toneContourCache = toneContourByGender[practiceGender];
  }
}

function interpolateContourFreq(points, time) {
  if (!points || !points.length) {
    return 0;
  }
  if (time <= points[0].relTime) {
    return points[0].freq;
  }
  const last = points[points.length - 1];
  if (time >= last.relTime) {
    return last.freq;
  }
  for (let i = 1; i < points.length; i += 1) {
    if (time <= points[i].relTime) {
      const prev = points[i - 1];
      const curr = points[i];
      const span = Math.max(1e-9, curr.relTime - prev.relTime);
      return prev.freq + ((curr.freq - prev.freq) * (time - prev.relTime)) / span;
    }
  }
  return last.freq;
}

function resampleContourRel(points, count) {
  if (!points || points.length < 2) {
    return [];
  }
  const t0 = points[0].relTime;
  const t1 = points[points.length - 1].relTime;
  const span = Math.max(1e-6, t1 - t0);
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const abs = t0 + (span * i) / (count - 1);
    out.push({
      relTime: i / (count - 1),
      freq: interpolateContourFreq(points, abs)
    });
  }
  return out;
}

function rebuildMandarinToneBands(gender, groupIndex = currentGroupIndex) {
  const store = toneContourByLang.mandarin && toneContourByLang.mandarin[gender];
  if (!store) {
    return;
  }
  const bucket = store.groupSamples && store.groupSamples[groupIndex];
  if (!bucket) {
    return;
  }
  ["ma0", "ma1", "ma2", "ma3", "ma4"].forEach((key) => {
    delete store[key];
  });
  [0, 1, 2, 3, 4].forEach((tone) => {
    const lists = (bucket[tone] || [])
      .map(normalizeContourPoints)
      .map((pts) => (tone === 0 ? stripMandarinTailCollapse(pts) : pts))
      .map((pts) => prepareMandarinTonePoints(pts, tone, groupIndex, gender))
      .filter((pts) => pts.length >= 2);
    if (!lists.length) {
      return;
    }
    if (tone === 4 || (gender === "male" && (tone === 1 || tone === 2 || tone === 3))) {
      store["ma" + tone] = {
        label: "ma" + tone,
        points: contourToBandPoints(mandarinShapedPointList(lists[0], tone, null, groupIndex, gender))
      };
      return;
    }
    const resampled = lists.map((pts) => resampleContourRel(pts, 10)).filter((pts) => pts.length === 10);
    if (!resampled.length) {
      return;
    }
    const points = [];
    for (let i = 0; i < 10; i += 1) {
      const freqs = resampled.map((pts) => pts[i].freq).filter((freq) => freq > 0).sort((a, b) => a - b);
      if (!freqs.length) {
        continue;
      }
      points.push({
        relTime: i / 9,
        freq: freqs[Math.floor(freqs.length / 2)]
      });
    }
    if (points.length >= 2) {
      store["ma" + tone] = {
        label: "ma" + tone,
        points: mandarinShapedPointList(points, tone, 1)
      };
    }
  });
  if (practiceGender === gender && currentLanguage === "mandarin") {
    toneContourCache = store;
  }
}

function mandarinSampleAlreadyStored(word, gender) {
  const store = toneContourByGender[gender];
  if (!store || !word) {
    return false;
  }
  const tone = getWordTone(word);
  const groupIndex = findMandarinGroupIndex(word);
  const sid = word.pinyinPh || word.chinese + ":" + tone;
  return !!(store.groupSampleIds && store.groupSampleIds[groupIndex] && store.groupSampleIds[groupIndex][sid]);
}

function foldLocalOctaveFrames(ffxOut, minFreq, maxFreq) {
  const out = new Float32Array(ffxOut);
  for (let i = 0; i < ffxOut.length; i += 1) {
    let f = ffxOut[i];
    if (!(f > 0)) {
      continue;
    }
    const near = [];
    for (let j = Math.max(0, i - 10); j <= Math.min(ffxOut.length - 1, i + 10); j += 1) {
      if (j !== i && ffxOut[j] >= minFreq && ffxOut[j] <= maxFreq) {
        near.push(ffxOut[j]);
      }
    }
    if (near.length < 2) {
      continue;
    }
    near.sort((a, b) => a - b);
    const localMid = near[Math.floor(near.length / 2)];
    while (f > localMid * 1.5 && f / 2 >= minFreq) {
      f /= 2;
    }
    while (f < localMid / 2.2 && f * 3 <= maxFreq) {
      f *= 3;
    }
    while (f < localMid / 1.5 && f * 2 <= maxFreq) {
      f *= 2;
    }
    out[i] = f;
  }
  return out;
}

function cleanCantoneseReferenceFrames(frames, signal, gender = practiceGender, options) {
  if (!frames || !frames.ffx || !signal || !signal.length) {
    return frames;
  }
  const multiSyllable = Boolean(options && options.multiSyllable);
  const minFreq = gender === "female" ? 105 : 45;
  const maxFreq = 450;
  const span = findSignalEnergyRange(signal, { multiSyllable });
  const ffxOut = new Float32Array(frames.ffx);
  const fvsOut = new Float32Array(frames.fvs || frames.ffx.length);
  const fenOut = new Float32Array(frames.fen || frames.ffx.length);
  if (span) {
    let inSpan = 0;
    for (let i = 0; i < ffxOut.length; i += 1) {
      const t = i / FXRATE_CONST;
      if (ffxOut[i] > 0 && t >= span.start && t <= span.end) {
        inSpan += 1;
      }
    }
    if (inSpan >= 2) {
      for (let i = 0; i < ffxOut.length; i += 1) {
        const t = i / FXRATE_CONST;
        if (t < span.start || t > span.end) {
          ffxOut[i] = 0;
          fvsOut[i] = 0;
        }
      }
    }
  }
  const voiced = [];
  for (let i = 0; i < ffxOut.length; i += 1) {
    if (ffxOut[i] >= minFreq && ffxOut[i] <= maxFreq) {
      voiced.push(ffxOut[i]);
    } else if (ffxOut[i] >= 45 && ffxOut[i] < minFreq && gender === "female") {
      // Recover 1/2 or 1/3 subharmonics into female range before discarding
      const f2 = ffxOut[i] * 2;
      const f3 = ffxOut[i] * 3;
      if (f3 >= minFreq && f3 <= maxFreq) {
        ffxOut[i] = f3;
        voiced.push(f3);
      } else if (f2 >= minFreq && f2 <= maxFreq) {
        ffxOut[i] = f2;
        voiced.push(f2);
      } else {
        ffxOut[i] = 0;
        fvsOut[i] = 0;
      }
    } else {
      ffxOut[i] = 0;
      fvsOut[i] = 0;
    }
  }
  if (voiced.length >= 3) {
    if (multiSyllable) {
      const folded = foldLocalOctaveFrames(ffxOut, minFreq, maxFreq);
      for (let i = 0; i < ffxOut.length; i += 1) {
        ffxOut[i] = folded[i];
      }
    } else {
      voiced.sort((a, b) => a - b);
      const mid = voiced[Math.floor(voiced.length / 2)];
      for (let i = 0; i < ffxOut.length; i += 1) {
        let f = ffxOut[i];
        if (!(f > 0)) {
          continue;
        }
        while (f > mid * 1.5 && f / 2 >= minFreq) {
          f /= 2;
        }
        while (f < mid / 2.2 && f * 3 <= maxFreq) {
          f *= 3;
        }
        while (f < mid / 1.5 && f * 2 <= maxFreq) {
          f *= 2;
        }
        ffxOut[i] = f;
      }
    }
  }
  return { ffx: ffxOut, fvs: fvsOut, fen: fenOut };
}

const refAnalysisCache = {};

function makeCanonicalPreviewFrames(tones) {
  const isTwo = Array.isArray(tones) && tones.length >= 2;
  const dur = isTwo ? 0.56 : 0.44;
  const n = Math.max(8, Math.round(FXRATE_CONST * dur));
  const ffxOut = new Float32Array(n);
  const fvsOut = new Float32Array(n);
  const fenOut = new Float32Array(n);
  const scale = typeof autoCalibrationScale === "function" ? autoCalibrationScale() : 1;
  const fillSeg = (fromIdx, toIdx, tone, opt) => {
    const span = Math.max(1, toIdx - fromIdx);
    for (let i = fromIdx; i <= toIdx; i += 1) {
      const u = (i - fromIdx) / span;
      ffxOut[i] = canonicalFreqAtForLang(tone, u, opt) * scale;
      fvsOut[i] = 1;
      fenOut[i] = -12;
    }
  };
  let segs;
  if (isTwo) {
    const s1End = Math.floor(n * 0.45);
    const s2Start = Math.ceil(n * 0.55);
    const opt1 = currentLanguage === "mandarin" && tones[0] === 3 ? { halfThird: true } : undefined;
    fillSeg(1, s1End, tones[0], opt1);
    fillSeg(s2Start, n - 2, tones[1]);
    segs = [
      { start: (1 / FXRATE_CONST) * SRATE, end: ((s1End + 1) / FXRATE_CONST) * SRATE },
      { start: (s2Start / FXRATE_CONST) * SRATE, end: ((n - 1) / FXRATE_CONST) * SRATE }
    ];
  } else {
    const single = Array.isArray(tones) ? (tones[0] != null ? tones[0] : 3) : (tones != null ? tones : 3);
    fillSeg(1, n - 2, single);
    segs = [{ start: (1 / FXRATE_CONST) * SRATE, end: ((n - 1) / FXRATE_CONST) * SRATE }];
  }
  return { ffx: ffxOut, fvs: fvsOut, fen: fenOut, autoSegments: segs };
}

function seedInstantReferencePreview(word) {
  if (voiceConfirmMode || !word) {
    return;
  }
  const cacheKey = `${practiceGender || "male"}:${practiceSpeakText(word)}:${currentLanguage}:${isMultiSyllableWord(word) ? 2 : 1}`;
  const cached = refAnalysisCache[cacheKey];
  if (cached) {
    refFsignal = cached.audioData;
    refFfx = cached.frames.ffx;
    refFvs = cached.frames.fvs;
    refFen = cached.frames.fen;
    refAutoSegments = cached.autoSegments;
    if (fsignal.length === 0 && cached.audioData && cached.audioData.length) {
      fstack = [[0, cached.audioData.length / SRATE]];
    }
    referenceDrawWord = word;
    dographs();
    return;
  }
  const preview = makeCanonicalPreviewFrames(getWordTones(word));
  refFsignal = new Float32Array(0);
  refFfx = preview.ffx;
  refFvs = preview.fvs;
  refFen = preview.fen;
  refAutoSegments = preview.autoSegments;
  referenceDrawWord = word;
  dographs();
}

async function analyzeCantoneseReferenceBest(audioData, gender = practiceGender, options) {
  const multiSyllable = Boolean((options && options.multiSyllable) || isActiveMultiSyllableContext());
  const minHz = gender === "female" ? 105 : 55;
  const yinRaw = estimatePitchFrames(scaleForPitch(audioData), SRATE, minHz, 420);
  const yinClean = cleanCantoneseReferenceFrames(yinRaw, audioData, gender, { multiSyllable });
  const yinCount = countPositivePitch(yinClean && yinClean.ffx);
  // In practice mode, fast decimated YIN with good coverage avoids slow worker startup latency
  if (!voiceConfirmMode && yinCount >= 4) {
    return yinClean;
  }
  const rawFrames = await analyzeAudioToFrames(
    audioData,
    gender === "female" ? { fxmin: 105 } : undefined
  );
  const txClean = cleanCantoneseReferenceFrames(rawFrames, audioData, gender, { multiSyllable });
  const txCount = countPositivePitch(txClean && txClean.ffx);
  if (yinCount < 2) {
    return txClean;
  }
  if (txCount < 2) {
    return yinClean;
  }
  if (yinCount >= Math.floor(txCount * 0.8)) {
    return yinClean;
  }
  return txClean;
}

async function analyzeWordContourSilent(word, gender = practiceGender) {
  if (!word || !gender) {
    return;
  }
  if (!toneContourByGender[gender]) {
    toneContourByGender[gender] = {};
  }
  if (recording) {
    return;
  }
  if (currentLanguage === "mandarin" && mandarinSampleAlreadyStored(word, gender)) {
    return;
  }
  if (currentLanguage !== "mandarin") {
    const key = wordToneKey(word);
    if (key && toneContourByGender[gender][key]) {
      return;
    }
  }
  const blob = await getOrFetchPracticeAudio(practiceSpeakText(word), gender, word.pinyinPh);
  if (!blob || recording) {
    return;
  }
  const audioData = await analyzeBlobAudio(blob);
  if (!audioData || recording) {
    return;
  }
  let frames;
  if (currentLanguage === "mandarin") {
    frames = await analyzeAudioToFrames(audioData);
    if (!frames) {
      return;
    }
  } else {
    frames = await analyzeCantoneseReferenceBest(audioData, gender);
    if (!frames) {
      return;
    }
  }
  if (currentLanguage === "mandarin") {
    const tone = getWordTone(word);
    const points = (tone === 4 || (gender === "male" && (tone === 1 || tone === 2 || tone === 3)))
      ? extractMandarinVoicedContour(frames.ffx, audioData)
      : extractMandarinContour(frames.ffx);
    if (isMandarinToneSample(word) && points.length >= 1) {
      const store = toneContourByGender[gender];
      const groupIndex = findMandarinGroupIndex(word);
      if (!store.groupSamples) {
        store.groupSamples = {};
      }
      if (!store.groupSamples[groupIndex]) {
        store.groupSamples[groupIndex] = { 0: [], 1: [], 2: [], 3: [], 4: [] };
      }
      if (!store.groupSampleIds) {
        store.groupSampleIds = {};
      }
      if (!store.groupSampleIds[groupIndex]) {
        store.groupSampleIds[groupIndex] = {};
      }
      const sid = word.pinyinPh || word.chinese + ":" + tone;
      if (!store.groupSampleIds[groupIndex][sid]) {
        store.groupSampleIds[groupIndex][sid] = true;
        store.groupSamples[groupIndex][tone].push(points);
      }
    }
    if (practiceGender === gender) {
      toneContourCache = toneContourByGender[gender];
    }
    log(`中国語帯用に計測: ${word.chinese} ${tone}声 ${gender} (${points.length}点)`);
    return;
  }
  const refFrames = frames;
  const key = wordToneKey(word);
  if (!key || toneContourByGender[gender][key]) {
    return;
  }
  storeContourPoints(toneContourByGender[gender], key, refFrames.ffx, refFrames.fvs, refFrames.fen);
  savePersistedCantoneseTones();
  if (practiceGender === gender) {
    toneContourCache = toneContourByGender[gender];
  }
  log(`参考ゾーン保存: ${word.chinese} ${key} ${gender} (${toneContourByGender[gender][key] ? toneContourByGender[gender][key].points.length : 0}点)`);
}

function collectPracticeFetchWords() {
  const seen = new Set();
  const list = [];
  const add = (word) => {
    if (!word || !word.chinese) {
      return;
    }
    const id = word.pinyinPh || word.pinyin || word.jyutping || word.chinese;
    if (seen.has(id)) {
      return;
    }
    seen.add(id);
    list.push(word);
  };
  if (currentLanguage === "mandarin") {
    if (typeof MA_TONE_WORDS !== "undefined") {
      MA_TONE_WORDS.forEach(add);
    }
  } else if (typeof SI_TONE_WORDS !== "undefined") {
    SI_TONE_WORDS.forEach(add);
  }
  getActivePracticeGroups().forEach((group) => {
    (group.words || []).forEach(add);
  });
  return list;
}

function prefetchSiToneContours() {
  return prefetchGenderVoices();
}

function prefetchGenderVoices(options) {
  const silent = !!(options && options.silent);
  if (!practiceGender) {
    return Promise.resolve();
  }
  if (tonePrefetchPromise) {
    return tonePrefetchPromise;
  }
  tonePrefetchPromise = (async () => {
    const gender = practiceGender;
    const store = currentLanguage === "mandarin" ? toneContourByGender[gender] : null;
    if (store && store.t4PointRev !== "voiced-1") {
      if (store.groupSamples) {
        Object.keys(store.groupSamples).forEach((g) => {
          if (store.groupSamples[g]) {
            store.groupSamples[g][4] = [];
          }
        });
      }
      if (store.groupSampleIds) {
        Object.keys(store.groupSampleIds).forEach((g) => {
          const ids = store.groupSampleIds[g] || {};
          Object.keys(ids).forEach((sid) => {
            if (/4$/.test(sid) || sid.indexOf(":4") !== -1) {
              delete ids[sid];
            }
          });
        });
      }
      store.t4PointRev = "voiced-1";
    }
    if (store && gender === "male" && store.male23Rev !== "voiced-skip-1") {
      if (store.groupSamples) {
        Object.keys(store.groupSamples).forEach((g) => {
          if (store.groupSamples[g]) {
            store.groupSamples[g][2] = [];
            store.groupSamples[g][3] = [];
          }
        });
      }
      if (store.groupSampleIds) {
        Object.keys(store.groupSampleIds).forEach((g) => {
          const ids = store.groupSampleIds[g] || {};
          Object.keys(ids).forEach((sid) => {
            if (/[23]$/.test(sid) || sid.indexOf(":2") !== -1 || sid.indexOf(":3") !== -1) {
              delete ids[sid];
            }
          });
        });
      }
      store.male23Rev = "voiced-skip-1";
    }
    if (store && gender === "male" && store.male1Rev !== "voiced-1") {
      if (store.groupSamples) {
        Object.keys(store.groupSamples).forEach((g) => {
          if (store.groupSamples[g]) {
            store.groupSamples[g][1] = [];
          }
        });
      }
      if (store.groupSampleIds) {
        Object.keys(store.groupSampleIds).forEach((g) => {
          const ids = store.groupSampleIds[g] || {};
          Object.keys(ids).forEach((sid) => {
            if (/1$/.test(sid) || sid.indexOf(":1") !== -1) {
              delete ids[sid];
            }
          });
        });
      }
      store.male1Rev = "voiced-1";
    }
    const words = currentLanguage === "mandarin"
      ? (typeof MA_TONE_WORDS !== "undefined" ? MA_TONE_WORDS : [])
      : (typeof SI_TONE_WORDS !== "undefined" ? SI_TONE_WORDS : []);
    let refreshedBand = false;
    for (const word of words) {
      if (recording || practiceGender !== gender) {
        break;
      }
      if (currentLanguage !== "mandarin") {
        const key = wordToneKey(word);
        if (key && toneContourByGender[gender] && toneContourByGender[gender][key]) {
          continue;
        }
      }
      try {
        await getOrFetchPracticeAudio(practiceSpeakText(word), gender, word.pinyinPh);
        if (currentLanguage === "mandarin"
          ? isMandarinToneSample(word)
          : isBandToneKey(wordToneKey(word))) {
          await analyzeWordContourSilent(word, gender);
          refreshedBand = true;
        }
      } catch (error) {
        log(`音声取得失敗: ${word.chinese}`);
      }
      await new Promise((resolve) => setTimeout(resolve, 15));
    }
    if (currentLanguage === "mandarin") {
      await new Promise((resolve) => setTimeout(resolve, 600));
      rebuildMandarinToneBands(gender, currentGroupIndex);
    }
    if (practiceGender === gender) {
      if (!silent && !userRecordingReady && !currentPracticeWord) {
        el.status.textContent = "性別の音声を保存しました。漢字を選んでください";
      }
      if (refreshedBand && !recording && !currentPracticeWord) {
        dographs();
      }
    }
  })();
  return tonePrefetchPromise;
}

const el = {
  w: document.getElementById("wcanvas"),
  p: document.getElementById("pcanvas"),
  rec: document.getElementById("btnRecord"),
  reset: document.getElementById("btnReset"),
  zi: document.getElementById("btnZoomIn"),
  zo: document.getElementById("btnZoomOut"),
  sl: document.getElementById("btnScrollLeft"),
  sr: document.getElementById("btnScrollRight"),
  status: document.getElementById("status"),
  icon: document.getElementById("recIcon"),
  play: document.getElementById("btnPlay"),
  chkRed: document.getElementById("chkRedDots"),
  chkWhite: document.getElementById("chkWhiteDots"),
  fxMin: document.getElementById("fxMin"),
  fxMax: document.getElementById("fxMax"),
  fxLock: document.getElementById("fxLock"),
  voiceThresh: document.getElementById("voiceThresh"),
  energyThresh: document.getElementById("energyThresh"),
  segAuto: document.getElementById("segAuto"),
  segManual: document.getElementById("segManual"),
  segClear: document.getElementById("segClear"),
  practiceMode: document.getElementById("btnPracticeMode"),
  practicePanel: document.getElementById("practicePanel"),
  practiceWords: document.getElementById("practiceWords"),
  groupTabs: document.getElementById("groupTabs"),
  groupTabsRow2: document.getElementById("groupTabsRow2"),
  btnCantonese: document.getElementById("btnCantonese"),
  btnMandarin: document.getElementById("btnMandarin"),
  btnVoiceMale: document.getElementById("btnVoiceMale"),
  btnVoiceFemale: document.getElementById("btnVoiceFemale")
};

let lockedFx = { enabled: true, min: 0, max: 500 };

// -------------------- Language Selection --------------------
let currentLanguage = 'cantonese'; // 'cantonese' or 'mandarin'

if (el.fxMin) {
  el.fxMin.value = "0";
  el.fxMin.addEventListener("input", () => {
    const value = parseFloat(el.fxMin.value);
    if (Number.isFinite(value)) {
      lockedFx.min = Math.max(0, value);
      if (el.fxLock && el.fxLock.checked) {
        lockedFx.enabled = true;
      }
      dographs();
    }
  });
}

if (el.fxMax) {
  el.fxMax.value = "500";
  el.fxMax.addEventListener("input", () => {
    const value = parseFloat(el.fxMax.value);
    if (Number.isFinite(value)) {
      lockedFx.max = Math.max(lockedFx.min + 10, value);
      if (el.fxLock && el.fxLock.checked) {
        lockedFx.enabled = true;
      }
      dographs();
    }
  });
}

if (el.fxLock) {
  el.fxLock.checked = true;
  el.fxLock.addEventListener("change", () => {
    lockedFx.enabled = el.fxLock.checked;
    dographs();
  });
}

if (el.voiceThresh) {
  el.voiceThresh.addEventListener("input", () => {
    const value = parseFloat(el.voiceThresh.value);
    if (Number.isFinite(value)) {
      VST = Math.min(Math.max(value, 0), 1);
      dographs();
    }
  });
}

if (el.energyThresh) {
  el.energyThresh.addEventListener("input", () => {
    const value = parseFloat(el.energyThresh.value);
    if (Number.isFinite(value)) {
      ENT = Math.min(Math.max(value, -120), 0);
      dographs();
    }
  });
}

if (el.play) {
  el.play.disabled = true;
  el.play.onclick = () => togglePlay();
}

if (el.chkRed) {
  el.chkRed.checked = false;
  el.chkRed.addEventListener("change", () => dographs());
}

if (el.chkWhite) {
  el.chkWhite.checked = true;
  el.chkWhite.addEventListener("change", () => dographs());
}

function syncSegmentControls() {
  if (!el.segAuto || !el.segManual) {
    return;
  }

  if (manualMode) {
    el.segManual.checked = true;
    el.segAuto.checked = false;
  } else {
    el.segAuto.checked = true;
    el.segManual.checked = false;
  }

  if (el.segClear) {
    el.segClear.disabled = !manualMode || manualSegments.length === 0;
  }
}

if (el.segAuto && el.segManual) {
  el.segAuto.addEventListener("click", () => {
    manualMode = false;
    manualSegments = [];
    autoSegmentsDirty = true;
    syncSegmentControls();
    dographs();
  });

  el.segManual.addEventListener("click", () => {
    manualMode = true;
    syncSegmentControls();
    dographs();
  });
}

if (el.segClear) {
  el.segClear.addEventListener("click", () => {
    manualSegments = [];
    syncSegmentControls();
    dographs();
  });
}

const logPanel = document.getElementById("logPanel");
if (logPanel) {
  logPanel.textContent = "";
}

function log(message) {
  if (!logPanel) {
    console.log(`[LOG] ${message}`);
    return;
  }
  const time = new Date().toLocaleTimeString("ja-JP", { hour12: false });
  const line = document.createElement("div");
  line.textContent = `[${time}] ${message}`;
  logPanel.appendChild(line);
  logPanel.scrollTop = logPanel.scrollHeight;
  console.log(`[LOG] ${message}`);
}

function setPlayEnabled(enabled) {
  if (el.play) {
    el.play.disabled = !enabled;
  }
}

function stopPlayback() {
  if (playMarkerRAF) {
    cancelAnimationFrame(playMarkerRAF);
    playMarkerRAF = null;
  }
  if (playNode) {
    try {
      playNode.stop();
    } catch (err) {
      /* noop */
    }
    playNode.disconnect();
    playNode = null;
  }
  playing = false;
  playMarkerTime = null;
  if (el.play) {
    el.play.textContent = "RePlay";
  }
}

function ensureAudioBufferImmediate() {
  if (!fsignal || !fsignal.length) {
    return false;
  }

  createContext();
  try {
    const buffer = context.createBuffer(1, fsignal.length, SRATE);
    buffer.getChannelData(0).set(fsignal);
    audioBuf = buffer;
    setPlayEnabled(true);
    if (!playing && el.play) {
      el.play.textContent = "RePlay";
    }
    log(`AudioBuffer作成 len=${fsignal.length}`);
    return true;
  } catch (err) {
    log(`AudioBuffer作成失敗: ${err.message || err}`);
    audioBuf = null;
    setPlayEnabled(false);
    return false;
  }
}

function startPlayback(at = 0) {
  if (!ensureAudioBufferImmediate()) {
    return;
  }
  stopPlayback();
  const outCtx = preparePlaybackAudioFromGesture() || context;
  playActiveCtx = outCtx;
  playNode = outCtx.createBufferSource();
  playNode.buffer = audioBuf;
  playNode.connect(outCtx.destination);
  playAt = Math.max(0, Math.min(at, audioBuf.duration));
  playStart = outCtx.currentTime;
  playing = true;
  playNode.start(0, playAt);
  if (el.play) {
    el.play.textContent = "Pause";
  }
  playMarkerTime = playAt;
  updatePlaybackMarker();
  playNode.onended = () => {
    playing = false;
    playActiveCtx = null;
    playMarkerTime = null;
    if (playMarkerRAF) {
      cancelAnimationFrame(playMarkerRAF);
      playMarkerRAF = null;
    }
    if (el.play) {
      el.play.textContent = "RePlay";
    }
    log("再生終了");
  };
}

function togglePlay() {
  if (playing) {
    stopPlayback();
    log("再生停止");
  } else {
    startPlayback(fstack[0][0]);
  }
}

let cachedThemeVars = null;

function getThemeCssColors() {
  if (cachedThemeVars) {
    return cachedThemeVars;
  }
  const styles = typeof getComputedStyle === "function" ? getComputedStyle(document.documentElement) : null;
  cachedThemeVars = {
    plotGrid: (styles && styles.getPropertyValue("--plot-grid").trim()) || "#D7E2EA",
    wv: (styles && styles.getPropertyValue("--wv").trim()) || "#2aa198"
  };
  return cachedThemeVars;
}

function fitCanvas(canvas) {
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const targetW = Math.floor(rect.width * dpr);
  const targetH = Math.floor(rect.height * dpr);
  if (canvas.width !== targetW) {
    canvas.width = targetW;
  }
  if (canvas.height !== targetH) {
    canvas.height = targetH;
  }
}

function drawWave() {
  const canvas = el.w;
  const ctx = canvas.getContext("2d");
  fitCanvas(canvas);

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = getThemeCssColors().plotGrid;
  for (let x = 0; x < canvas.width; x += 80) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, canvas.height);
    ctx.stroke();
  }

  if (!fsignal.length) {
    return;
  }

  const span = getRecordedDisplaySpan() || {
    start: 0,
    end: fsignal.length / SRATE
  };
  const frame = getPitchFrame(canvas.width);
  const startSample = Math.max(0, Math.floor(span.start * SRATE));
  const endSample = Math.min(fsignal.length - 1, Math.ceil(span.end * SRATE));
  const sampleCount = Math.max(1, endSample - startSample + 1);
  const samplesPerPixel = Math.max(1, sampleCount / frame.width);

  ctx.strokeStyle = getThemeCssColors().wv;
  ctx.beginPath();

  for (let px = 0; px < frame.width; px += 1) {
    const x = Math.floor(frame.left + px);
    const sampleIndex = startSample + Math.floor(px * samplesPerPixel);
    const sampleEnd = Math.min(endSample, sampleIndex + Math.ceil(samplesPerPixel));
    let min = 1;
    let max = -1;
    for (let i = sampleIndex; i < sampleEnd; i += 1) {
      const value = fsignal[i] || 0;
      if (value < min) {
        min = value;
      }
      if (value > max) {
        max = value;
      }
    }
    const y1 = canvas.height * (0.5 - min * 0.45);
    const y2 = canvas.height * (0.5 - max * 0.45);
    ctx.moveTo(x + 0.5, y1);
    ctx.lineTo(x + 0.5, y2);
  }

  ctx.stroke();
}

function drawWaveMarker(ctx, canvas, startSample, endSample) {
  if (playMarkerTime === null) {
    return;
  }
  const sampleIndex = playMarkerTime * SRATE;
  const clampedIndex = Math.max(startSample, Math.min(endSample, Math.round(sampleIndex)));
  const totalSamples = endSample - startSample + 1;
  const x = canvas.width * (clampedIndex - startSample) / totalSamples;
  const amplitude = fsignal[clampedIndex] || 0;
  const y = canvas.height * (0.5 - amplitude * 0.45);

  ctx.save();
  ctx.fillStyle = "#ffcc66";
  ctx.beginPath();
  ctx.arc(x, y, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function collectMandarinReferencePitchPoints() {
  const collect = (useSegments) => {
    const points = [];
    const offsets = useSegments ? calculateSegmentOffsets() : [];
    const segments = useSegments && refAutoSegments && refAutoSegments.length
      ? refAutoSegments
      : [{ start: 0, end: Math.max(1, refFfx.length) * SRATE / FXRATE_CONST }];
    segments.forEach((refSeg) => {
      const segStart = refSeg.start / SRATE;
      const segEnd = refSeg.end / SRATE;
      const offsetInfo = offsets.find((item) => item.refSegment === refSeg);
      const appliedOffset = offsetInfo ? offsetInfo.offset : 0;
      for (let i = 0; i < refFfx.length; i += 1) {
        if (refFfx[i] <= 0) {
          continue;
        }
        const originalTime = i / FXRATE_CONST;
        if (originalTime < segStart || originalTime > segEnd) {
          continue;
        }
        points.push({
          time: originalTime + appliedOffset,
          freq: refFfx[i],
          originalTime
        });
      }
    });
    return points;
  };
  const segmented = collect(true);
  return segmented.length >= 2 ? segmented : collect(false);
}

function drawMandarinReferencePitch(ctx, canvas, mapY) {
  const activeWord = referenceDrawWord || currentPracticeWord;
  if (!activeWord && (!refFfx || !refFfx.length)) {
    return;
  }
  const tones = getWordTones(activeWord);
  if (tones.length >= 1) {
    const refSpan = yellowOverlayRedSpan() || { start: 0, end: tones.length >= 2 ? 0.56 : 0.44 };
    const scale = autoCalibrationScale();
    const width = toneBandStrokeWidth(canvas);
    const dpr = window.devicePixelRatio || 1;
    const sampleWindow = (tone, win, opt) => {
      const pts = [];
      for (let i = 0; i < 13; i += 1) {
        const u = i / 12;
        const t = win.start + u * (win.end - win.start);
        pts.push({
          x: timeToFrameX(t, refSpan, canvas.width),
          y: mapY(canonicalMandarinFreqAt(tone, u, opt) * scale)
        });
      }
      return pts;
    };
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (tones.length >= 2) {
      const wins = twoSyllableWindows(refSpan);
      const pts1 = sampleWindow(tones[0], wins.w1, tones[0] === 3 ? { halfThird: true } : undefined);
      const pts2 = sampleWindow(tones[1], wins.w2);
      const p1End = pts1[pts1.length - 1];
      const p2Start = pts2[0];
      ctx.save();
      ctx.setLineDash([5 * dpr, 5 * dpr]);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.55)";
      ctx.lineWidth = Math.max(2, width * 0.25);
      ctx.beginPath();
      ctx.moveTo(p1End.x, p1End.y);
      ctx.lineTo(p2Start.x, p2Start.y);
      ctx.stroke();
      ctx.restore();
      [
        { tone: tones[0], pts: pts1 },
        { tone: tones[1], pts: pts2 }
      ].forEach(({ tone, pts }) => {
        ctx.strokeStyle = mandarinToneColorTheme(tone).refLine;
        ctx.lineWidth = width;
        ctx.beginPath();
        addRoundedPolyline(ctx, pts);
        ctx.stroke();
      });
    } else {
      const pts = sampleWindow(tones[0], refSpan);
      ctx.strokeStyle = mandarinToneColorTheme(tones[0]).refLine;
      ctx.lineWidth = width;
      ctx.beginPath();
      addRoundedPolyline(ctx, pts);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }
}

function cantoneseRefActiveSpan() {
  if (typeof collectReferencePitchPoints === "function") {
    const red = collectReferencePitchPoints();
    if (red && red.length >= 2) {
      return spanOfTimes(red.map((point) => point.time));
    }
  }
  return findVoicedTimeRange(refFfx, refFvs, refFen)
    || (refFfx && refFfx.length >= 2 ? { start: 0, end: Math.max(0.45, refFfx.length / FXRATE_CONST) } : null);
}

function twoSyllableWindows(span) {
  if (!span) {
    return null;
  }
  const dur = Math.max(0.1, span.end - span.start);
  return {
    w1: { start: span.start, end: span.start + dur * 0.46 },
    w2: { start: span.start + dur * 0.54, end: span.end }
  };
}

function findSignalEnergyValleyTime(signal, tStart, tEnd) {
  if (!signal || !signal.length || !(tEnd > tStart + 0.08)) {
    return null;
  }
  const hop = Math.max(1, Math.floor(SRATE * 0.01));
  const loTime = tStart + (tEnd - tStart) * 0.33;
  const hiTime = tStart + (tEnd - tStart) * 0.67;
  const loBin = Math.max(0, Math.floor((loTime * SRATE) / hop));
  const hiBin = Math.min(Math.floor(signal.length / hop) - 1, Math.ceil((hiTime * SRATE) / hop));
  if (hiBin <= loBin + 1) {
    return null;
  }
  const rmsAt = (b) => {
    const s = Math.max(0, b * hop);
    const e = Math.min(signal.length, s + hop);
    if (e <= s) return 0;
    let sum = 0;
    for (let i = s; i < e; i += 1) sum += signal[i] * signal[i];
    return Math.sqrt(sum / (e - s));
  };
  let bestBin = -1;
  let bestRms = Infinity;
  for (let b = loBin; b <= hiBin; b += 1) {
    const r = rmsAt(b);
    if (r < bestRms) {
      bestRms = r;
      bestBin = b;
    }
  }
  const startBin = Math.max(0, Math.floor((tStart * SRATE) / hop));
  const endBin = Math.min(Math.floor(signal.length / hop) - 1, Math.floor((tEnd * SRATE) / hop));
  let peakLeft = 0;
  for (let b = startBin; b < bestBin; b += 1) peakLeft = Math.max(peakLeft, rmsAt(b));
  let peakRight = 0;
  for (let b = bestBin + 1; b <= endBin; b += 1) peakRight = Math.max(peakRight, rmsAt(b));
  const minPeak = Math.min(peakLeft, peakRight);
  if (bestBin >= 0 && minPeak > 0 && bestRms < minPeak * 0.75) {
    return ((bestBin + 0.5) * hop) / SRATE;
  }
  return null;
}

function splitTwoSyllablePoints(points, signal, tones) {
  if (!points || points.length < 4) {
    return null;
  }
  const timeOf = (p) => (p.originalTime != null ? p.originalTime : p.time);
  const sorted = points.slice().sort((a, b) => timeOf(a) - timeOf(b));
  const tStart = timeOf(sorted[0]);
  const tEnd = timeOf(sorted[sorted.length - 1]);
  const dur = tEnd - tStart;
  if (!(dur > 0.08)) {
    return null;
  }

  // 1) Clear inter-syllable gap (1+ unvoiced/zero frame >= 0.055s) in middle band
  const minEdge = sorted.length >= 6 ? 3 : 2;
  const loIdx = Math.max(minEdge, Math.floor(sorted.length * 0.28));
  const hiIdx = Math.min(sorted.length - minEdge, Math.ceil(sorted.length * 0.72));
  let bestGap = 0;
  let bestSplitIdx = -1;
  for (let i = loIdx; i <= hiIdx; i += 1) {
    const gap = timeOf(sorted[i]) - timeOf(sorted[i - 1]);
    if (gap > bestGap) {
      bestGap = gap;
      bestSplitIdx = i;
    }
  }
  if (bestGap >= 0.055 && bestSplitIdx >= minEdge && sorted.length - bestSplitIdx >= minEdge) {
    return { s1: sorted.slice(0, bestSplitIdx), s2: sorted.slice(bestSplitIdx) };
  }

  // 2) Energy valley split for continuous voiced transitions
  const valleyTime = findSignalEnergyValleyTime(signal, tStart, tEnd);
  if (valleyTime != null) {
    const v1 = sorted.filter((p) => timeOf(p) <= valleyTime);
    const v2 = sorted.filter((p) => timeOf(p) > valleyTime);
    const vRatio = v1.length / sorted.length;
    if (v1.length >= minEdge && v2.length >= minEdge && vRatio >= 0.33 && vRatio <= 0.67) {
      return { s1: v1, s2: v2 };
    }
  }

  // 3) Pitch inflection / contour-boundary search inside [32%..68%] for fully voiced glides
  const n = sorted.length;
  const activeTones = Array.isArray(tones) && tones.length >= 2
    ? tones
    : getWordTones(referenceDrawWord || currentPracticeWord);
  if (n >= 6) {
    const kMin = Math.max(3, Math.floor(n * 0.32));
    const kMax = Math.min(n - 3, Math.ceil(n * 0.68));
    let bestK = -1;
    let bestScore = -Infinity;
    for (let k = kMin; k <= kMax; k += 1) {
      const s1 = sorted.slice(0, k);
      const s2 = sorted.slice(k);
      const f1 = s1.map((p) => p.freq).filter((f) => f > 0);
      const f2 = s2.map((p) => p.freq).filter((f) => f > 0);
      if (f1.length < 2 || f2.length < 2) {
        continue;
      }
      const stepSt = Math.abs(freqSemitone(sorted[k].freq) - freqSemitone(sorted[k - 1].freq));
      let score = stepSt * 0.8 - Math.abs(k / n - 0.5) * 2.2;
      if (activeTones && activeTones.length >= 2) {
        const d1 = describeContour(f1);
        const d2 = describeContour(f2);
        const isMan = currentLanguage === "mandarin";
        const e1 = isMan ? expectedMandarinToneShape(activeTones[0], { halfThird: activeTones[0] === 3 }) : expectedToneShape(activeTones[0]);
        const e2 = isMan ? expectedMandarinToneShape(activeTones[1]) : expectedToneShape(activeTones[1]);
        if (d1 && shapeFit(e1, d1) === "match") {
          score += 2.2;
        }
        if (d2 && shapeFit(e2, d2) === "match") {
          score += 2.2;
        }
        if (e1 === "level" && f1.length >= 3) {
          const headCount = Math.max(2, Math.floor(f1.length * 0.65));
          const medHead1 = median(f1.slice(0, headCount));
          const endDropSt = Math.abs(freqSemitone(f1[f1.length - 1]) - freqSemitone(medHead1));
          if (endDropSt > 1.2) {
            score -= (endDropSt - 1.2) * 1.4;
          }
        }
        // Bonus when syllable 1 rising ends near local peak before syllable 2 dips
        if ((e1 === "rising" || e1 === "dip-rise") && sorted[k].freq < sorted[k - 1].freq) {
          score += 1.2;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestK = k;
      }
    }
    if (bestK >= 2 && n - bestK >= 2) {
      return { s1: sorted.slice(0, bestK), s2: sorted.slice(bestK) };
    }
  }

  // 4) Time midpoint fallback
  const midTime = (tStart + tEnd) / 2;
  let s1 = sorted.filter((p) => timeOf(p) <= midTime);
  let s2 = sorted.filter((p) => timeOf(p) > midTime);
  if (s1.length >= 2 && s2.length >= 2) {
    return { s1, s2 };
  }
  const midIdx = Math.floor(sorted.length / 2);
  s1 = sorted.slice(0, midIdx);
  s2 = sorted.slice(midIdx);
  return s1.length >= 2 && s2.length >= 2 ? { s1, s2 } : null;
}

function drawCantoneseReferencePitch(ctx, canvas, mapY) {
  const activeWord = referenceDrawWord || currentPracticeWord;
  const tones = getWordTones(activeWord);
  if (!voiceConfirmMode && currentLanguage !== "mandarin" && tones.length >= 2) {
    const refSpan = cantoneseRefActiveSpan();
    const wins = twoSyllableWindows(refSpan);
    if (!refSpan || !wins) {
      return;
    }
    const scale = autoCalibrationScale();
    const width = toneBandStrokeWidth(canvas);
    const sampleWindow = (tone, win) => {
      const pts = [];
      for (let i = 0; i < 13; i += 1) {
        const u = i / 12;
        const t = win.start + u * (win.end - win.start);
        pts.push({
          x: timeToFrameX(t, refSpan, canvas.width),
          y: mapY(canonicalCantoneseFreqAt(tone, u) * scale)
        });
      }
      return pts;
    };
    const segs = [
      { tone: tones[0], pts: sampleWindow(tones[0], wins.w1) },
      { tone: tones[1], pts: sampleWindow(tones[1], wins.w2) }
    ];
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const dpr = window.devicePixelRatio || 1;
    // Subtle transition bridge between syllable 1 end and syllable 2 start
    const p1End = segs[0].pts[segs[0].pts.length - 1];
    const p2Start = segs[1].pts[0];
    ctx.save();
    ctx.setLineDash([5 * dpr, 5 * dpr]);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.55)";
    ctx.lineWidth = Math.max(2, width * 0.25);
    ctx.beginPath();
    ctx.moveTo(p1End.x, p1End.y);
    ctx.lineTo(p2Start.x, p2Start.y);
    ctx.stroke();
    ctx.restore();

    segs.forEach(({ tone, pts }) => {
      ctx.strokeStyle = cantoneseToneColorTheme(tone).refLine;
      ctx.lineWidth = width;
      ctx.beginPath();
      addRoundedPolyline(ctx, pts);
      ctx.stroke();
    });
    ctx.restore();
    return;
  }

  if (typeof drawReferencePitch !== "function") {
    return;
  }
  const width = toneBandStrokeWidth(canvas);
  const natives = {
    stroke: ctx.stroke,
    beginPath: ctx.beginPath,
    moveTo: ctx.moveTo,
    lineTo: ctx.lineTo,
    quadraticCurveTo: ctx.quadraticCurveTo,
    arc: ctx.arc
  };
  let pathPts = [];
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath = function () {
    pathPts = [];
    return natives.beginPath.apply(this, arguments);
  };
  ctx.moveTo = function (x, y) {
    pathPts = [{ x, y }];
    return natives.moveTo.apply(this, arguments);
  };
  ctx.lineTo = function (x, y) {
    pathPts.push({ x, y });
    return natives.lineTo.apply(this, arguments);
  };
  ctx.quadraticCurveTo = function (cpx, cpy, x, y) {
    pathPts.push({ x, y });
    return natives.quadraticCurveTo.apply(this, arguments);
  };
  ctx.stroke = function () {
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (!voiceConfirmMode && currentLanguage !== "mandarin") {
      const tone = getWordTone(referenceDrawWord || currentPracticeWord);
      if (tone >= 1 && tone <= 6) {
        ctx.strokeStyle = cantoneseToneColorTheme(tone).refLine;
      }
    }
    if (pathPts.length >= 2) {
      natives.beginPath.call(ctx);
      addRoundedPolyline(ctx, pathPts);
      pathPts = [];
      return natives.stroke.call(ctx);
    }
    return natives.stroke.apply(this, arguments);
  };
  if (!pitchDotsVisible) {
    ctx.arc = function () {};
  }
  try {
    drawReferencePitch(ctx, canvas, mapY);
  } finally {
    ctx.stroke = natives.stroke;
    ctx.beginPath = natives.beginPath;
    ctx.moveTo = natives.moveTo;
    ctx.lineTo = natives.lineTo;
    ctx.quadraticCurveTo = natives.quadraticCurveTo;
    ctx.arc = natives.arc;
  }
}

function contourLineStartY(points, jyutping, mapY, alignFreq) {
  const mapFreq = alignFreq || ((freq) => freq);
  const style = classifyToneLine(points, jyutping);
  if (style === "rising") {
    return mapY(mapFreq(risingFreqAt(points, points[0])));
  }
  if (style === "falling") {
    return mapY(mapFreq(fallingFreqAt(points, pointAxis(points[0]))));
  }
  const avg = coreAverageFreq(points);
  return avg != null ? mapY(mapFreq(avg)) : (points[0].y || mapY(points[0].freq));
}

function yellowCurveStart(canvas, mapY) {
  const yellow = collectRecordedPitchPoints();
  if (!yellow || yellow.length < 2) {
    return null;
  }
  const activeWord = referenceDrawWord || currentPracticeWord;
  const tones = getWordTones(activeWord);
  const span = yellowOverlayRedSpan() || spanOfTimes(yellow.map((point) => point.time));
  if (!voiceConfirmMode && tones.length >= 2) {
    const wins = twoSyllableWindows(span);
    const split = splitTwoSyllablePoints(yellow, fsignal, tones);
    if (wins && split && split.s1.length >= 2) {
      const c1 = cleanSyllableSegmentPoints(split.s1, tones[0], "first", tones[1]);
      const mapped = mapYellowVoicedOntoRed(c1, wins.w1);
      const pts = mapped.map((p) => ({
        x: timeToFrameX(p.time, span, canvas.width),
        freq: p.freq
      }));
      const obs = syllableObservedFreqs(pts, { tone: tones[0] });
      return obs.length ? { x: pts[0].x, y: mapY(obs[0]) } : null;
    }
  }
  if (currentLanguage === "mandarin") {
    const drawPts = yellow.filter((p) => p.freq > 0).map((p) => ({
      x: timeToFrameX(p.time, span, canvas.width),
      freq: p.freq
    }));
    const obs = syllableObservedFreqs(drawPts);
    return obs.length && drawPts.length ? { x: drawPts[0].x, y: mapY(obs[0]) } : null;
  }
  const jyutping = activeWord && activeWord.jyutping;
  const drawPoints = yellow.filter((point) => point.freq > 0).map((point) => ({
    x: timeToFrameX(point.time, span, canvas.width),
    freq: point.freq
  }));
  if (drawPoints.length < 2) {
    return null;
  }
  return { x: drawPoints[0].x, y: contourLineStartY(drawPoints, jyutping, mapY) };
}

function redCurveStart(canvas, mapY) {
  const activeWord = referenceDrawWord || currentPracticeWord;
  const tones = getWordTones(activeWord);
  if (currentLanguage === "mandarin") {
    if (!activeWord || !tones.length || (!refFfx || !refFfx.length)) {
      return null;
    }
    const refSpan = yellowOverlayRedSpan() || { start: 0, end: tones.length >= 2 ? 0.56 : 0.44 };
    const opt = tones.length >= 2 && tones[0] === 3 ? { halfThird: true } : undefined;
    return {
      x: timeToFrameX(refSpan.start, refSpan, canvas.width),
      y: mapY(canonicalMandarinFreqAt(tones[0], 0, opt) * autoCalibrationScale())
    };
  }
  if (typeof collectReferencePitchPoints !== "function") {
    return null;
  }
  if (!voiceConfirmMode && tones.length >= 2) {
    const refSpan = cantoneseRefActiveSpan();
    if (!refSpan) {
      return null;
    }
    const scale = autoCalibrationScale();
    return {
      x: timeToFrameX(refSpan.start, refSpan, canvas.width),
      y: mapY(canonicalCantoneseFreqAt(tones[0], 0) * scale)
    };
  }
  const filtered = collectReferencePitchPoints();
  if (!filtered || filtered.length < 2) {
    return null;
  }
  const jyutping = referenceDrawWord && referenceDrawWord.jyutping;
  const alignSource = filtered.map((point) => ({
    freq: point.freq,
    relTime: point.originalTime
  }));
  const alignFreq = toneAlignMap(alignSource, jyutping);
  const refSpan = spanOfTimes(filtered.map((point) => point.time));
  const points = filtered.map((point) => ({
    x: timeToFrameX(point.time, refSpan, canvas.width),
    freq: point.freq
  }));
  return { x: points[0].x, y: contourLineStartY(points, jyutping, mapY, alignFreq) };
}

function drawCurveStartCaptions(ctx, canvas, mapY) {
  const dpr = window.devicePixelRatio || 1;
  const mobileCanvas = isMobilePitchCanvas(canvas.width, dpr);
  const fontPx = Math.round((mobileCanvas ? 11 : 38) * dpr);
  const captions = [];
  const redStart = (practiceMode && !(testMode.active && !ffx.length)) ? redCurveStart(canvas, mapY) : null;
  const yellowStart = yellowCurveStart(canvas, mapY);
  if (redStart) {
    captions.push({ text: "基準の発音", x: redStart.x, y: redStart.y });
  }
  if (yellowStart) {
    captions.push({ text: "あなたの発音", x: yellowStart.x, y: yellowStart.y });
  }
  if (!captions.length) {
    hideCaptionPlayButtons();
    return;
  }
  if (mobileCanvas) {
    const frame = getPitchFrame(canvas.width);
    const anchorX = frame.left + Math.round(4 * dpr);
    const offset = Math.round(18 * dpr);
    captions.forEach((item) => {
      item.x = anchorX;
      item.y = item.y < canvas.height * 0.55 ? item.y + offset : item.y - offset;
    });
  }
  captions.sort((a, b) => a.y - b.y);
  const gap = fontPx * (mobileCanvas ? 1.45 : 1.15);
  const minY = fontPx * (mobileCanvas ? 1.1 : 0.55);
  const maxY = canvas.height - fontPx * (mobileCanvas ? 1.1 : 0.55);
  captions.forEach((item) => {
    item.y = Math.min(maxY, Math.max(minY, item.y));
  });
  for (let i = 1; i < captions.length; i += 1) {
    if (captions[i].y - captions[i - 1].y < gap) {
      captions[i].y = Math.min(maxY, captions[i - 1].y + gap);
    }
  }
  const pad = Math.round((mobileCanvas ? 0 : 14) * dpr);
  const asButtons = userRecordingReady && practiceMode && !testMode.active;
  if (asButtons) {
    const mine = captions.find((item) => item.text === "あなたの発音");
    const ref = captions.find((item) => item.text === "基準の発音");
    placeCaptionPlayButton("btnPlayMine", mine, pad, dpr, mobileCanvas);
    placeCaptionPlayButton("btnPlayRef", ref, pad, dpr, mobileCanvas);
    return;
  }
  hideCaptionPlayButtons();
  ctx.save();
  ctx.font = `700 ${fontPx}px "M PLUS Rounded 1c", "Chiron GoRound TC", "Hiragino Maru Gothic ProN", "Hiragino Sans", sans-serif`;
  ctx.textBaseline = "middle";
  if (mobileCanvas) {
    ctx.textAlign = "left";
    captions.forEach((item) => {
      const w = ctx.measureText(item.text).width;
      const pillPadX = Math.round(5 * dpr);
      const pillH = Math.round(fontPx * 1.45);
      ctx.fillStyle = "rgba(255, 255, 255, 0.86)";
      if (typeof ctx.roundRect === "function") {
        ctx.beginPath();
        ctx.roundRect(item.x - Math.round(2 * dpr), item.y - pillH * 0.5, w + pillPadX * 2, pillH, Math.round(5 * dpr));
        ctx.fill();
      } else {
        ctx.fillRect(item.x - Math.round(2 * dpr), item.y - pillH * 0.5, w + pillPadX * 2, pillH);
      }
      ctx.fillStyle = "rgba(28, 36, 48, 0.62)";
      ctx.fillText(item.text, item.x + pillPadX - Math.round(2 * dpr), item.y);
    });
  } else {
    ctx.fillStyle = "rgba(28, 36, 48, 0.45)";
    ctx.textAlign = "right";
    captions.forEach((item) => {
      ctx.fillText(item.text, item.x - pad, item.y);
    });
  }
  ctx.restore();
}

function hideCaptionPlayButtons() {
  ["btnPlayMine", "btnPlayRef"].forEach((id) => {
    const btn = document.getElementById(id);
    if (btn) {
      btn.hidden = true;
    }
  });
}

function placeCaptionPlayButton(id, item, pad, dpr, mobileAlignLeft) {
  const btn = document.getElementById(id);
  if (!btn) {
    return;
  }
  if (!item) {
    btn.hidden = true;
    return;
  }
  btn.hidden = false;
  btn.style.left = `${(mobileAlignLeft ? item.x : (item.x - pad)) / dpr}px`;
  btn.style.top = `${item.y / dpr}px`;
}

function getPlaybackAudioContext(options) {
  const forceFresh = Boolean(options && options.forceFresh);
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) {
    return null;
  }
  if ((forceFresh || micUsedSincePlayback) && playbackCtx) {
    try {
      playbackCtx.close();
    } catch (err) {
      /* noop */
    }
    playbackCtx = null;
    micUsedSincePlayback = false;
  }
  if (!playbackCtx || playbackCtx.state === "closed") {
    playbackCtx = new Ctx();
    micUsedSincePlayback = false;
  }
  return playbackCtx;
}

function preparePlaybackAudioFromGesture() {
  forcePlaybackAudioSession();
  const pCtx = getPlaybackAudioContext();
  if (pCtx && pCtx.state !== "running" && typeof pCtx.resume === "function") {
    try {
      const res = pCtx.resume();
      if (res && typeof res.catch === "function") {
        res.catch(() => {});
      }
    } catch (err) {
      /* noop */
    }
  }
  return pCtx;
}

function playMyPronunciation() {
  stopPracticeAudio();
  preparePlaybackAudioFromGesture();
  startPlayback(0);
}

function decodeWithAudioContext(audioCtx, bytes) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const ok = (buf) => {
      if (!settled) {
        settled = true;
        resolve(buf);
      }
    };
    const bad = (err) => {
      if (!settled) {
        settled = true;
        reject(err || new Error("decodeAudioData failed"));
      }
    };
    try {
      const ret = audioCtx.decodeAudioData(bytes, ok, bad);
      if (ret && typeof ret.then === "function") {
        ret.then(ok, bad);
      }
    } catch (err) {
      bad(err);
    }
  });
}

// 単語カード再生用（判定音とは無関係）
function decodeAudioBufferData(bytes) {
  const pCtx = getPlaybackAudioContext();
  if (pCtx) {
    return decodeWithAudioContext(pCtx, bytes);
  }
  createContext();
  return decodeWithAudioContext(context, bytes);
}

function logQuizSfx(message, data) {
  log(`判定音: ${message} ${data ? JSON.stringify(data) : ""}`);
}

function stopQuizVerdictSfx() {
  if (quizSfxTimer != null) {
    clearTimeout(quizSfxTimer);
    quizSfxTimer = null;
  }
  ["match", "miss"].forEach((key) => {
    const audio = quizSfxEls[key];
    if (!audio) {
      return;
    }
    try {
      audio.onended = null;
      audio.pause();
      audio.currentTime = 0;
    } catch (err) {
      /* noop */
    }
  });
  if (quizSfxOutCtx) {
    try {
      quizSfxOutCtx.close();
    } catch (err) {
      /* noop */
    }
    quizSfxOutCtx = null;
  }
}

function clearMicError() {
  micErrorTitle = "";
  micErrorMessage = "";
}

function forceRecordAudioSession() {
  let type = null;
  try {
    if (typeof navigator !== "undefined" && navigator.audioSession) {
      try {
        navigator.audioSession.type = "play-and-record";
      } catch (err) {
        navigator.audioSession.type = "auto";
      }
      type = navigator.audioSession.type;
    }
  } catch (err) {
    type = "err:" + String((err && err.message) || err);
  }
  return type;
}

function forcePlaybackAudioSession() {
  let type = null;
  try {
    if (typeof navigator !== "undefined" && navigator.audioSession) {
      navigator.audioSession.type = "playback";
      type = navigator.audioSession.type;
    }
  } catch (err) {
    type = "err:" + String(err && err.message || err);
  }
  return type;
}

async function preloadQuizSfxBytes() {
  const keys = ["match", "miss"];
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];
    if (!quizSfxBytes[key]) {
      try {
        const res = await fetch(QUIZ_SFX_URL[key], { cache: "force-cache" });
        if (res.ok) {
          quizSfxBytes[key] = await res.arrayBuffer();
        }
      } catch (err) {
        /* noop */
      }
    }
  }
}

function armQuizSfxFromGesture() {
  void preloadQuizSfxBytes();
  ["match", "miss"].forEach((key) => {
    if (!quizSfxEls[key]) {
      const audio = new Audio(QUIZ_SFX_URL[key]);
      audio.preload = "auto";
      audio.playsInline = true;
      audio.volume = 1;
      quizSfxEls[key] = audio;
    }
    if (quizSfxUnlocked[key] || quizSfxArming[key]) {
      return;
    }
    const audio = quizSfxEls[key];
    quizSfxArming[key] = true;
    try {
      audio.muted = true;
      const p = audio.play();
      if (p && typeof p.then === "function") {
        p.then(() => {
          quizSfxUnlocked[key] = true;
          try {
            audio.pause();
            audio.currentTime = 0;
          } catch (_) {}
          audio.muted = false;
          audio.volume = 1;
          quizSfxArming[key] = false;
        }).catch(() => {
          audio.muted = false;
          audio.volume = 1;
          quizSfxArming[key] = false;
        });
      } else {
        quizSfxUnlocked[key] = true;
        try {
          audio.pause();
          audio.currentTime = 0;
        } catch (_) {}
        audio.muted = false;
        audio.volume = 1;
        quizSfxArming[key] = false;
      }
    } catch (_) {
      audio.muted = false;
      audio.volume = 1;
      quizSfxArming[key] = false;
    }
  });
}

async function armQuizVerdictSfx() {
  createContext();
  if (context && context.state === "suspended" && context.resume) {
    try {
      await Promise.race([context.resume(), new Promise((r) => setTimeout(r, 250))]);
    } catch (err) {
      /* noop */
    }
  }
  forcePlaybackAudioSession();
  armQuizSfxFromGesture();
  await preloadQuizSfxBytes();
  logQuizSfx("armed", {
    mainCtx: context && context.state,
    unlocked: quizSfxUnlocked,
    hasMatchBytes: !!(quizSfxBytes && quizSfxBytes.match),
    hasMissBytes: !!(quizSfxBytes && quizSfxBytes.miss),
    audioSession: forcePlaybackAudioSession()
  });
}

async function playQuizSfxViaAudioEl(url, key) {
  let audio = quizSfxEls[key];
  if (!audio) {
    audio = new Audio(url);
    audio.preload = "auto";
    audio.playsInline = true;
    quizSfxEls[key] = audio;
  }
  try {
    audio.onended = null;
    audio.pause();
    audio.currentTime = 0;
  } catch (err) {
    /* noop */
  }
  audio.muted = false;
  audio.volume = 1;
  try {
    await audio.play();
  } catch (err) {
    logQuizSfx("el-play-fail", { key, err: String((err && err.message) || err) });
    return false;
  }
  await new Promise((resolve) => {
    let done = false;
    let tid = null;
    const finish = () => {
      if (done) return;
      done = true;
      if (tid != null) clearTimeout(tid);
      audio.onended = null;
      resolve();
    };
    audio.onended = finish;
    const waitMs = Number.isFinite(audio.duration) && audio.duration > 0
      ? Math.min(4000, Math.round(audio.duration * 1000) + 120)
      : 1800;
    tid = setTimeout(finish, waitMs);
  });
  return true;
}

async function playQuizSfxOnFreshOutput(url, key) {
  // マイク後は AudioSession="playback" に戻し、モバイルはロック解除済み HTMLAudio を優先する
  const sessionType = forcePlaybackAudioSession();
  releaseMic();

  if (isMobileAudioDevice()) {
    const elOk = await playQuizSfxViaAudioEl(url, key);
    if (elOk) {
      logQuizSfx("el-played", { key, sessionType, unlocked: !!quizSfxUnlocked[key] });
      return true;
    }
  }

  if (quizSfxOutCtx) {
    try {
      await quizSfxOutCtx.close();
    } catch (err) {
      /* noop */
    }
    quizSfxOutCtx = null;
  }

  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) {
    return playQuizSfxViaAudioEl(url, key);
  }
  const actx = new Ctx();
  quizSfxOutCtx = actx;
  if (actx.state === "suspended" && actx.resume) {
    try {
      await Promise.race([actx.resume(), new Promise((r) => setTimeout(r, 250))]);
    } catch (err) {
      /* noop */
    }
  }
  if (actx.state !== "running") {
    try {
      await actx.close();
    } catch (err) {
      /* noop */
    }
    if (quizSfxOutCtx === actx) {
      quizSfxOutCtx = null;
    }
    return playQuizSfxViaAudioEl(url, key);
  }

  let bytes = quizSfxBytes[key];
  if (!bytes) {
    const res = await fetch(url, { cache: "force-cache" });
    if (!res.ok) {
      logQuizSfx("fetch-fail", { key, status: res.status });
      return playQuizSfxViaAudioEl(url, key);
    }
    bytes = await res.arrayBuffer();
    quizSfxBytes[key] = bytes;
  }
  const buffer = await new Promise((resolve, reject) => {
    const ret = actx.decodeAudioData(bytes.slice(0), resolve, reject);
    if (ret && typeof ret.then === "function") {
      ret.then(resolve, reject);
    }
  });

  let bufPeak = 0;
  const ch = buffer.getChannelData(0);
  for (let i = 0; i < ch.length; i += 1) {
    const a = Math.abs(ch[i]);
    if (a > bufPeak) bufPeak = a;
  }

  const gain = actx.createGain();
  gain.gain.value = 1;
  const analyser = actx.createAnalyser();
  analyser.fftSize = 2048;
  const src = actx.createBufferSource();
  src.buffer = buffer;
  src.connect(gain);
  gain.connect(analyser);
  gain.connect(actx.destination);
  src.start(0);

  logQuizSfx("fresh-wa-started", {
    key,
    sessionType,
    outCtx: actx.state,
    sampleRate: actx.sampleRate,
    bufPeak,
    dur: buffer.duration,
    mainCtx: context && context.state
  });

  const data = new Float32Array(analyser.fftSize);
  let measuredPeak = 0;
  const t0 = performance.now();
  await new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    const tick = () => {
      analyser.getFloatTimeDomainData(data);
      for (let i = 0; i < data.length; i += 1) {
        const a = Math.abs(data[i]);
        if (a > measuredPeak) measuredPeak = a;
      }
      if (performance.now() - t0 < buffer.duration * 1000 + 80) {
        requestAnimationFrame(tick);
      } else {
        finish();
      }
    };
    requestAnimationFrame(tick);
    src.onended = finish;
  });

  logQuizSfx("fresh-wa-measured", {
    key,
    sessionType,
    outCtx: actx.state,
    bufPeak,
    measuredPeak,
    vsFile: bufPeak > 1e-9 ? measuredPeak / bufPeak : 0
  });

  try {
    await actx.close();
  } catch (err) {
    /* noop */
  }
  if (quizSfxOutCtx === actx) {
    quizSfxOutCtx = null;
  }
  if (measuredPeak > 0.01) {
    return true;
  }
  return playQuizSfxViaAudioEl(url, key);
}

function playQuizVerdictSfx(verdict) {
  const key = verdict === "match" ? "match" : "miss";
  const url = QUIZ_SFX_URL[key];
  // 録音完了直後に素早くフィードバックするため待ち時間を最小化
  const delayMs = key === "match" ? 30 : 120;
  const entryAt = performance.now();
  // #region agent log
  logQuizSfx("play-entry", {
    key,
    url,
    delayMs,
    mainCtx: context && context.state,
    audioSession: forcePlaybackAudioSession()
  }, "DELAY");
  // #endregion

  stopQuizVerdictSfx();
  releaseMic();
  if (el && el.status) {
    el.status.textContent = "判定音...";
  }

  quizSfxTimer = setTimeout(() => {
    quizSfxTimer = null;
    // #region agent log
    logQuizSfx("delay-fired", {
      key,
      delayMs,
      actualWaitMs: Math.round(performance.now() - entryAt)
    }, "DELAY");
    // #endregion
    playQuizSfxOnFreshOutput(url, key).then((ok) => {
      // #region agent log
      logQuizSfx("play-result", { key, ok, delayMs }, "DELAY");
      // #endregion
      if (el && el.status && /判定音/.test(el.status.textContent || "")) {
        el.status.textContent = ok ? "完了" : "判定音失敗";
      }
    }).catch((err) => {
      // #region agent log
      logQuizSfx("play-throw", { key, err: String(err && err.message || err) }, "DELAY");
      // #endregion
    });
  }, delayMs);
}

function playReferencePronunciation() {
  stopPlayback();
  preparePlaybackAudioFromGesture();
  const word = currentPracticeWord;
  const playBlob = (blob) => {
    if (!blob) {
      return;
    }
    referenceAudioBlob = blob;
    playPracticeBlob(blob, "基準の発音");
  };
  if (referenceAudioBlob) {
    playBlob(referenceAudioBlob);
    return;
  }
  if (!word) {
    return;
  }
  getOrFetchPracticeAudio(practiceSpeakText(word), practiceGender, word.pinyinPh).then(playBlob);
}

function drawPitch() {
  syncPitchGraphHeight();
  const canvas = el.p;
  const ctx = canvas.getContext("2d");
  fitCanvas(canvas);

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const showWhite = !el.chkWhite || el.chkWhite.checked;
  const showRed = !el.chkRed || el.chkRed.checked;

  const rawPoints = [];
  let minFreq = Infinity;
  let maxFreq = -Infinity;
  const frameCount = Math.min(ffx.length, fvs.length, fen.length);

  for (let i = 0; i < frameCount; i += 1) {
    if (ffx[i] > 0) {
      const freq = ffx[i];
      rawPoints.push({ time: i / FXRATE_CONST, fx: freq });
      if (freq < minFreq) {
        minFreq = freq;
      }
      if (freq > maxFreq) {
        maxFreq = freq;
      }
    }
  }

  if (!Number.isFinite(minFreq) || !Number.isFinite(maxFreq)) {
    minFreq = lockedFx.enabled ? Math.max(0, lockedFx.min || 0) : 0;
    maxFreq = genderPackedCeiling(lockedFx.enabled ? (lockedFx.max || 500) : 500);
  }

  const toneRange = getToneDisplayFreqRange();
  if (toneRange) {
    minFreq = toneRange.min;
    maxFreq = toneRange.max;
  } else if (lockedFx.enabled) {
    minFreq = Math.max(0, lockedFx.min || 0);
    maxFreq = genderPackedCeiling(Math.max(minFreq + 10, lockedFx.max || 500));
  } else {
    const padding = Math.max(10, (maxFreq - minFreq) * 0.1);
    minFreq = Math.max(0, minFreq - padding);
    maxFreq = Math.max(minFreq + 20, maxFreq + padding);
  }

  minFreq = Math.max(60, minFreq);
  maxFreq = Math.max(minFreq + 20, maxFreq);
  const scaleMin = frequencyToScale(minFreq);
  const scaleMax = frequencyToScale(maxFreq);
  const denom = Math.max(1e-6, scaleMax - scaleMin);

  const defaultMapY = (freq) => {
    const unit = frequencyToScale(freq);
    const normalized = (unit - scaleMin) / denom;
    const clamped = Math.min(1, Math.max(0, normalized));
    return canvas.height * (1 - clamped);
  };
  const dpr = window.devicePixelRatio || 1;
  const mobileCanvas = isMobilePitchCanvas(canvas.width, dpr);
  const mobileRange = (mobileCanvas && !voiceConfirmMode) ? getMobilePackedToneRange() : null;
  const mapY = (voiceConfirmMode && currentLanguage !== "mandarin" && typeof frozenCantoneseConfirmMapY === "function")
    ? (frozenCantoneseConfirmMapY(canvas.height, practiceGender) || defaultMapY)
    : (mobileRange
      ? mobilePackedToneMapY(canvas.height, mobileRange, defaultMapY)
      : confirmPackedMapY(currentLanguage === "mandarin"
        ? mandarinPackedMapY(canvas.height, defaultMapY)
        : linkedMaleMapY(canvas.height, defaultMapY)));

  const tickLo = mobileRange ? mobileRange.min : minFreq;
  const tickHi = mobileRange ? mobileRange.max : maxFreq;
  const tickStep = tickHi - tickLo > 160 ? 20 : 10;
  const ticks = [];
  const tickStart = Math.max(60, Math.ceil(tickLo / tickStep) * tickStep);
  for (let tick = tickStart; tick <= tickHi; tick += tickStep) {
    if (tick >= 60) {
      if (mobileRange && (tick <= tickLo + 1.5 || tick >= tickHi - 1.5)) {
        continue;
      }
      ticks.push(tick);
    }
  }
  if (currentLanguage === "mandarin" && practiceGender !== "male" && tickHi >= 290 && tickLo <= 290 && ticks.indexOf(290) < 0) {
    ticks.push(290);
    ticks.sort((a, b) => a - b);
  }

  ctx.strokeStyle = getThemeCssColors().plotGrid;
  ctx.fillStyle = "#8A96A3";
  ctx.font = mobileCanvas ? `${Math.round(9 * dpr)}px Georgia` : "12px Georgia";
  ctx.textAlign = "end";
  ctx.textBaseline = "bottom";

  ticks.forEach((tick) => {
    const y = mapY(tick);
    if (mobileCanvas && (y < Math.round(14 * dpr) || y > canvas.height - Math.round(8 * dpr))) {
      return;
    }
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width - 1, y);
    ctx.stroke();
    ctx.fillText(String(tick), canvas.width - Math.round(3 * (mobileCanvas ? dpr : 1)), Math.max(12, y - 2));
  });

  drawToneTargetBands(ctx, canvas, mapY);

  const userSpan = getRecordedDisplaySpan()
    || getPitchDisplaySpan()
    || spanOfTimes(rawPoints.map((point) => point.time))
    || getPitchTimeSpan();
  if (fxstyle.length) {
    fxstyle.forEach((node, index) => {
      const time = node.idx / FXRATE_CONST;
      fxstyle[index].x = timeToFrameX(time, userSpan, canvas.width);
      fxstyle[index].y = mapY(node.fx);
    });
  }

  pitchPoints = rawPoints;

  if (practiceMode && refFfx.length > 0 && !(testMode.active && !ffx.length)) {
    if (currentLanguage === "mandarin") {
      drawMandarinReferencePitch(ctx, canvas, mapY);
    } else {
      drawCantoneseReferencePitch(ctx, canvas, mapY);
    }
  }

  if (ffx.length > 0) {
    drawRecordingPitch(ctx, canvas, mapY);
  }

  if (playMarkerTime !== null) {
    drawPlaybackMarker(ctx, canvas, showWhite, showRed);
  }

  drawPitchAdvice(ctx, canvas, mapY);
  drawCurveStartCaptions(ctx, canvas, mapY);
}

function drawPlaybackMarker(ctx, canvas, showWhite, showRed) {
  if (playMarkerTime === null) {
    return;
  }

  const index = Math.max(0, Math.min(fxstyle.length - 1, Math.round(playMarkerTime * FXRATE_CONST)));
  const stylizedPoint = fxstyle[index];
  if (stylizedPoint && showRed) {
    const { x, y } = stylizedPoint;
    if (x >= 0 && x <= canvas.width) {
      ctx.save();
      ctx.fillStyle = "#ffcc66";
      ctx.strokeStyle = "#1f2933";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  if (showWhite && pitchPoints.length) {
    let closest = pitchPoints[0];
    let bestDiff = Math.abs(closest.time - playMarkerTime);
    for (let i = 1; i < pitchPoints.length; i += 1) {
      const candidate = pitchPoints[i];
      const diff = Math.abs(candidate.time - playMarkerTime);
      if (diff < bestDiff) {
        bestDiff = diff;
        closest = candidate;
      }
    }

    ctx.save();
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#ffcc66";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(closest.x, closest.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function unstackToneLabels(labels, fontPx, canvasHeight, dpr) {
  if (!labels || labels.length < 2) {
    return;
  }
  const stack = { 1: 0, 2: 1, 3: 2, 5: 3, 6: 4, 4: 5, 0: 6 };
  const minGap = fontPx + Math.round((canvasHeight < Math.round(320 * dpr) ? 4 : 8) * dpr);
  const minY = fontPx * 0.55;
  const maxY = canvasHeight - fontPx * 0.55;
  labels.sort((a, b) => a.y - b.y || (stack[a.tone] ?? a.tone) - (stack[b.tone] ?? b.tone));
  labels.forEach((item) => {
    item.y = Math.min(maxY, Math.max(minY, item.y));
  });
  for (let i = 1; i < labels.length; i += 1) {
    if (labels[i].y - labels[i - 1].y < minGap) {
      labels[i].y = labels[i - 1].y + minGap;
    }
  }
  if (labels[labels.length - 1].y > maxY) {
    labels[labels.length - 1].y = maxY;
    for (let i = labels.length - 2; i >= 0; i -= 1) {
      if (labels[i + 1].y - labels[i].y < minGap) {
        labels[i].y = labels[i + 1].y - minGap;
      }
    }
    labels[0].y = Math.max(minY, labels[0].y);
    for (let i = 1; i < labels.length; i += 1) {
      if (labels[i].y - labels[i - 1].y < minGap) {
        labels[i].y = labels[i - 1].y + minGap;
      }
    }
  }
}

function drawRoundedToneBand(ctx, midPts, bandHalf, theme) {
  if (!midPts || midPts.length < 2) {
    return;
  }
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = theme ? theme.bandFill : "rgba(148, 163, 184, 0.16)";
  ctx.lineWidth = Math.max(4, bandHalf * 2);
  strokeRoundedPolyline(ctx, midPts);

  ctx.strokeStyle = theme ? theme.bandLine : "rgba(138, 150, 163, 0.55)";
  ctx.lineWidth = 2;
  strokeRoundedPolyline(ctx, midPts);
  ctx.restore();
}

function toneDegreeLabelText(tone, isMandarin) {
  if (isMandarin) {
    return { 1: "55", 2: "35", 3: "214", 4: "51", 0: "" }[tone] || "";
  }
  return { 1: "55", 2: "35", 3: "33", 4: "21", 5: "23", 6: "22" }[tone] || "";
}

function drawToneLabelsWithDegree(ctx, labels, fontPx, canvas, dpr, isMandarin) {
  const family = '"M PLUS Rounded 1c", "Chiron GoRound TC", "Hiragino Maru Gothic ProN", "Hiragino Sans", sans-serif';
  const mobileCanvas = isMobilePitchCanvas(canvas.width, dpr);
  const degPx = Math.round((mobileCanvas ? 11 : 22) * dpr);
  const degX = canvas.width - Math.round((mobileCanvas ? 28 : 34) * dpr);
  ctx.font = `700 ${fontPx}px ${family}`;
  ctx.textBaseline = "middle";
  unstackToneLabels(labels, fontPx, canvas.height, dpr);
  labels.forEach((item) => {
    ctx.fillStyle = item.color || "rgba(28, 36, 48, 0.45)";
    ctx.font = `700 ${fontPx}px ${family}`;
    ctx.textAlign = "left";
    ctx.fillText(item.label, item.x, item.y);
    const deg = toneDegreeLabelText(item.tone, isMandarin);
    if (deg) {
      ctx.font = `700 ${degPx}px ${family}`;
      ctx.textAlign = "right";
      ctx.fillText(deg, degX, item.y);
    }
  });
}

function drawCanonicalTargetBandSegment(ctx, mapY, bandHalf, tone, theme, xFrom, xTo, bandScale, alphaScale, opt) {
  const midPts = [];
  const sampleCount = 13;
  for (let idx = 0; idx < sampleCount; idx += 1) {
    const u = idx / (sampleCount - 1);
    const x = Math.floor(xFrom + u * (xTo - xFrom));
    const y = mapY(canonicalFreqAtForLang(tone, u, opt) * bandScale);
    midPts.push({ x, y });
  }
  ctx.save();
  if (alphaScale != null && alphaScale !== 1) {
    ctx.globalAlpha = alphaScale;
  }
  drawRoundedToneBand(ctx, midPts, bandHalf, theme);
  ctx.restore();
  return midPts;
}

function drawToneTargetBands(ctx, canvas, mapY) {
  const toneWords = currentLanguage === "mandarin" && typeof MA_TONE_WORDS !== "undefined"
    ? MA_TONE_WORDS
    : (typeof SI_TONE_WORDS !== "undefined" ? SI_TONE_WORDS : null);
  const order = toneWords
    ? toneWords.map((w) => wordToneKey(w))
    : ["si1", "si2", "si3", "si4", "si5", "si6"];
  const dpr = window.devicePixelRatio || 1;
  const mobileCanvas = isMobilePitchCanvas(canvas.width, dpr);
  const fontPx = Math.round((mobileCanvas ? 15 : 38) * dpr);
  const bandHalf = Math.max(8, Math.round(canvas.height * TONE_BAND_HALF_RATIO));
  const labels = [];

  const activeGroups = getActivePracticeGroups();
  const curGroup = activeGroups[currentGroupIndex];
  const activeWord = referenceDrawWord || currentPracticeWord;
  const isMandarin = currentLanguage === "mandarin";
  const useTwoWordBands = (isMandarin || !voiceConfirmMode)
    && ((curGroup && curGroup.row === 2) || isMultiSyllableWord(activeWord));

  ctx.save();
  if (useTwoWordBands) {
    const frame = getPitchFrame(canvas.width);
    const bandScale = autoCalibrationScale();
    const w1From = frame.left;
    const w1To = frame.left + frame.width * 0.46;
    const w2From = frame.left + frame.width * 0.54;
    const w2To = frame.right;
    const divX = Math.round(frame.left + frame.width * 0.5);

    ctx.save();
    ctx.setLineDash([6 * dpr, 6 * dpr]);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.45)";
    ctx.lineWidth = Math.max(1.5, 1.5 * dpr);
    ctx.beginPath();
    ctx.moveTo(divX, Math.round(18 * dpr));
    ctx.lineTo(divX, canvas.height - Math.round(18 * dpr));
    ctx.stroke();
    ctx.restore();

    const subPx = Math.round((mobileCanvas ? 11 : 15) * dpr);
    ctx.save();
    ctx.font = `700 ${subPx}px "M PLUS Rounded 1c", "Chiron GoRound TC", "Hiragino Maru Gothic ProN", sans-serif`;
    ctx.fillStyle = "rgba(100, 116, 139, 0.85)";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText("1語目", (w1From + w1To) / 2, Math.round(8 * dpr));
    ctx.fillText("2語目", (w2From + w2To) / 2, Math.round(8 * dpr));
    ctx.restore();

    const tones = getWordTones(activeWord);
    order.forEach((id) => {
      const tone = id === "ma0" ? 0 : getJyutpingTone(id);
      if (tone == null || (!isMandarin && !(tone >= 1 && tone <= 6)) || (isMandarin && !(tone >= 0 && tone <= 4))) {
        return;
      }
      const theme = toneColorThemeForLang(tone);
      const a1 = tones.length >= 2 ? (tones[0] === tone ? 1 : 0.52) : 1;
      const a2 = tones.length >= 2 ? (tones[1] === tone ? 1 : 0.52) : 1;
      const opt1 = isMandarin && tone === 3 ? { halfThird: true } : undefined;
      drawCanonicalTargetBandSegment(ctx, mapY, bandHalf, tone, theme, w1From, w1To, bandScale, a1, opt1);
      const midPts2 = drawCanonicalTargetBandSegment(ctx, mapY, bandHalf, tone, theme, w2From, w2To, bandScale, a2);
      const anchor = midPts2[midPts2.length - 1];
      const label = tone === 0 ? "軽声" : `${["", "一", "二", "三", "四", "五", "六"][tone]}声`;
      labels.push({
        id,
        tone,
        label,
        color: theme.label,
        x: Math.min(canvas.width - Math.round(8 * dpr), anchor.x + Math.max(Math.round(14 * dpr), Math.round(bandHalf + 8 * dpr))),
        y: anchor.y,
        align: "left"
      });
    });

    drawToneLabelsWithDegree(ctx, labels, fontPx, canvas, dpr, isMandarin);
    ctx.restore();
    return;
  }

  order.forEach((id) => {
    const entry = toneContourCache[id];
    const tone = id === "ma0" ? 0 : getJyutpingTone(id);
    const useCanonicalBand = isMandarin
      ? (tone >= 0 && tone <= 4)
      : (!voiceConfirmMode && tone >= 1 && tone <= 6);
    if (!useCanonicalBand && (!entry || !entry.points || entry.points.length < 2)) {
      return;
    }

    const bandTheme = useCanonicalBand ? toneColorThemeForLang(tone) : null;
    const bandScale = useCanonicalBand ? autoCalibrationScale() : 1;
    let midPts = [];

    if (useCanonicalBand) {
      const frame = getPitchFrame(canvas.width);
      midPts = drawCanonicalTargetBandSegment(ctx, mapY, bandHalf, tone, bandTheme, frame.left, frame.right, bandScale, 1);
    } else {
      const bandSpan = (entry && entry.points && entry.points.length >= 2)
        ? spanOfTimes(entry.points.map((p) => p.relTime))
        : { start: 0, end: 0.45 };
      entry.points.forEach((p) => {
        const x = timeToFrameX(p.relTime, bandSpan, canvas.width);
        const freq = (currentLanguage === "mandarin"
          ? p.freq
          : styledFreqAt(entry.points, p, entry.label || id)) * bandScale;
        const y = mapY(freq);
        midPts.push({ x, y });
      });
      drawRoundedToneBand(ctx, midPts, bandHalf, bandTheme);
    }

    const label = tone === 0 ? "軽声" : (tone ? `${["", "一", "二", "三", "四", "五", "六"][tone]}声` : "");
    if (label && midPts.length) {
      let anchor = midPts[0];
      for (let i = 1; i < midPts.length; i += 1) {
        if (midPts[i].x > anchor.x) {
          anchor = midPts[i];
        }
      }
      labels.push({
        id,
        tone,
        label,
        color: bandTheme ? bandTheme.label : "rgba(28, 36, 48, 0.45)",
        x: Math.min(canvas.width - Math.round(8 * dpr), anchor.x + Math.max(Math.round(14 * dpr), Math.round(bandHalf + 8 * dpr))),
        y: anchor.y,
        align: "left"
      });
    }
  });

  drawToneLabelsWithDegree(ctx, labels, fontPx, canvas, dpr, isMandarin);
  ctx.restore();
}

function splitRecordedPitchSegments(points) {
  const segments = [];
  let current = [];
  const maxGap = 2.5 / FXRATE_CONST;
  points.forEach((point) => {
    if (!isSpeechPitch(point.fx)) {
      return;
    }
    const prev = current[current.length - 1];
    if (prev && (point.time - prev.time > maxGap || Math.abs(point.fx - prev.fx) / prev.fx > 0.35)) {
      if (current.length) {
        segments.push(current);
      }
      current = [];
    }
    current.push(point);
  });
  if (current.length) {
    segments.push(current);
  }
  return segments;
}

function drawPitchContour(ctx, points, color) {
  if (!points || points.length < 2) {
    return;
  }
  ctx.save();
  ctx.strokeStyle = color || RECORD_PITCH_COLOR;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    if (i === 1) {
      ctx.lineTo(curr.x, curr.y);
    } else {
      const midX = (prev.x + curr.x) / 2;
      const midY = (prev.y + curr.y) / 2;
      ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
      ctx.lineTo(curr.x, curr.y);
    }
  }
  ctx.stroke();
  ctx.restore();
}

function drawVoicedSegments(ctx, canvas, points) {
  if (!fsignal.length) {
    return;
  }

  if (manualMode) {
    drawManualSegments(ctx, points);
    return;
  }

  if (autoSegmentsDirty) {
    autoSegments = computeEnergySegments();
    autoSegmentsDirty = false;
  }

  drawSegmentLines(ctx, points, autoSegments);
}

function drawManualSegments(ctx, points) {
  const segments = [];
  manualSegments.forEach((segment) => {
    if (segment.end === null) {
      return;
    }
    const start = Math.max(0, Math.min(segment.start, fsignal.length - 1));
    const end = Math.max(0, Math.min(segment.end, fsignal.length - 1));
    if (end <= start) {
      return;
    }
    segments.push({ start, end });
  });
  drawSegmentLines(ctx, points, segments);
}

function drawSegmentLines(ctx, points, segments) {
  if (!segments.length) {
    return;
  }

  const waveColor = getComputedStyle(document.documentElement).getPropertyValue("--wv").trim() || "#18d8a7";
  ctx.save();
  ctx.strokeStyle = waveColor;
  ctx.lineWidth = 2;

  segments.forEach((segment) => {
    const startTime = segment.start / SRATE;
    const endTime = segment.end / SRATE;
    
    // セグメント内の点を収集
    const segmentPoints = [];
    for (const point of points) {
      if (point.time >= startTime && point.time <= endTime) {
        segmentPoints.push(point);
      }
    }
    
    // 点が2個未満の場合は線を引かない
    if (segmentPoints.length < 2) {
      return;
    }
    
    // 全ての点を通る滑らかな曲線を描画
    ctx.beginPath();
    ctx.moveTo(segmentPoints[0].x, segmentPoints[0].y);
    
    // 二次ベジェ曲線で滑らかに接続
    for (let i = 1; i < segmentPoints.length; i++) {
      const prev = segmentPoints[i - 1];
      const curr = segmentPoints[i];
      
      if (i === 1) {
        // 最初の点から2番目の点へ
        ctx.lineTo(curr.x, curr.y);
      } else {
        // 前の点と現在の点の中点を制御点として使用
        const midX = (prev.x + curr.x) / 2;
        const midY = (prev.y + curr.y) / 2;
        
        // 前の点から中点へ、そして現在の点へ
        ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
        ctx.lineTo(curr.x, curr.y);
      }
    }
    
    ctx.stroke();
  });

  ctx.restore();
}

function computeEnergySegments() {
  const length = fsignal.length;
  if (!length) {
    return [];
  }

  const smoothSamples = Math.max(1, Math.floor((ENV_SMOOTH_MS / 1000) * SRATE));
  const smooth = new Float32Array(length);
  let windowSum = 0;

  for (let i = 0; i < length; i += 1) {
    windowSum += Math.abs(fsignal[i]);
    if (i >= smoothSamples) {
      windowSum -= Math.abs(fsignal[i - smoothSamples]);
      smooth[i] = windowSum / smoothSamples;
    } else {
      smooth[i] = windowSum / (i + 1);
    }
  }

  let maxLevel = 0;
  for (let i = 0; i < length; i += 1) {
    if (smooth[i] > maxLevel) {
      maxLevel = smooth[i];
    }
  }

  if (maxLevel <= 0) {
    return [];
  }

  const startThreshold = maxLevel * ENV_START_THRESHOLD;
  const stopThreshold = maxLevel * ENV_STOP_THRESHOLD;
  const valleyThreshold = maxLevel * ENV_VALLEY_RATIO;

  const minSamples = Math.floor((ENV_MIN_SEGMENT_MS / 1000) * SRATE);
  const valleySamples = Math.floor((ENV_VALLEY_MIN_MS / 1000) * SRATE);
  const prepadSamples = Math.floor((ENV_PREPAD_MS / 1000) * SRATE);
  const postpadSamples = Math.floor((ENV_POSTPAD_MS / 1000) * SRATE);
  const mergeGapSamples = Math.floor((ENV_MERGE_GAP_MS / 1000) * SRATE);

  const segments = [];
  let active = false;
  let segStart = 0;
  let lastHigh = 0;
  let lowCounter = 0;

  for (let i = 0; i < length; i += 1) {
    const level = smooth[i];

    if (level >= startThreshold) {
      if (!active) {
        active = true;
        segStart = Math.max(0, i - prepadSamples);
      }
      lastHigh = i;
      lowCounter = 0;
    } else if (active) {
      if (level <= valleyThreshold) {
        lowCounter += 1;
      } else if (level <= stopThreshold) {
        lowCounter += 1;
      } else {
        lowCounter = 0;
      }

      if (lowCounter >= valleySamples) {
        const endIndex = Math.min(length - 1, Math.max(segStart, lastHigh + postpadSamples));
        if (endIndex - segStart >= minSamples) {
          segments.push({ start: segStart, end: endIndex });
        }
        active = false;
        lowCounter = 0;
      }
    }
  }

  if (active) {
    const endIndex = Math.min(length - 1, Math.max(segStart, lastHigh + postpadSamples));
    if (endIndex - segStart >= minSamples) {
      segments.push({ start: segStart, end: endIndex });
    }
  }

  if (segments.length <= 1) {
    return segments;
  }

  const merged = [segments[0]];
  for (let i = 1; i < segments.length; i += 1) {
    const prev = merged[merged.length - 1];
    const current = segments[i];
    if (current.start - prev.end <= mergeGapSamples) {
      prev.end = Math.max(prev.end, current.end);
    } else {
      merged.push(current);
    }
  }

  return merged;
}

// 任意の信号に対してエネルギーセグメントを計算
function computeEnergySegmentsForSignal(signal, sampleRate) {
  const length = signal.length;
  if (!length) {
    return [];
  }

  const smoothSamples = Math.max(1, Math.floor((ENV_SMOOTH_MS / 1000) * sampleRate));
  const smooth = new Float32Array(length);
  let windowSum = 0;

  for (let i = 0; i < length; i += 1) {
    windowSum += Math.abs(signal[i]);
    if (i >= smoothSamples) {
      windowSum -= Math.abs(signal[i - smoothSamples]);
      smooth[i] = windowSum / smoothSamples;
    } else {
      smooth[i] = windowSum / (i + 1);
    }
  }

  let maxLevel = 0;
  for (let i = 0; i < length; i += 1) {
    if (smooth[i] > maxLevel) {
      maxLevel = smooth[i];
    }
  }

  if (maxLevel <= 0) {
    return [];
  }

  const startThreshold = maxLevel * ENV_START_THRESHOLD;
  const stopThreshold = maxLevel * ENV_STOP_THRESHOLD;
  const valleyThreshold = maxLevel * ENV_VALLEY_RATIO;

  const minSamples = Math.floor((ENV_MIN_SEGMENT_MS / 1000) * sampleRate);
  const valleySamples = Math.floor((ENV_VALLEY_MIN_MS / 1000) * sampleRate);
  const prepadSamples = Math.floor((ENV_PREPAD_MS / 1000) * sampleRate);
  const postpadSamples = Math.floor((ENV_POSTPAD_MS / 1000) * sampleRate);
  const mergeGapSamples = Math.floor((ENV_MERGE_GAP_MS / 1000) * sampleRate);

  const segments = [];
  let active = false;
  let segStart = 0;
  let lastHigh = 0;
  let lowCounter = 0;

  for (let i = 0; i < length; i += 1) {
    const level = smooth[i];

    if (level >= startThreshold) {
      if (!active) {
        active = true;
        segStart = Math.max(0, i - prepadSamples);
      }
      lastHigh = i;
      lowCounter = 0;
    } else if (active) {
      if (level <= valleyThreshold) {
        lowCounter += 1;
      } else if (level <= stopThreshold) {
        lowCounter += 1;
      } else {
        lowCounter = 0;
      }

      if (lowCounter >= valleySamples) {
        const endIndex = Math.min(length - 1, Math.max(segStart, lastHigh + postpadSamples));
        if (endIndex - segStart >= minSamples) {
          segments.push({ start: segStart, end: endIndex });
        }
        active = false;
        lowCounter = 0;
      }
    }
  }

  if (active) {
    const endIndex = Math.min(length - 1, Math.max(segStart, lastHigh + postpadSamples));
    if (endIndex - segStart >= minSamples) {
      segments.push({ start: segStart, end: endIndex });
    }
  }

  if (segments.length <= 1) {
    return segments;
  }

  const merged = [segments[0]];
  for (let i = 1; i < segments.length; i += 1) {
    const prev = merged[merged.length - 1];
    const current = segments[i];
    if (current.start - prev.end <= mergeGapSamples) {
      prev.end = Math.max(prev.end, current.end);
    } else {
      merged.push(current);
    }
  }

  return merged;
}

// セグメントごとの時間オフセットを計算
function calculateSegmentOffsets() {
  const offsets = [];
  
  // セグメント数が一致しない場合
  const minSegments = Math.min(autoSegments.length, refAutoSegments.length);
  
  if (minSegments === 0) {
    return [];
  }
  
  log(`セグメント数: 録音=${autoSegments.length}, 参考=${refAutoSegments.length}`);
  
  for (let segIdx = 0; segIdx < minSegments; segIdx++) {
    const recordSeg = autoSegments[segIdx];
    const refSeg = refAutoSegments[segIdx];
    
    // 録音音声のこのセグメント内の最初の白い点を探す
    let recordFirstDot = null;
    for (let i = 0; i < ffx.length; i++) {
      if (fvs[i] > VST && fen[i] > ENT) {
        const time = i / FXRATE_CONST;
        if (time >= recordSeg.start / SRATE && time <= recordSeg.end / SRATE) {
          recordFirstDot = time;
          break;
        }
      }
    }
    
    // 参考音声のこのセグメント内の最初の白い点を探す
    let refFirstDot = null;
    for (let i = 0; i < refFfx.length; i++) {
      if (refFvs[i] > VST && refFen[i] > ENT) {
        const time = i / FXRATE_CONST;
        if (time >= refSeg.start / SRATE && time <= refSeg.end / SRATE) {
          refFirstDot = time;
          break;
        }
      }
    }
    
    // オフセット計算
    if (recordFirstDot !== null && refFirstDot !== null) {
      const offset = recordFirstDot - refFirstDot;
      offsets.push({
        segmentIndex: segIdx,
        refSegment: refSeg,
        recordSegment: recordSeg,
        offset: offset,
        refFirstDot: refFirstDot,
        recordFirstDot: recordFirstDot
      });
      
      log(`  セグメント${segIdx + 1}: オフセット=${offset.toFixed(3)}秒 (参考${refFirstDot.toFixed(3)}秒 → 録音${recordFirstDot.toFixed(3)}秒)`);
    }
  }
  
  return offsets;
}

function findVoicedSoundSpan(signal) {
  if (!signal || !signal.length) {
    return null;
  }
  const hop = Math.max(1, Math.floor(SRATE * 0.01));
  const levels = [];
  let peak = 0;
  for (let i = 0; i < signal.length; i += hop) {
    let sum = 0;
    const limit = Math.min(signal.length, i + hop);
    for (let j = i; j < limit; j += 1) {
      sum += signal[j] * signal[j];
    }
    const rms = Math.sqrt(sum / (limit - i));
    levels.push(rms);
    if (rms > peak) {
      peak = rms;
    }
  }
  if (peak <= 1e-6) {
    return null;
  }

  const sorted = levels.slice().sort((a, b) => a - b);
  const noise = sorted[Math.floor(sorted.length * 0.3)] || 0;
  peak = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.98))] || peak;
  const startThresh = Math.max(noise * 4, peak * 0.22, noise + (peak - noise) * 0.28);
  const holdThresh = Math.max(noise * 2.2, peak * 0.16, startThresh * 0.55);
  const tailThresh = Math.max(holdThresh, peak * 0.2);

  const islands = [];
  let i = 0;
  while (i < levels.length) {
    if (levels[i] < startThresh) {
      i += 1;
      continue;
    }
    const from = i;
    i += 1;
    while (i < levels.length && levels[i] >= holdThresh) {
      i += 1;
    }
    islands.push({ from, to: i - 1 });
  }
  if (!islands.length) {
    return null;
  }

  islands.forEach((island) => {
    let localPeak = 0;
    let peakAt = island.from;
    for (let k = island.from; k <= island.to; k += 1) {
      if (levels[k] > localPeak) {
        localPeak = levels[k];
        peakAt = k;
      }
    }
    island.dur = island.to - island.from + 1;
    island.localPeak = localPeak;
    island.peakAt = peakAt;
  });
  const strong = islands.filter((island) => island.localPeak >= peak * 0.45);
  const pool = strong.length ? strong : islands;
  pool.sort((a, b) => b.dur - a.dur);
  const best = pool[0];

  let endAt = best.to;
  while (endAt > best.peakAt && levels[endAt] < tailThresh) {
    endAt -= 1;
  }

  return {
    start: (best.from * hop) / SRATE,
    end: Math.min(signal.length / SRATE, ((endAt + 1) * hop) / SRATE)
  };
}

function collectContourPoints(fxArr, signal) {
  if (!fxArr || !fxArr.length) {
    return [];
  }
  const span = findVoicedSoundSpan(signal);
  if (!span) {
    return [];
  }
  const points = [];
  for (let i = 0; i < fxArr.length; i += 1) {
    if (fxArr[i] <= 0) {
      continue;
    }
    const time = i / FXRATE_CONST;
    if (time < span.start || time > span.end) {
      continue;
    }
    points.push({ time, freq: fxArr[i], originalTime: time });
  }
  return points;
}

function collectVoicedFreqSamples(span) {
  const inSpan = [];
  const all = [];
  for (let i = 0; i < ffx.length; i += 1) {
    if (ffx[i] <= 0) {
      continue;
    }
    const time = i / FXRATE_CONST;
    all.push({ time, freq: ffx[i] });
    if (!span || (time >= span.start && time <= span.end)) {
      inSpan.push({ time, freq: ffx[i] });
    }
  }
  return inSpan.length ? inSpan : all;
}

function sampleVoicedFreqAt(span, progress) {
  const raw = collectVoicedFreqSamples(span);
  if (!raw.length) {
    return 0;
  }
  if (raw.length === 1) {
    return raw[0].freq;
  }
  const target = span.start + progress * Math.max(1e-6, span.end - span.start);
  if (target <= raw[0].time) {
    return raw[0].freq;
  }
  if (target >= raw[raw.length - 1].time) {
    return raw[raw.length - 1].freq;
  }
  for (let i = 1; i < raw.length; i += 1) {
    if (target <= raw[i].time) {
      const prev = raw[i - 1];
      const next = raw[i];
      const mix = (target - prev.time) / Math.max(1e-6, next.time - prev.time);
      return prev.freq + (next.freq - prev.freq) * mix;
    }
  }
  return raw[raw.length - 1].freq;
}

function yellowOverlayRedSpan() {
  if (currentLanguage === "mandarin") {
    const redRange = findVoicedTimeRange(refFfx, refFvs, refFen);
    if (redRange) {
      return redRange;
    }
    const tones = getWordTones(referenceDrawWord || currentPracticeWord);
    return tones.length >= 2 ? { start: 0, end: 0.56 } : { start: 0, end: 0.44 };
  }
  if (!voiceConfirmMode && isActiveMultiSyllableContext()) {
    return cantoneseRefActiveSpan();
  }
  if (typeof collectReferencePitchPoints === "function") {
    const red = collectReferencePitchPoints();
    if (red.length >= 2) {
      return spanOfTimes(red.map((point) => point.time));
    }
  }
  return null;
}

function countYellowPitchInSpan(span) {
  if (!ffx || !ffx.length || !span) {
    return 0;
  }
  let count = 0;
  for (let i = 0; i < ffx.length; i += 1) {
    if (ffx[i] <= 0) {
      continue;
    }
    const time = i / FXRATE_CONST;
    if (time >= span.start && time <= span.end) {
      count += 1;
    }
  }
  return count;
}

function computeYellowWaveIslands(signal) {
  if (!signal || !signal.length) {
    return [];
  }
  const hop = Math.max(1, Math.floor(SRATE * 0.01));
  const levels = [];
  let peak = 0;
  for (let i = 0; i < signal.length; i += hop) {
    let sum = 0;
    const limit = Math.min(signal.length, i + hop);
    for (let j = i; j < limit; j += 1) {
      sum += signal[j] * signal[j];
    }
    const rms = Math.sqrt(sum / Math.max(1, limit - i));
    levels.push(rms);
    if (rms > peak) {
      peak = rms;
    }
  }
  if (peak <= 1e-6) {
    return [];
  }
  const startThresh = peak * 0.2;
  const holdThresh = peak * 0.12;
  const minBins = 6;
  const mergeBins = 4;
  const raw = [];
  let from = -1;
  for (let i = 0; i <= levels.length; i += 1) {
    const level = i < levels.length ? levels[i] : 0;
    const on = from < 0 ? level >= startThresh : level >= holdThresh;
    if (on && from < 0) {
      from = i;
    }
    if (!on && from >= 0) {
      if (i - from >= minBins) {
        raw.push({ from, to: i - 1 });
      }
      from = -1;
    }
  }
  if (!raw.length) {
    return [];
  }
  const merged = [{ from: raw[0].from, to: raw[0].to }];
  for (let i = 1; i < raw.length; i += 1) {
    const prev = merged[merged.length - 1];
    if (raw[i].from - prev.to - 1 <= mergeBins) {
      prev.to = raw[i].to;
    } else {
      merged.push({ from: raw[i].from, to: raw[i].to });
    }
  }
  return merged.map((seg) => ({
    start: (seg.from * hop) / SRATE,
    end: Math.min(signal.length / SRATE, ((seg.to + 1) * hop) / SRATE)
  }));
}

function pickYellowVoicedSegment() {
  const islands = computeYellowWaveIslands(fsignal);
  let best = null;
  let bestScore = 0;
  for (let i = 0; i < islands.length; i += 1) {
    const count = countYellowPitchInSpan(islands[i]);
    if (count < 2) {
      continue;
    }
    const from = Math.max(0, Math.floor(islands[i].start * SRATE));
    const to = Math.min(fsignal.length, Math.ceil(islands[i].end * SRATE));
    let sum = 0;
    for (let j = from; j < to; j += 1) {
      sum += fsignal[j] * fsignal[j];
    }
    const rms = to > from ? Math.sqrt(sum / (to - from)) : 0;
    const score = count * rms;
    if (score > bestScore) {
      bestScore = score;
      best = islands[i];
    }
  }
  return best || findVoicedSoundSpan(fsignal);
}

function keepLongestYellowPitchRun(points, options) {
  if (!points || points.length < 2) {
    return points || [];
  }
  const maxGap = (options && options.maxGap > 0) ? options.maxGap : (1.6 / FXRATE_CONST);
  const runs = [];
  let run = [points[0]];
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    const dt = (curr.originalTime != null ? curr.originalTime : curr.time)
      - (prev.originalTime != null ? prev.originalTime : prev.time);
    if (dt <= maxGap) {
      run.push(curr);
    } else {
      runs.push(run);
      run = [curr];
    }
  }
  runs.push(run);
  runs.sort((a, b) => b.length - a.length);
  return runs[0].length >= 2 ? runs[0] : points;
}

function trimYellowPitchContour(points) {
  if (!points || points.length < 3) {
    return points || [];
  }
  const jump = (a, b, ratio = 1.22) => {
    if (!(a > 0) || !(b > 0)) {
      return true;
    }
    return (a > b ? a / b : b / a) > ratio;
  };
  const body = points.slice();
  // Drop up to 2 leading/trailing click or low-rumble frames (<78Hz or >1.28x core neighbor)
  while (body.length >= 4 && ((body[0].freq < 78 && body[1].freq >= 88) || (jump(body[0].freq, body[2].freq, 1.28) && jump(body[1].freq, body[2].freq, 1.28)))) {
    body.shift();
  }
  while (body.length >= 3 && jump(body[0].freq, body[1].freq) && jump(body[0].freq, body[2].freq)) {
    body.shift();
  }
  if (body.length >= 3 && body[0].freq > 0 && body[1].freq > 0 && body[2].freq > 0) {
    const step01 = Math.abs(freqSemitone(body[0].freq) - freqSemitone(body[1].freq));
    const step12 = Math.abs(freqSemitone(body[1].freq) - freqSemitone(body[2].freq));
    if (step01 >= 2.5 && step12 <= 1.6 && step01 >= step12 * 2.2) {
      body.shift();
    }
  }
  while (body.length >= 4 && ((body[body.length - 1].freq < 78 && body[body.length - 2].freq >= 88) || jump(body[body.length - 1].freq, body[body.length - 2].freq, 1.28))) {
    body.pop();
  }
  while (
    body.length >= 3
    && jump(body[body.length - 1].freq, body[body.length - 2].freq)
    && jump(body[body.length - 1].freq, body[body.length - 3].freq)
  ) {
    body.pop();
  }
  if (body.length >= 3) {
    const n = body.length;
    if (body[n - 1].freq > 0 && body[n - 2].freq > 0 && body[n - 3].freq > 0) {
      const stepEnd = Math.abs(freqSemitone(body[n - 1].freq) - freqSemitone(body[n - 2].freq));
      const stepPrev = Math.abs(freqSemitone(body[n - 2].freq) - freqSemitone(body[n - 3].freq));
      if (stepEnd >= 2.5 && stepPrev <= 1.6 && stepEnd >= stepPrev * 2.2) {
        body.pop();
      }
    }
  }
  return body.length >= 2 ? body : points;
}

function mapYellowVoicedOntoRed(points, redSpan) {
  const yelSpan = spanOfTimes(points.map((point) => (
    point.originalTime != null ? point.originalTime : point.time
  )));
  if (!yelSpan) {
    return points;
  }
  const yelDur = Math.max(1e-6, yelSpan.end - yelSpan.start);
  const redDur = redSpan.end - redSpan.start;
  return points.map((point) => {
    const at = point.originalTime != null ? point.originalTime : point.time;
    const progress = (at - yelSpan.start) / yelDur;
    return {
      time: redSpan.start + progress * redDur,
      freq: point.freq,
      originalTime: at
    };
  });
}

function foldOctaveErrors(points) {
  const freqs = (points || []).map((p) => p.freq).filter((f) => f > 0).sort((a, b) => a - b);
  if (freqs.length < 4) {
    return points;
  }
  const med = freqs[Math.floor(freqs.length / 2)];
  if (!(med > 0)) {
    return points;
  }
  return points.map((point) => {
    let freq = point.freq;
    while (freq > med * 1.5) {
      freq /= 2;
    }
    while (freq > 0 && freq < med / 1.5) {
      freq *= 2;
    }
    return freq === point.freq ? point : Object.assign({}, point, { freq });
  });
}

function foldNeighborOctavePoints(points) {
  if (!points || points.length < 3) {
    return points || [];
  }
  return points.map((point, i) => {
    let freq = point.freq;
    if (!(freq > 0)) {
      return point;
    }
    const near = [];
    for (let j = Math.max(0, i - 3); j <= Math.min(points.length - 1, i + 3); j += 1) {
      if (j !== i && points[j] && points[j].freq > 0) {
        near.push(points[j].freq);
      }
    }
    if (near.length < 2) {
      return point;
    }
    near.sort((a, b) => a - b);
    const localMid = near[Math.floor(near.length / 2)];
    while (freq > localMid * 1.55) {
      freq /= 2;
    }
    while (freq > 0 && freq < localMid / 1.55) {
      freq *= 2;
    }
    return freq === point.freq ? point : Object.assign({}, point, { freq });
  });
}

function smoothPitchPoints(points, options) {
  if (!points || points.length < 5) {
    return points;
  }
  const keepEdges = Boolean(options && options.keepEdges);
  const keepEndpointValues = Boolean(options && options.keepEndpointValues);
  const radius = (options && options.radius >= 1) ? options.radius : 2;
  const head = keepEdges ? 0 : Math.floor(points.length * 0.25);
  const tail = keepEdges ? 0 : Math.floor(points.length * 0.1);
  const core = points.slice(head, points.length - tail);
  const src = core.length >= 5 ? core : points;
  return src.map((point, i) => {
    if (keepEndpointValues && (i === 0 || i === src.length - 1)) {
      return point;
    }
    const windowFreqs = [];
    for (let j = Math.max(0, i - radius); j <= Math.min(src.length - 1, i + radius); j += 1) {
      if (src[j].freq > 0) {
        windowFreqs.push(src[j].freq);
      }
    }
    windowFreqs.sort((a, b) => a - b);
    const med = windowFreqs[Math.floor(windowFreqs.length / 2)];
    return med > 0 && med !== point.freq ? Object.assign({}, point, { freq: med }) : point;
  });
}

function trimDetachedClusterBursts(cluster, signal) {
  if (!cluster || cluster.length < 6) {
    return cluster;
  }
  const timeOf = (p) => (p.originalTime != null ? p.originalTime : p.time);
  const runs = [];
  let run = [cluster[0]];
  for (let i = 1; i < cluster.length; i += 1) {
    if (timeOf(cluster[i]) - timeOf(cluster[i - 1]) >= 0.055) {
      runs.push(run);
      run = [cluster[i]];
    } else {
      run.push(cluster[i]);
    }
  }
  runs.push(run);
  if (runs.length < 2) {
    return cluster;
  }
  const runRms = (r) => {
    if (!signal || !signal.length || !r || !r.length) return null;
    let sumSq = 0;
    let cnt = 0;
    r.forEach((p) => {
      const s = Math.max(0, Math.floor((timeOf(p) - 0.015) * SRATE));
      const e = Math.min(signal.length, Math.ceil((timeOf(p) + 0.015) * SRATE));
      for (let k = s; k < e; k += 1) {
        sumSq += signal[k] * signal[k];
        cnt += 1;
      }
    });
    return cnt > 0 ? Math.sqrt(sumSq / cnt) : null;
  };
  const isNoisyEdgeBurst = (burst, neighbor) => {
    if (!burst || burst.length > 5 || !neighbor || neighbor.length < 4) {
      return false;
    }
    const gap = timeOf(burst[0]) > timeOf(neighbor[neighbor.length - 1])
      ? timeOf(burst[0]) - timeOf(neighbor[neighbor.length - 1])
      : timeOf(neighbor[0]) - timeOf(burst[burst.length - 1]);
    if (gap < 0.06) {
      return false;
    }
    const bRms = runRms(burst);
    const nRms = runRms(neighbor);
    if (bRms != null && nRms != null && nRms > 0 && bRms < nRms * 0.25) {
      return true;
    }
    const bFreqs = burst.map((p) => p.freq).sort((a, b) => a - b);
    const bMed = bFreqs[Math.floor(bFreqs.length / 2)];
    const nMed = median(neighbor.map((p) => p.freq));
    const wildSpread = bFreqs.length >= 2 && (freqSemitone(bFreqs[bFreqs.length - 1]) - freqSemitone(bFreqs[0])) >= 4.0;
    if (burst.length > 3) {
      return gap >= 0.12 && wildSpread;
    }
    const lowRumbling = bMed < 80 && nMed >= 86;
    const bigJump = Math.abs(freqSemitone(bMed) - freqSemitone(nMed)) >= 2.8;
    return wildSpread || lowRumbling || bigJump;
  };
  while (runs.length >= 2 && isNoisyEdgeBurst(runs[0], runs[1])) {
    runs.shift();
  }
  while (runs.length >= 2 && isNoisyEdgeBurst(runs[runs.length - 1], runs[runs.length - 2])) {
    runs.pop();
  }
  return runs.reduce((acc, r) => acc.concat(r), []);
}

function pickBestMultiSyllableCluster(points, signal) {
  if (!points || points.length < 2) {
    return points || [];
  }
  const timeOf = (p) => (p.originalTime != null ? p.originalTime : p.time);
  const sorted = points.slice().sort((a, b) => timeOf(a) - timeOf(b));
  const maxClusterGapSec = 0.40;
  const clusters = [];
  let cur = [sorted[0]];
  for (let i = 1; i < sorted.length; i += 1) {
    if (timeOf(sorted[i]) - timeOf(sorted[i - 1]) > maxClusterGapSec) {
      clusters.push(cur);
      cur = [sorted[i]];
    } else {
      cur.push(sorted[i]);
    }
  }
  clusters.push(cur);
  if (clusters.length === 1) {
    return trimDetachedClusterBursts(clusters[0], signal);
  }
  const scoreCluster = (cl) => {
    const ptsCount = cl.length;
    if (signal && signal.length) {
      let sumSq = 0;
      let count = 0;
      cl.forEach((p) => {
        const s = Math.max(0, Math.floor((timeOf(p) - 0.015) * SRATE));
        const e = Math.min(signal.length, Math.ceil((timeOf(p) + 0.015) * SRATE));
        for (let idx = s; idx < e; idx += 1) {
          sumSq += signal[idx] * signal[idx];
          count += 1;
        }
      });
      if (count > 0) {
        return Math.sqrt(sumSq / count) * ptsCount;
      }
    }
    const medF = median(cl.map((p) => p.freq));
    const speechBonus = medF >= 82 && medF <= 360 ? 1.5 : 0.6;
    return ptsCount * speechBonus;
  };
  let best = clusters[0];
  let bestScore = scoreCluster(best);
  for (let i = 1; i < clusters.length; i += 1) {
    const sc = scoreCluster(clusters[i]);
    if (sc > bestScore) {
      bestScore = sc;
      best = clusters[i];
    }
  }
  return trimDetachedClusterBursts(best, signal);
}

function foldTwoSyllableOctaveOutliers(points) {
  const freqs = (points || []).map((p) => p.freq).filter((f) => f > 0).sort((a, b) => a - b);
  if (freqs.length < 4) {
    return points;
  }
  const med = freqs[Math.floor(freqs.length / 2)];
  if (!(med > 0)) {
    return points;
  }
  return points.map((point) => {
    let freq = point.freq;
    while (freq > med * 2.25) {
      freq /= 2;
    }
    while (freq > 0 && freq < med / 2.25) {
      freq *= 2;
    }
    return freq === point.freq ? point : Object.assign({}, point, { freq });
  });
}

function collectRecordedPitchPoints() {
  if (!ffx || !ffx.length) {
    return [];
  }
  const collect = (span) => {
    const points = [];
    const start = span ? span.start : 0;
    const end = span ? span.end : Math.max(1, ffx.length) / FXRATE_CONST;
    for (let i = 0; i < ffx.length; i += 1) {
      if (ffx[i] <= 0) {
        continue;
      }
      const originalTime = i / FXRATE_CONST;
      if (originalTime < start || originalTime > end) {
        continue;
      }
      points.push({
        time: originalTime,
        freq: ffx[i],
        originalTime
      });
    }
    return points;
  };
  if (isActiveMultiSyllableContext()) {
    const energySpan = findSignalEnergyRange(fsignal, { multiSyllable: true });
    let clustered = pickBestMultiSyllableCluster(collect(energySpan || null), fsignal);
    if (fsignal && fsignal.length && clustered.length >= 6) {
      const pointRms = (p) => {
        const t = p.originalTime != null ? p.originalTime : p.time;
        const s = Math.max(0, Math.floor((t - 0.015) * SRATE));
        const e = Math.min(fsignal.length, Math.ceil((t + 0.015) * SRATE));
        let sumSq = 0;
        for (let k = s; k < e; k += 1) sumSq += fsignal[k] * fsignal[k];
        return e > s ? Math.sqrt(sumSq / (e - s)) : 0;
      };
      const rmsVals = clustered.map(pointRms);
      const peakRms = Math.max.apply(null, rmsVals);
      const strong = clustered.filter((_, idx) => rmsVals[idx] >= peakRms * 0.16);
      if (strong.length >= 4) {
        clustered = pickBestMultiSyllableCluster(strong, fsignal);
      }
    }
    const raw = smoothPitchPoints(
      trimYellowPitchContour(foldTwoSyllableOctaveOutliers(clustered)),
      { keepEdges: true }
    );
    if (raw.length < 2) {
      return raw;
    }
    const redSpan = yellowOverlayRedSpan();
    if (!redSpan) {
      return raw;
    }
    return mapYellowVoicedOntoRed(raw, redSpan);
  }
  const voicedCut = pickYellowVoicedSegment();
  const isMan = !voiceConfirmMode && currentLanguage === "mandarin";
  const collected = keepLongestYellowPitchRun(
    voicedCut ? collect(voicedCut) : collect(null),
    isMan ? { maxGap: 0.28 } : undefined
  );
  const trimmed = trimYellowPitchContour(collected);
  const octaveFixed = isMan ? foldNeighborOctavePoints(trimmed) : foldOctaveErrors(trimmed);
  const raw = smoothPitchPoints(octaveFixed, isMan ? { keepEdges: true, keepEndpointValues: true, radius: 1 } : undefined);
  if (raw.length < 2) {
    return raw;
  }
  const redSpan = yellowOverlayRedSpan();
  if (!redSpan) {
    return raw;
  }
  return mapYellowVoicedOntoRed(raw, redSpan);
}

function toAlignSource(points) {
  return points.map((point, index) => ({
    freq: point.freq,
    relTime: point.originalTime != null ? point.originalTime : point.time,
    x: index,
    y: 0
  }));
}

function sharedPitchAlign(yellow, red, jyutping) {
  if (red && red.length >= 2) {
    return toneAlignMap(toAlignSource(red), jyutping);
  }
  return toneAlignMap(toAlignSource(yellow), jyutping);
}

function recordedStyledFreqs(yellow, jyutping) {
  const src = toAlignSource(yellow);
  const style = classifyToneLine(src, jyutping);
  if (style === "rising") {
    return src.map((point) => risingFreqAt(src, point));
  }
  if (style === "falling") {
    return src.map((point) => fallingFreqAt(src, pointAxis(point)));
  }
  const thirds = contourThirdMedians(src.map((point) => point.freq));
  const tilt = thirds ? Math.abs(freqSemitone(thirds.end) - freqSemitone(thirds.start)) : 0;
  if (tilt > 1.5) {
    return src.map((point) => fallingFreqAt(src, pointAxis(point)));
  }
  const avg = coreAverageFreq(src);
  return src.map((point) => (avg != null ? avg : point.freq));
}

function drawToneStyledContour(ctx, canvas, mapY, filteredPoints, jyutping, color, soundSpan) {
  if (!filteredPoints || filteredPoints.length < 2) {
    return;
  }
  const points = filteredPoints.filter((point) => point.freq > 0);
  if (points.length < 2) {
    return;
  }
  const contourSpan = soundSpan || spanOfTimes(points.map((point) => point.time));

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = toneBandStrokeWidth(canvas);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  const drawPoints = points.map((point) => ({
    x: timeToFrameX(point.time, contourSpan, canvas.width),
    y: mapY(point.freq),
    freq: point.freq
  }));
  drawPoints.forEach((point) => {
    if (!pitchDotsVisible) {
      return;
    }
    if (point.x >= 0 && point.x <= canvas.width) {
      ctx.beginPath();
      ctx.arc(point.x, point.y, 5, 0, Math.PI * 2);
      ctx.stroke();
    }
  });

  const lineStyle = classifyToneLine(drawPoints, jyutping);
  let linePts = null;
  if (lineStyle === "rising") {
    linePts = drawPoints.map((point) => ({
      x: point.x,
      y: mapY(risingFreqAt(drawPoints, point))
    }));
  } else if (lineStyle === "falling") {
    linePts = [
      { x: drawPoints[0].x, y: mapY(fallingFreqAt(drawPoints, pointAxis(drawPoints[0]))) },
      { x: drawPoints[drawPoints.length - 1].x, y: mapY(fallingFreqAt(drawPoints, pointAxis(drawPoints[drawPoints.length - 1]))) }
    ];
  } else {
    const thirds = contourThirdMedians(drawPoints.map((point) => point.freq));
    const tilt = thirds ? Math.abs(freqSemitone(thirds.end) - freqSemitone(thirds.start)) : 0;
    if (tilt > 1.5) {
      linePts = [
        { x: drawPoints[0].x, y: mapY(fallingFreqAt(drawPoints, pointAxis(drawPoints[0]))) },
        { x: drawPoints[drawPoints.length - 1].x, y: mapY(fallingFreqAt(drawPoints, pointAxis(drawPoints[drawPoints.length - 1]))) }
      ];
    } else {
      const avgFreq = coreAverageFreq(drawPoints);
      const y = avgFreq !== null ? mapY(avgFreq) : drawPoints[0].y;
      linePts = [
        { x: drawPoints[0].x, y },
        { x: drawPoints[drawPoints.length - 1].x, y }
      ];
    }
  }
  strokeRoundedPolyline(ctx, linePts);
  ctx.restore();
}

function cantoneseToneBoundaryLevel(tone, edge) {
  if (tone === 1) return 5;
  if (tone === 2) return edge === "end" ? 5 : 3;
  if (tone === 3) return 3;
  if (tone === 4) return edge === "end" ? 1 : 2;
  if (tone === 5) return edge === "end" ? 3 : 2;
  if (tone === 6) return 2;
  return 3;
}

function cleanSyllableSegmentPoints(segPts, tone, role, otherTone) {
  if (!segPts || segPts.length < 5 || tone == null || otherTone == null || tone === otherTone) {
    return segPts;
  }
  if (!voiceConfirmMode && currentLanguage === "mandarin") {
    return segPts;
  }
  const pts = segPts.filter((p) => p && p.freq > 0);
  if (pts.length < 5) {
    return segPts;
  }
  const boundaryStep = role === "first"
    ? cantoneseToneBoundaryLevel(otherTone, "start") - cantoneseToneBoundaryLevel(tone, "end")
    : cantoneseToneBoundaryLevel(otherTone, "end") - cantoneseToneBoundaryLevel(tone, "start");
  if (!boundaryStep) {
    return pts;
  }
  const dir = Math.sign(boundaryStep);
  const out = pts.slice();
  if (role === "first") {
    let trimmed = 0;
    while (out.length > 3 && trimmed < 2) {
      const body = out.slice(0, out.length - 1);
      const refFreq = tone === 1 || tone === 3 || tone === 6
        ? median(body.slice(0, Math.max(2, body.length - 1)).map((p) => p.freq))
        : body[body.length - 1].freq;
      const diffSt = freqSemitone(out[out.length - 1].freq) - freqSemitone(refFreq);
      const thresh = (tone === 1 || tone === 3 || tone === 6) ? 1.6 : 1.8;
      if (diffSt * dir > thresh) {
        out.pop();
        trimmed += 1;
      } else {
        break;
      }
    }
    return out;
  }
  let trimmed = 0;
  while (out.length > 3 && trimmed < 2) {
    const body = out.slice(1);
    const earlySlice = (tone === 2 || tone === 5 || tone === 4)
      ? body.slice(0, Math.min(3, body.length))
      : body;
    const refFreq = median(earlySlice.map((p) => p.freq));
    const diffSt = freqSemitone(out[0].freq) - freqSemitone(refFreq);
    const thresh = (tone === 2 || tone === 5 || tone === 4) ? 1.8 : 1.6;
    if (diffSt * dir > thresh) {
      out.shift();
      trimmed += 1;
    } else {
      break;
    }
  }
  return out;
}

function syllableObservedFreqs(points, options) {
  const src = (points || []).filter((p) => p && p.freq > 0);
  if (src.length < 2) {
    return src.map((p) => p.freq);
  }
  const isMan = !voiceConfirmMode && currentLanguage === "mandarin";
  const clean = isMan
    ? foldNeighborOctavePoints(trimYellowPitchContour(src))
    : foldOctaveErrors(trimYellowPitchContour(src));
  const thirds = contourThirdMedians(clean.map((p) => p.freq));
  const slopeSt = thirds ? Math.abs(freqSemitone(thirds.end) - freqSemitone(thirds.start)) : 0;
  const optTone = options && options.tone;
  if (!isMan && optTone >= 1 && optTone <= 6) {
    if (optTone === 1 || optTone === 3 || optTone === 6) {
      if (slopeSt <= 1.8) {
        const avg = coreAverageFreq(clean) || median(clean.map((p) => p.freq));
        return clean.map(() => avg);
      }
      return clean.map((p) => fallingFreqAt(clean, pointAxis(p)));
    }
    if (optTone === 4) {
      return clean.map((p) => fallingFreqAt(clean, pointAxis(p)));
    }
  }
  if (clean.length >= 4) {
    return (isMan ? src : clean).map((p) => fitLogQuadraticFreqAt(clean, pointAxis(p)));
  }
  if (slopeSt > 1.2) {
    return (isMan ? src : clean).map((p) => fallingFreqAt(clean, pointAxis(p)));
  }
  const avg = median(clean.map((p) => p.freq));
  return (isMan ? src : clean).map(() => avg);
}

function drawRecordingPitch(ctx, canvas, mapY) {
  if (!ffx || !ffx.length) {
    return;
  }
  const yellow = collectRecordedPitchPoints();
  if (yellow.length < 2) {
    return;
  }
  const activeWord = referenceDrawWord || currentPracticeWord;
  const tones = getWordTones(activeWord);
  const sharedSpan = yellowOverlayRedSpan()
    || spanOfTimes(yellow.map((point) => point.time));
  if (!voiceConfirmMode && tones.length >= 2) {
    const wins = twoSyllableWindows(sharedSpan);
    const split = splitTwoSyllablePoints(yellow, fsignal, tones);
    if (!wins) {
      return;
    }
    const drawHalf = (segPts, win, tone, role, otherTone) => {
      const cleanedSeg = cleanSyllableSegmentPoints(segPts, tone, role, otherTone);
      if (!cleanedSeg || cleanedSeg.length < 2) {
        return null;
      }
      const mapped = mapYellowVoicedOntoRed(cleanedSeg, win);
      const drawPts = mapped.map((p) => ({
        x: timeToFrameX(p.time, sharedSpan, canvas.width),
        freq: p.freq
      }));
      const obsFreqs = syllableObservedFreqs(drawPts, { tone });
      const linePts = [];
      for (let i = 0; i < drawPts.length && i < obsFreqs.length; i += 1) {
        if (obsFreqs[i] > 0) {
          linePts.push({ x: drawPts[i].x, y: mapY(obsFreqs[i]) });
        }
      }
      if (linePts.length < 2) {
        return null;
      }
      ctx.save();
      ctx.strokeStyle = RECORD_PITCH_COLOR;
      ctx.lineWidth = toneBandStrokeWidth(canvas);
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      if (pitchDotsVisible) {
        drawPts.forEach((p) => {
          if (p.x >= 0 && p.x <= canvas.width) {
            ctx.beginPath();
            ctx.arc(p.x, mapY(p.freq), 5, 0, Math.PI * 2);
            ctx.stroke();
          }
        });
      }
      strokeRoundedPolyline(ctx, linePts);
      ctx.restore();
      return { start: linePts[0], end: linePts[linePts.length - 1] };
    };
    if (split) {
      const r1 = drawHalf(split.s1, wins.w1, tones[0], "first", tones[1]);
      const r2 = drawHalf(split.s2, wins.w2, tones[1], "second", tones[0]);
      if (r1 && r2) {
        ctx.save();
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = "rgba(217, 152, 0, 0.45)";
        ctx.lineWidth = Math.max(2, toneBandStrokeWidth(canvas) * 0.25);
        ctx.beginPath();
        ctx.moveTo(r1.end.x, r1.end.y);
        ctx.lineTo(r2.start.x, r2.start.y);
        ctx.stroke();
        ctx.restore();
      }
      return;
    }
    drawHalf(yellow, wins.w1);
    return;
  }
  if (currentLanguage === "mandarin") {
    const drawPts = yellow.filter((p) => p.freq > 0).map((p) => ({
      x: timeToFrameX(p.time, sharedSpan, canvas.width),
      freq: p.freq
    }));
    const clean = foldNeighborOctavePoints(trimYellowPitchContour(drawPts));
    const linePts = [];
    if (clean.length >= 4) {
      const x0 = drawPts[0].x;
      const x1 = drawPts[drawPts.length - 1].x;
      for (let i = 0; i < 13; i += 1) {
        const sx = x0 + (x1 - x0) * (i / 12);
        const f = fitLogQuadraticFreqAt(clean, sx);
        if (f > 0) {
          linePts.push({ x: sx, y: mapY(f) });
        }
      }
    } else {
      const obsFreqs = syllableObservedFreqs(drawPts);
      for (let i = 0; i < drawPts.length && i < obsFreqs.length; i += 1) {
        if (obsFreqs[i] > 0) {
          linePts.push({ x: drawPts[i].x, y: mapY(obsFreqs[i]) });
        }
      }
    }
    if (linePts.length >= 2) {
      ctx.save();
      ctx.strokeStyle = RECORD_PITCH_COLOR;
      ctx.lineWidth = toneBandStrokeWidth(canvas);
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      if (pitchDotsVisible) {
        drawPts.forEach((p) => {
          if (p.x >= 0 && p.x <= canvas.width) {
            ctx.beginPath();
            ctx.arc(p.x, mapY(p.freq), 5, 0, Math.PI * 2);
            ctx.stroke();
          }
        });
      }
      strokeRoundedPolyline(ctx, linePts);
      ctx.restore();
    }
    return;
  }
  drawToneStyledContour(
    ctx,
    canvas,
    mapY,
    yellow,
    activeWord && activeWord.jyutping,
    RECORD_PITCH_COLOR,
    sharedSpan
  );
}

function freqSemitone(freq) {
  return 12 * Math.log(freq) / Math.LN2;
}

function contourThirdMedians(freqs) {
  const clean = (freqs || []).filter((freq) => freq > 0);
  if (clean.length < 2) {
    return null;
  }
  if (clean.length === 2) {
    const start = clean[0];
    const end = clean[1];
    return { start, mid: (start + end) / 2, end, center: (start + end) / 2, n: 2 };
  }
  const count = Math.max(1, Math.floor(clean.length / 3));
  const startOffset = clean.length >= 9 ? Math.floor(clean.length * 0.15) : 0;
  const start = median(clean.slice(startOffset, startOffset + count));
  const end = median(clean.slice(clean.length - count));
  const midSlice = clean.slice(count, clean.length - count);
  const mid = median(midSlice.length ? midSlice : clean);
  if (!(start > 0) || !(mid > 0) || !(end > 0)) {
    return null;
  }
  return { start, mid, end, center: median(clean), n: clean.length };
}

function describeContour(freqs) {
  const thirds = contourThirdMedians(freqs);
  if (!thirds) {
    return null;
  }
  const startSt = freqSemitone(thirds.start);
  const midSt = freqSemitone(thirds.mid);
  const endSt = freqSemitone(thirds.end);
  const endDelta = endSt - startSt;
  const cleanFreqs = (freqs || []).filter((freq) => freq > 0);
  const interior = cleanFreqs.length >= 4 ? cleanFreqs.slice(1, -1) : cleanFreqs;
  const sortedInterior = interior.slice().sort((a, b) => a - b);
  const lowSt = sortedInterior.length ? freqSemitone(sortedInterior[Math.floor(sortedInterior.length * 0.1)]) : midSt;
  const tailSt = cleanFreqs.length ? freqSemitone(cleanFreqs[cleanFreqs.length - 1]) : endSt;
  const dip = Math.min(startSt - lowSt, endSt - lowSt);
  const recoveredDip = dip >= 0.8 && tailSt >= lowSt + 0.35 && endDelta > -2.2;
  const earlyFlat = Math.abs(midSt - startSt) <= 0.85;
  const endDrop = (midSt - endSt) >= Math.max(1.2, Math.abs(midSt - startSt) * 1.8);
  let kind = "level-weak";
  if (recoveredDip) {
    kind = "dip-rise";
  } else if (endDelta > 1.2) {
    kind = "rising";
  } else if (endDelta < -1.8) {
    kind = "falling";
  } else if (endDelta > 0.8) {
    kind = "rising-weak";
  } else if (endDelta < -1.2) {
    kind = "falling-weak";
  } else if (Math.abs(endDelta) <= 1.5 && Math.abs(midSt - startSt) <= 1.5 && Math.abs(endSt - midSt) <= 1.5) {
    kind = "level";
  }
  return {
    kind,
    endDelta,
    dip,
    center: thirds.center,
    lateFall: thirds.n >= 4 && earlyFlat && endDrop
  };
}

function expectedToneShape(tone) {
  if (tone === 2) {
    return "rising";
  }
  if (tone === 4) {
    return "falling";
  }
  if (tone === 5) {
    return "dip-rise";
  }
  return "level";
}

function expectedMandarinToneShape(tone, options) {
  if (tone === 2) {
    return "rising";
  }
  if (tone === 4) {
    return "falling";
  }
  if (tone === 3) {
    return options && options.halfThird ? "half-third" : "dip-rise";
  }
  return "level";
}

function shapeFit(expected, shape) {
  const kind = shape.kind;
  if (expected === "dip-rise") {
    if (kind === "dip-rise") {
      return "match";
    }
    if (shape.dip >= 0.5 && shape.endDelta > -0.5) {
      return "close";
    }
    return "miss";
  }
  if (expected === "half-third") {
    if (kind === "falling" || kind === "falling-weak" || kind === "dip-rise") {
      return "match";
    }
    if (kind === "level" && shape.endDelta <= 1.2) {
      return "match";
    }
    return shape.endDelta <= 2.2 ? "close" : "miss";
  }
  if (expected === "level") {
    if (kind === "level") {
      return "match";
    }
    if (((kind === "falling-weak" || kind === "falling") && shape.endDelta > -2.5) || (kind === "rising-weak" && shape.endDelta < 2)) {
      return "match";
    }
    return kind === "level-weak" ? "close" : "miss";
  }
  if (expected === "rising") {
    if (kind === "rising" || kind === "rising-weak" || kind === "dip-rise") {
      return "match";
    }
    return "miss";
  }
  if (expected === "falling") {
    if (kind === "falling" || kind === "falling-weak") {
      return "match";
    }
    return "miss";
  }
  return "miss";
}

function shapeAdvice(expected, kind) {
  if (expected === "dip-rise") {
    return "少し沈めてから上げよう";
  }
  if (expected === "level") {
    return "まっすぐキープしよう";
  }
  if (expected === "rising") {
    if (kind === "falling" || kind === "falling-weak") {
      return "下げずに上に上げよう";
    }
    if (kind === "dip-rise") {
      return "まっすぐ上に上げよう";
    }
    return "もう少し上げてみよう";
  }
  if (expected === "falling") {
    if (kind === "rising" || kind === "rising-weak") {
      return "上げずに下に下げよう";
    }
    if (kind === "dip-rise") {
      return "最後まで下げ切ろう";
    }
    return "もう少し下げてみよう";
  }
  return "まっすぐキープしよう";
}

function worseFit(a, b) {
  const rank = { match: 0, close: 1, miss: 2 };
  return rank[a] >= rank[b] ? a : b;
}

function semitoneFit(absSt) {
  if (absSt <= 2.4) {
    return "match";
  }
  if (absSt <= 4.2) {
    return "close";
  }
  return "miss";
}

function heightPhrase(deltaSt) {
  const absSt = Math.abs(deltaSt);
  if (absSt <= 2.4) {
    return null;
  }
  const strong = absSt > 4.2;
  if (deltaSt > 0) {
    return strong ? "もう少し声を落として" : "少しだけ低めの声で！";
  }
  return strong ? "もう少し高めの声で！" : "少しだけ高めの声で！";
}

function displayedRedFreqs(redPoints, jyutping) {
  const alignSource = redPoints.map((point) => ({
    freq: point.freq,
    relTime: point.originalTime
  }));
  const alignFreq = toneAlignMap(alignSource, jyutping);
  const drawPoints = redPoints.map((point) => ({
    freq: point.freq,
    relTime: point.originalTime,
    x: point.originalTime != null ? point.originalTime : point.time
  }));
  const lineStyle = classifyToneLine(drawPoints, jyutping);
  return drawPoints.map((point) => {
    let freq = point.freq;
    if (lineStyle === "rising") {
      freq = risingFreqAt(drawPoints, point);
    } else if (lineStyle === "falling") {
      freq = fallingFreqAt(drawPoints, pointAxis(point));
    } else {
      const avg = coreAverageFreq(drawPoints);
      freq = avg != null ? avg : point.freq;
    }
    const aligned = alignFreq(freq);
    return aligned > 0 ? aligned : 0;
  }).filter((freq) => freq > 0);
}

function templateLevelFreq(id) {
  const entry = toneContourCache[id];
  if (!entry || !entry.points || entry.points.length < 2) {
    return null;
  }
  const freq = representativeStyledFreq(entry.points, entry.label || id);
  return freq > 0 ? freq : null;
}

const AUTO_VOICE_PROFILE_KEY = "cantoneseAutoVoiceProfile_v1";

function loadAutoVoiceProfile() {
  try {
    const parsed = JSON.parse(localStorage.getItem(AUTO_VOICE_PROFILE_KEY) || "null");
    if (parsed && Array.isArray(parsed.samples) && parsed.midHz > 0) {
      return {
        samples: parsed.samples.filter((v) => typeof v === "number" && v >= 55 && v <= 360).slice(-8),
        midHz: parsed.midHz
      };
    }
  } catch (error) {}
  return { samples: [], midHz: null };
}

function saveAutoVoiceProfile(profile) {
  try {
    localStorage.setItem(AUTO_VOICE_PROFILE_KEY, JSON.stringify(profile));
  } catch (error) {}
}

function toneOffsetFromSi3(tone, options) {
  if (!voiceConfirmMode && currentLanguage === "mandarin" && tone >= 0 && tone <= 4) {
    const { L3 } = canonicalMandarinLevels();
    const samples = [];
    for (let i = 0; i < 13; i += 1) {
      samples.push(canonicalMandarinFreqAt(tone, i / 12, options));
    }
    const targetFreq = median(samples);
    if (L3 > 0 && targetFreq > 0) {
      return freqSemitone(targetFreq) - freqSemitone(L3);
    }
  }
  if (!voiceConfirmMode && currentLanguage !== "mandarin" && tone >= 1 && tone <= 6) {
    const { L3 } = canonicalCantoneseLevels();
    const targetFreq = tone === 4
      ? canonicalCantoneseFreqAt(4, 0.72)
      : canonicalCantoneseFreqAt(tone, 0.5);
    if (L3 > 0 && targetFreq > 0) {
      return freqSemitone(targetFreq) - freqSemitone(L3);
    }
  }
  const refMid = templateLevelFreq("si3");
  const refTone = tone ? templateLevelFreq(`si${tone}`) : null;
  if (refMid > 0 && refTone > 0) {
    return freqSemitone(refTone) - freqSemitone(refMid);
  }
  return { 1: 3.6, 2: 1.5, 3: 0, 4: -4.2, 5: -1.4, 6: -2.3 }[tone] || 0;
}

function autoCalibrationScale() {
  if (voiceConfirmMode) {
    return 1;
  }
  const profile = loadAutoVoiceProfile();
  if (!(profile.midHz > 0)) {
    return 1;
  }
  const refMid = currentLanguage === "mandarin"
    ? (canonicalMandarinLevels().L3 || (practiceGender === "female" ? 202 : 105))
    : (canonicalCantoneseLevels().L3 || (practiceGender === "female" ? 197 : 99));
  if (!(refMid > 0)) {
    return 1;
  }
  return Math.max(0.65, Math.min(2.8, profile.midHz / refMid));
}

function updateAutoVoiceFromRecording(yellowFreqs, tone, recordedPoints) {
  if (voiceConfirmMode || !yellowFreqs || yellowFreqs.length < 2) {
    return { updated: false, isFirstSeed: false };
  }
  const isMan = currentLanguage === "mandarin";
  let impliedMid = 0;
  let twoSylDisagree = false;
  if (Array.isArray(tone) && tone.length >= 2) {
    const split = recordedPoints && recordedPoints.length >= 4
      ? splitTwoSyllablePoints(recordedPoints, fsignal, tone)
      : null;
    if (split && split.s1.length >= 4 && split.s2.length >= 4) {
      const c1 = cleanSyllableSegmentPoints(split.s1, tone[0], "first", tone[1]);
      const c2 = cleanSyllableSegmentPoints(split.s2, tone[1], "second", tone[0]);
      const m1 = median(c1.map((p) => p.freq).filter((f) => f > 0));
      const m2 = settledSyllableFreq(c2, tone[0], tone[1]);
      const opt1 = isMan && tone[0] === 3 ? { halfThird: true } : undefined;
      const imp1 = m1 / Math.pow(2, toneOffsetFromSi3(tone[0], opt1) / 12);
      const imp2 = m2 / Math.pow(2, toneOffsetFromSi3(tone[1]) / 12);
      impliedMid = Math.sqrt(imp1 * imp2);
      twoSylDisagree = Math.abs(freqSemitone(imp1) - freqSemitone(imp2)) > 3.8;
    } else {
      return { updated: false, isFirstSeed: false, midHz: loadAutoVoiceProfile().midHz };
    }
  } else {
    const singleTone = Array.isArray(tone) ? tone[0] : tone;
    const sorted = yellowFreqs.filter((f) => f > 0).sort((a, b) => a - b);
    if (sorted.length < 2) {
      return { updated: false, isFirstSeed: false };
    }
    const userCenter = sorted[Math.floor(sorted.length / 2)];
    const validTone = singleTone != null && (isMan ? (singleTone >= 0 && singleTone <= 4) : (singleTone >= 1 && singleTone <= 6));
    const offsetSt = validTone ? toneOffsetFromSi3(singleTone) : 0;
    impliedMid = userCenter / Math.pow(2, offsetSt / 12);
  }
  const minImplied = 72;
  const maxImplied = 320;
  if (impliedMid < minImplied * 0.92 || (yellowFreqs.length < 4 && impliedMid < 130)) {
    return { updated: false, isFirstSeed: false, midHz: loadAutoVoiceProfile().midHz };
  }
  impliedMid = Math.max(minImplied, Math.min(maxImplied, impliedMid));
  const profile = loadAutoVoiceProfile();
  if (!(profile.midHz > 0) || !profile.samples.length) {
    profile.samples = [impliedMid];
    profile.midHz = impliedMid;
    saveAutoVoiceProfile(profile);
    log(`声の高さを自動設定: 普段の声≈${Math.round(impliedMid)}Hz`);
    return { updated: true, isFirstSeed: true, midHz: impliedMid };
  }
  const jumpSt = Math.abs(freqSemitone(impliedMid) - freqSemitone(profile.midHz));
  if (jumpSt >= 4.5) {
    if (twoSylDisagree) {
      return { updated: false, isFirstSeed: false, midHz: profile.midHz };
    }
    profile.samples = [impliedMid];
    profile.midHz = impliedMid;
    saveAutoVoiceProfile(profile);
    log(`声域の変化を検出して自動調整: 普段の声≈${Math.round(impliedMid)}Hz`);
    return { updated: true, isFirstSeed: true, midHz: impliedMid };
  }
  profile.samples = profile.samples.concat(impliedMid).slice(-4);
  profile.midHz = median(profile.samples);
  saveAutoVoiceProfile(profile);
  return { updated: true, isFirstSeed: false, midHz: profile.midHz };
}

function calibrationRatio() {
  if (!voiceConfirmMode) {
    return autoCalibrationScale();
  }
  try {
    const value = Number(localStorage.getItem("pitchCalibrationRatio"));
    if (value >= 0.5 && value <= 2) {
      return value;
    }
  } catch (error) {}
  return 1;
}

function calibrationCenters() {
  if (!voiceConfirmMode) {
    return null;
  }
  try {
    const parsed = JSON.parse(localStorage.getItem("pitchCalibrationCenters") || "null");
    if (parsed && parsed.low > 0 && parsed.mid > 0 && parsed.high > 0) {
      return parsed;
    }
  } catch (error) {}
  return null;
}

function templateRegisterCenters() {
  if (!voiceConfirmMode) {
    if (currentLanguage === "mandarin") {
      const { L5, L3, L1 } = canonicalMandarinLevels();
      const ratio = calibrationRatio();
      return { high: L5 * ratio, mid: L3 * ratio, low: L1 * ratio };
    }
    const { L5, L3, L2 } = canonicalCantoneseLevels();
    const ratio = calibrationRatio();
    return { high: L5 * ratio, mid: L3 * ratio, low: L2 * ratio };
  }
  const high = templateLevelFreq("si1");
  const mid = templateLevelFreq("si3");
  const low = templateLevelFreq("si6");
  if (!(high > 0) || !(mid > 0) || !(low > 0)) {
    return null;
  }
  const centers = calibrationCenters();
  if (centers) {
    return centers;
  }
  const ratio = calibrationRatio();
  return { high: high * ratio, mid: mid * ratio, low: low * ratio };
}

function nearestRegister(freq, centers) {
  let best = "mid";
  let bestDist = Infinity;
  ["high", "mid", "low"].forEach((name) => {
    const dist = Math.abs(freqSemitone(freq) - freqSemitone(centers[name]));
    if (dist < bestDist) {
      bestDist = dist;
      best = name;
    }
  });
  return best;
}

function lineNearRed(yellowFreqs, redCenter) {
  if (!(redCenter > 0)) {
    return false;
  }
  const ys = (yellowFreqs || []).filter((freq) => freq > 0);
  if (ys.length < 2) {
    return false;
  }
  const lo = freqSemitone(Math.min.apply(null, ys));
  const hi = freqSemitone(Math.max.apply(null, ys));
  const redSt = freqSemitone(redCenter);
  return redSt >= lo - 2.5 && redSt <= hi + 2.5;
}

function detailedHint(yellowFreqs, redFreqs, tone) {
  const y = contourThirdMedians(yellowFreqs);
  const r = contourThirdMedians(redFreqs);
  if (!y || !r) {
    return null;
  }
  const st = (a, b) => freqSemitone(a) - freqSemitone(b);
  const startDelta = st(y.start, r.start);
  const endDelta = st(y.end, r.end);
  const ySlope = st(y.end, y.start);
  const rSlope = st(r.end, r.start);
  const hints = [];
  if (startDelta > 2.0 && endDelta > 2.0) {
    hints.push("もう少し声を落として");
  } else if (startDelta < -2.0 && endDelta < -2.0) {
    hints.push("もう少し高めの声で！");
  } else {
    if (startDelta > 2.2) {
      hints.push("入りをもう少し低めに！");
    } else if (startDelta < -2.2) {
      hints.push("入りをもう少し高めに！");
    }
    if (endDelta > 2.2) {
      hints.push("語尾をもう少し下げよう");
    } else if (endDelta < -2.2) {
      hints.push("語尾をもう少し上げよう");
    }
  }
  if (tone === 2 && ySlope < Math.max(2.6, rSlope * 0.55)) {
    hints.push(ySlope >= 0.8 ? "もっと高く！一声まで一気に" : "後半をグッと上げよう");
  } else if (tone === 5 && endDelta > 2.2) {
    hints.push("上げすぎ！三声くらいで止めよう");
  } else if (tone === 5 && ySlope < 1.0) {
    hints.push("低いところから少し上げよう");
  } else if (tone === 4 && ySlope > Math.min(-1.5, rSlope * 0.55)) {
    hints.push("最後まで下げ切ろう");
  } else if (tone === 6 && Math.abs(ySlope) > 2.6) {
    hints.push(ySlope > 0 ? "上げずに低いままキープ" : "下げすぎずキープ！");
  } else if ((tone === 1 || tone === 3) && Math.abs(ySlope) > 2.0) {
    hints.push(ySlope > 0 ? "上げずにまっすぐキープ" : "下がらずまっすぐキープ");
  }
  return hints.length ? hints.slice(0, 2).join("\n") : null;
}

function matchPraiseMessage(tone) {
  if (tone === 2 || tone === 5) {
    return "声の高さも上がり方も\nいい感じ！この調子";
  }
  if (tone === 4) {
    return "声の高さも下がり方も\nいい感じ！この調子";
  }
  return "声の高さも安定感も\nいい感じ！この調子";
}

function compareToneContours(yellowFreqs, redFreqs, tone, options) {
  const connected = Boolean(options && options.connected);
  const yellow = describeContour(yellowFreqs);
  const red = describeContour(redFreqs);
  const anchorFreq = (yellow && yellow.center) || (red && red.center) || 120;
  if (!yellow) {
    return null;
  }
  const expected = expectedToneShape(tone);
  let fit = shapeFit(expected, yellow);
  const midAnchor = red ? (yellow.center + red.center) / 2 : yellow.center;
  const titles = { match: "バッチリ！", close: "おしい！あと少し", miss: "ここを直してみよう" };
  const pass = (advice) => ({
    verdict: "match",
    title: titles.match,
    advice: advice || matchPraiseMessage(tone),
    anchorFreq: midAnchor
  });

  if (tone === 5 && fit !== "match" && (yellow.kind === "rising" || yellow.kind === "rising-weak") && yellow.endDelta >= (connected ? 0.8 : 1.2)) {
    fit = "match";
  }

  let verdict = "match";
  let advice = matchPraiseMessage(tone);
  let adviceRank = 0;
  let chosenAbs = 0;
  const consider = (nextFit, phrase, absSt) => {
    const rank = { match: 0, close: 1, miss: 2 };
    verdict = worseFit(verdict, nextFit);
    if (!phrase || rank[nextFit] === 0) {
      return;
    }
    if (rank[nextFit] > adviceRank || (rank[nextFit] === adviceRank && absSt >= chosenAbs)) {
      adviceRank = rank[nextFit];
      chosenAbs = absSt;
      advice = phrase;
    }
  };

  if (fit !== "match") {
    consider(fit, shapeAdvice(expected, yellow.kind), Math.abs(yellow.endDelta || 3));
  }

  const yThird = contourThirdMedians(yellowFreqs);
  const rThird = contourThirdMedians(redFreqs);
  if (tone === 5 && yThird && rThird) {
    const endOver = freqSemitone(yThird.end) - freqSemitone(rThird.end);
    if (endOver > (connected ? 2.8 : 2.2)) {
      consider(endOver > 3.6 ? "miss" : "close", "上げすぎ！三声くらいで止めよう", endOver);
    }
  }
  if (tone === 2 && yThird) {
    const yRise = freqSemitone(yThird.end) - freqSemitone(yThird.start);
    const minRise = connected ? 1.0 : 2.6;
    if (yRise >= 0.8 && yRise < minRise) {
      consider("close", "もっと高く！一声まで一気に", 3.0 - yRise);
    }
  }

  if (tone === 4 && yellow.lateFall) {
    consider("close", "最初から少しずつ\n下げてみよう", 2.5);
  }

  const maxCloseSt = connected ? 4.8 : 4.2;
  const maxMatchSt = connected ? 3.0 : 2.4;
  if (red && red.center > 0 && yellow.center > 0) {
    const delta = freqSemitone(yellow.center) - freqSemitone(red.center);
    const absDelta = Math.abs(delta);
    const hFit = absDelta <= maxMatchSt ? "match" : (absDelta <= maxCloseSt ? "close" : "miss");
    consider(hFit, heightPhrase(delta), absDelta);
  }

  const near = connected ? true : lineNearRed(yellowFreqs, red && red.center);
  const registerName = { 1: "high", 3: "mid", 6: "low" }[tone];
  const centers = !near && registerName ? templateRegisterCenters() : null;
  if (registerName && centers && yellow.center > 0) {
    const got = nearestRegister(yellow.center, centers);
    const steps = Math.abs({ low: 0, mid: 1, high: 2 }[got] - { low: 0, mid: 1, high: 2 }[registerName]);
    const regFit = steps === 0 ? "match" : (steps === 1 ? "close" : "miss");
    const delta = freqSemitone(yellow.center) - freqSemitone(centers[registerName]);
    const strong = steps >= 2;
    const phrase = steps === 0 ? null : (
      delta > 0
        ? (strong ? "もう少し声を落として" : "少しだけ低めの声で！")
        : (strong ? "もう少し高めの声で！" : "少しだけ高めの声で！")
    );
    consider(regFit, phrase, Math.abs(delta));
  }

  if (verdict === "match") {
    return pass();
  }
  const detail = detailedHint(yellowFreqs, redFreqs, tone);
  return {
    verdict,
    title: titles[verdict],
    advice: detail || advice,
    anchorFreq: midAnchor
  };
}

function pitchCurveCenterY(canvas, mapY) {
  const ids = ["si1", "si2", "si3", "si4", "si5", "si6"];
  let minY = Infinity;
  let maxY = -Infinity;
  ids.forEach((id) => {
    const entry = toneContourCache[id];
    if (!entry || !entry.points) {
      return;
    }
    entry.points.forEach((point) => {
      const freq = styledFreqAt(entry.points, point, entry.label || id);
      const y = mapY(freq);
      if (Number.isFinite(y)) {
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
    });
  });
  if (!Number.isFinite(minY) || maxY < minY) {
    return canvas.height * 0.34;
  }
  return (minY + maxY) / 2;
}

let lastLoggedAdviceSig = "";

function canonicalToneFreqSeries(tone, scale) {
  const freqs = [];
  const s = scale > 0 ? scale : 1;
  for (let i = 0; i < 13; i += 1) {
    freqs.push(canonicalCantoneseFreqAt(tone, i / 12) * s);
  }
  return freqs;
}

function firstAdviceLine(advice, fallback) {
  const first = String(advice || "").split("\n").map((s) => s.trim()).find(Boolean);
  return first || fallback || "";
}

function syllableBoundaryDiff(t1, t2) {
  if (currentLanguage === "mandarin") {
    if (!(t1 >= 0 && t1 <= 4 && t2 >= 0 && t2 <= 4)) {
      return 0;
    }
    const end1 = canonicalMandarinFreqAt(t1, 1, t1 === 3 ? { halfThird: true } : undefined);
    const start2 = canonicalMandarinFreqAt(t2, 0);
    if (end1 > 0 && start2 > 0) {
      return Math.abs(freqSemitone(end1) - freqSemitone(start2));
    }
    return 0;
  }
  if (!(t1 >= 1 && t1 <= 6 && t2 >= 1 && t2 <= 6)) {
    return 0;
  }
  const end1 = canonicalCantoneseFreqAt(t1, 1);
  const start2 = canonicalCantoneseFreqAt(t2, 0);
  if (end1 > 0 && start2 > 0) {
    return Math.abs(freqSemitone(end1) - freqSemitone(start2));
  }
  return Math.abs(toneOffsetFromSi3(t1) - toneOffsetFromSi3(t2));
}

function settledSyllableFreq(pts, t1, t2) {
  const freqs = (pts || []).map((p) => (typeof p === "number" ? p : p.freq)).filter((f) => f > 0);
  if (freqs.length < 2) {
    return 0;
  }
  const bigJump = syllableBoundaryDiff(t1, t2) >= 2.8;
  if (bigJump && freqs.length >= 4) {
    const startIdx = Math.floor(freqs.length * 0.4);
    const tail = freqs.slice(startIdx);
    if (tail.length >= 2) {
      return median(tail);
    }
  }
  return median(freqs);
}

function compareTwoSyllableContours(yellowPoints, tones, word, signal) {
  if (!yellowPoints || yellowPoints.length < 4) {
    return {
      verdict: "miss",
      title: "ここを直してみよう",
      advice: "2つの音を続けて\nはっきり言ってみよう！"
    };
  }
  const tStart = yellowPoints[0].originalTime != null ? yellowPoints[0].originalTime : yellowPoints[0].time;
  const tEnd = yellowPoints[yellowPoints.length - 1].originalTime != null
    ? yellowPoints[yellowPoints.length - 1].originalTime
    : yellowPoints[yellowPoints.length - 1].time;
  if (tEnd - tStart < 0.14) {
    return {
      verdict: "miss",
      title: "ここを直してみよう",
      advice: "1つ目の音しか取れなかったよ！\n2つ続けて言ってみよう"
    };
  }
  const split = splitTwoSyllablePoints(yellowPoints, signal, tones);
  if (!split || split.s1.length < 2 || split.s2.length < 2) {
    return {
      verdict: "miss",
      title: "ここを直してみよう",
      advice: "2つの音をはっきり区切って\n続けて言ってみよう！"
    };
  }
  const scale = autoCalibrationScale();
  const c1Pts = cleanSyllableSegmentPoints(split.s1, tones[0], "first", tones[1]);
  const c2Pts = cleanSyllableSegmentPoints(split.s2, tones[1], "second", tones[0]);
  const y1 = syllableObservedFreqs(c1Pts.map((p, i) => ({ x: i, freq: p.freq })), { tone: tones[0] }).filter((f) => f > 0);
  let y2 = syllableObservedFreqs(c2Pts.map((p, i) => ({ x: i, freq: p.freq })), { tone: tones[1] }).filter((f) => f > 0);
  const r1 = canonicalToneFreqSeries(tones[0], scale);
  const r2 = canonicalToneFreqSeries(tones[1], scale);
  const res1 = compareToneContours(y1.length >= 2 ? y1 : c1Pts.map((p) => p.freq), r1, tones[0], { connected: true });
  const y2ForEval = y2.length >= 2 ? y2 : c2Pts.map((p) => p.freq);
  const rawS2Settled = settledSyllableFreq(c2Pts, tones[0], tones[1]);
  const fullS2Med = median(c2Pts.map((p) => p.freq).filter((f) => f > 0));
  const res2Raw = compareToneContours(y2ForEval, r2, tones[1], { connected: true });
  let res2 = res2Raw;
  if (res2Raw && rawS2Settled > 0 && fullS2Med > 0 && syllableBoundaryDiff(tones[0], tones[1]) >= 2.8) {
    const y2Shape = describeContour(y2ForEval);
    const exp2 = expectedToneShape(tones[1]);
    const shapeOk = y2Shape && shapeFit(exp2, y2Shape) === "match";
    const settledTarget = tones[1] === 4 ? canonicalCantoneseFreqAt(4, 0.72) * scale : median(r2);
    const settledDelta = Math.abs(freqSemitone(rawS2Settled) - freqSemitone(settledTarget));
    if (shapeOk && settledDelta <= 2.8 && res2Raw.verdict !== "match") {
      res2 = {
        verdict: "match",
        title: "バッチリ！",
        advice: matchPraiseMessage(tones[1]),
        anchorFreq: res2Raw.anchorFreq
      };
    }
  }
  if (!res1 || !res2) {
    return null;
  }

  let verdict = worseFit(res1.verdict, res2.verdict);
  let msg1 = res1.verdict === "match" ? "バッチリ！" : firstAdviceLine(res1.advice, "高さを調整しよう");
  let msg2 = res2.verdict === "match" ? "バッチリ！" : firstAdviceLine(res2.advice, "高さを調整しよう");

  // Check relative height step between syllable 1 and syllable 2
  const d1 = describeContour(y1);
  const d2 = describeContour(y2);
  const c1 = describeContour(r1);
  const c2 = describeContour(r2);
  if (d1 && d2 && c1 && c2 && d1.center > 0 && d2.center > 0) {
    const s2Ref = rawS2Settled > 0 ? rawS2Settled : d2.center;
    const c2Ref = (tones[0] && tones[1] && Math.abs(toneOffsetFromSi3(tones[0]) - toneOffsetFromSi3(tones[1])) >= 3.5)
      ? (tones[1] === 4 ? canonicalCantoneseFreqAt(4, 0.72) * scale : c2.center)
      : c2.center;
    const actualStep = freqSemitone(s2Ref) - freqSemitone(d1.center);
    const expStep = freqSemitone(c2Ref) - freqSemitone(c1.center);
    const stepDiff = actualStep - expStep;
    const wrongDirection = Math.abs(expStep) >= 2.2 && (actualStep * expStep <= 0);
    if ((wrongDirection || Math.abs(stepDiff) > 5.2) && verdict === "match") {
      verdict = "close";
      msg2 = stepDiff > 0 ? "1語目よりもう少し低めに！" : "1語目よりもう少し高めに！";
    }
  }

  const chars = Array.from(String((word && word.chinese) || ""));
  const label1 = chars[0] ? `1語目(${chars[0]})` : "1語目";
  const label2 = chars[1] ? `2語目(${chars[1]})` : "2語目";

  if (verdict === "match") {
    return {
      verdict: "match",
      title: "バッチリ！",
      advice: "2つとも高さも流れも\nいい感じ！この調子",
      anchorFreq: (res1.anchorFreq + res2.anchorFreq) / 2
    };
  }
  return {
    verdict,
    title: verdict === "close" ? "おしい！あと少し" : "ここを直してみよう",
    advice: `${label1}: ${msg1}\n${label2}: ${msg2}`,
    anchorFreq: (res1.anchorFreq + res2.anchorFreq) / 2
  };
}

function mandarinToneSeries(tone, scale, options) {
  const freqs = [];
  const s = scale > 0 ? scale : 1;
  for (let i = 0; i < 13; i += 1) {
    freqs.push(canonicalMandarinFreqAt(tone, i / 12, options) * s);
  }
  return freqs;
}

function mandarinPraiseMessage(tone, options) {
  if (tone === 2) {
    return "声の高さも上がり方も\nバッチリ！この調子";
  }
  if (tone === 4) {
    return "高めの入りから一気に\n下がってていい感じ！";
  }
  if (tone === 3) {
    return options && options.halfThird
      ? "低くしっかり押さえられてる！\nこの調子"
      : "しっかり低く沈んでて\nバッチリ！この調子";
  }
  if (tone === 0) {
    return "力を抜いた軽い高さで\nバッチリ！この調子";
  }
  return "高い位置でまっすぐ\nキープできててバッチリ！";
}

function compareMandarinToneContour(yellowFreqs, redFreqs, tone, options) {
  const connected = Boolean(options && options.connected);
  const halfThird = Boolean(options && options.halfThird);
  const yellow = describeContour(yellowFreqs);
  const red = describeContour(redFreqs);
  const midAnchor = (yellow && red && yellow.center > 0 && red.center > 0)
    ? (yellow.center + red.center) / 2
    : ((yellow && yellow.center) || (red && red.center) || 120);
  if (!yellow) {
    return null;
  }
  const titles = { match: "バッチリ！", close: "おしい！あと少し", miss: "ここを直してみよう" };
  const scale = autoCalibrationScale();
  const { L3, L2 } = canonicalMandarinLevels();
  const cleanY = (yellowFreqs || []).filter((f) => f > 0);
  const yMin = cleanY.length ? Math.min.apply(null, cleanY) : yellow.center;
  const tailSlice = cleanY.slice(Math.floor(cleanY.length * 0.5));
  const tailPeak = tailSlice.length ? Math.max.apply(null, tailSlice) : yellow.center;
  const yThird = contourThirdMedians(yellowFreqs);
  const rThird = contourThirdMedians(redFreqs);

  let verdict = "match";
  let advice = mandarinPraiseMessage(tone, { halfThird });
  let adviceRank = 0;
  let chosenAbs = 0;
  const consider = (nextFit, phrase, absSt) => {
    const rank = { match: 0, close: 1, miss: 2 };
    verdict = worseFit(verdict, nextFit);
    if (!phrase || rank[nextFit] === 0) {
      return;
    }
    if (rank[nextFit] > adviceRank || (rank[nextFit] === adviceRank && absSt >= chosenAbs)) {
      adviceRank = rank[nextFit];
      chosenAbs = absSt;
      advice = phrase;
    }
  };

  const centerDelta = red && red.center > 0 ? freqSemitone(yellow.center) - freqSemitone(red.center) : 0;
  if (tone === 1) {
    const slopeAbs = yThird ? Math.abs(freqSemitone(yThird.end) - freqSemitone(yThird.start)) : Math.abs(yellow.endDelta || 0);
    if (slopeAbs > (connected ? 2.4 : 2.0) && yellow.kind !== "level") {
      consider(slopeAbs > 3.2 ? "miss" : "close", "高さを変えずに\nまっすぐキープしよう", slopeAbs);
    }
    const maxMatch = connected ? 3.2 : 2.6;
    const maxClose = connected ? 5.0 : 4.4;
    const absDelta = Math.abs(centerDelta);
    if (absDelta > maxMatch) {
      consider(
        absDelta <= maxClose ? "close" : "miss",
        centerDelta < 0 ? "もう少し高い位置から\nまっすぐ伸ばそう！" : "少しだけ高さを抑えて\nまっすぐキープ",
        absDelta
      );
    }
  } else if (tone === 2) {
    const yRise = yThird ? freqSemitone(yThird.end) - freqSemitone(yThird.start) : yellow.endDelta;
    const tailRise = freqSemitone(tailPeak) - freqSemitone(yThird ? yThird.start : cleanY[0]);
    const minRise = connected ? 1.1 : 1.7;
    if (yellow.kind === "falling" || yellow.kind === "falling-weak" || (yRise < minRise && tailRise < minRise + 0.5)) {
      if (yellow.kind === "falling" || yellow.kind === "falling-weak") {
        consider("miss", "下げずに下から上へ\nグッと引き上げよう！", Math.abs(yRise) + 2);
      } else {
        consider(yRise >= 0.4 ? "close" : "miss", "語尾をグッと上に\n上げきろう！", 3.0 - Math.max(0, yRise));
      }
    }
    if (Math.abs(centerDelta) > (connected ? 3.6 : 3.2)) {
      consider(Math.abs(centerDelta) > 5.0 ? "miss" : "close", heightPhrase(centerDelta), Math.abs(centerDelta));
    }
  } else if (tone === 3) {
    const lowThresh = L2 * scale;
    const midThresh = L3 * scale;
    const minRelLow = freqSemitone(yMin) - freqSemitone(lowThresh);
    const centerRelMid = freqSemitone(yellow.center) - freqSemitone(midThresh);
    if (halfThird) {
      // 2語の前半(半三声 21): 低く押さえられていればOK、極端な上昇や高止まりはNG
      if (yellow.endDelta > 2.4 && minRelLow > 1.2) {
        consider("miss", "上げずに低いまま\n押さえて次へつなごう", yellow.endDelta);
      } else if (centerRelMid > 2.0 && minRelLow > 1.5) {
        consider(centerRelMid > 3.5 ? "miss" : "close", "もっと低い声で！\n低い21の音に落とそう", centerRelMid);
      }
    } else {
      // フル3声(214)または語末: 低域(L2以下)まで沈む、またはしっかり谷(21/214)を作れていればOK
      const hasLowAnchor = minRelLow <= 1.2 || centerRelMid <= 0.4;
      const hasDipOrFall = yellow.kind === "dip-rise" || yellow.dip >= 0.55 || yellow.kind === "falling" || yellow.kind === "falling-weak";
      if (!hasLowAnchor) {
        consider(centerRelMid > 3.0 ? "miss" : "close", "もっと低い声で！\nノドの奥まで下げよう", centerRelMid + 1);
      } else if (yellow.kind === "rising" && yellow.dip < 0.4 && minRelLow > 0.5) {
        consider("close", "最初にグッと低く\n沈めてから上げよう", 2.5);
      } else if (!hasDipOrFall && Math.abs(yellow.endDelta) < 0.8 && minRelLow > 0.5) {
        consider("close", "もう一段低くグッと\n沈めてみよう", 2.0);
      }
    }
  } else if (tone === 4) {
    const yFall = yThird ? freqSemitone(yThird.end) - freqSemitone(yThird.start) : yellow.endDelta;
    const minFall = connected ? -1.4 : -2.0;
    if (yFall > minFall) {
      if (yellow.kind === "rising" || yellow.kind === "rising-weak") {
        consider("miss", "上げずに高い位置から\n一気に落とそう！", yFall + 3);
      } else {
        consider(yFall <= -0.7 ? "close" : "miss", "上から下へ一気に\nスパッと下げよう！", Math.abs(minFall - yFall) + 1.5);
      }
    }
    if (yThird && rThird) {
      const startDelta = freqSemitone(yThird.start) - freqSemitone(rThird.start);
      if (startDelta < -3.2) {
        consider(startDelta < -4.8 ? "miss" : "close", "もっと高い位置から\n下に落とそう！", Math.abs(startDelta));
      }
    }
  } else if (tone === 0) {
    const maxMatch = connected ? 3.5 : 3.2;
    if (Math.abs(centerDelta) > maxMatch) {
      consider(Math.abs(centerDelta) > 5.0 ? "miss" : "close", "力を抜いて\n真ん中あたりに軽く置こう", Math.abs(centerDelta));
    }
    if (Math.abs(yellow.endDelta) > 3.2) {
      consider("close", "上げ下げせず\n短く軽く置こう", Math.abs(yellow.endDelta));
    }
  }

  return {
    verdict,
    title: titles[verdict],
    advice,
    anchorFreq: midAnchor
  };
}

function compareMandarinTwoSyllableContours(yellowPoints, tones, word, signal) {
  if (!yellowPoints || yellowPoints.length < 4) {
    return {
      verdict: "miss",
      title: "ここを直してみよう",
      advice: "2つの音を続けて\nはっきり言ってみよう！"
    };
  }
  const tStart = yellowPoints[0].originalTime != null ? yellowPoints[0].originalTime : yellowPoints[0].time;
  const tEnd = yellowPoints[yellowPoints.length - 1].originalTime != null
    ? yellowPoints[yellowPoints.length - 1].originalTime
    : yellowPoints[yellowPoints.length - 1].time;
  if (tEnd - tStart < 0.14) {
    return {
      verdict: "miss",
      title: "ここを直してみよう",
      advice: "1つ目の音しか取れなかったよ！\n2つ続けて言ってみよう"
    };
  }
  const split = splitTwoSyllablePoints(yellowPoints, signal, tones);
  if (!split || split.s1.length < 2 || split.s2.length < 2) {
    return {
      verdict: "miss",
      title: "ここを直してみよう",
      advice: "2つの音をはっきり区切って\n続けて言ってみよう！"
    };
  }
  const scale = autoCalibrationScale();
  const y1 = syllableObservedFreqs(split.s1.map((p, i) => ({ x: i, freq: p.freq }))).filter((f) => f > 0);
  const y2 = syllableObservedFreqs(split.s2.map((p, i) => ({ x: i, freq: p.freq }))).filter((f) => f > 0);
  const opt1 = tones[0] === 3 ? { halfThird: true } : undefined;
  const r1 = mandarinToneSeries(tones[0], scale, opt1);
  const r2 = mandarinToneSeries(tones[1], scale);
  const res1 = compareMandarinToneContour(y1.length >= 2 ? y1 : split.s1.map((p) => p.freq), r1, tones[0], { connected: true, halfThird: tones[0] === 3 });
  const res2 = compareMandarinToneContour(y2.length >= 2 ? y2 : split.s2.map((p) => p.freq), r2, tones[1], { connected: true });
  if (!res1 || !res2) {
    return null;
  }

  let verdict = worseFit(res1.verdict, res2.verdict);
  const msg1 = res1.verdict === "match" ? "バッチリ！" : firstAdviceLine(res1.advice, "高さを調整しよう");
  let msg2 = res2.verdict === "match" ? "バッチリ！" : firstAdviceLine(res2.advice, "高さを調整しよう");

  // 相対高低チェック（例: 1+4 や 3+1 など大きな高低差の方向）
  const d1 = describeContour(y1);
  const d2 = describeContour(y2);
  const c1 = describeContour(r1);
  const c2 = describeContour(r2);
  if (d1 && d2 && c1 && c2 && d1.center > 0 && d2.center > 0) {
    const rawS2Settled = settledSyllableFreq(split.s2, tones[0], tones[1]);
    const s2Ref = rawS2Settled > 0 ? rawS2Settled : d2.center;
    const actualStep = freqSemitone(s2Ref) - freqSemitone(d1.center);
    const expStep = freqSemitone(c2.center) - freqSemitone(c1.center);
    const stepDiff = actualStep - expStep;
    const wrongDirection = Math.abs(expStep) >= 3.0 && (actualStep * expStep <= 0);
    if ((wrongDirection || Math.abs(stepDiff) > 5.8) && verdict === "match") {
      verdict = "close";
      msg2 = stepDiff > 0 ? "1語目よりもう少し低めに！" : "1語目よりもう少し高めに！";
    }
  }

  const chars = Array.from(String((word && word.chinese) || ""));
  const label1 = chars[0] ? `1語目(${chars[0]})` : "1語目";
  const label2 = chars[1] ? `2語目(${chars[1]})` : "2語目";

  if (verdict === "match") {
    return {
      verdict: "match",
      title: "バッチリ！",
      advice: "2つとも高さも流れも\nいい感じ！この調子",
      anchorFreq: (res1.anchorFreq + res2.anchorFreq) / 2
    };
  }
  return {
    verdict,
    title: verdict === "close" ? "おしい！あと少し" : "ここを直してみよう",
    advice: `${label1}: ${msg1}\n${label2}: ${msg2}`,
    anchorFreq: (res1.anchorFreq + res2.anchorFreq) / 2
  };
}

function currentPitchAdviceResult() {
  if (!ffx || !ffx.length) {
    return null;
  }
  const word = referenceDrawWord || currentPracticeWord;
  const tones = getWordTones(word);
  const yellow = collectRecordedPitchPoints();
  const yellowFreqs = (yellow || []).map((point) => point.freq).filter((freq) => freq > 0);
  if (!yellowFreqs.length) {
    return null;
  }
  if (currentLanguage === "mandarin") {
    if (!tones.length) {
      return null;
    }
    if (!voiceConfirmMode && tones.length >= 2) {
      const multiRes = compareMandarinTwoSyllableContours(yellow, tones, word, fsignal);
      if (multiRes && typeof log === "function") {
        const sig = `zh:${word && word.pinyin}:${yellowFreqs.length}:${Math.round(yellowFreqs[0])}:${multiRes.verdict}`;
        if (sig !== lastLoggedAdviceSig) {
          lastLoggedAdviceSig = sig;
          log(`北京語2語判定(${tones.join("+")}声): verdict=${multiRes.verdict} points=${yellowFreqs.length}`);
        }
      }
      return multiRes;
    }
    const tone = tones[0];
    const drawObs = syllableObservedFreqs(yellow.map((p, i) => ({ x: i, freq: p.freq }))).filter((f) => f > 0);
    const scale = autoCalibrationScale();
    const redFreqs = mandarinToneSeries(tone, scale);
    const result = compareMandarinToneContour(drawObs.length >= 2 ? drawObs : yellowFreqs, redFreqs, tone);
    if (result && typeof log === "function") {
      const sig = `zh:${word && word.pinyin}:${yellowFreqs.length}:${result.verdict}`;
      if (sig !== lastLoggedAdviceSig) {
        lastLoggedAdviceSig = sig;
        const yShape = describeContour(drawObs.length >= 2 ? drawObs : yellowFreqs);
        log(`北京語判定: tone=${tone} verdict=${result.verdict} 形=${yShape ? yShape.kind : "-"} 変化=${yShape ? yShape.endDelta.toFixed(2) : "-"}半音`);
      }
    }
    return result;
  }
  const jyutping = word && word.jyutping;
  if (!voiceConfirmMode && tones.length >= 2) {
    const multiRes = compareTwoSyllableContours(yellow, tones, word, fsignal);
    if (multiRes && typeof log === "function") {
      const sig = `${jyutping}:${yellowFreqs.length}:${Math.round(yellowFreqs[0])}:${Math.round(yellowFreqs[yellowFreqs.length - 1])}:${multiRes.verdict}`;
      if (sig !== lastLoggedAdviceSig) {
        lastLoggedAdviceSig = sig;
        log(`2語判定(${tones.join("+")}声): verdict=${multiRes.verdict} points=${yellowFreqs.length}`);
      }
    }
    return multiRes;
  }
  const tone = getJyutpingTone(jyutping);
  if (!tone) {
    return null;
  }
  const yellowApprox = recordedStyledFreqs(yellow, jyutping).filter((freq) => freq > 0);
  let redFreqs = [];
  if (refFfx && refFfx.length && typeof collectReferencePitchPoints === "function") {
    const redPoints = collectReferencePitchPoints();
    if (redPoints && redPoints.length >= 2) {
      redFreqs = displayedRedFreqs(redPoints, jyutping);
    }
  }
  if (!redFreqs.length) {
    if (!voiceConfirmMode && tone >= 1 && tone <= 6) {
      const scale = autoCalibrationScale();
      for (let i = 0; i < 13; i += 1) {
        redFreqs.push(canonicalCantoneseFreqAt(tone, i / 12) * scale);
      }
    } else {
      const tmpl = toneContourCache[toneTemplateId(jyutping)];
      if (tmpl && tmpl.points && tmpl.points.length >= 2) {
        redFreqs = tmpl.points.map((p) => styledFreqAt(tmpl.points, p, tmpl.label || jyutping)).filter((f) => f > 0);
      }
    }
  }
  const result = compareToneContours(yellowApprox.length >= 2 ? yellowApprox : yellowFreqs, redFreqs, tone);
  if (result && typeof log === "function") {
    const sig = `${jyutping}:${yellowFreqs.length}:${Math.round(yellowFreqs[0])}:${Math.round(yellowFreqs[yellowFreqs.length - 1])}:${result.verdict}`;
    if (sig !== lastLoggedAdviceSig) {
      lastLoggedAdviceSig = sig;
      const yShape = describeContour(yellowApprox.length >= 2 ? yellowApprox : yellowFreqs);
      const rShape = describeContour(redFreqs);
      log(`判定: tone=${tone} verdict=${result.verdict} 形=${yShape ? yShape.kind : "-"} 変化=${yShape ? yShape.endDelta.toFixed(2) : "-"}半音 自分中央=${yShape ? Math.round(yShape.center) : "-"}Hz 基準中央=${rShape ? Math.round(rShape.center) : "-"}Hz`);
    }
  }
  return result;
}

function placeRecordAboveResult(canvas, textTopCanvas) {
  const btn = el.rec;
  if (!btn || !Number.isFinite(textTopCanvas)) {
    return;
  }
  const dpr = window.devicePixelRatio || 1;
  const gap = 8 * dpr;
  const btnH = (btn.offsetHeight || 56) * dpr;
  const top = Math.max(8, (textTopCanvas - gap - btnH) / dpr);
  btn.style.top = `${Math.round(top)}px`;
}

function drawPitchAdvice(ctx, canvas, mapY) {
  syncRecButtonDisplay();
  if (el.rec) {
    el.rec.style.top = "40px";
    el.rec.style.left = "16px";
    el.rec.style.transform = "";
  }
  if (!practiceMode) {
    return;
  }
  const dpr = window.devicePixelRatio || 1;
  const mobileCanvas = isMobilePitchCanvas(canvas.width, dpr);
  const frame = getPitchFrame(canvas.width);
  const gutter = frame.left;
  const pad = Math.round((mobileCanvas ? 8 : 16) * dpr);
  const captionFont = Math.round((mobileCanvas ? 12 : 38) * dpr);
  ctx.save();
  const family = '"M PLUS Rounded 1c", "Chiron GoRound TC", "Hiragino Maru Gothic ProN", "PingFang HK", "PingFang TC", sans-serif';
  ctx.font = `700 ${captionFont}px ${family}`;
  const captionW = mobileCanvas ? 0 : Math.max(ctx.measureText("あなたの発音").width, ctx.measureText("基準の発音").width);
  const adviceRight = gutter - captionW - Math.round((mobileCanvas ? 8 : 28) * dpr);
  const availW = adviceRight - pad;
  if (availW < Math.round((mobileCanvas ? 80 : 120) * dpr)) {
    ctx.restore();
    return;
  }

  const placeRecCentered = (centerXCanvas, topCanvas) => {
    if (!el.rec) {
      return;
    }
    el.rec.style.left = `${Math.round(centerXCanvas / dpr)}px`;
    el.rec.style.top = `${Math.max(mobileCanvas ? 10 : 38, Math.round(topCanvas / dpr))}px`;
    el.rec.style.transform = "translateX(-50%)";
  };

  const compact = mobileCanvas || availW < Math.round(260 * dpr);
  const titlePx = Math.round((mobileCanvas ? 13 : (compact ? 24 : 34)) * dpr);
  const fontPx = Math.round((mobileCanvas ? 11 : (compact ? 18 : 24)) * dpr);
  const lineH = fontPx * (mobileCanvas ? 1.35 : 1.46);
  const boxPad = Math.round((mobileCanvas ? 8 : (compact ? 14 : 22)) * dpr);
  const maxW = availW - boxPad * 2;

  const btnH = (el.rec && el.rec.offsetHeight ? el.rec.offsetHeight : (mobileCanvas ? 42 : 70)) * dpr;
  const btnGap = Math.round((mobileCanvas ? 8 : 14) * dpr);
  const word = referenceDrawWord || currentPracticeWord;
  const result = currentPitchAdviceResult();
  if (!result && !(word && (!ffx || !ffx.length)) && !(testMode.active && testMode.finished) && !micErrorMessage && !recording && !analyzingRecording) {
    const estTotalH = boxPad * 2 + titlePx * 1.35 + Math.round(10 * dpr) + lineH * 2;
    const estTop = Math.max((mobileCanvas ? 10 : 38) * dpr, (canvas.height - (btnH + btnGap + estTotalH)) * 0.42);
    placeRecCentered(pad + availW * 0.5, estTop);
    ctx.restore();
    return;
  }

  const wrapAdvice = (text, px, weight) => {
    ctx.font = `${weight} ${px}px ${family}`;
    const out = [];
    const pushFitted = (part) => {
      let line = "";
      Array.from(part || "").forEach((ch) => {
        const next = line + ch;
        if (line && ctx.measureText(next).width > maxW) {
          out.push(line);
          line = ch;
        } else {
          line = next;
        }
      });
      if (line) {
        out.push(line);
      }
    };
    String(text || "").split("\n").forEach(pushFitted);
    return out;
  };

  let accent = "#64748B";
  let tint = "rgba(248, 250, 252, 0.96)";
  let title = word ? `${word.chinese}（${toneLabelText(getWordTones(word), word)}）` : "";
  let bodyText = "「録音」を押して\n声を出してみよう！";
  if (recording) {
    accent = recVoiceStarted ? "#16A34A" : "#2563EB";
    tint = recVoiceStarted ? "rgba(240, 253, 244, 0.96)" : "rgba(239, 246, 255, 0.96)";
    title = recVoiceStarted ? "🎤 声を検出中" : "🎤 聞いています…";
    bodyText = recVoiceStarted
      ? "そのまま発音してください\n話し終わると自動判定します"
      : ((word ? `「${word.chinese}」を発音してね` : "声を出してね") + (testMode.active ? "" : "\n話し終わると自動停止"));
  } else if (analyzingRecording) {
    accent = "#D97706";
    tint = "rgba(255, 251, 235, 0.96)";
    title = "判定中...";
    bodyText = "声の高さとカーブを解析しています";
  } else if (micErrorMessage && !recording) {
    accent = "#D94848";
    tint = "rgba(254, 242, 242, 0.96)";
    title = micErrorTitle || "マイクエラー";
    bodyText = micErrorMessage;
  } else if (testMode.active && testMode.finished) {
    const summary = computeTestSummary();
    accent = summary.score >= 80 ? "#1F9D6A" : (summary.score >= 50 ? "#C98912" : "#D94848");
    tint = summary.score >= 80 ? "rgba(240, 253, 244, 0.96)" : (summary.score >= 50 ? "rgba(255, 251, 235, 0.96)" : "rgba(254, 242, 242, 0.96)");
    title = `テスト結果：${summary.score}点`;
    bodyText = `バッチリ ${summary.matchCount} / おしい ${summary.closeCount} / 直し ${summary.missCount}\n所要時間：${formatTestDuration(testMode.elapsedMs)}\n「テスト」でもう一度挑戦！`;
  } else if (result) {
    if (result.verdict === "match") {
      accent = "#1F9D6A";
      tint = "rgba(240, 253, 244, 0.96)";
    } else if (result.verdict === "close") {
      accent = "#C98912";
      tint = "rgba(255, 251, 235, 0.96)";
    } else {
      accent = "#D94848";
      tint = "rgba(254, 242, 242, 0.96)";
    }
    title = testMode.active
      ? `(${testMode.index + 1}/${testMode.words.length}) ${result.title}`
      : result.title;
    bodyText = result.advice;
  } else if (testMode.active) {
    accent = "#D97706";
    tint = "rgba(255, 251, 235, 0.96)";
    title = word ? `テスト ${testMode.index + 1}/${testMode.words.length}：${word.chinese}` : "テスト";
    bodyText = testMode.running
      ? `${toneLabelText(getWordTones(word), word)}\nそのまま発音してください！`
      : `${toneLabelText(getWordTones(word), word)}\n「テスト」を押してスタート！`;
  }

  const titleLines = wrapAdvice(title, titlePx, 800);
  const bodyLines = wrapAdvice(bodyText, fontPx, 500);
  const titleH = titlePx * 1.35;
  const meterReserve = recording ? Math.round((mobileCanvas ? 14 : 18) * dpr) : 0;
  const totalH = boxPad * 2 + titleLines.length * titleH + (bodyLines.length ? Math.round(10 * dpr) + bodyLines.length * lineH : 0) + meterReserve;
  const blockH = btnH + btnGap + totalH;
  const blockTop = Math.max((mobileCanvas ? 24 : 38) * dpr, (canvas.height - blockH) * 0.44);
  const boxTop = blockTop + btnH + btnGap;
  const boxW = availW;
  placeRecCentered(pad + boxW * 0.5, blockTop);

  ctx.beginPath();
  ctx.rect(0, 0, adviceRight + Math.round(4 * dpr), canvas.height);
  ctx.clip();

  const r = Math.round(16 * dpr);
  ctx.fillStyle = tint;
  ctx.strokeStyle = accent;
  ctx.lineWidth = Math.max(2, 2.5 * dpr);
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(pad, boxTop, boxW, totalH, r);
  } else {
    ctx.rect(pad, boxTop, boxW, totalH);
  }
  ctx.fill();
  ctx.stroke();

  let cursorY = boxTop + boxPad + titleH * 0.5;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.font = `800 ${titlePx}px ${family}`;
  ctx.fillStyle = accent;
  titleLines.forEach((line) => {
    ctx.fillText(line, pad + boxPad, cursorY);
    cursorY += titleH;
  });

  if (bodyLines.length) {
    cursorY += Math.round(8 * dpr);
    ctx.font = `500 ${fontPx}px ${family}`;
    ctx.fillStyle = "#1C2430";
    bodyLines.forEach((line) => {
      ctx.fillText(line, pad + boxPad, cursorY);
      cursorY += lineH;
    });
  }
  if (recording) {
    const meterH = Math.max(4, Math.round((mobileCanvas ? 6 : 8) * dpr));
    const meterY = boxTop + totalH - boxPad - meterH;
    const meterX = pad + boxPad;
    const meterW = Math.max(20, boxW - boxPad * 2);
    const fillW = Math.max(Math.round(meterH * 1.2), Math.round(meterW * Math.min(1, Math.max(0.06, recLiveLevel))));
    ctx.fillStyle = "rgba(148, 163, 184, 0.28)";
    if (typeof ctx.roundRect === "function") {
      ctx.beginPath();
      ctx.roundRect(meterX, meterY, meterW, meterH, meterH * 0.5);
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.roundRect(meterX, meterY, fillW, meterH, meterH * 0.5);
      ctx.fill();
    } else {
      ctx.fillRect(meterX, meterY, meterW, meterH);
      ctx.fillStyle = accent;
      ctx.fillRect(meterX, meterY, fillW, meterH);
    }
  }
  ctx.restore();
}

function dographs() {
  drawWave();
  drawPitch();
}

function median(values) {
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2) {
    return sorted[mid];
  }
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function fxconvert() {
  if (!txlist.length || !fsignal.length) {
    ffx = new Float32Array(0);
    fvs = new Float32Array(0);
    fen = new Float32Array(0);
    return;
  }

  const lengthSeconds = fsignal.length / SRATE;
  const frameCount = Math.floor(FXRATE_CONST * lengthSeconds);
  const frameTable = Array.from({ length: frameCount }, () => []);

  let time = 0;
  const ffxLo = 62.5;
  const ffxHi = 500;

  for (let i = 0; i < txlist.length; i += 1) {
    const period = txlist[i] / txrate;
    const freq = 1 / period;
    if (ffxLo <= freq && freq <= ffxHi) {
      const idx = Math.round(FXRATE_CONST * time);
      if (idx >= 0 && idx < frameCount) {
        frameTable[idx].push(freq);
      }
    }
    time += period;
  }

  ffx = new Float32Array(frameCount);
  fvs = new Float32Array(frameCount);
  fen = new Float32Array(frameCount);

  // エネルギー計算用のウィンドウサイズ（10ms）
  const energyWindowMs = 10;
  const energyWindowSamples = Math.floor((energyWindowMs / 1000) * SRATE);

  for (let i = 0; i < frameCount; i += 1) {
    // 周波数と有声音判定
    if (frameTable[i].length === 0) {
      ffx[i] = 0;
      fvs[i] = 0;
      fen[i] = -100;
    } else if (frameTable[i].length === 1) {
      ffx[i] = frameTable[i][0];
      fvs[i] = 1;
    } else {
      ffx[i] = median(frameTable[i]);
      fvs[i] = 1;
    }

    // 実際の音声エネルギーを計算（frameTable[i].lengthが0でない場合のみ）
    if (frameTable[i].length > 0) {
      const frameTime = i / FXRATE_CONST;
      const centerSample = Math.floor(frameTime * SRATE);
      const startSample = Math.max(0, centerSample - Math.floor(energyWindowSamples / 2));
      const endSample = Math.min(fsignal.length, centerSample + Math.ceil(energyWindowSamples / 2));

      // RMS計算
      let sumSquares = 0;
      let count = 0;
      for (let s = startSample; s < endSample; s++) {
        sumSquares += fsignal[s] * fsignal[s];
        count++;
      }

      if (count > 0) {
        const rms = Math.sqrt(sumSquares / count);
        // dB変換（参照値は1.0、最小値は-100dB）
        fen[i] = rms > 0 ? 20 * Math.log10(rms) : -100;
      } else {
        fen[i] = -100;
      }
    }
  }

  fxinterpolate();
  fxstylise();
}

function fxinterpolate() {
  fxinterp = new Float32Array(ffx.length);
  for (let i = 0; i < ffx.length; i += 1) {
    fxinterp[i] = ffx[i];
  }

  let start = 0;
  let startValue = fxinterp[0] || 0;

  for (let i = 1; i < fxinterp.length; i += 1) {
    if (fxinterp[i - 1] === 0 && fxinterp[i] !== 0) {
      const stop = i;
      if (startValue === 0) {
        startValue = ffx[i];
      }
      const endValue = fxinterp[i];
      const gradient = (endValue - startValue) / (stop - start);
      for (let j = start; j < stop; j += 1) {
        fxinterp[j] = startValue + gradient * (j - start);
      }
    } else if (fxinterp[i - 1] !== 0 && fxinterp[i] === 0) {
      start = i - 1;
      startValue = fxinterp[start];
    } else if (i === fxinterp.length - 1 && fxinterp[i] === 0) {
      for (let j = start; j <= i; j += 1) {
        fxinterp[j] = startValue;
      }
    }
  }
}

function fxstylise() {
  fxstyle = new Array(fxinterp.length);
  for (let i = 0; i < fxinterp.length; i += 1) {
    fxstyle[i] = { idx: i, fx: fxinterp[i], x: 0, y: 0 };
  }

  let changed;
  do {
    changed = 0;
    let minDelta = 100;
    let minIndex = 0;

    for (let i = 1; i < fxstyle.length - 1; i += 1) {
      const prev = fxstyle[i - 1];
      const current = fxstyle[i];
      const next = fxstyle[i + 1];
      const predicted = prev.fx + ((next.fx - prev.fx) * (current.idx - prev.idx)) / (next.idx - prev.idx);
      const diff = Math.abs(fxinterp[current.idx] - predicted) / (fxinterp[current.idx] || 1);
      if (diff < minDelta && (next.idx - prev.idx) < (FXRATE_CONST / 4)) {
        minDelta = diff;
        minIndex = i;
      }
    }

    if (minDelta < 0.12) {
      fxstyle.splice(minIndex, 1);
      changed += 1;
    }
  } while (changed > 0);
}

const MAX_DOTX_SAMPLES = 60000;

function dotx(input, sampleRate, callback) {
  const decimation = 3;
  const reducedLength = Math.floor(input.length / decimation);
  const reducedSignal = new Float32Array(reducedLength);
  const filter = new Filter();
  filter.design(filter.LOW_PASS, 4, sampleRate / decimation, sampleRate / decimation, sampleRate);

  for (let i = 0; i < reducedLength; i += 1) {
    filter.sample(input[decimation * i]);
    filter.sample(input[decimation * i + 1]);
    reducedSignal[i] = filter.sample(input[decimation * i + 2]);
  }

  let payloadLength = reducedSignal.length;
  if (payloadLength > MAX_DOTX_SAMPLES) {
    log(`dotx入力制限: ${payloadLength} -> ${MAX_DOTX_SAMPLES}`);
    payloadLength = MAX_DOTX_SAMPLES;
  }

  const payload = reducedSignal.subarray(0, payloadLength);
  const targetRate = sampleRate / decimation;
  log(`dotx送信 len=${payload.length} srate=${targetRate}`);

  if (!txw) {
    txw = new Worker("workers/txreaper.js");
    txw.onerror = (event) => {
      log(`dotxエラー ${event.message || event}`);
      try {
        txw.terminate();
      } catch (err) {
        /* noop */
      }
      txw = null;
      callback({ txlist: [], srate: targetRate, error: true });
    };
  }
  txw.onmessage = (event) => {
    callback(event.data);
  };

  try {
    txw.postMessage({
      signal: payload,
      srate: targetRate,
      fxmin: 50,
      fxmax: 500,
      fxthresh: -35,
      dblfilt: true
    });
  } catch (error) {
    log(`dotx送信失敗: ${error.message || error}`);
    try {
      txw.terminate();
    } catch (err) {
      /* noop */
    }
    txw = null;
    callback({ txlist: [], srate: targetRate, error: true });
  }
}

function createContext() {
  if (!context) {
    context = new (window.AudioContext || window.webkitAudioContext)();
    SRATE = context.sampleRate;
  }
}

function highpassSpeechSignal(signal, sampleRate, cutoffHz = 75) {
  if (!signal || signal.length < 8 || !(cutoffHz > 0) || !(sampleRate > cutoffHz * 2)) {
    return signal;
  }
  const w0 = (2 * Math.PI * cutoffHz) / sampleRate;
  const alpha = Math.sin(w0) / (2 * 0.7071);
  const cosw = Math.cos(w0);
  const a0 = 1 + alpha;
  const b0 = ((1 + cosw) / 2) / a0;
  const b1 = (-(1 + cosw)) / a0;
  const b2 = b0;
  const a1 = (-2 * cosw) / a0;
  const a2 = (1 - alpha) / a0;
  const out = new Float32Array(signal.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < signal.length; i += 1) {
    const x0 = signal[i];
    const y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    out[i] = y0;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
  }
  return out;
}

function scaleForPitch(signal) {
  if (!signal || !signal.length) {
    return signal;
  }
  let peak = 0;
  for (let i = 0; i < signal.length; i += 1) {
    const value = Math.abs(signal[i]);
    if (value > peak) {
      peak = value;
    }
  }
  if (peak < 1e-6) {
    return signal;
  }
  const gain = 0.5 / peak;
  const out = new Float32Array(signal.length);
  for (let i = 0; i < signal.length; i += 1) {
    out[i] = signal[i] * gain;
  }
  return out;
}

function isSpeechPitch(freq, minHz = 60, maxHz = 420) {
  return freq >= minHz && freq <= maxHz;
}

function yinPitchAt(signal, start, end, sampleRate, minHz = 60, maxHz = 420, options) {
  const maxCmndf = (options && options.maxCmndf > 0) ? options.maxCmndf : 0.25;
  const firstDipThresh = (options && options.firstDipThresh > 0) ? options.firstDipThresh : 0.22;
  const step = sampleRate > 16000 ? Math.max(1, Math.floor(sampleRate / 12000)) : 1;
  const effRate = sampleRate / step;
  const minPeriod = Math.max(2, Math.floor(effRate / maxHz));
  const maxPeriod = Math.max(minPeriod + 2, Math.floor(effRate / minHz));
  const len = Math.max(0, Math.floor((end - start) / step));
  if (len < maxPeriod + 6) {
    return 0;
  }

  let running = 0;
  let bestTau = 0;
  let bestCmndf = 1;
  const cmndfArr = new Float32Array(maxPeriod + 2);
  cmndfArr[0] = 1;
  for (let tau = 1; tau <= maxPeriod; tau += 1) {
    let sum = 0;
    const limit = len - tau;
    const lagOffset = tau * step;
    for (let j = 0, idx = start; j < limit; j += 1, idx += step) {
      const diff = signal[idx] - signal[idx + lagOffset];
      sum += diff * diff;
    }
    running += sum;
    const cmndf = running > 0 ? (sum * tau) / running : 1;
    cmndfArr[tau] = cmndf;
    if (tau < minPeriod) {
      continue;
    }
    if (cmndf < bestCmndf) {
      bestCmndf = cmndf;
      bestTau = tau;
    }
    // First-dip selection stops at fundamental period instead of sliding to 2*tau (f/2 subharmonic)
    if (cmndf < firstDipThresh) {
      bestCmndf = cmndf;
      bestTau = tau;
      while (tau + 1 <= maxPeriod) {
        tau += 1;
        let nextSum = 0;
        const nextLimit = len - tau;
        const nextLag = tau * step;
        for (let j = 0, idx = start; j < nextLimit; j += 1, idx += step) {
          const diff = signal[idx] - signal[idx + nextLag];
          nextSum += diff * diff;
        }
        running += nextSum;
        const nextCmndf = running > 0 ? (nextSum * tau) / running : 1;
        cmndfArr[tau] = nextCmndf;
        if (nextCmndf < bestCmndf) {
          bestCmndf = nextCmndf;
          bestTau = tau;
        } else {
          break;
        }
      }
      break;
    }
  }
  if (bestTau < minPeriod || bestCmndf > maxCmndf) {
    return 0;
  }
  // Subharmonic check: if 2*f (tau/2) also has a clear local minimum, prefer the fundamental
  const halfCenter = Math.round(bestTau / 2);
  if (halfCenter >= minPeriod + 1) {
    let halfBestTau = 0;
    let halfBestCm = 1;
    for (let t = Math.max(minPeriod, halfCenter - 2); t <= Math.min(bestTau - 2, halfCenter + 2); t += 1) {
      if (cmndfArr[t] < halfBestCm && cmndfArr[t] <= cmndfArr[t - 1] && cmndfArr[t] <= cmndfArr[t + 1]) {
        halfBestCm = cmndfArr[t];
        halfBestTau = t;
      }
    }
    if (halfBestTau >= minPeriod && halfBestCm <= Math.min(0.32, bestCmndf + 0.14)) {
      bestTau = halfBestTau;
      bestCmndf = halfBestCm;
    }
  }
  let refinedTau = bestTau;
  if (bestTau > minPeriod && bestTau < maxPeriod) {
    const prev = cmndfArr[bestTau - 1];
    const curr = cmndfArr[bestTau];
    const next = cmndfArr[bestTau + 1];
    const denom = 2 * (prev - 2 * curr + next);
    if (Math.abs(denom) > 1e-9) {
      const shift = Math.max(-0.5, Math.min(0.5, (prev - next) / denom));
      refinedTau += shift;
    }
  }
  return effRate / refinedTau;
}

function estimatePitchFrames(signal, sampleRate, minHz = 60, maxHz = 420) {
  const duration = signal.length / sampleRate;
  const frameCount = Math.floor(FXRATE_CONST * duration);
  const ffxOut = new Float32Array(frameCount);
  const fvsOut = new Float32Array(frameCount);
  const fenOut = new Float32Array(frameCount);
  if (frameCount < 2) {
    return { ffx: ffxOut, fvs: fvsOut, fen: fenOut };
  }

  const win = Math.floor(sampleRate * 0.04);
  const shortWin = Math.floor(sampleRate * 0.03);
  const span = findSignalEnergyRange(signal, { multiSyllable: isActiveMultiSyllableContext() });
  const frameRms = new Float32Array(frameCount);
  const activeRms = [];
  for (let i = 0; i < frameCount; i += 1) {
    const time = i / FXRATE_CONST;
    const center = Math.floor(time * sampleRate);
    const start = Math.max(0, center - Math.floor(win / 2));
    const end = Math.min(signal.length, start + win);
    const count = Math.max(1, end - start);
    let sumSquares = 0;
    for (let s = start; s < end; s += 1) {
      sumSquares += signal[s] * signal[s];
    }
    const rms = Math.sqrt(sumSquares / count);
    frameRms[i] = rms;
    fenOut[i] = rms > 0 ? 20 * Math.log10(rms) : -100;
    activeRms.push(rms);
  }
  const sortedRms = activeRms.slice().sort((a, b) => a - b);
  const noiseFloor = sortedRms[Math.floor(sortedRms.length * 0.25)] || 0;

  const isStrict = new Uint8Array(frameCount);
  for (let i = 0; i < frameCount; i += 1) {
    const time = i / FXRATE_CONST;
    if (span && (time < span.start || time > span.end)) {
      continue;
    }
    const rms = frameRms[i];
    if (rms < 0.03 || rms < noiseFloor * 1.35) {
      continue;
    }
    const center = Math.floor(time * sampleRate);
    const start = Math.max(0, center - Math.floor(win / 2));
    const end = Math.min(signal.length, start + win);
    let freq = yinPitchAt(signal, start, end, sampleRate, minHz, maxHz, { maxCmndf: 0.27, firstDipThresh: 0.22 });
    let strict = true;
    if (!(freq > 0) && rms >= Math.max(0.055, noiseFloor * 2.0)) {
      const sStart = Math.max(0, center - Math.floor(shortWin / 2));
      const sEnd = Math.min(signal.length, sStart + shortWin);
      freq = yinPitchAt(signal, sStart, sEnd, sampleRate, minHz, maxHz, { maxCmndf: 0.35, firstDipThresh: 0.24 });
      strict = false;
    }
    if (isSpeechPitch(freq, minHz, maxHz)) {
      ffxOut[i] = freq;
      fvsOut[i] = 1;
      isStrict[i] = strict ? 1 : 0;
    }
  }
  // Reject isolated fallback frames that jump sharply from an adjacent frame (e.g. creak/formant spike)
  for (let i = 0; i < frameCount; i += 1) {
    const f = ffxOut[i];
    if (!(f > 0) || isStrict[i]) {
      continue;
    }
    let bad = false;
    for (let d = 1; d <= 2; d += 1) {
      if (i - d >= 0 && ffxOut[i - d] > 0) {
        const prev = ffxOut[i - d];
        if ((f > prev ? f / prev : prev / f) > 1.21) {
          bad = true;
        }
        break;
      }
    }
    if (!bad) {
      for (let d = 1; d <= 2; d += 1) {
        if (i + d < frameCount && ffxOut[i + d] > 0 && isStrict[i + d]) {
          const next = ffxOut[i + d];
          if ((f > next ? f / next : next / f) > 1.21) {
            bad = true;
          }
          break;
        }
      }
    }
    if (bad) {
      ffxOut[i] = 0;
      fvsOut[i] = 0;
    }
  }
  return { ffx: ffxOut, fvs: fvsOut, fen: fenOut };
}

function cleanPitchFrames(frames, signal, options) {
  if (!frames || !frames.ffx) {
    return frames;
  }
  const multiSyllable = Boolean((options && options.multiSyllable) || isActiveMultiSyllableContext());
  const span = findSignalEnergyRange(signal, { multiSyllable });
  const cleaned = {
    ffx: new Float32Array(frames.ffx),
    fvs: new Float32Array(frames.fvs || frames.ffx.length),
    fen: new Float32Array(frames.fen || frames.ffx.length)
  };
  for (let i = 0; i < cleaned.ffx.length; i += 1) {
    const time = i / FXRATE_CONST;
    if (!isSpeechPitch(cleaned.ffx[i]) || (span && (time < span.start || time > span.end))) {
      cleaned.ffx[i] = 0;
      cleaned.fvs[i] = 0;
    }
  }
  const med = cleaned.ffx.slice();
  for (let i = 1; i < cleaned.ffx.length - 1; i += 1) {
    const window = [cleaned.ffx[i - 1], cleaned.ffx[i], cleaned.ffx[i + 1]].filter(isSpeechPitch);
    if (window.length === 3) {
      window.sort((a, b) => a - b);
      med[i] = window[1];
    }
  }
  for (let i = 0; i < cleaned.ffx.length; i += 1) {
    cleaned.ffx[i] = med[i];
    if (!isSpeechPitch(cleaned.ffx[i])) {
      cleaned.ffx[i] = 0;
      cleaned.fvs[i] = 0;
    } else {
      cleaned.fvs[i] = 1;
    }
  }
  const voiced = [];
  for (let i = 0; i < cleaned.ffx.length; i += 1) {
    if (isSpeechPitch(cleaned.ffx[i])) {
      voiced.push(cleaned.ffx[i]);
    }
  }
  if (voiced.length >= 3) {
    if (multiSyllable || (!voiceConfirmMode && currentLanguage === "mandarin")) {
      const folded = foldLocalOctaveFrames(cleaned.ffx, 45, 450);
      for (let i = 0; i < cleaned.ffx.length; i += 1) {
        if (folded[i] > 0 && isSpeechPitch(folded[i])) {
          cleaned.ffx[i] = folded[i];
        }
      }
    } else {
      const sorted = voiced.slice().sort((a, b) => a - b);
      const mid = sorted[Math.floor(sorted.length / 2)];
      for (let i = 0; i < cleaned.ffx.length; i += 1) {
        const freq = cleaned.ffx[i];
        if (!isSpeechPitch(freq)) {
          continue;
        }
        let folded = freq;
        while (folded > mid * 1.5 && isSpeechPitch(folded / 2)) {
          folded /= 2;
        }
        while (folded < mid / 2.2 && isSpeechPitch(folded * 3)) {
          folded *= 3;
        }
        while (folded < mid / 1.5 && isSpeechPitch(folded * 2)) {
          folded *= 2;
        }
        cleaned.ffx[i] = folded;
      }
    }
  }
  for (let i = 0; i < cleaned.ffx.length; i += 1) {
    if (!isSpeechPitch(cleaned.ffx[i])) {
      continue;
    }
    const prev = i > 0 && isSpeechPitch(cleaned.ffx[i - 1]);
    const next = i < cleaned.ffx.length - 1 && isSpeechPitch(cleaned.ffx[i + 1]);
    if (!prev && !next) {
      cleaned.ffx[i] = 0;
      cleaned.fvs[i] = 0;
    }
  }
  return cleaned;
}

if (typeof document !== "undefined") {
  document.addEventListener("click", () => {
    if (!quizSfxUnlocked.match || !quizSfxUnlocked.miss) {
      armQuizSfxFromGesture();
    }
  }, { capture: true, passive: true });
}

function bindRecordStart() {
  if (el.rec) {
    el.rec.onclick = () => startBtn();
  }
}

function releaseMic() {
  if (proc) {
    try {
      proc.disconnect();
    } catch (error) {
      /* noop */
    }
    proc.onaudioprocess = null;
    proc = null;
  }
  if (mic) {
    try {
      mic.disconnect();
    } catch (error) {
      /* noop */
    }
    mic = null;
  }
  if (cstream) {
    cstream.getTracks().forEach((track) => track.stop());
    cstream = null;
  }
}

function isBluetoothAudioLabel(label) {
  return /bluetooth|airpods|headset|hands[- ]?free|\bhfp\b|\bsco\b|wh-?\d|buds/i.test(String(label || ""));
}

function isMobileAudioDevice() {
  if (typeof navigator === "undefined") {
    return false;
  }
  return /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || "");
}

function baseRecordAudioConstraints(deviceId) {
  const mobileMic = isMobileAudioDevice();
  const audio = {
    noiseSuppression: mobileMic,
    echoCancellation: false,
    autoGainControl: mobileMic
  };
  if (deviceId) {
    audio.deviceId = { exact: deviceId };
  }
  return { audio };
}

async function getUserAudioWithFallback(constraints) {
  try {
    return await navigator.mediaDevices.getUserMedia(constraints);
  } catch (err) {
    if (err && (err.name === "OverconstrainedError" || err.name === "TypeError")) {
      return await navigator.mediaDevices.getUserMedia({ audio: true });
    }
    throw err;
  }
}

async function openRecordMicStream() {
  if (typeof navigator === "undefined" || !navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
    const unavailable = new Error("Microphone API is unavailable in this browser context");
    unavailable.code = "MIC_UNAVAILABLE";
    throw unavailable;
  }
  forceRecordAudioSession();
  // まず許可を取り、ラベルが見えるようにしてから BT 以外を選ぶ
  let stream = await getUserAudioWithFallback(baseRecordAudioConstraints());
  let devices = [];
  try {
    devices = await navigator.mediaDevices.enumerateDevices();
  } catch (err) {
    return stream;
  }
  const inputs = devices.filter((d) => d.kind === "audioinput" && d.deviceId);
  const current = stream.getAudioTracks()[0];
  const currentLabel = (current && current.label) || "";
  if (!isBluetoothAudioLabel(currentLabel)) {
    return stream;
  }
  const preferred =
    inputs.find((d) => !isBluetoothAudioLabel(d.label) && /built-?in|内|macbook|マイク|microphone/i.test(d.label || "")) ||
    inputs.find((d) => !isBluetoothAudioLabel(d.label) && d.deviceId !== "default" && d.deviceId !== "communications") ||
    inputs.find((d) => !isBluetoothAudioLabel(d.label));
  if (!preferred || !preferred.deviceId) {
    // #region agent log
    fetch('http://127.0.0.1:7738/ingest/8b994ce8-6f46-4071-9270-ccf743c1f0a4',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'18b45b'},body:JSON.stringify({sessionId:'18b45b',runId:'bt-mic-1',hypothesisId:'H8',location:'app.js:openRecordMicStream',message:'bt-mic-no-fallback',data:{currentLabel,inputs:inputs.map((d)=>d.label)},timestamp:Date.now()})}).catch(()=>{});
    // #endregion
    return stream;
  }
  try {
    stream.getTracks().forEach((track) => track.stop());
    stream = await getUserAudioWithFallback(baseRecordAudioConstraints(preferred.deviceId));
    // #region agent log
    fetch('http://127.0.0.1:7738/ingest/8b994ce8-6f46-4071-9270-ccf743c1f0a4',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'18b45b'},body:JSON.stringify({sessionId:'18b45b',runId:'bt-mic-1',hypothesisId:'H8',location:'app.js:openRecordMicStream',message:'switched-off-bt-mic',data:{from:currentLabel,to:preferred.label,deviceId:preferred.deviceId},timestamp:Date.now()})}).catch(()=>{});
    // #endregion
  } catch (err) {
    // #region agent log
    fetch('http://127.0.0.1:7738/ingest/8b994ce8-6f46-4071-9270-ccf743c1f0a4',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'18b45b'},body:JSON.stringify({sessionId:'18b45b',runId:'bt-mic-1',hypothesisId:'H8',location:'app.js:openRecordMicStream',message:'switch-failed',data:{from:currentLabel,err:String(err&&err.message||err)},timestamp:Date.now()})}).catch(()=>{});
    // #endregion
    stream = await getUserAudioWithFallback(baseRecordAudioConstraints());
  }
  return stream;
}

function createRecordingVad(sampleRate) {
  const sr = sampleRate || 48000;
  let elapsedSec = 0;
  let noiseFloor = 0.004;
  let initSamples = 0;
  let speechStarted = false;
  let speechStartSec = 0;
  let lastSpeechSec = 0;
  let speechPeakRms = 0;
  let activeStreak = 0;
  let stopped = false;

  return {
    get speechStarted() {
      return speechStarted;
    },
    push(buffer) {
      if (stopped || !buffer || !buffer.length) {
        return "none";
      }
      const dt = buffer.length / sr;
      elapsedSec += dt;
      let sumSq = 0;
      let peak = 0;
      for (let i = 0; i < buffer.length; i += 1) {
        const a = Math.abs(buffer[i]);
        sumSq += a * a;
        if (a > peak) peak = a;
      }
      const rms = Math.sqrt(sumSq / buffer.length);

      if (!speechStarted) {
        if (initSamples < sr * 0.12) {
          initSamples += buffer.length;
          noiseFloor = initSamples <= buffer.length ? rms : Math.min(noiseFloor * 0.7 + rms * 0.3, Math.max(noiseFloor, rms));
        } else {
          noiseFloor = Math.min(noiseFloor, rms * 0.5 + noiseFloor * 0.5);
        }
        const startThresh = Math.max(0.014, noiseFloor * 2.8);
        if (rms >= startThresh || peak >= 0.04) {
          activeStreak += 1;
          if (activeStreak >= 2 || rms >= startThresh * 1.5 || peak >= 0.06) {
            speechStarted = true;
            speechStartSec = elapsedSec - dt;
            lastSpeechSec = elapsedSec;
            speechPeakRms = rms;
            return "started";
          }
        } else {
          activeStreak = 0;
        }
        if (elapsedSec >= 3.5) {
          stopped = true;
          return "stop-timeout";
        }
        return "waiting";
      }

      if (rms > speechPeakRms) {
        speechPeakRms = rms;
      }
      const stopThresh = Math.max(0.008, noiseFloor * 1.9, speechPeakRms * 0.14);
      if (rms >= stopThresh || peak >= stopThresh * 2.5) {
        lastSpeechSec = elapsedSec;
      }
      const speechDur = lastSpeechSec - speechStartSec;
      const silenceDur = elapsedSec - lastSpeechSec;
      const silenceLimitSec = isActiveMultiSyllableContext() ? 0.38 : 0.30;
      if (speechDur >= 0.1 && silenceDur >= silenceLimitSec) {
        stopped = true;
        return "stop-silence";
      }
      if (elapsedSec >= 4.5) {
        stopped = true;
        return "stop-max";
      }
      return "speaking";
    }
  };
}

async function startRecording(preopenedMicPromise, resumePromise) {
  if (recording) {
    if (preopenedMicPromise) {
      Promise.resolve(preopenedMicPromise).then((s) => s && s.getTracks().forEach((t) => t.stop())).catch(() => {});
    }
    return;
  }
  clearMicError();
  const session = recSession + 1;
  recSession = session;
  recCaptured = [];
  recTotalSamples = 0;
  recMaxAmplitude = 0;

  let micAcquireAttempted = false;
  try {
    forceRecordAudioSession();
    createContext();
    const resumeTask = resumePromise
      || (context && context.state === "suspended" && context.resume ? context.resume() : Promise.resolve());
    recording = true;
    recVoiceStarted = false;
    recLiveLevel = 0;
    recLiveRedrawAt = 0;
    analyzingRecording = false;
    userRecordingReady = false;
    if (el.rec) {
      syncRecButtonDisplay();
    }
    el.status.textContent = testMode.active
      ? `テスト中 (${testMode.index + 1}/${testMode.words.length})：発音してください...`
      : "どうぞ発音してください...";
    log("録音開始（自動終了モード）");
    fsignal = new Float32Array(0);
    ffx = new Float32Array(0);
    fvs = new Float32Array(0);
    fen = new Float32Array(0);
    fxinterp = new Float32Array(0);
    fxstyle = [];
    autoSegments = [];
    autoSegmentsDirty = true;
    dographs();

    log("マイクへのアクセスをリクエスト中...");
    // BTイヤホンマイクを掴むと OS が HFP（モノラル通話）に切り替わり、
    // 直後の判定音がイヤホンで聞こえなくなる。内蔵マイクを優先する。
    micAcquireAttempted = true;
    const stream = await (preopenedMicPromise || openRecordMicStream());
    try {
      await resumeTask;
    } catch (err) {
      /* noop */
    }
    if (context && context.state !== "running" && context.resume) {
      try {
        await context.resume();
      } catch (err) {
        /* noop */
      }
    }
    if (context && context.sampleRate) {
      SRATE = context.sampleRate;
    }
    if (session !== recSession || !recording) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    const micTrack = stream.getAudioTracks()[0];
    const micLabel = (micTrack && (micTrack.label || (micTrack.getSettings && micTrack.getSettings().deviceId))) || "";
    micUsedSincePlayback = true;
    warmupTxReaperWorker();
    cstream = stream;
    mic = context.createMediaStreamSource(stream);
    // 1024サンプル(約21ms)で音の始まり・終わりを素早く自動検知する
    proc = context.createScriptProcessor(1024, 1, 1);
    const vad = createRecordingVad(SRATE);

    proc.onaudioprocess = (event) => {
      if (!recording || session !== recSession) {
        return;
      }
      const buffer = event.inputBuffer.getChannelData(0);
      let chunkSumSq = 0;
      for (let i = 0; i < buffer.length; i += 1) {
        const value = buffer[i];
        chunkSumSq += value * value;
        if (Math.abs(value) > recMaxAmplitude) {
          recMaxAmplitude = Math.abs(value);
        }
        recCaptured.push(value);
        recTotalSamples += 1;
      }
      const chunkRms = buffer.length ? Math.sqrt(chunkSumSq / buffer.length) : 0;
      recLiveLevel = Math.min(1, Math.max(recLiveLevel * 0.55, chunkRms / 0.10));
      const state = vad.push(buffer);
      if (state === "started") {
        recVoiceStarted = true;
        if (el.rec) {
          syncRecButtonDisplay();
        }
        el.status.textContent = "聞き取り中（話し終わると自動で停止します）";
        recLiveRedrawAt = Date.now();
        dographs();
      } else if (state === "stop-silence" || state === "stop-timeout" || state === "stop-max") {
        log(state === "stop-silence" ? "発話終了を自動検知" : "録音タイムアウトで自動停止");
        setTimeout(() => {
          if (recording && session === recSession) {
            stopRecording();
          }
        }, 0);
      } else {
        const now = Date.now();
        if (now - recLiveRedrawAt >= 180) {
          recLiveRedrawAt = now;
          dographs();
        }
      }
    };

    mic.connect(proc);
    // destination に生 silent を流し続けない（0 gain 経由）。onaudioprocess は発火させる。
    const recSilent = context.createGain();
    recSilent.gain.value = 0;
    proc.connect(recSilent);
    recSilent.connect(context.destination);
    clearTimeout(recAutoStopTimer);
    recAutoStopTimer = setTimeout(() => {
      if (recording && session === recSession) {
        stopRecording();
      }
    }, 4600);
    bindRecordStart();
  } catch (error) {
    if (session !== recSession) {
      return;
    }
    recording = false;
    clearTimeout(recAutoStopTimer);
    if (micAcquireAttempted && testMode.active && testMode.running) {
      if (testMode.timerId) {
        clearInterval(testMode.timerId);
        testMode.timerId = null;
      }
      testMode.running = false;
      syncTestTimerDom();
    }
    if (el.rec) {
      syncRecButtonDisplay();
    }
    releaseMic();
    bindRecordStart();

    const errName = (error && error.name) || "";
    const errCode = (error && error.code) || "";
    const errMsg = (error && error.message) || String(error || "");
    if (errCode === "MIC_UNAVAILABLE") {
      micErrorTitle = "マイクが使えません";
      micErrorMessage = "Safari または Chrome で開いて、マイクの使用を許可してください。";
      el.status.textContent = micErrorMessage;
      log("エラー: マイクAPIが利用できません（ブラウザ環境を確認）");
    } else if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError' || errName === 'SecurityError') {
      micErrorTitle = "マイクの許可が必要です";
      micErrorMessage = "ブラウザの設定でマイクを「許可」にして、もう一度「録音」を押してください。";
      el.status.textContent = micErrorMessage;
      log("エラー: マイクへのアクセスが拒否されました。ブラウザの設定でマイクの許可を確認してください。");
    } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
      micErrorTitle = "マイクが見つかりません";
      micErrorMessage = "マイクの接続を確認して、もう一度「録音」を押してください。";
      el.status.textContent = micErrorMessage;
      log("エラー: マイクデバイスが見つかりません。");
    } else if (errName === 'NotReadableError' || errName === 'TrackStartError') {
      micErrorTitle = "マイクが使用中です";
      micErrorMessage = "通話や他の録音アプリを閉じてから、もう一度「録音」を押してください。";
      el.status.textContent = micErrorMessage;
      log(`エラー: マイクが使用中です。${errMsg}`);
    } else {
      micErrorTitle = "録音を開始できません";
      micErrorMessage = "もう一度「録音」を押してマイクの許可をオンにしてください。";
      el.status.textContent = `録音エラー: ${errMsg}`;
      log(`エラー: 録音開始に失敗しました。${errName}: ${errMsg}`);
    }
    dographs();
  }
}

function stopRecording() {
  if (!recording) {
    return;
  }
  clearTimeout(recAutoStopTimer);
  recording = false;
  recVoiceStarted = false;
  recLiveLevel = 0;
  recSession += 1;
  if (el.rec) {
    syncRecButtonDisplay();
  }
  bindRecordStart();
  releaseMic();

  const captured = recCaptured;
  const totalSamples = recTotalSamples;
  const maxAmplitude = recMaxAmplitude;
  recCaptured = [];
  recTotalSamples = 0;
  recMaxAmplitude = 0;
  log(`録音停止 len=${totalSamples}`);

  if (totalSamples === 0) {
    fsignal = new Float32Array(0);
    micErrorTitle = "声が聞こえませんでした";
    micErrorMessage = "マイクから音声が届きませんでした。もう一度「録音」を押してください。";
    el.status.textContent = micErrorMessage;
    log("録音データが空です");
    dographs();
    if (testMode.active && testMode.running) {
      handleTestRecordingOutcome({ verdict: "miss", title: "声が聞こえませんでした" });
    }
    return;
  }

  const normalization = maxAmplitude > 0 ? maxAmplitude : 1;
  const raw = new Float32Array(totalSamples);
  for (let i = 0; i < totalSamples; i += 1) {
    raw[i] = captured[i] / normalization;
  }

  const { data: trimmed, threshold, fallback } = trimSignal(raw);
  log(`トリム閾値 thresh=${threshold}${fallback ? " (fallback)" : ""}`);
  if (fallback) {
    log("フォールバック閾値で解析を継続");
  }

  if (trimmed.length === 0 || maxAmplitude < 0.0008) {
    fsignal = new Float32Array(0);
    micErrorTitle = "声が聞こえませんでした";
    micErrorMessage = "もう少し大きく、はっきり発音してからもう一度お試しください。";
    el.status.textContent = micErrorMessage;
    log("有効な音声がありません");
    dographs();
    if (testMode.active && testMode.running) {
      handleTestRecordingOutcome({ verdict: "miss", title: "声が聞こえませんでした" });
    }
    return;
  }

  fsignal = trimmed;
  fstack = [[0, fsignal.length / SRATE]];
  userRecordingReady = true;
  manualSegments = [];
  autoSegments = [];
  autoSegmentsDirty = true;
  syncSegmentControls();

  if (el.fxMin) {
    lockedFx.min = parseFloat(el.fxMin.value) || 0;
  }
  if (el.fxMax) {
    lockedFx.max = Math.max(lockedFx.min + 10, parseFloat(el.fxMax.value) || 500);
  }

  ensureAudioBufferImmediate();
  if (el.reset) {
    el.reset.disabled = false;
  }
  analyzingRecording = true;
  if (el.rec) {
    syncRecButtonDisplay();
  }
  dographs();

  el.status.textContent = "解析中...";
  log(`解析開始 len=${fsignal.length}`);

  applyRecordingPitch(fsignal, raw, { playSfx: true }).catch((error) => {
    analyzingRecording = false;
    if (el.rec) {
      syncRecButtonDisplay();
    }
    el.status.textContent = "完了";
    log(`録音解析失敗: ${error && error.message ? error.message : error}`);
    dographs();
  });
}

const fftTwiddleCache = new Map();

function getFftTwiddles(n, invert) {
  const key = (invert ? -1 : 1) * n;
  let entry = fftTwiddleCache.get(key);
  if (entry) {
    return entry;
  }
  const stages = [];
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const cos = new Float32Array(half);
    const sin = new Float32Array(half);
    const angStep = ((invert ? 2 : -2) * Math.PI) / len;
    for (let j = 0; j < half; j += 1) {
      const a = angStep * j;
      cos[j] = Math.cos(a);
      sin[j] = Math.sin(a);
    }
    stages.push({ len, half, cos, sin });
  }
  entry = stages;
  fftTwiddleCache.set(key, entry);
  return entry;
}

function fftInPlace(re, im, invert) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) {
      j ^= bit;
    }
    j ^= bit;
    if (i < j) {
      const tr = re[i]; re[i] = re[j]; re[j] = tr;
      const ti = im[i]; im[i] = im[j]; im[j] = ti;
    }
  }
  const stages = getFftTwiddles(n, invert);
  for (let s = 0; s < stages.length; s += 1) {
    const { len, half, cos, sin } = stages[s];
    for (let i = 0; i < n; i += len) {
      for (let j = 0; j < half; j += 1) {
        const cwr = cos[j];
        const cwi = sin[j];
        const ur = re[i + j];
        const ui = im[i + j];
        const idx2 = i + j + half;
        const vr = re[idx2] * cwr - im[idx2] * cwi;
        const vi = re[idx2] * cwi + im[idx2] * cwr;
        re[i + j] = ur + vr;
        im[i + j] = ui + vi;
        re[idx2] = ur - vr;
        im[idx2] = ui - vi;
      }
    }
  }
  if (invert) {
    for (let i = 0; i < n; i += 1) {
      re[i] /= n;
      im[i] /= n;
    }
  }
}

function denoiseSignal(signal) {
  const N = 2048;
  const H = 512;
  if (!signal || signal.length < N * 4) {
    return signal;
  }
  const win = new Float32Array(N);
  for (let i = 0; i < N; i += 1) {
    win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));
  }
  const frameStarts = [];
  for (let start = 0; start + N <= signal.length; start += H) {
    frameStarts.push(start);
  }
  const spectra = frameStarts.map((start) => {
    const re = new Float32Array(N);
    const im = new Float32Array(N);
    for (let i = 0; i < N; i += 1) {
      re[i] = signal[start + i] * win[i];
    }
    fftInPlace(re, im, false);
    return { re, im };
  });
  const half = N / 2 + 1;
  const energies = spectra.map(({ re, im }) => {
    let sum = 0;
    for (let k = 0; k < half; k += 1) {
      sum += re[k] * re[k] + im[k] * im[k];
    }
    return sum / half;
  });
  const order = energies.map((energy, index) => [energy, index]).sort((a, b) => a[0] - b[0]);
  const noiseCount = Math.max(1, Math.floor(frameStarts.length / 3));
  const noiseMag = new Float32Array(half);
  const magScratch = new Float32Array(noiseCount);
  const midIdx = Math.floor(noiseCount / 2);
  for (let k = 0; k < half; k += 1) {
    for (let m = 0; m < noiseCount; m += 1) {
      const { re, im } = spectra[order[m][1]];
      magScratch[m] = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
    }
    magScratch.sort();
    noiseMag[k] = magScratch[midIdx];
  }
  const out = new Float32Array(signal.length);
  const norm = new Float32Array(signal.length);
  spectra.forEach(({ re, im }, frameIndex) => {
    for (let k = 0; k < N; k += 1) {
      const kk = k < half ? k : N - k;
      const mag = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
      if (mag > 0) {
        const clean = Math.max(mag - 1.2 * noiseMag[kk], 0.08 * mag);
        const scale = clean / mag;
        re[k] *= scale;
        im[k] *= scale;
      }
    }
    fftInPlace(re, im, true);
    const start = frameStarts[frameIndex];
    for (let i = 0; i < N; i += 1) {
      out[start + i] += re[i] * win[i];
      norm[start + i] += win[i] * win[i];
    }
  });
  for (let i = 0; i < out.length; i += 1) {
    out[i] = norm[i] > 0.2 ? out[i] / norm[i] : signal[i];
  }
  return out;
}

async function applyRecordingPitch(primary, fallback, options) {
  const playSfx = !!(options && options.playSfx);
  const slangSeq = options && options.slangSeq;
  const slangStale = () => slangSeq != null && (slangSeq !== yellowSlangSeq || recording || userRecordingReady);
  try {
    if (slangStale()) {
      return;
    }
    const tryAnalyze = async (rawSignal) => {
      if (!rawSignal || !rawSignal.length) {
        return null;
      }
      const signal = denoiseSignal(rawSignal);
      const txPromise = analyzeAudioToFrames(signal);
      const minHz = (voiceConfirmMode && practiceGender === "female") ? 105 : 65;
      const yinHp = (voiceConfirmMode && practiceGender === "female") ? 95 : 70;
      const yinInput = scaleForPitch(highpassSpeechSignal(signal, SRATE, yinHp));
      const yinFrames = cleanPitchFrames(estimatePitchFrames(yinInput, SRATE, minHz, 420), signal);
      let frames = await txPromise;
      if (frames && countPositivePitch(frames.ffx) >= 2) {
        frames = cleanPitchFrames(frames, signal);
      }
      const txCount = frames ? countPositivePitch(frames.ffx) : 0;
      const yinCount = yinFrames ? countPositivePitch(yinFrames.ffx) : 0;
      if (typeof log === "function") {
        log(`ピッチ抽出: txreaper=${txCount}点 yin=${yinCount}点`);
      }
      const posMedian = (arr) => {
        const vals = Array.from(arr || []).filter((v) => v > 0).sort((a, b) => a - b);
        return vals.length ? vals[Math.floor(vals.length / 2)] : 0;
      };
      const txMed = frames ? posMedian(frames.ffx) : 0;
      const yinMed = yinFrames ? posMedian(yinFrames.ffx) : 0;
      const maxJumpRatio = (arr) => {
        const vals = Array.from(arr || []).filter((v) => v > 0);
        let maxR = 1;
        for (let i = 1; i < vals.length; i += 1) {
          const r = vals[i] > vals[i - 1] ? vals[i] / vals[i - 1] : vals[i - 1] / vals[i];
          if (r > maxR) maxR = r;
        }
        return maxR;
      };
      const txLooksSubharmonic = txMed > 0 && txMed < 85 && yinMed >= 92 && yinCount >= 4;
      const txLooksOctaveUp = txMed >= 165 && yinMed >= 70 && yinMed <= 145 && yinCount >= 4 && (txMed / yinMed) >= 1.75;
      const txHasShortSpike = yinCount >= 2 && txCount <= yinCount + 1
        && maxJumpRatio(frames && frames.ffx) > 1.16
        && maxJumpRatio(yinFrames && yinFrames.ffx) <= 1.12;
      const useYinForMandarin = !voiceConfirmMode && currentLanguage === "mandarin" && yinCount >= 4 && (yinCount >= txCount - 2 || txLooksSubharmonic);
      const best = (yinCount > txCount || txLooksSubharmonic || txLooksOctaveUp || txHasShortSpike || useYinForMandarin) ? yinFrames : frames;
      if (!best || countPositivePitch(best.ffx) < 2) {
        return null;
      }
      return best;
    };

    let frames = await tryAnalyze(primary);
    if (!frames && fallback && fallback !== primary && primary.length < fallback.length * 0.9) {
      frames = await tryAnalyze(fallback);
      if (frames) {
        fsignal = fallback;
        fstack = [[0, fsignal.length / SRATE]];
      }
    }

    if (slangStale()) {
      return;
    }

    if (!frames) {
      log("録音ピッチが取れませんでした");
      ffx = new Float32Array(0);
      fvs = new Float32Array(0);
      fen = new Float32Array(0);
      fxinterp = new Float32Array(0);
      fxstyle = [];
      autoSegments = [];
      dographs();
      el.status.textContent = "完了";
      if (playSfx) {
        playQuizVerdictSfx("miss");
      }
      if (testMode.active && testMode.running) {
        handleTestRecordingOutcome({ verdict: "miss", title: "声が小さかったかも" });
      }
      return;
    }

    if (slangStale()) {
      return;
    }

    ffx = frames.ffx;
    fvs = frames.fvs;
    fen = frames.fen;
    if ((!fsignal || !fsignal.length) && primary && primary.length) {
      fsignal = primary;
      fstack = [[0, fsignal.length / SRATE]];
    }
    autoSegments = computeEnergySegmentsForSignal(fsignal, SRATE);
    autoSegmentsDirty = true;
    fxinterpolate();
    fxstylise();
    const recWord = referenceDrawWord || currentPracticeWord;
    const recTones = getWordTones(recWord);
    const recToneParam = recTones.length >= 2 ? recTones : getWordTone(recWord);
    const recPoints = collectRecordedPitchPoints();
    const recYellow = recPoints.map((p) => p.freq).filter((f) => f > 0);
    const shouldCalibrate = !testMode.active || !(loadAutoVoiceProfile().midHz > 0);
    const autoCal = shouldCalibrate
      ? updateAutoVoiceFromRecording(recYellow, recToneParam, recPoints)
      : { updated: false, isFirstSeed: false, midHz: loadAutoVoiceProfile().midHz };
    if (autoCal && autoCal.midHz > 0 && !testMode.active) {
      if (autoSyncPracticeGender(autoCal.midHz) && referenceDrawWord && typeof seedInstantReferencePreview === "function") {
        seedInstantReferencePreview(referenceDrawWord);
      }
    }
    analyzingRecording = false;
    if (el.rec) {
      syncRecButtonDisplay();
    }
    dographs();
    ensureAudioBufferImmediate();
    const evaluatedResult = currentPitchAdviceResult();
    el.status.textContent = testMode.active
      ? `テスト (${testMode.index + 1}/${testMode.words.length})：${(evaluatedResult && evaluatedResult.title) || "判定完了"}`
      : (autoCal.isFirstSeed
        ? `声の高さを自動で合わせました（基準≈${Math.round(autoCal.midHz)}Hz）`
        : "完了");
    log(`録音ピッチ描画: ${countPositivePitch(ffx)}点`);
    if (playSfx) {
      playQuizVerdictSfx((evaluatedResult || {}).verdict || "miss");
    }
    if (testMode.active && testMode.running) {
      handleTestRecordingOutcome(evaluatedResult);
    } else if (!testMode.active) {
      const verdictVal = (evaluatedResult && evaluatedResult.verdict) || "miss";
      const targetHanzi = (recWord && recWord.hanzi) || "";
      const checkMode = (typeof getWordTones === "function" && recWord && getWordTones(recWord).length >= 2) ? "double" : "single";
      void recordPronunciationUsage({
        action: "check",
        language: currentLanguage,
        mode: checkMode,
        targetText: targetHanzi,
        passed: verdictVal === "match",
        score: verdictVal === "match" ? 100 : (verdictVal === "close" ? 50 : 0)
      });
    }
  } catch (error) {
    analyzingRecording = false;
    if (el.rec) {
      syncRecButtonDisplay();
    }
    el.status.textContent = "完了";
    log(`録音解析失敗: ${error && error.message ? error.message : error}`);
    dographs();
    if (testMode.active && testMode.running) {
      handleTestRecordingOutcome({ verdict: "miss", title: "判定エラー" });
    }
  }
}

function updatePlaybackMarker() {
  if (!playing || !audioBuf) {
    return;
  }
  const activeOut = playActiveCtx || context;
  const elapsed = activeOut.currentTime - playStart;
  playMarkerTime = playAt + elapsed;
  if (playMarkerTime > audioBuf.duration) {
    playMarkerTime = null;
    return;
  }
  dographs();
  if (el.play) {
    playMarkerRAF = requestAnimationFrame(updatePlaybackMarker);
  }
}

function startBtn() {
  if (recording) {
    stopRecording();
    return;
  }
  if (testMode.active && testMode.running) {
    return;
  }
  if (testMode.active) {
    if (pronunciationQuota.enabled && !pronunciationQuota.testAllowed) {
      openUpgradeModal("test_paid_only");
      return;
    }
  } else if (pronunciationQuota.enabled && !pronunciationQuota.allowed) {
    openUpgradeModal("daily_limit");
    return;
  }
  clearMicError();
  yellowSlangSeq += 1;
  stopPracticeAudio();
  stopQuizVerdictSfx();
  // モバイルSafariはユーザータップ直後に getUserMedia を呼ばないと許可ダイアログが出ないため、
  // await を挟まず同期呼び出し内でマイク取得と AudioContext.resume を同時開始する。
  forceRecordAudioSession();
  createContext();
  const resumePromise = (context && context.state === "suspended" && context.resume)
    ? context.resume().catch(() => {})
    : Promise.resolve();
  const micPromise = openRecordMicStream();
  armQuizSfxFromGesture();
  if (testMode.active) {
    startTestRun(micPromise, resumePromise);
    return;
  }
  startRecording(micPromise, resumePromise);
}

if (el.rec) {
  bindRecordStart();
} else {
  console.error('[DEBUG] 録音ボタン(el.rec)が見つかりません');
}

const btnPlayMine = document.getElementById("btnPlayMine");
const btnPlayRef = document.getElementById("btnPlayRef");
if (btnPlayMine) {
  btnPlayMine.onclick = () => playMyPronunciation();
}
if (btnPlayRef) {
  btnPlayRef.onclick = () => playReferencePronunciation();
}

if (el.reset) {
  el.reset.onclick = () => {
    if (!fsignal.length) {
      return;
    }
    fstack = [[0, fsignal.length / SRATE]];
    fxstylise();
    autoSegmentsDirty = true;
    dographs();
  };
}

if (el.zi) {
  el.zi.onclick = () => {
    const [start, end] = fstack[0];
    const span = end - start;
    fstack[0] = [start + span / 3, end - span / 3];
    dographs();
  };
}

if (el.zo) {
  el.zo.onclick = () => {
    const [start, end] = fstack[0];
    const span = end - start;
    const mid = (start + end) / 2;
    let newStart = mid - (1.5 * span) / 2;
    let newEnd = mid + (1.5 * span) / 2;
    newStart = Math.max(0, newStart);
    newEnd = Math.min(fsignal.length / SRATE, newEnd);
    fstack[0] = [newStart, newEnd];
    dographs();
  };
}

if (el.sl) {
  el.sl.onclick = () => {
    const [start, end] = fstack[0];
    const span = end - start;
    const newStart = Math.max(0, start - span);
    fstack[0] = [newStart, newStart + span];
    dographs();
  };
}

if (el.sr) {
  el.sr.onclick = () => {
    const [start, end] = fstack[0];
    const span = end - start;
    const maxTime = fsignal.length / SRATE;
    const newEnd = Math.min(maxTime, end + span);
    fstack[0] = [newEnd - span, newEnd];
    dographs();
  };
}

function resize() {
  if (el.w && el.p) {
    // 少し遅延させてCSSが適用された後にリサイズ
    setTimeout(() => {
      [el.w, el.p].forEach((canvas) => fitCanvas(canvas));
      dographs();
    }, 10);
  }
}

window.addEventListener("resize", resize);
// ページ読み込み完了後にリサイズ
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', resize);
} else {
  resize();
}
// 念のため、少し遅延させて再度リサイズ
setTimeout(resize, 100);

if (el.p) {
  el.p.addEventListener("click", (event) => {
    if (!manualMode || !fsignal.length) {
      return;
    }

    const rect = el.p.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (el.p.width / rect.width);
    const clickedTime = xToTime(x, el.p.width);
    let snapTime = clickedTime;

    if (pitchPoints.length) {
      let bestDiff = Infinity;
      let bestTime = snapTime;
      pitchPoints.forEach((point) => {
        const diff = Math.abs(point.time - snapTime);
        if (diff < bestDiff) {
          bestDiff = diff;
          bestTime = point.time;
        }
      });
      if (bestDiff <= MANUAL_SEG_PROXIMITY) {
        snapTime = bestTime;
      }
    }

    const sampleIndex = Math.round(Math.max(0, Math.min(fsignal.length - 1, snapTime * SRATE)));

    if (manualSegments.length && manualSegments[manualSegments.length - 1].end === null) {
      const active = manualSegments[manualSegments.length - 1];
      if (sampleIndex - active.start < SRATE * MANUAL_SEG_MIN_GAP) {
        manualSegments.pop();
      } else {
        active.end = sampleIndex;
      }
    } else {
      manualSegments.push({ start: sampleIndex, end: null });
    }

    syncSegmentControls();
    dographs();
  });
}

const PREROLL_MS = 120;
const POSTROLL_MS = 120;
const TRIM_MIN_THRESHOLD = 0.0002;
const TRIM_FACTORS = [0.02, 0.015, 0.01, 0.0075, 0.005, 0.0035, 0.0025, 0.0015];
const FALLBACK_ANALYSIS_SECONDS = 3;
const FALLBACK_MAX_SAMPLES = Math.floor(FALLBACK_ANALYSIS_SECONDS * SRATE);

function buildTrimThresholds(signal) {
  let peak = 0;
  for (let i = 0; i < signal.length; i += 1) {
    const value = Math.abs(signal[i]);
    if (value > peak) {
      peak = value;
    }
  }
  if (peak === 0) {
    return [];
  }
  const thresholds = [];
  TRIM_FACTORS.forEach((factor) => {
    let threshold = peak * factor;
    if (threshold < TRIM_MIN_THRESHOLD) {
      threshold = TRIM_MIN_THRESHOLD;
    }
    thresholds.push(threshold);
  });
  thresholds.push(TRIM_MIN_THRESHOLD * 0.5);
  return thresholds;
}

function trimSignal(signal) {
  const preSamples = Math.floor((PREROLL_MS / 1000) * SRATE);
  const postSamples = Math.floor((POSTROLL_MS / 1000) * SRATE);
  const length = signal.length;

  if (!length) {
    return { data: new Float32Array(0), leading: 0, trailing: 0, threshold: 0, fallback: false };
  }

  const thresholds = buildTrimThresholds(signal);
  if (!thresholds.length) {
    return {
      data: new Float32Array(signal),
      leading: 0,
      trailing: 0,
      threshold: TRIM_MIN_THRESHOLD,
      fallback: true
    };
  }

  for (const threshold of thresholds) {
    let start = 0;
    while (start < length && Math.abs(signal[start]) < threshold) {
      start += 1;
    }
    if (start >= length) {
      continue;
    }

    let end = length - 1;
    while (end > start && Math.abs(signal[end]) < threshold) {
      end -= 1;
    }

    start = Math.max(0, start - preSamples);
    end = Math.min(length - 1, end + postSamples);

    const trimmed = signal.subarray(start, end + 1);
    if (trimmed.length > 0) {
      return {
        data: new Float32Array(trimmed),
        leading: start,
        trailing: length - 1 - end,
        threshold,
        fallback: false
      };
    }
  }

  const fallbackData = new Float32Array(signal);
  return {
    data: new Float32Array(fallbackData.subarray(0, Math.min(FALLBACK_MAX_SAMPLES, fallbackData.length))),
    leading: 0,
    trailing: 0,
    threshold: thresholds[thresholds.length - 1] || TRIM_MIN_THRESHOLD,
    fallback: true
  };
}

function updateFromControls() {
  lockedFx.enabled = el.fxLock ? el.fxLock.checked : true;
  lockedFx.min = parseFloat(el.fxMin?.value || "0") || 0;
  lockedFx.max = Math.max(lockedFx.min + 10, parseFloat(el.fxMax?.value || "500") || 500);
  VST = parseFloat(el.voiceThresh?.value || "0.7");
  ENT = parseFloat(el.energyThresh?.value || "-35");
}

updateFromControls();
syncSegmentControls();
dographs();

// デバッグ: practiceGroupsの読み込み確認
if (typeof practiceGroups !== 'undefined') {
  console.log('[DEBUG] practiceGroups loaded:', practiceGroups.length, 'groups');
} else {
  console.error('[DEBUG] practiceGroups is not defined! Check if practiceData.js is loaded before app.js');
}

// 練習モードのトグル
if (el.practiceMode) {
  el.practiceMode.addEventListener('click', togglePracticeMode);
}

const graphTools = document.getElementById("graphTools");
const btnToggleGraphTools = document.getElementById("btnToggleGraphTools");
const btnToggleWaveform = document.getElementById("btnToggleWaveform");
const btnTogglePitchDots = document.getElementById("btnTogglePitchDots");
if (graphTools && btnToggleGraphTools) {
  btnToggleGraphTools.addEventListener("click", () => {
    const open = graphTools.classList.toggle("is-open");
    btnToggleGraphTools.textContent = open ? "操作を隠す" : "操作を表示";
  });
}

function syncWaveformPanel() {
  const graph = document.getElementById("wgraph");
  if (graph) {
    graph.classList.toggle("is-hidden", !waveformVisible);
  }
  if (btnToggleWaveform) {
    btnToggleWaveform.textContent = waveformVisible ? "波形を隠す" : "波形を表示";
  }
  if (waveformVisible) {
    resize();
  }
}

if (btnToggleWaveform) {
  btnToggleWaveform.addEventListener("click", () => {
    waveformVisible = !waveformVisible;
    syncWaveformPanel();
  });
}

if (btnTogglePitchDots) {
  btnTogglePitchDots.addEventListener("click", () => {
    pitchDotsVisible = !pitchDotsVisible;
    btnTogglePitchDots.textContent = pitchDotsVisible ? "点を隠す" : "点を表示";
    dographs();
  });
}

function syncPracticeModeButton() {
  if (!el.practiceMode) {
    return;
  }
  el.practiceMode.classList.toggle("active", practiceMode);
  el.practiceMode.classList.toggle("confirm", voiceConfirmMode);
  el.practiceMode.textContent = voiceConfirmMode ? "発声確認モード" : "練習モード";
}

function showPracticePanel() {
  el.practicePanel.style.display = "block";
  renderGroupTabs();
  renderPracticeWords();
  if (practiceGender) {
    prefetchGenderVoices();
  } else {
    el.status.textContent = "先に性別を選んでください";
  }
}

function enterPracticeMode() {
  practiceMode = true;
  voiceConfirmMode = false;
  waveformVisible = false;
  showPracticePanel();
  if (practiceGender) {
    el.status.textContent = "練習モード：単語を選んでください";
  }
  log("練習モード開始");
  syncPracticeModeButton();
  syncWaveformPanel();
}

function enterVoiceConfirmMode() {
  practiceMode = true;
  voiceConfirmMode = true;
  waveformVisible = false;
  showPracticePanel();
  if (practiceGender) {
    el.status.textContent = "発声確認モード：単語を選んで黄色線を確認";
  }
  log("発声確認モード開始");
  armQuizVerdictSfx();
  syncPracticeModeButton();
  syncWaveformPanel();
}

function exitPracticeMode() {
  practiceMode = false;
  voiceConfirmMode = false;
  waveformVisible = false;
  el.practicePanel.style.display = "none";
  el.status.textContent = "マイクから録音して解析します";
  currentPracticeWord = null;
  referenceDrawWord = null;
  log("練習モード終了");
  syncPracticeModeButton();
  syncWaveformPanel();
}

// 練習モード専用
function togglePracticeMode() {
  enterPracticeMode();
}

function clearPracticeSession() {
  fsignal = new Float32Array(0);
  ffx = new Float32Array(0);
  fvs = new Float32Array(0);
  fen = new Float32Array(0);
  fxinterp = new Float32Array(0);
  fxstyle = [];
  autoSegments = [];
  autoSegmentsDirty = true;
  fstack = [[0, 1]];
  refFsignal = new Float32Array(0);
  refFfx = new Float32Array(0);
  refFvs = new Float32Array(0);
  refFen = new Float32Array(0);
  refAutoSegments = [];
  referenceAudioBlob = null;
  currentPracticeWord = null;
  referenceDrawWord = null;
  audioBuf = null;
  userRecordingReady = false;
  stopPracticeAudio();
  dographs();
}

function applyPracticeGender(gender) {
  if (practiceGender === gender) {
    return;
  }
  practiceGender = gender;
  if (el.btnVoiceMale) {
    el.btnVoiceMale.classList.toggle("active", gender === "male");
  }
  if (el.btnVoiceFemale) {
    el.btnVoiceFemale.classList.toggle("active", gender === "female");
  }
  clearPracticeSession();
  syncActiveContourStore();
  tonePrefetchPromise = null;
  renderPracticeWords();
  log(gender === "male" ? "男声に切り替えました" : "女声に切り替えました");
  dographs();
  prefetchGenderVoices();
  if (voiceConfirmMode) {
    armQuizVerdictSfx();
  }
}

if (el.btnVoiceMale) {
  el.btnVoiceMale.addEventListener("click", () => applyPracticeGender("male"));
}
if (el.btnVoiceFemale) {
  el.btnVoiceFemale.addEventListener("click", () => applyPracticeGender("female"));
}

function autoSyncPracticeGender(impliedMid) {
  if (voiceConfirmMode || currentLanguage === "mandarin" || !(impliedMid > 0)) {
    return false;
  }
  const detected = impliedMid >= 145 ? "female" : "male";
  if (practiceGender === detected) {
    return false;
  }
  practiceGender = detected;
  if (el.btnVoiceMale) {
    el.btnVoiceMale.classList.toggle("active", detected === "male");
  }
  if (el.btnVoiceFemale) {
    el.btnVoiceFemale.classList.toggle("active", detected === "female");
  }
  syncActiveContourStore();
  tonePrefetchPromise = null;
  log(detected === "female"
    ? "女声と判別したため、次回のお手本ボイスも女声に自動切替しました"
    : "男声と判別したため、次回のお手本ボイスも男声に自動切替しました");
  prefetchGenderVoices({ silent: true });
  return true;
}

function startDefaultPractice() {
  currentGroupIndex = 0;
  const saved = typeof loadAutoVoiceProfile === "function" ? loadAutoVoiceProfile() : { midHz: null };
  const initialGender = saved && saved.midHz >= 145 ? "female" : "male";
  applyPracticeGender(initialGender);
  if (!practiceMode) {
    enterPracticeMode();
  } else {
    renderGroupTabs();
    renderPracticeWords();
  }
}

startDefaultPractice();

// グループタブのレンダリング
function singleGroupWordsLabel(group) {
  if (currentLanguage !== "cantonese" || !group || !Array.isArray(group.words) || !group.words.length) {
    return (group && group.name) || "";
  }
  const chars = group.words.map((w) => String(w && w.chinese ? w.chinese : ""));
  if (chars.length >= 8) {
    return `${chars.slice(0, 6).join("")}\n${chars.slice(6).join("")}`;
  }
  return chars.join("");
}

function renderGroupTabs() {
  if (!el.groupTabs) return;
  const groups = getActivePracticeGroups();
  if (!groups.length) {
    console.error('practiceGroups is not defined');
    return;
  }

  el.groupTabs.innerHTML = '';
  if (el.groupTabsRow2) {
    el.groupTabsRow2.innerHTML = '';
  }

  const makeTestBox = (rowKind) => {
    const box = document.createElement('div');
    box.className = 'group-test-box';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'group-test-btn';
    if (testMode.active && testMode.rowKind === rowKind) {
      btn.classList.add('active');
    }
    btn.textContent = 'テスト';
    btn.addEventListener('click', () => enterTestMode(rowKind));
    const timeEl = document.createElement('div');
    timeEl.className = 'group-test-time';
    timeEl.id = `testTimeRow${rowKind}`;
    timeEl.textContent = testMode.lastDurations[rowKind] != null
      ? formatTestDuration(testMode.lastDurations[rowKind])
      : '--.-秒';
    box.appendChild(btn);
    box.appendChild(timeEl);
    return box;
  };

  const row1Groups = groups.filter((g) => !(g && g.row === 2));
  if (row1Groups.length) {
    el.groupTabs.appendChild(makeTestBox(1));
    const label1 = document.createElement('span');
    label1.className = 'group-row-label';
    label1.textContent = '一単語';
    el.groupTabs.appendChild(label1);
  }

  const row2Groups = groups.filter((g) => g && g.row === 2);
  if (el.groupTabsRow2 && row2Groups.length) {
    el.groupTabsRow2.appendChild(makeTestBox(2));
    const label = document.createElement('span');
    label.className = 'group-row-label';
    label.textContent = '二単語';
    el.groupTabsRow2.appendChild(label);
  }

  groups.forEach((group, index) => {
    const tab = document.createElement('button');
    tab.className = 'group-tab';
    if (index === currentGroupIndex) {
      tab.classList.add('active');
    }
    const isRow2 = Boolean(group && group.row === 2);
    tab.textContent = isRow2 ? group.name : singleGroupWordsLabel(group);
    tab.addEventListener('click', () => {
      if (index === currentGroupIndex && !testMode.active) {
        return;
      }
      if (testMode.active) {
        exitTestMode({ silent: true });
      }
      currentGroupIndex = index;
      referenceRequestSeq += 1;
      stopPracticeAudio();
      currentPracticeWord = null;
      referenceDrawWord = null;
      referenceAudioBlob = null;
      refFsignal = new Float32Array(0);
      refFfx = new Float32Array(0);
      refFvs = new Float32Array(0);
      refFen = new Float32Array(0);
      refAutoSegments = [];
      if (currentLanguage === "mandarin" && practiceGender) {
        rebuildMandarinToneBands(practiceGender, index);
      }
      renderGroupTabs();
      renderPracticeWords();
      dographs();
    });

    if (el.groupTabsRow2 && group && group.row === 2) {
      el.groupTabsRow2.appendChild(tab);
    } else {
      el.groupTabs.appendChild(tab);
    }
  });
}

// 単語カードのレンダリング
function renderPracticeWords() {
  if (!el.practiceWords) return;
  const groups = getActivePracticeGroups();
  if (!groups.length) {
    console.error('practiceGroups is not defined');
    return;
  }
  
  el.practiceWords.innerHTML = '';
  syncTestTimerDom();

  // 現在選択中のグループのみ表示
  const currentGroup = groups[currentGroupIndex];
  if (!currentGroup) return;
  
  const group = currentGroup;
  // 最初の11個を1行に配置
  const shortWordsRow = document.createElement('div');
  shortWordsRow.className = 'practice-words-row';
  
  const shortWords = group.words.slice(0, Math.min(11, group.words.length));
  shortWords.forEach((word, wordIdx) => {
    const card = document.createElement('div');
    card.className = 'practice-card square';
    if (testMode.active && !testMode.finished && wordIdx === testMode.index) {
      card.classList.add('active');
    }
    // 言語に応じて表示を切り替え：北京語の時はpinyin、広東語の時はjyutping or japanese
    const subtitle = currentLanguage === 'mandarin' && word.pinyin 
      ? word.pinyin 
      : (word.jyutping || word.japanese || '');
    const tones = getWordTones(word);
    const toneLabel = toneLabelText(tones.length ? tones : getWordTone(word), word);
    const toneFontSize = tones.length >= 2 ? 16 : 24;
    const slangKatakana = currentLanguage !== 'mandarin' && typeof jyutpingToSlangKatakana === 'function'
      ? jyutpingToSlangKatakana(word.jyutping)
      : '';
    const setCardVar = (key, value) => {
      if (!card.style) return;
      if (typeof card.style.setProperty === 'function') {
        card.style.setProperty(key, value);
      } else {
        card.style[key] = value;
      }
    };
    const primaryTone = tones.length ? tones[0] : getWordTone(word);
    if (primaryTone != null) {
      const theme1 = toneColorThemeForLang(primaryTone);
      if (tones.length >= 2 && tones[1] != null && tones[1] !== primaryTone) {
        const theme2 = toneColorThemeForLang(tones[1]);
        setCardVar('--card-bg', `linear-gradient(90deg, ${theme1.cardBg} 0%, ${theme1.cardBg} 46%, ${theme2.cardBg} 54%, ${theme2.cardBg} 100%)`);
        setCardVar('--card-active-bg', `linear-gradient(90deg, ${theme1.activeBg} 0%, ${theme1.activeBg} 46%, ${theme2.activeBg} 54%, ${theme2.activeBg} 100%)`);
        setCardVar('--card-border', theme1.cardBorder);
        setCardVar('--card-hover-border', theme1.cardHover);
        setCardVar('--card-active-border', theme1.cardHover);
        setCardVar('--card-tone-color', theme1.label);
      } else {
        setCardVar('--card-bg', theme1.cardBg);
        setCardVar('--card-active-bg', theme1.activeBg);
        setCardVar('--card-border', theme1.cardBorder);
        setCardVar('--card-hover-border', theme1.cardHover);
        setCardVar('--card-active-border', theme1.cardHover);
        setCardVar('--card-tone-color', theme1.label);
      }
    }
    const testRes = testMode.active ? testMode.results[wordIdx] : null;
    const verdictBadge = testRes
      ? `<span class="practice-card-verdict ${testRes.verdict}">${testRes.verdict === "match" ? "○" : (testRes.verdict === "close" ? "△" : "✕")}</span>`
      : "";
    card.innerHTML = `
      ${verdictBadge}
      ${toneLabel ? `<div class="practice-card-tone" style="font-size:${toneFontSize}px">${toneLabel}</div>` : ""}
      <div class="practice-card-chinese">${word.chinese}</div>
      <div class="practice-card-jyutping">${subtitle}</div>
      ${slangKatakana ? `<div class="practice-card-katakana">${slangKatakana}</div>` : ""}
    `;
    
    if (!practiceGender) {
      card.classList.add("disabled");
    }

    card.addEventListener('click', async () => {
      if (testMode.active) {
        return;
      }
      if (!practiceGender) {
        el.status.textContent = "先に性別を選んでください";
        log("先に性別を選んでください");
        return;
      }
      console.log('[DEBUG] カードクリック:', word.chinese);
      clearMicError();
      document.querySelectorAll('.practice-card').forEach(c => c.classList.remove('active'));
      card.classList.add('active');
      currentPracticeWord = word;
      yellowSlangSeq += 1;
      stopPracticeAudio();
      // 他のawaitより先に AudioSession="playback" と再生用 AudioContext を起こす
      const pCtx = preparePlaybackAudioFromGesture();
      armQuizSfxFromGesture();
      if (pCtx && pCtx.state !== "running" && pCtx.resume) {
        try {
          await pCtx.resume();
        } catch (err) {
          /* noop */
        }
      }
      
      // 古い録音データをクリア
      fsignal = new Float32Array(0);
      ffx = new Float32Array(0);
      fvs = new Float32Array(0);
      fen = new Float32Array(0);
      fxinterp = new Float32Array(0);
      fxstyle = [];
      autoSegments = [];
      autoSegmentsDirty = true;
      fstack = [[0, 1]];
      userRecordingReady = false;
      seedInstantReferencePreview(word);

      log(`新しい単語を選択: ${word.chinese} - 録音データをクリア`);
      
      try {
        await generateAndPlayReference(practiceSpeakText(word), word);
        if (voiceConfirmMode && currentLanguage !== "mandarin") {
          await applyYellowFromSlangMp3(word, currentGroupIndex);
        }
      } catch (error) {
        console.error('[DEBUG] generateAndPlayReferenceエラー:', error);
        log(`エラー: ${error.message}`);
        el.status.textContent = `エラー: ${error.message}`;
      }
    });
    
    shortWordsRow.appendChild(card);
  });
  
  el.practiceWords.appendChild(shortWordsRow);
}

// -------------------- Text-to-Speech Integration --------------------
// Web Speech APIを使用して音声を再生（APIキー不要）
async function playAudioWithWebSpeechAPI(text) {
  return new Promise((resolve, reject) => {
    if (!('speechSynthesis' in window)) {
      reject(new Error('Web Speech API is not supported'));
      return;
    }

    // 言語コードを設定
    const langCode = currentLanguage === 'mandarin' ? 'zh-CN' : 'zh-HK';
    
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = langCode;
    utterance.rate = 1.0;
    utterance.pitch = practiceGender === "male" ? 0.7 : 1.15;
    utterance.volume = 1.0;

    utterance.onstart = () => {
      console.log('[DEBUG] Web Speech API: 音声再生開始');
      log("参考音声を再生中（Web Speech API）");
    };

    utterance.onend = () => {
      console.log('[DEBUG] Web Speech API: 音声再生完了');
      log("参考音声の再生完了");
      resolve();
    };

    utterance.onerror = (error) => {
      console.error('[DEBUG] Web Speech APIエラー:', error);
      log(`音声再生エラー: ${error.error || 'Unknown error'}`);
      reject(error);
    };

    // 音声合成を開始
    window.speechSynthesis.speak(utterance);
  });
}

// Web Speech APIを使用して音声を録音し、Blobを生成（APIキー不要）
async function generateAudioWithWebSpeechAPI(text) {
  return new Promise((resolve, reject) => {
    if (!('speechSynthesis' in window)) {
      reject(new Error('Web Speech API is not supported'));
      return;
    }

    // AudioContextを作成して音声を録音
    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const mediaStreamDestination = audioContext.createMediaStreamDestination();
    const mediaRecorder = new MediaRecorder(mediaStreamDestination.stream, {
      mimeType: 'audio/webm;codecs=opus'
    });
    
    const audioChunks = [];
    
    mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        audioChunks.push(event.data);
      }
    };
    
    mediaRecorder.onstop = async () => {
      try {
        const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });
        console.log('[DEBUG] Web Speech API: 音声Blob生成成功:', audioBlob.size, 'bytes');
        
        // WebMをWAVに変換（またはそのまま使用）
        // まず、AudioContextでデコードしてFloat32Arrayに変換
        const arrayBuffer = await audioBlob.arrayBuffer();
        const decodedAudio = await audioContext.decodeAudioData(arrayBuffer);
        const audioData = new Float32Array(decodedAudio.getChannelData(0));
        
        // WAV形式のBlobに変換
        const wavBlob = float32ArrayToWav(audioData, audioContext.sampleRate);
        console.log('[DEBUG] Web Speech API: WAV変換成功:', wavBlob.size, 'bytes');
        
        resolve(wavBlob);
      } catch (error) {
        console.error('[DEBUG] Web Speech API: Blob変換エラー:', error);
        reject(error);
      }
    };
    
    mediaRecorder.onerror = (error) => {
      console.error('[DEBUG] Web Speech API: 録音エラー:', error);
      reject(error);
    };

    // 言語コードを設定
    const langCode = currentLanguage === 'mandarin' ? 'zh-CN' : 'zh-HK';
    
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = langCode;
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    // 音声合成の出力をMediaStreamDestinationに接続
    // 注意: Web Speech APIは直接MediaStreamに接続できないため、
    // 別の方法で録音する必要があります
    
    // 一時的な解決策: 音声を再生しながら、システムの音声出力を録音
    // これはブラウザの制限により難しいため、別のアプローチを取ります
    
    // より簡単な方法: AudioContextのcreateMediaStreamSourceを使用
    // しかし、Web Speech APIの出力を直接取得することはできません
    
    // 代替案: 音声を再生し、ユーザーに録音してもらう
    // または、Google TTS APIを使用する必要がある
    
    // とりあえず、音声を再生してから、録音されたデータを返す
    utterance.onstart = () => {
      console.log('[DEBUG] Web Speech API: 音声再生開始');
      log("参考音声を再生中（Web Speech API）");
      // 録音を開始
      mediaRecorder.start();
    };

    utterance.onend = () => {
      console.log('[DEBUG] Web Speech API: 音声再生完了');
      log("参考音声の再生完了");
      // 録音を停止
      setTimeout(() => {
        mediaRecorder.stop();
      }, 100);
    };

    utterance.onerror = (error) => {
      console.error('[DEBUG] Web Speech APIエラー:', error);
      log(`音声再生エラー: ${error.error || 'Unknown error'}`);
      mediaRecorder.stop();
      reject(error);
    };

    // 音声合成を開始
    window.speechSynthesis.speak(utterance);
  });
}

// Float32ArrayをWAV Blobに変換
function float32ArrayToWav(float32Array, sampleRate) {
  const length = float32Array.length;
  const buffer = new ArrayBuffer(44 + length * 2);
  const view = new DataView(buffer);
  
  // WAVヘッダー
  const writeString = (offset, string) => {
    for (let i = 0; i < string.length; i++) {
      view.setUint8(offset + i, string.charCodeAt(i));
    }
  };
  
  writeString(0, 'RIFF');
  view.setUint32(4, 36 + length * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, length * 2, true);
  
  // 音声データ
  let offset = 44;
  for (let i = 0; i < length; i++) {
    const sample = Math.max(-1, Math.min(1, float32Array[i]));
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7FFF, true);
    offset += 2;
  }
  
  return new Blob([buffer], { type: 'audio/wav' });
}

const VOICE_DB_NAME = "practice-voices";
const VOICE_STORE = "voices";

function voiceCacheKey(text, gender = practiceGender, pinyinPh) {
  return `${gender || "none"}:${currentLanguage}:${text}:${pinyinPh || ""}:v4`;
}

function getTtsVoice(gender = practiceGender) {
  const voiceGender = gender === "male" ? "male" : "female";
  if (currentLanguage === "mandarin") {
    return {
      languageCode: "cmn-CN",
      name: voiceGender === "male" ? "cmn-CN-Standard-B" : "cmn-CN-Standard-A",
      ssmlGender: voiceGender === "male" ? "MALE" : "FEMALE"
    };
  }
  return {
    languageCode: "yue-HK",
    name: voiceGender === "male" ? "yue-HK-Standard-B" : "yue-HK-Standard-C",
    ssmlGender: voiceGender === "male" ? "MALE" : "FEMALE"
  };
}

function openVoiceDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(VOICE_DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(VOICE_STORE)) {
        db.createObjectStore(VOICE_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function loadVoiceBlob(key) {
  const db = await openVoiceDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(VOICE_STORE, "readonly");
    const request = tx.objectStore(VOICE_STORE).get(key);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
  });
}

async function saveVoiceBlob(key, blob) {
  const db = await openVoiceDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(VOICE_STORE, "readwrite");
    tx.objectStore(VOICE_STORE).put(blob, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getOrFetchPracticeAudio(text, gender = practiceGender, pinyinPh) {
  if (!gender) {
    return null;
  }
  const key = voiceCacheKey(text, gender, pinyinPh);
  try {
    const cached = await loadVoiceBlob(key);
    if (cached) {
      return cached;
    }
  } catch (error) {
    log(`音声キャッシュ読み込み失敗: ${text}`);
  }
  const blob = await generateCantoneseAudio(text, gender, null, pinyinPh);
  if (blob) {
    try {
      await saveVoiceBlob(key, blob);
    } catch (error) {
      log(`音声キャッシュ保存失敗: ${text}`);
    }
  }
  return blob;
}

// サーバーサイド TTS API (/api/pronunciation-tts) を使用して音声Blobを生成
async function generateCantoneseAudio(text, gender = practiceGender, speakingRate, pinyinPh) {
  console.log('[DEBUG] generateCantoneseAudio開始:', text, '言語:', currentLanguage, '性別:', gender);
  const rate = speakingRate == null
    ? (currentLanguage === "mandarin" ? 1.0 : (gender === "male" ? 0.8 : 1.0))
    : speakingRate;

  try {
    console.log('[DEBUG] TTS APIリクエスト送信...');
    const response = await fetch(PRONUNCIATION_TTS_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        text,
        language: currentLanguage,
        gender,
        speakingRate: rate,
        pinyinPh: pinyinPh || ""
      })
    });

    console.log('[DEBUG] TTS APIレスポンス:', response.status, response.statusText);

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[DEBUG] TTS API Error:', errorText);
      log(`TTS APIエラー: ${response.status}。Web Speech APIを使用します。`);
      return null;
    }

    const data = await response.json();
    console.log('[DEBUG] TTS APIレスポンスデータ:', data);

    if (!data.audioContent) {
      console.error('[DEBUG] audioContentがありません');
      return null;
    }

    const audioBytes = Uint8Array.from(atob(data.audioContent), c => c.charCodeAt(0));
    const audioBlob = new Blob([audioBytes], { type: 'audio/mp3' });

    console.log('[DEBUG] 音声Blob生成成功:', audioBlob.size, 'bytes');
    log(`音声生成成功（Google TTS API）: ${text}`);
    return audioBlob;
  } catch (error) {
    console.error('[DEBUG] 音声生成エラー:', error);
    log(`音声生成エラー: ${error.message}。Web Speech APIを使用します。`);
    return null;
  }
}

function getDecodeAudioContext() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!decodeAudioCtx || decodeAudioCtx.state === "closed") {
    decodeAudioCtx = new Ctx();
  }
  return decodeAudioCtx;
}

function stopPracticeAudio() {
  const hadHtml = !!practiceAudioEl;
  const hadNode = !!practiceAudioNode;
  if (practiceAudioNode) {
    try {
      practiceAudioNode.stop();
    } catch (error) {
      /* noop */
    }
    practiceAudioNode = null;
  }
  if (practiceAudioEl) {
    try {
      practiceAudioEl.pause();
    } catch (error) {
      /* noop */
    }
    practiceAudioEl = null;
  }
  if ((hadHtml || hadNode) && el && el.status && /再生中/.test(el.status.textContent || "")) {
    el.status.textContent = "再生を停止しました";
  }
}

async function playBlobViaWebAudio(blob, label) {
  forcePlaybackAudioSession();
  const pCtx = getPlaybackAudioContext();
  if (!pCtx) {
    return false;
  }
  if (pCtx.state !== "running" && pCtx.resume) {
    try {
      await pCtx.resume();
    } catch (err) {
      /* noop */
    }
  }
  const bytes = await blob.slice().arrayBuffer();
  let buffer = null;
  try {
    buffer = await decodeWithAudioContext(pCtx, bytes.slice(0));
  } catch (err) {
    buffer = null;
  }
  stopPracticeAudio();
  if (pCtx.state !== "running" && pCtx.resume) {
    try {
      await pCtx.resume();
    } catch (err) {
      /* noop */
    }
  }
  el.status.textContent = `${label}を再生中...`;

  let waStarted = false;
  if (buffer && pCtx.state === "running") {
    const gain = pCtx.createGain();
    gain.gain.value = 1;
    const src = pCtx.createBufferSource();
    src.buffer = buffer;
    src.connect(gain);
    gain.connect(pCtx.destination);
    practiceAudioNode = src;
    try {
      const waDone = new Promise((resolve) => {
        src.onended = () => {
          if (practiceAudioNode === src) practiceAudioNode = null;
          resolve(true);
        };
      });
      src.start(0);
      waStarted = true;
      log(`${label}を再生中（wa）`);
      await waDone;
      return true;
    } catch (err) {
      practiceAudioNode = null;
      waStarted = false;
    }
  }

  // WebAudio が使えない環境のみ HTMLAudio で1系統だけ再生する
  const audioUrl = URL.createObjectURL(blob);
  const audio = new Audio(audioUrl);
  audio.volume = 1;
  practiceAudioEl = audio;
  const htmlOk = await audio.play().then(() => true).catch(() => false);
  if (!htmlOk) {
    URL.revokeObjectURL(audioUrl);
    practiceAudioEl = null;
    return false;
  }
  log(`${label}を再生中（html）`);
  await new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      URL.revokeObjectURL(audioUrl);
      if (practiceAudioEl === audio) practiceAudioEl = null;
      resolve();
    };
    audio.onended = finish;
    audio.onerror = finish;
  });
  return true;
}

function playPracticeBlob(blob, label) {
  stopPracticeAudio();
  if (!blob) {
    return Promise.resolve(false);
  }
  // 解析awaitのあとでも鳴るよう、常に録音と同じ WebAudio 経路を使う
  return playBlobViaWebAudio(blob, label);
}

// Blobを解析してFloat32Arrayに変換
async function analyzeBlobAudio(audioBlob) {
  try {
    const arrayBuffer = await audioBlob.slice().arrayBuffer();
    const audioContext = getDecodeAudioContext();
    // decodeAudioData does not require a running AudioContext; awaiting resume()
    // without a user gesture stalls indefinitely under browser autoplay policies.
    const audioData = await decodeWithAudioContext(audioContext, arrayBuffer);
    return new Float32Array(audioData.getChannelData(0));
  } catch (error) {
    console.error('音声解析エラー:', error);
    return null;
  }
}

function countPositivePitch(fxArr) {
  if (!fxArr || !fxArr.length) {
    return 0;
  }
  let count = 0;
  for (let i = 0; i < fxArr.length; i += 1) {
    if (fxArr[i] > 0) {
      count += 1;
    }
  }
  return count;
}

async function applyReferenceAnalysis(audioData, requestId, options) {
  if (!audioData || requestId !== referenceRequestSeq) {
    return false;
  }
  const silentUpdate = Boolean(options && options.silentUpdate);
  let frames;
  if (currentLanguage === "mandarin") {
    frames = await analyzeAudioToFrames(audioData);
    if (requestId !== referenceRequestSeq) {
      return false;
    }
  } else {
    frames = await analyzeCantoneseReferenceBest(audioData, practiceGender);
    if (requestId !== referenceRequestSeq) {
      return false;
    }
  }
  const minPitch = currentLanguage === "mandarin" && getWordTone(currentPracticeWord) === 0 ? 1 : 2;
  if (!frames || !frames.ffx || countPositivePitch(frames.ffx) < minPitch) {
    return false;
  }

  refFsignal = audioData;
  // In practice mode, keep the instant canonical preview points locked so the curve never twitches after audio loads
  if (!silentUpdate) {
    refFfx = frames.ffx;
    refFvs = frames.fvs;
    refFen = frames.fen;
    refAutoSegments = computeEnergySegmentsForSignal(refFsignal, SRATE);
    if (fsignal.length === 0) {
      fstack = [[0, audioData.length / SRATE]];
    }
    referenceDrawWord = currentPracticeWord;
    dographs();
  } else if (fsignal.length === 0) {
    fstack = [[0, audioData.length / SRATE]];
  }
  return true;
}

// 参考音声を生成して再生（Google TTS APIを使用）
async function generateAndPlayReference(chineseText, word) {
  if (!practiceGender) {
    el.status.textContent = "先に性別を選んでください";
    return;
  }
  const requestId = ++referenceRequestSeq;
  const targetWord = word || currentPracticeWord;
  const cacheKey = `${practiceGender}:${chineseText}:${currentLanguage}:${isMultiSyllableWord(targetWord) ? 2 : 1}`;
  console.log('[DEBUG] generateAndPlayReference開始:', chineseText);
  log(`参考音声を生成中: ${chineseText}`);
  el.status.textContent = "参考音声を生成中...";

  try {
    console.log('[DEBUG] generateCantoneseAudio呼び出し...');
    const audioBlob = await getOrFetchPracticeAudio(chineseText, practiceGender, targetWord && targetWord.pinyinPh);
    console.log('[DEBUG] generateCantoneseAudio完了:', audioBlob);

    if (audioBlob) {
      referenceAudioBlob = audioBlob;
      log("音声生成成功: " + chineseText);
      const cached = refAnalysisCache[cacheKey];
      const playReferenceAudio = !(voiceConfirmMode && currentLanguage !== "mandarin");
      let playPromise = null;
      if (playReferenceAudio && requestId === referenceRequestSeq && !voiceConfirmMode && currentLanguage !== "mandarin") {
        // Start audio playback right away in practice mode without waiting for heavy FFT/YIN analysis
        createContext();
        if (context && context.state === "suspended" && context.resume) {
          await context.resume();
        }
        if (requestId === referenceRequestSeq) {
          playPromise = playPracticeBlob(audioBlob, chineseText || "参考音声");
        }
      }

      const alreadyDrawnInPractice = !voiceConfirmMode && currentLanguage !== "mandarin" && referenceDrawWord === targetWord && refFfx && refFfx.length >= 2;
      if (cached && requestId === referenceRequestSeq) {
        refFsignal = cached.audioData;
        if (!alreadyDrawnInPractice) {
          refFfx = cached.frames.ffx;
          refFvs = cached.frames.fvs;
          refFen = cached.frames.fen;
          refAutoSegments = cached.autoSegments;
          referenceDrawWord = currentPracticeWord;
          dographs();
        }
        if (fsignal.length === 0 && cached.audioData && cached.audioData.length) {
          fstack = [[0, cached.audioData.length / SRATE]];
        }
        el.status.textContent = "参考音声の解析完了（データ生成済み）";
      } else {
        const audioData = await analyzeBlobAudio(audioBlob);
        if (requestId === referenceRequestSeq) {
          const ok = await applyReferenceAnalysis(audioData, requestId, { silentUpdate: alreadyDrawnInPractice });
          if (ok) {
            refAnalysisCache[cacheKey] = {
              audioData,
              frames: { ffx: refFfx, fvs: refFvs, fen: refFen },
              autoSegments: refAutoSegments
            };
            el.status.textContent = "参考音声の解析完了（データ生成済み）";
            log("参考音声を赤色で描画完了");
          } else {
            if (!alreadyDrawnInPractice) {
              dographs();
            }
            el.status.textContent = "参考音声の解析に失敗しました";
          }
        }
      }
      if (playReferenceAudio && requestId === referenceRequestSeq) {
        if (!playPromise) {
          createContext();
          if (context && context.state === "suspended" && context.resume) {
            await context.resume();
          }
          playPromise = playPracticeBlob(audioBlob, chineseText || "参考音声");
        }
        const played = await playPromise;
        if (played) {
          el.status.textContent = "参考音声の再生完了";
        } else {
          el.status.textContent = "参考音声の再生に失敗しました";
          log("参考音声の再生に失敗しました");
        }
      }
    } else if (!voiceConfirmMode || currentLanguage === "mandarin") {
      console.log('[DEBUG] Web Speech APIを使用して音声を再生...');
      el.status.textContent = "参考音声を再生中（Web Speech API）...";
      log("注意: Web Speech APIでは波形解析ができません。波形を表示するには、有効なGoogle TTS APIキーが必要です。");
      
      try {
        await playAudioWithWebSpeechAPI(chineseText);
        el.status.textContent = "参考音声の再生が完了しました（波形解析は利用できません）";
        log("参考音声の再生完了（Web Speech API）。波形を表示するには、Google TTS APIキーを設定してください。");
      } catch (webSpeechError) {
        console.error('[DEBUG] Web Speech APIエラー:', webSpeechError);
        log(`音声再生エラー: ${webSpeechError.message}`);
        el.status.textContent = `音声再生エラー: ${webSpeechError.message}`;
      }
    }
  } catch (error) {
    console.error('参考音声生成エラー:', error);
    log(`参考音声生成エラー: ${error.message}`);
    el.status.textContent = "参考音声生成エラー";
  }
}

// -------------------- Language Toggle Event Listeners --------------------
// 言語切り替えボタン
function switchPracticeLanguage(lang) {
  if (currentLanguage === lang) {
    return;
  }
  if (testMode.active) {
    exitTestMode({ silent: true });
  }
  currentLanguage = lang;
  currentGroupIndex = 0;
  syncPitchGraphHeight();
  if (el.btnCantonese) {
    el.btnCantonese.classList.toggle("active", lang === "cantonese");
  }
  if (el.btnMandarin) {
    el.btnMandarin.classList.toggle("active", lang === "mandarin");
  }
  log(lang === "mandarin" ? "言語を北京語に切り替えました" : "言語を広東語に切り替えました");
  syncActiveContourStore();
  tonePrefetchPromise = null;
  clearPracticeSession();
  renderGroupTabs();
  renderPracticeWords();
  dographs();
  if (practiceMode && practiceGender) {
    prefetchGenderVoices();
  }
}

if (el.btnCantonese) {
  el.btnCantonese.addEventListener("click", () => switchPracticeLanguage("cantonese"));
}
if (el.btnMandarin) {
  el.btnMandarin.addEventListener("click", () => switchPracticeLanguage("mandarin"));
}

// 検証用: ?debug=1 付与時のみ録音波形とピッチ点を保存するボタンを表示
(function installDebugSaveButton() {
  if (typeof window === "undefined" || !window.location || !String(window.location.search || "").includes("debug=1")) {
    return;
  }
  const encodeWav = (samples, sampleRate) => {
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(buffer);
    const writeStr = (off, str) => { for (let i = 0; i < str.length; i += 1) view.setUint8(off + i, str.charCodeAt(i)); };
    writeStr(0, "RIFF"); view.setUint32(4, 36 + samples.length * 2, true);
    writeStr(8, "WAVEfmt "); view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    writeStr(36, "data"); view.setUint32(40, samples.length * 2, true);
    for (let i = 0; i < samples.length; i += 1) {
      const v = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
    }
    return new Blob([buffer], { type: "audio/wav" });
  };
  const download = (blob, name) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  const btn = document.createElement("button");
  btn.textContent = "検証データ保存";
  btn.style.cssText = "position:fixed;right:14px;bottom:56px;z-index:9999;padding:10px 14px;border-radius:999px;border:0;background:#111;color:#fff;font-weight:700;cursor:pointer";
  btn.onclick = () => {
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    if (typeof fsignal !== "undefined" && fsignal && fsignal.length) {
      download(encodeWav(fsignal, SRATE), `recording-${stamp}.wav`);
    }
    const points = (typeof collectRecordedPitchPoints === "function" ? collectRecordedPitchPoints() : [])
      .map((p) => ({ time: p.originalTime != null ? p.originalTime : p.time, freq: Math.round(p.freq * 10) / 10 }));
    const frames = (typeof ffx !== "undefined" && ffx) ? Array.from(ffx).map((f) => Math.round(f)) : [];
    download(new Blob([JSON.stringify({ sampleRate: SRATE, points, frames }, null, 2)], { type: "application/json" }), `pitch-${stamp}.json`);
  };
  document.body.appendChild(btn);
})();

if (typeof document !== "undefined" && document.fonts) {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => { void initPronunciationQuota(); });
  } else {
    void initPronunciationQuota();
  }
  const redrawForRoundedFonts = () => {
    if (typeof dographs === "function") {
      dographs();
    }
  };
  try {
    const sample = "012345一声二三四五六軽声語目あなたの発音基準おしい！ここを直してみようバッチリ";
    Promise.all([
      document.fonts.load('500 24px "M PLUS Rounded 1c"', sample),
      document.fonts.load('700 38px "M PLUS Rounded 1c"', sample),
      document.fonts.load('800 34px "M PLUS Rounded 1c"', sample),
      document.fonts.load('700 38px "Chiron GoRound TC"', sample)
    ]).then(redrawForRoundedFonts).catch(() => {});
    if (document.fonts.ready) {
      document.fonts.ready.then(redrawForRoundedFonts).catch(() => {});
    }
    if (typeof document.fonts.addEventListener === "function") {
      document.fonts.addEventListener("loadingdone", redrawForRoundedFonts);
    }
  } catch (err) {}
}
