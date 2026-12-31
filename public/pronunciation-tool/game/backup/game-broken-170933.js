/* ================== ゲーム設定 ================== */
const GAME_CONFIG = {
  GAME_DURATION: 60, // 60秒
  WALL_SPEED: 0.006, // ベルトコンベアの速度（進行度/フレーム）
  WALL_SPAWN_INTERVAL: 10000, // 壁の生成間隔（ミリ秒）- 長めに
  SHAPE_SIZE: 80, // オブジェクトのサイズ
  OBJECT_Y_POSITION: 0.75, // オブジェクトのY位置（画面高さの比率）- 手前（下）
  SPEECH_TIMEOUT: 3000, // 音声認識タイムアウト
  COMBO_TIMEOUT: 5000, // コンボのタイムアウト
  PERSPECTIVE_SCALE_MIN: 0.3, // 遠くにあるときの最小スケール
  PERSPECTIVE_SCALE_MAX: 1.0, // 手前に来たときの最大スケール
  BELT_ANGLE: 15, // ベルトコンベアの角度（度）
  COLLISION_ZONE: 0.75, // 衝突判定の位置（進行度）
  REVERSE_DISTANCE: 0.5, // ベルトコンベアが後退する距離（進行度の半分）
  REVERSE_SPEED: 0.015 // ベルトコンベアの後退速度
};

/* ================== グローバル変数 ================== */
let gameState = {
  screen: 'start', // 'start', 'game', 'result'
  language: 'cantonese', // 'cantonese' or 'mandarin'
  level: 1, // 1, 2, 3
  score: 0,
  timeRemaining: GAME_CONFIG.GAME_DURATION,
  combo: 0,
  maxCombo: 0,
  correctCount: 0,
  totalAttempts: 0,
  isPlaying: false,
  isPaused: false
};

// ベルトコンベアの状態
let beltState = {
  progress: 0, // ベルトコンベア全体の進行度（前進すると増える）
  isReversing: false, // ベルトが後退中か
  speed: GAME_CONFIG.WALL_SPEED, // 現在の速度
  animationOffset: 0 // アニメーション用のオフセット
};

let walls = []; // 画面上の壁の配列
let currentObject = null; // 中央のオブジェクト
let animationFrameId = null;
let gameTimer = null;

// デバッグ用
let speechStartTime = null; // 音声認識開始時刻
let wallSpawnTimer = null;

// カメラとメディア関連
let cameraStream = null;
let mediaRecorder = null;
let recordedChunks = [];
let recordedVideoBlob = null;
let canvasStream = null;

// Canvas関連
let canvas = null;
let ctx = null;

// 音声認識関連
let recognition = null;
let isRecognizing = false;

// DOM要素
const elements = {
  // スタート画面
  startScreen: null,
  cameraPreview: null,
  languageBtns: null,
  levelBtns: null,
  startGameBtn: null,
  
  // ゲーム画面
  gameScreen: null,
  gameCamera: null,
  gameCanvas: null,
  scoreValue: null,
  timerValue: null,
  comboDisplay: null,
  comboValue: null,
  micButton: null,
  recordingIndicator: null,
  wallInfo: null,
  wallText: null,
  wallPronunciation: null,
  feedback: null,
  countdown: null,
  recordingBadge: null,
  
  // 結果画面
  resultScreen: null,
  finalScore: null,
  accuracyRate: null,
  maxCombo: null,
  rankValue: null,
  videoPreview: null,
  recordedVideo: null,
  downloadVideoBtn: null,
  shareVideoBtn: null,
  retryBtn: null,
  backToMenuBtn: null
};

/* ================== デバッグ表示更新 ================== */
function updateDebug(field, value, className = '') {
  const debugElements = {
    status: document.getElementById('debugStatus'),
    interim: document.getElementById('debugInterim'),
    final: document.getElementById('debugFinal'),
    time: document.getElementById('debugTime'),
    result: document.getElementById('debugResult')
  };
  
  const element = debugElements[field];
  if (element) {
    element.textContent = value;
    element.className = 'debug-value' + (className ? ' ' + className : '');
  }
}

/* ================== 初期化 ================== */
function init() {
  // DOM要素の取得
  elements.startScreen = document.getElementById('startScreen');
  elements.cameraPreview = document.getElementById('cameraPreview');
  elements.languageBtns = document.querySelectorAll('.language-btn');
  elements.levelBtns = document.querySelectorAll('.level-btn');
  elements.startGameBtn = document.getElementById('startGameBtn');
  
  elements.gameScreen = document.getElementById('gameScreen');
  elements.gameCamera = document.getElementById('gameCamera');
  elements.gameCanvas = document.getElementById('gameCanvas');
  elements.scoreValue = document.getElementById('scoreValue');
  elements.timerValue = document.getElementById('timerValue');
  elements.comboDisplay = document.getElementById('comboDisplay');
  elements.comboValue = document.getElementById('comboValue');
  elements.wallInfo = document.getElementById('currentWallInfo');
  elements.wallText = document.getElementById('wallText');
  elements.wallPronunciation = document.getElementById('wallPronunciation');
  elements.feedback = document.getElementById('feedback');
  elements.countdown = document.getElementById('countdown');
  elements.recordingBadge = document.getElementById('recordingBadge');
  
  elements.resultScreen = document.getElementById('resultScreen');
  elements.finalScore = document.getElementById('finalScore');
  elements.accuracyRate = document.getElementById('accuracyRate');
  elements.maxCombo = document.getElementById('maxCombo');
  elements.rankValue = document.getElementById('rankValue');
  elements.videoPreview = document.getElementById('videoPreview');
  elements.recordedVideo = document.getElementById('recordedVideo');
  elements.downloadVideoBtn = document.getElementById('downloadVideoBtn');
  elements.shareVideoBtn = document.getElementById('shareVideoBtn');
  elements.retryBtn = document.getElementById('retryBtn');
  elements.backToMenuBtn = document.getElementById('backToMenuBtn');
  
  // Canvas設定
  canvas = elements.gameCanvas;
  if (!canvas) {
    console.error('❌ Canvasが見つかりません！');
    return;
  }
  ctx = canvas.getContext('2d');
  if (!ctx) {
    console.error('❌ Canvas Contextが取得できません！');
    return;
  }
  resizeCanvas();
  console.log('✅ Canvas初期化成功:', canvas.width, 'x', canvas.height);
  
  // イベントリスナーの設定
  setupEventListeners();
  
  // カメラの初期化
  initCamera();
  
  // 音声認識の初期化
  initSpeechRecognition();
  
  console.log('ゲーム初期化完了');
}

/* ================== イベントリスナー ================== */
function setupEventListeners() {
  // 言語選択
  elements.languageBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      elements.languageBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      gameState.language = btn.dataset.language;
    });
  });
  
  // レベル選択
  elements.levelBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      elements.levelBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      gameState.level = parseInt(btn.dataset.level);
    });
  });
  
  // ゲーム開始
  elements.startGameBtn.addEventListener('click', startGame);
  
  // リトライ
  elements.retryBtn.addEventListener('click', restartGame);
  
  // メニューに戻る
  elements.backToMenuBtn.addEventListener('click', backToMenu);
  
  // ダウンロード
  elements.downloadVideoBtn.addEventListener('click', downloadVideo);
  
  // シェア
  elements.shareVideoBtn.addEventListener('click', shareVideo);
  
  // リサイズ
  window.addEventListener('resize', resizeCanvas);
}

/* ================== カメラ管理 ================== */
async function initCamera() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { 
        facingMode: 'user',
        width: { ideal: 1080 },
        height: { ideal: 1920 }
      },
      audio: true
    });
    
    cameraStream = stream;
    
    // プレビューに表示
    if (elements.cameraPreview) {
      elements.cameraPreview.srcObject = stream;
    }
    
    console.log('カメラ初期化成功');
  } catch (error) {
    console.error('カメラアクセスエラー:', error);
    alert('カメラとマイクへのアクセスが必要です。ブラウザの設定を確認してください。');
  }
}

function startCameraForGame() {
  if (cameraStream && elements.gameCamera) {
    elements.gameCamera.srcObject = cameraStream;
  }
}

function stopCamera() {
  if (cameraStream) {
    cameraStream.getTracks().forEach(track => track.stop());
    cameraStream = null;
  }
}

/* ================== 録画管理 ================== */
function startRecording() {
  try {
    recordedChunks = [];
    
    // Canvasのストリームを取得
    canvasStream = canvas.captureStream(30); // 30fps
    
    // カメラの音声トラックを追加
    if (cameraStream) {
      const audioTrack = cameraStream.getAudioTracks()[0];
      if (audioTrack) {
        canvasStream.addTrack(audioTrack);
      }
      
      // カメラの映像トラックも追加（背景として）
      const videoTrack = cameraStream.getVideoTracks()[0];
      if (videoTrack) {
        // canvasStream.addTrack(videoTrack); // 注：Canvas描画に既に含まれているため不要
      }
    }
    
    // MediaRecorderの設定
    const options = {
      mimeType: 'video/webm;codecs=vp9',
      videoBitsPerSecond: 2500000 // 2.5Mbps
    };
    
    // フォールバック
    if (!MediaRecorder.isTypeSupported(options.mimeType)) {
      options.mimeType = 'video/webm';
    }
    
    mediaRecorder = new MediaRecorder(canvasStream, options);
    
    mediaRecorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        recordedChunks.push(event.data);
      }
    };
    
    mediaRecorder.onstop = () => {
      recordedVideoBlob = new Blob(recordedChunks, { type: 'video/webm' });
      console.log('録画完了:', recordedVideoBlob.size, 'bytes');
    };
    
    mediaRecorder.start(100); // 100msごとにデータを取得
    console.log('録画開始');
    
  } catch (error) {
    console.error('録画開始エラー:', error);
  }
}

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
    console.log('録画停止');
  }
}

/* ================== 音声認識 ================== */
function initSpeechRecognition() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  
  if (!SpeechRecognition) {
    console.error('音声認識APIが利用できません');
    return;
  }
  
  recognition = new SpeechRecognition();
  recognition.continuous = true; // 連続認識ON
  recognition.interimResults = true; // 中間結果も取得
  recognition.maxAlternatives = 1; // 代替候補は1つのみ（処理を軽く）
  
  recognition.onstart = () => {
    console.log('🎤 音声認識開始');
    updateDebug('status', '音声認識中...', 'processing');
  };
  
  recognition.onresult = (event) => {
    try {
      const last = event.results[event.results.length - 1];
      const transcript = last[0].transcript.trim();
      
      if (last.isFinal) {
        // 確定結果のみ処理
        if (!transcript) return;
        
        const processingTime = speechStartTime ? Date.now() - speechStartTime : 0;
        
        console.log('✅ 確定:', transcript, processingTime + 'ms');
        updateDebug('final', transcript, 'success');
        updateDebug('time', processingTime + 'ms', '');
        
        handleSpeechResult(transcript);
        speechStartTime = null;
      } else {
        // 中間結果
        if (!speechStartTime) speechStartTime = Date.now();
        updateDebug('interim', transcript, 'processing');
      }
    } catch (error) {
      console.error('❌ onresultエラー:', error);
    }
  };
  
  recognition.onerror = (event) => {
    console.error('❌ 音声認識エラー:', event.error);
    updateDebug('status', 'エラー: ' + event.error, 'error');
    isRecognizing = false;
  };
  
  recognition.onend = () => {
    console.log('🔚 音声認識終了');
    isRecognizing = false;
    
    // ゲーム中 かつ オブジェクトが未固定なら再開
    if (gameState.isPlaying && currentObject && !currentObject.isCorrect) {
      console.log('🔄 音声認識を再開します');
      setTimeout(() => {
        startContinuousRecognition();
      }, 100);
    }
  };
}

function startContinuousRecognition() {
  if (!recognition || !gameState.isPlaying) return;
  
  // 既に認識中なら起動しない（重複防止）
  if (isRecognizing) {
    console.log('⚠️ 音声認識は既に起動中');
    return;
  }
  
  // 言語設定
  const lang = gameState.language === 'cantonese' ? 'yue-Hant-HK' : 'cmn-Hans-CN';
  recognition.lang = lang;
  
  try {
    recognition.start();
    isRecognizing = true;
    console.log('🎤 音声認識開始:', lang);
  } catch (error) {
    console.error('音声認識開始エラー:', error);
  }
}


function handleMicClick() {
  // マイクボタンは表示のみ（クリック不要）
  console.log('マイクは常時ONです');
}

function handleSpeechResult(result) {
  try {
    console.log('🔍 判定開始:', result);
    
    // 既に正解済み or 壁がない → 何もしない
    if (!currentObject || currentObject.isCorrect) {
      console.log('⏭️ スキップ: オブジェクト固定済み');
      return;
    }
    
    const currentWall = walls.find(w => !w.cleared && !beltState.isReversing);
    if (!currentWall) {
      console.log('⏭️ スキップ: 壁なし');
      return;
    }
    
    // 正規化して判定
    const normalized = (text) => text.replace(/[\s\.\,、。]/g, '');
    const userInput = normalized(result);
    const target = normalized(currentWall.word.text);
    
    console.log('📊 比較:', userInput, 'vs', target);
    
    // 判定: 完全一致 or 含む
    const isMatch = (a, b) => a === b || a.includes(b) || b.includes(a);
    
    let isCorrect = isMatch(userInput, target);
    
    // 同音異字チェック
    if (!isCorrect && currentWall.word.alternatives) {
      isCorrect = currentWall.word.alternatives.some(alt => 
        isMatch(userInput, normalized(alt))
      );
    }
    
    // 結果処理
    if (isCorrect) {
      // ✅ 正解: オブジェクト固定 + 音声認識停止
      console.log('✅ 正解！オブジェクトを固定します');
      currentObject.shape = currentWall.holeShape;
      currentObject.isCorrect = true;
      currentObject.shakeAmount = 0;
      
      updateDebug('result', '✅ 正解！', 'success');
      updateDebug('status', '固定', 'success');
      
      stopSpeechRecognition();
    } else {
      // ❌ 不正解: 大きく震える
      console.log('❌ 不正解');
      currentObject.shakeAmount = 1;
      setTimeout(() => {
        if (currentObject && !currentObject.isCorrect) {
          currentObject.shakeAmount = 0.3;
        }
      }, 1000);
      
      updateDebug('result', '❌ 不正解', 'error');
    }
    
    gameState.totalAttempts++;
  } catch (error) {
    console.error('❌ handleSpeechResultエラー:', error);
  }
}

function stopSpeechRecognition() {
  if (recognition && isRecognizing) {
    recognition.stop();
    isRecognizing = false;
    console.log('🔇 音声停止');
  }
}

/* ================== ゲームフロー ================== */
async function startGame() {
  console.log('========== ゲーム開始 ==========');
  console.log('言語:', gameState.language, 'レベル:', gameState.level);
  console.log('Canvas要素:', elements.gameCanvas);
  console.log('Canvas Context:', ctx);
  
  // 画面切り替え
  console.log('画面切り替え中...');
  elements.startScreen.style.display = 'none';
  elements.gameScreen.style.display = 'flex';
  console.log('ゲーム画面表示完了');
  
  // ゲーム状態リセット
  gameState.score = 0;
  gameState.timeRemaining = GAME_CONFIG.GAME_DURATION;
  gameState.combo = 0;
  gameState.maxCombo = 0;
  gameState.correctCount = 0;
  gameState.totalAttempts = 0;
  gameState.isPlaying = false;
  walls = [];
  
  // ベルトコンベアの状態リセット
  beltState.progress = 0;
  beltState.isReversing = false;
  beltState.speed = GAME_CONFIG.WALL_SPEED;
  beltState.animationOffset = 0;
  
  // カメラ開始
  startCameraForGame();
  
  // カウントダウン
  await showCountdown();
  
  // ゲーム開始
  gameState.isPlaying = true;
  
  // 録画開始
  startRecording();
  
  // 連続音声認識開始
  startContinuousRecognition();
  
  // 最初の壁を生成（先に壁を作る）
  spawnWall();
  
  // 初期オブジェクト生成（壁の穴と違う形）
  spawnInitialObject();
  
  // タイマー開始
  startGameTimer();
  
  // 壁の定期生成
  startWallSpawner();
  
  // ゲームループ開始
  gameLoop();
  
  // UI更新
  updateScoreDisplay();
  
  console.log('ゲーム開始完了');
}

function showCountdown() {
  return new Promise((resolve) => {
    elements.countdown.style.display = 'block';
    let count = 3;
    
    const countdownInterval = setInterval(() => {
      elements.countdown.querySelector('.countdown-number').textContent = count;
      count--;
      
      if (count < 0) {
        clearInterval(countdownInterval);
        elements.countdown.querySelector('.countdown-number').textContent = 'START!';
        setTimeout(() => {
          elements.countdown.style.display = 'none';
          resolve();
        }, 500);
      }
    }, 1000);
  });
}

function startGameTimer() {
  gameTimer = setInterval(() => {
    if (!gameState.isPlaying || gameState.isPaused) return;
    
    gameState.timeRemaining--;
    elements.timerValue.textContent = gameState.timeRemaining;
    
    if (gameState.timeRemaining <= 0) {
      endGame();
    }
  }, 1000);
}

function startWallSpawner() {
  // 定期的な壁生成は行わない（通過したときのみ生成）
  // この関数は互換性のために残す
  console.log('壁は通過時にのみ生成されます');
}

function endGame() {
  console.log('ゲーム終了');
  
  gameState.isPlaying = false;
  
  // 音声認識停止
  stopSpeechRecognition();
  
  // タイマー停止
  if (gameTimer) {
    clearInterval(gameTimer);
    gameTimer = null;
  }
  
  if (wallSpawnTimer) {
    clearInterval(wallSpawnTimer);
    wallSpawnTimer = null;
  }
  
  // アニメーション停止
  if (animationFrameId) {
    cancelAnimationFrame(animationFrameId);
    animationFrameId = null;
  }
  
  // 録画停止
  stopRecording();
  
  // 結果画面へ
  setTimeout(() => {
    showResultScreen();
  }, 1000);
}

function showResultScreen() {
  elements.gameScreen.style.display = 'none';
  elements.resultScreen.style.display = 'flex';
  
  // スコア表示（通過した壁の枚数）
  elements.finalScore.textContent = gameState.score + '枚';
  
  // 正答率計算
  const accuracy = gameState.totalAttempts > 0 
    ? Math.round((gameState.correctCount / gameState.totalAttempts) * 100)
    : 0;
  elements.accuracyRate.textContent = accuracy + '%';
  
  // 最大コンボ
  elements.maxCombo.textContent = gameState.maxCombo;
  
  // ランク表示を非表示（ランクは使用しない）
  const rankElement = document.querySelector('.rank-display');
  if (rankElement) {
    rankElement.style.display = 'none';
  }
  
  // 録画ビデオの表示
  if (recordedVideoBlob) {
    const videoURL = URL.createObjectURL(recordedVideoBlob);
    elements.recordedVideo.src = videoURL;
    elements.videoPreview.style.display = 'block';
  }
}

function restartGame() {
  // 録画をクリア
  recordedChunks = [];
  recordedVideoBlob = null;
  
  // 結果画面を非表示
  elements.resultScreen.style.display = 'none';
  
  // ゲーム開始
  startGame();
}

function backToMenu() {
  // すべてをリセット
  if (gameTimer) clearInterval(gameTimer);
  if (wallSpawnTimer) clearInterval(wallSpawnTimer);
  if (animationFrameId) cancelAnimationFrame(animationFrameId);
  
  walls = [];
  currentObject = null;
  recordedChunks = [];
  recordedVideoBlob = null;
  
  elements.gameScreen.style.display = 'none';
  elements.resultScreen.style.display = 'none';
  elements.startScreen.style.display = 'flex';
  
  // カメラをプレビューに戻す
  if (cameraStream && elements.cameraPreview) {
    elements.cameraPreview.srcObject = cameraStream;
  }
}

/* ================== ゲームオブジェクト ================== */
function spawnInitialObject() {
  const currentWall = walls.find(w => !w.cleared);
  if (!currentWall) return;
  
  // 壁の穴と違う形をランダム選択
  const shapes = ['circle', 'square', 'triangle'];
  const differentShapes = shapes.filter(s => s !== currentWall.holeShape);
  const randomShape = differentShapes[Math.floor(Math.random() * differentShapes.length)];
  
  currentObject = {
    x: canvas.width / 2,
    y: canvas.height * GAME_CONFIG.OBJECT_Y_POSITION,
    shape: randomShape,
    size: GAME_CONFIG.SHAPE_SIZE,
    isCorrect: false,
    shakeAmount: 0.3, // 微震動
    shakeTime: 0
  };
  
  console.log('🔷 新オブジェクト:', randomShape, '/ 壁の穴:', currentWall.holeShape);
  
  // 音声認識が停止していたら再開（正解後の再開）
  if (!isRecognizing && gameState.isPlaying) {
    startContinuousRecognition();
  }
}

function spawnWall() {
  // レベルに応じた単語を取得
  const levelKey = `level${gameState.level}`;
  const wordList = gameWords[gameState.language][levelKey];
  
  if (!wordList || wordList.length === 0) {
    console.error('単語リストが見つかりません');
    return;
  }
  
  // ランダムに単語を選択
  const word = wordList[Math.floor(Math.random() * wordList.length)];
  
  const wall = {
    progress: 0, // 0（奥）から1（手前）への進行度
    width: 200,
    height: 300,
    word: word,
    cleared: false,
    holeShape: word.shape,
    holeSize: GAME_CONFIG.SHAPE_SIZE + 10,
    id: Date.now() + Math.random(), // 壁のユニークID
    collisionChecked: false
  };
  
  walls.push(wall);
  
  // 壁情報を表示
  showWallInfo(word);
  
  console.log('壁を生成:', word.text, word.shape);
}

function showWallInfo(word) {
  elements.wallText.textContent = word.text;
  elements.wallPronunciation.textContent = word.pronunciation;
  elements.wallInfo.style.display = 'block';
  
  // 3秒後に非表示
  setTimeout(() => {
    elements.wallInfo.style.display = 'none';
  }, 3000);
}

/* ================== UI更新 ================== */
function updateScoreDisplay() {
  elements.scoreValue.textContent = gameState.score;
}

function showCombo() {
  if (gameState.combo >= 2) {
    elements.comboValue.textContent = gameState.combo;
    elements.comboDisplay.style.display = 'block';
  }
}

function hideCombo() {
  elements.comboDisplay.style.display = 'none';
}

function showFeedback(message, isSuccess) {
  elements.feedback.textContent = message;
  elements.feedback.className = 'feedback ' + (isSuccess ? 'success' : 'failure');
  elements.feedback.style.display = 'block';
  
  setTimeout(() => {
    elements.feedback.style.display = 'none';
  }, 1500);
}

/* ================== 描画 ================== */
let resizeAttempts = 0;
function resizeCanvas() {
  if (!canvas) return;
  
  const container = canvas.parentElement;
  if (!container) return;
  
  const width = container.clientWidth;
  const height = container.clientHeight;
  
  if (width === 0 || height === 0) {
    // 最大10回まで再試行
    if (resizeAttempts < 10) {
      resizeAttempts++;
      setTimeout(resizeCanvas, 100);
    } else {
      console.error('Canvas リサイズ失敗: 親要素のサイズが0のままです');
    }
    return;
  }
  
  resizeAttempts = 0;
  canvas.width = width;
  canvas.height = height;
}

// ベルトコンベアの描画
function drawConveyorBelt() {
  ctx.save();
  
  // ベルトコンベアのレーン（遠近法）
  const topY = canvas.height * 0.2;
  const bottomY = canvas.height * 0.9;
  const topWidth = canvas.width * 0.3;
  const bottomWidth = canvas.width * 0.8;
  
  const centerX = canvas.width / 2;
  
  // ベルトの左右の線（台形）
  ctx.strokeStyle = 'rgba(255, 200, 50, 0.6)';
  ctx.lineWidth = 4;
  
  // 左側のライン
  ctx.beginPath();
  ctx.moveTo(centerX - topWidth / 2, topY);
  ctx.lineTo(centerX - bottomWidth / 2, bottomY);
  ctx.stroke();
  
  // 右側のライン
  ctx.beginPath();
  ctx.moveTo(centerX + topWidth / 2, topY);
  ctx.lineTo(centerX + bottomWidth / 2, bottomY);
  ctx.stroke();
  
  // ストライプ（赤白）のライン - 壁と同期
  const numStripes = 10;
  // beltState.animationOffsetを使用して壁と同期
  const animationSpeed = beltState.animationOffset * 5; // オフセットをアニメーションに変換
  
  for (let i = 0; i < numStripes; i++) {
    // 壁の動きと同期したprogress計算
    const progress = ((i + animationSpeed) % numStripes) / numStripes;
    const y = topY + (bottomY - topY) * progress;
    const width = topWidth + (bottomWidth - topWidth) * progress;
    
    // 赤白を交互に
    const isRed = Math.floor((i + animationSpeed) % 2) === 0;
    ctx.strokeStyle = isRed ? 'rgba(255, 50, 50, 0.5)' : 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 3;
    
    ctx.beginPath();
    ctx.moveTo(centerX - width / 2, y);
    ctx.lineTo(centerX + width / 2, y);
    ctx.stroke();
  }
  
  ctx.restore();
}

function gameLoop() {
  if (!gameState.isPlaying) return;
  
  // 完全にクリア（カメラ背景が全体に見える）
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  
  // ベルトコンベアを描画
  drawConveyorBelt();
  
  // 壁の更新と描画（壁は不透明、穴だけ透明）
  updateAndDrawWalls();
  
  // オブジェクトの描画（最前面）
  drawObject();
  
  // 次のフレーム
  animationFrameId = requestAnimationFrame(gameLoop);
}

function updateAndDrawWalls() {
  // 壁の移動速度を決定
  let moveSpeed = GAME_CONFIG.WALL_SPEED;
  
  if (beltState.isReversing) {
    // 後退中は逆方向に速く移動
    moveSpeed = -GAME_CONFIG.REVERSE_SPEED;
  }
  
  // ベルトコンベアのアニメーションオフセットを更新
  beltState.animationOffset += moveSpeed;
  
  walls = walls.filter(wall => {
    // 壁を移動
    if (!wall.cleared) {
      wall.progress += moveSpeed;
    } else {
      // クリアした壁は速く前進して消える
      wall.progress += GAME_CONFIG.WALL_SPEED * 3;
    }
    
    // 後退完了チェック（壁が一定以上後ろに戻ったら）
    if (beltState.isReversing && wall.progress <= 0.2) {
      beltState.isReversing = false;
      wall.collisionChecked = false; // 再チャレンジ可能に
      console.log('🔄 後退完了、前進再開');
    }
    
    // クリアした壁が画面外に出たら削除
    if (wall.cleared && wall.progress > 1.2) {
      console.log('✅ 壁が画面から消えました');
      
      // 壁が消えた後、新しい壁→オブジェクトの順で生成
      setTimeout(() => {
        if (gameState.isPlaying) {
          spawnWall(); // 先に新しい壁を生成
          console.log('新しい壁生成');
          
          setTimeout(() => {
            if (gameState.isPlaying) {
              spawnInitialObject(); // 壁の穴を見てオブジェクト生成（必ず違う形）
              console.log('新しいオブジェクト生成（壁の穴と違う形）');
            }
          }, 100);
        }
      }, 100);
      
      return false;
    }
    
    // 後退しすぎた壁も削除
    if (wall.progress < -0.5) {
      console.log('壁が画面外（奥）に消えました');
      return false;
    }
    
    // 壁を描画
    drawWall(wall, wall.progress);
    
    // 衝突判定
    checkCollision(wall, wall.progress);
    
    return true;
  });
}

function drawWall(wall, actualProgress) {
  // 画面外の壁は描画しない
  if (actualProgress < -0.2 || actualProgress > 1.5) {
    return;
  }
  
  ctx.save();
  
  // actualProgressを0-1の範囲にクランプ
  const clampedProgress = Math.max(0, Math.min(1, actualProgress));
  
  // 遠近法スケール（0=奥、1=手前）
  const scale = GAME_CONFIG.PERSPECTIVE_SCALE_MIN + 
                (GAME_CONFIG.PERSPECTIVE_SCALE_MAX - GAME_CONFIG.PERSPECTIVE_SCALE_MIN) * clampedProgress;
  
  // 位置計算（奥から手前へ斜めに移動）
  const centerX = canvas.width / 2;
  const startY = canvas.height * 0.2; // 奥（上）
  const endY = canvas.height * 0.9;   // 手前（下）
  const wallY = startY + (endY - startY) * clampedProgress;
  
  // スケールに応じたサイズ
  const wallWidth = wall.width * scale;
  const wallHeight = wall.height * scale;
  
  // 不透明度（遠いほど薄い）
  const opacity = 0.5 + 0.5 * clampedProgress;
  
  // 壁の本体（完全に不透明）
  const gradient = ctx.createLinearGradient(
    centerX - wallWidth / 2, wallY - wallHeight / 2,
    centerX + wallWidth / 2, wallY - wallHeight / 2
  );
  gradient.addColorStop(0, '#6B7280');
  gradient.addColorStop(0.5, '#9CA3AF');
  gradient.addColorStop(1, '#6B7280');
  ctx.fillStyle = gradient;
  ctx.fillRect(centerX - wallWidth / 2, wallY - wallHeight / 2, wallWidth, wallHeight);
  
  // 壁の枠線
  ctx.strokeStyle = '#374151';
  ctx.lineWidth = 4 * scale;
  ctx.strokeRect(centerX - wallWidth / 2, wallY - wallHeight / 2, wallWidth, wallHeight);
  
  // 文字を表示（白地に黒文字）
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `bold ${Math.max(24, 36 * scale)}px Arial`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.3)';
  ctx.shadowBlur = 2;
  ctx.fillText(wall.word.text, centerX, wallY - wallHeight / 2 + 20 * scale);
  ctx.shadowBlur = 0;
  
  // くり抜かれた穴を描画
  const holeX = centerX;
  const holeY = wallY;
  const holeSize = Math.max(5, wall.holeSize * scale); // 最小サイズを5pxに
  
  // 穴の背景（透明に見える部分）
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = 'rgba(0, 0, 0, 1)';
  ctx.beginPath();
  
  if (wall.holeShape === 'circle') {
    const radius = Math.max(2.5, holeSize / 2); // 半径の最小値
    ctx.arc(holeX, holeY, radius, 0, Math.PI * 2);
  } else if (wall.holeShape === 'square') {
    ctx.rect(holeX - holeSize / 2, holeY - holeSize / 2, holeSize, holeSize);
  } else if (wall.holeShape === 'triangle') {
    ctx.moveTo(holeX, holeY - holeSize / 2);
    ctx.lineTo(holeX + holeSize / 2, holeY + holeSize / 2);
    ctx.lineTo(holeX - holeSize / 2, holeY + holeSize / 2);
    ctx.closePath();
  }
  ctx.fill();
  
  ctx.globalCompositeOperation = 'source-over';
  
  // 穴の輪郭を強調（明るい色）
  ctx.strokeStyle = '#FBBF24'; // 黄色
  ctx.lineWidth = Math.max(2, 5 * scale);
  ctx.beginPath();
  
  if (wall.holeShape === 'circle') {
    const radius = Math.max(2.5, holeSize / 2);
    ctx.arc(holeX, holeY, radius, 0, Math.PI * 2);
  } else if (wall.holeShape === 'square') {
    ctx.rect(holeX - holeSize / 2, holeY - holeSize / 2, holeSize, holeSize);
  } else if (wall.holeShape === 'triangle') {
    ctx.moveTo(holeX, holeY - holeSize / 2);
    ctx.lineTo(holeX + holeSize / 2, holeY + holeSize / 2);
    ctx.lineTo(holeX - holeSize / 2, holeY + holeSize / 2);
    ctx.closePath();
  }
  ctx.stroke();
  
  // デバッグ用：壁の位置を保存
  wall.currentX = holeX;
  wall.currentY = holeY;
  wall.currentScale = scale;
  
  ctx.restore();
}

function drawObject() {
  if (!currentObject) {
    console.log('オブジェクトが存在しません');
    return;
  }
  
  ctx.save();
  
  // 震えのアニメーション更新
  currentObject.shakeTime += 0.1;
  
  // 震えのオフセット計算
  let shakeX = 0;
  let shakeY = 0;
  
  if (!currentObject.isCorrect) {
    // 不正解の場合は震える
    const shakeIntensity = currentObject.shakeAmount * 8; // 震えの強さ（最大8px）
    shakeX = Math.sin(currentObject.shakeTime * 15) * shakeIntensity;
    shakeY = Math.cos(currentObject.shakeTime * 12) * shakeIntensity;
  }
  
  const x = currentObject.x + shakeX;
  const y = currentObject.y + shakeY;
  const size = currentObject.size;
  
  // 色の決定（正解：緑、不正解：赤）
  let fillColor, strokeColor;
  if (currentObject.isCorrect) {
    fillColor = 'rgba(34, 197, 94, 1)'; // 緑色
    strokeColor = '#FFFFFF';
  } else {
    fillColor = 'rgba(239, 68, 68, 1)'; // 赤色
    strokeColor = '#FFFFFF';
  }
  
  ctx.fillStyle = fillColor;
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 5;
  
  // 影の設定
  ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
  ctx.shadowBlur = 15;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 5;
  
  ctx.beginPath();
  
  if (currentObject.shape === 'circle') {
    ctx.arc(x, y, size / 2, 0, Math.PI * 2);
  } else if (currentObject.shape === 'square') {
    ctx.rect(x - size / 2, y - size / 2, size, size);
  } else if (currentObject.shape === 'triangle') {
    ctx.moveTo(x, y - size / 2);
    ctx.lineTo(x + size / 2, y + size / 2);
    ctx.lineTo(x - size / 2, y + size / 2);
    ctx.closePath();
  }
  
  ctx.fill();
  ctx.stroke();
  
  ctx.restore();
  
  // デバッグ用ログ（最初の数回だけ）
  if (!drawObject.logCount) drawObject.logCount = 0;
  if (drawObject.logCount < 5) {
    console.log('オブジェクト描画:', currentObject.shape, 'at', currentObject.x, currentObject.y, 'isCorrect:', currentObject.isCorrect);
    drawObject.logCount++;
  }
}

function checkCollision(wall, actualProgress) {
  if (!currentObject || wall.cleared || beltState.isReversing || !wall.currentY) return;
  
  // 衝突判定位置に到達したか
  const collisionThreshold = GAME_CONFIG.COLLISION_ZONE;
  
  if (actualProgress >= collisionThreshold && !wall.collisionChecked) {
    wall.collisionChecked = true;
    
    console.log('衝突判定:', currentObject.shape, '==', wall.holeShape, '&& isCorrect:', currentObject.isCorrect);
    
    // 形が一致しているかチェック
    if (currentObject.shape === wall.holeShape && currentObject.isCorrect) {
      // 🎉 通過成功！
      wall.cleared = true;
      gameState.score++;
      gameState.correctCount++;
      gameState.combo++;
      
      if (gameState.combo > gameState.maxCombo) {
        gameState.maxCombo = gameState.combo;
      }
      
      updateScoreDisplay();
      showCombo();
      
      console.log('🎉 壁を通過！スコア:', gameState.score, '枚');
      
      // 壁が完全に画面から消えるまで待ってから次の準備
      // updateAndDrawWalls()内で壁が削除されたときに処理する
      
    } else {
      // 💥 衝突！ベルトコンベア全体を後退
      beltState.isReversing = true;
      wall.collisionChecked = false; // 再チャレンジ可能にする
      
      gameState.combo = 0;
      hideCombo();
      
      console.log('💥 衝突！壁が後退します');
    }
  }
}

/* ================== 動画管理 ================== */
function downloadVideo() {
  if (!recordedVideoBlob) return;
  
  const url = URL.createObjectURL(recordedVideoBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `pronunciation-game-${Date.now()}.webm`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  
  console.log('動画をダウンロードしました');
}

async function shareVideo() {
  if (!recordedVideoBlob) return;
  
  if (navigator.share) {
    try {
      const file = new File([recordedVideoBlob], 'pronunciation-game.webm', { type: 'video/webm' });
      await navigator.share({
        title: '発音シェイプチェッカー',
        text: `スコア: ${gameState.score}点！`,
        files: [file]
      });
      console.log('動画をシェアしました');
    } catch (error) {
      console.error('シェアエラー:', error);
      alert('この端末ではシェア機能が利用できません');
    }
  } else {
    alert('この端末ではシェア機能が利用できません');
  }
}

/* ================== アプリ起動 ================== */
document.addEventListener('DOMContentLoaded', () => {
  init();
});

