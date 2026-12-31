/* ================== ゲーム設定 ================== */
const GAME_CONFIG = {
  GAME_DURATION: 60, // 60秒
  WALL_SPEED: 0.002, // ベルトコンベアの速度（進行度/フレーム）- 半分の速度
  WALL_SPACING: 0.35, // 壁の間隔（進行度）
  MAX_WALLS: 3, // 常に表示する壁の数
  SHAPE_SIZE: 80, // オブジェクトのサイズ
  OBJECT_Y_POSITION: 0.85, // オブジェクトのY位置（画面高さの比率）- 最手前
  SPEECH_TIMEOUT: 3000, // 音声認識タイムアウト
  COMBO_TIMEOUT: 5000, // コンボのタイムアウト
  PERSPECTIVE_SCALE_MIN: 0.25, // 遠くにあるときの最小スケール
  PERSPECTIVE_SCALE_MAX: 1.2, // 手前に来たときの最大スケール
  BELT_ANGLE: 15, // ベルトコンベアの角度（度）
  COLLISION_ZONE: 0.85, // 衝突判定の位置（進行度）- 最手前
  REVERSE_DISTANCE: 0.33, // ベルトコンベアが後退する距離（1/3）
  REVERSE_SPEED: 0.006 // ベルトコンベアの後退速度 - 半分の速度
};

/* ================== グローバル変数 ================== */
let gameState = {
  screen: 'start', // 'start', 'game', 'result'
  language: 'cantonese', // 'cantonese' or 'mandarin' (後方互換性のため残す)
  level: 1, // 1, 2, 3 (後方互換性のため残す)
  selectedCategoryId: null, // 選択されたカテゴリーID
  score: 0,
  timeRemaining: GAME_CONFIG.GAME_DURATION,
  combo: 0,
  maxCombo: 0,
  correctCount: 0,
  totalAttempts: 0,
  isPlaying: false,
  isPaused: false
};

// カテゴリーデータ
let categoriesData = [];
let currentCategoryWords = []; // 選択されたカテゴリーの単語リスト

// 単語の重複を避けるための管理
let availableWords = []; // 使用可能な単語リスト（シャッフル済み）
let usedWords = []; // 使用済み単語リスト

// カテゴリーのアンロック順序（ゲームで使用可能な順序）
const CATEGORY_PROGRESSION = [
  'kowloon_walled_city_characters', // 決戦九龍城砦
  'greetings',                       // 挨拶
  'gratitude'                        // 謝意
];

// アンロック状態を取得
function getUnlockedCategories() {
  const saved = localStorage.getItem('unlockedCategories');
  if (saved) {
    return JSON.parse(saved);
  }
  // 最初は「決戦九龍城砦」だけアンロック
  return ['kowloon_walled_city_characters'];
}

// カテゴリーをアンロック
function unlockCategory(categoryId) {
  const unlocked = getUnlockedCategories();
  if (!unlocked.includes(categoryId)) {
    unlocked.push(categoryId);
    localStorage.setItem('unlockedCategories', JSON.stringify(unlocked));
    console.log('✅ カテゴリーアンロック:', categoryId);
    // UIを更新
    renderCategoryButtons();
  }
}

// カテゴリーがアンロックされているか確認
function isCategoryUnlocked(categoryId) {
  return getUnlockedCategories().includes(categoryId);
}

// クリア判定と次のカテゴリーアンロック
function checkAndUnlockNextCategory(score, accuracy) {
  const currentCategoryIndex = CATEGORY_PROGRESSION.indexOf(gameState.selectedCategoryId);
  
  if (currentCategoryIndex === -1) {
    // 現在のカテゴリーがプログレッションに含まれていない
    return;
  }
  
  // クリア条件: スコア5以上 または 正答率60%以上
  const isCleared = score >= 5 || accuracy >= 60;
  
  if (isCleared && currentCategoryIndex < CATEGORY_PROGRESSION.length - 1) {
    // 次のカテゴリーをアンロック
    const nextCategoryId = CATEGORY_PROGRESSION[currentCategoryIndex + 1];
    unlockCategory(nextCategoryId);
    
    // ユーザーに通知
    const nextCategory = categoriesData.find(c => c.id === nextCategoryId);
    if (nextCategory) {
      console.log(`🎉 クリア！次のカテゴリー「${nextCategory.name}」がアンロックされました！`);
      // 結果画面に表示する場合はここで追加
    }
  }
}

// ベルトコンベアの状態
let beltState = {
  progress: 0, // ベルトコンベア全体の進行度（前進すると増える）
  isReversing: false, // ベルトが後退中か
  speed: GAME_CONFIG.WALL_SPEED, // 現在の速度
  animationOffset: 0, // アニメーション用のオフセット
  reverseTarget: 0 // 後退のターゲット位置
};

let walls = []; // 画面上の壁の配列
let currentObject = null; // 中央のオブジェクト
let animationFrameId = null;
let gameTimer = null;

// BGM
let bgmAudio = null;

// デバッグ用
let speechStartTime = null;
let lastInterimResult = '';
let interimResultTimer = null; // 音声認識開始時刻
let wallSpawnTimer = null;
let wallSpawnerInterval = null;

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
  categoryButtons: null,
  categoryScrollWrapper: null,
  scrollLeftIndicator: null,
  scrollRightIndicator: null,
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
  elements.categoryButtons = document.getElementById('categoryButtons');
  elements.categoryScrollWrapper = document.getElementById('categoryScrollWrapper');
  elements.scrollLeftIndicator = document.getElementById('scrollLeftIndicator');
  elements.scrollRightIndicator = document.getElementById('scrollRightIndicator');
  elements.startGameBtn = document.getElementById('startGameBtn');
  
  console.log('🔍 DOM要素確認:', {
    categoryButtons: !!elements.categoryButtons,
    categoryScrollWrapper: !!elements.categoryScrollWrapper,
    startGameBtn: !!elements.startGameBtn
  });
  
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
  
  // BGMの初期化
  bgmAudio = new Audio('bgm.mp3');
  bgmAudio.loop = true; // ループ再生
  bgmAudio.volume = 0; // 音量0（BGMオフ）
  
  // イベントリスナーの設定
  setupEventListeners();
  
  // カテゴリーデータの読み込み（DOM要素取得後に実行）
  setTimeout(() => {
    loadCategories();
  }, 100);
  
  // カメラの初期化
  initCamera();
  
  // 音声認識の初期化
  initSpeechRecognition();
  
  console.log('ゲーム初期化完了');
}

/* ================== カテゴリー読み込み ================== */
async function loadCategories() {
  console.log('🔄 カテゴリーデータの読み込み開始...');
  try {
    const response = await fetch('categories.json');
    console.log('📡 fetch結果:', response.status, response.statusText);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    categoriesData = await response.json();
    console.log('✅ カテゴリーデータを読み込みました:', categoriesData.length, '個のカテゴリー');
    console.log('📋 カテゴリー一覧:', categoriesData.map(c => c.name));
    
    // カテゴリーボタンを生成（renderCategoryButtons内で自動選択される）
    renderCategoryButtons();
  } catch (error) {
    console.error('❌ カテゴリーデータの読み込みエラー:', error);
    console.error('エラー詳細:', error.message, error.stack);
    // フォールバック: 空の配列
    categoriesData = [];
  }
}

/* ================== カテゴリーボタン生成 ================== */
function renderCategoryButtons() {
  console.log('🔄 renderCategoryButtons開始');
  console.log('🔍 elements.categoryButtons:', elements.categoryButtons);
  console.log('🔍 categoriesData.length:', categoriesData.length);
  
  if (!elements.categoryButtons) {
    console.error('❌ categoryButtons要素が見つかりません');
    return;
  }
  
  if (!categoriesData || categoriesData.length === 0) {
    console.warn('⚠️ カテゴリーデータが空です');
    return;
  }
  
  elements.categoryButtons.innerHTML = '';
  
  const unlockedCategories = getUnlockedCategories();
  console.log('🔓 アンロック済みカテゴリー:', unlockedCategories);
  
  // 全カテゴリーを表示（CATEGORY_PROGRESSIONに含まれるもののみアンロック可能）
  categoriesData.forEach((category, index) => {
    console.log(`📝 カテゴリー${index + 1}を処理:`, category.name, category.id);
    const button = document.createElement('button');
    button.className = 'category-btn';
    button.dataset.categoryId = category.id;
    button.textContent = category.name;
    
    // CATEGORY_PROGRESSIONに含まれているかチェック
    const isInProgression = CATEGORY_PROGRESSION.includes(category.id);
    // プログレッションに含まれ、かつアンロックされている場合のみ有効
    const isUnlocked = isInProgression && isCategoryUnlocked(category.id);
    
    if (!isUnlocked) {
      // アンロックされていないカテゴリーはグレーアウト
      button.classList.add('locked');
      button.disabled = true;
      if (isInProgression) {
        button.title = 'クリアするとアンロックされます';
      } else {
        button.title = 'このカテゴリーは現在利用できません';
      }
    }
    
    if (gameState.selectedCategoryId === category.id) {
      button.classList.add('active');
    }
    
    button.addEventListener('click', () => {
      if (isUnlocked) {
        selectCategory(category.id);
      }
    });
    
    elements.categoryButtons.appendChild(button);
    console.log(`✅ ボタン追加完了: ${category.name}`);
  });
  
  console.log('✅ 全カテゴリーボタン生成完了。ボタン数:', elements.categoryButtons.children.length);
  
  // スクロールインジケーターの更新
  updateScrollIndicators();
  
  // スクロールイベントリスナーを追加
  if (elements.categoryScrollWrapper) {
    elements.categoryScrollWrapper.addEventListener('scroll', updateScrollIndicators);
  }
  
  // 最初のアンロック済みカテゴリーを自動選択（CATEGORY_PROGRESSIONから）
  const firstUnlockedId = CATEGORY_PROGRESSION.find(cid => isCategoryUnlocked(cid));
  if (firstUnlockedId && !gameState.selectedCategoryId) {
    selectCategory(firstUnlockedId);
  }
}

/* ================== カテゴリー選択 ================== */
function selectCategory(categoryId) {
  const category = categoriesData.find(c => c.id === categoryId);
  if (!category) {
    console.error('❌ カテゴリーが見つかりません:', categoryId);
    return;
  }
  
  // ボタンのactive状態を更新
  document.querySelectorAll('.category-btn').forEach(btn => {
    btn.classList.remove('active');
    if (btn.dataset.categoryId === categoryId) {
      btn.classList.add('active');
    }
  });
  
  gameState.selectedCategoryId = categoryId;
  
  // カテゴリーの単語をゲーム用形式に変換
  currentCategoryWords = convertCategoryWordsToGameFormat(category);
  
  console.log(`✅ カテゴリー選択: ${category.name} (${currentCategoryWords.length}個の単語)`);
}

/* ================== カテゴリー単語をゲーム形式に変換 ================== */
function convertCategoryWordsToGameFormat(category) {
  // practiceGroupsがある場合は、その中の単語を使用
  let wordsToProcess = [];
  
  if (category.practiceGroups && Array.isArray(category.practiceGroups)) {
    // practiceGroups内の全単語を取得
    category.practiceGroups.forEach(group => {
      if (group.words && Array.isArray(group.words)) {
        wordsToProcess = wordsToProcess.concat(group.words);
      }
    });
  } else if (category.words && Array.isArray(category.words)) {
    // 直接wordsがある場合
    wordsToProcess = category.words;
  }
  
  if (wordsToProcess.length === 0) {
    return [];
  }
  
  return wordsToProcess.map((word, index) => {
    // 形状を均等に割り当て（circle, square, triangleを循環）
    const shapes = ['circle', 'square', 'triangle'];
    const shape = shapes[index % shapes.length];
    
    // 発音記号の取得: jyutping > japanese（発音記号の場合）> 空文字
    // japaneseフィールドが発音記号か日本語の意味かを判定
    // 日本語の意味は通常ひらがな/カタカナ/漢字が混在、発音記号は通常ローマ字+数字
    let pronunciation = '';
    if (word.jyutping) {
      pronunciation = word.jyutping;
    } else if (word.japanese) {
      // japaneseが発音記号かどうかを判定（ローマ字+数字のパターン）
      const jyutpingPattern = /^[a-z]+\d+(\s+[a-z]+\d+)*$/i;
      if (jyutpingPattern.test(word.japanese.trim())) {
        pronunciation = word.japanese;
      }
      // 発音記号でない場合は空文字（後で音声認識で判定）
    }
    
    return {
      text: word.chinese || '',
      pronunciation: pronunciation,
      meaning: word.japanese || '',
      shape: shape,
      alternatives: [word.chinese].filter(Boolean) // 代替表記として元の漢字を含める
    };
  });
}

/* ================== スクロールインジケーター更新 ================== */
function updateScrollIndicators() {
  if (!elements.categoryScrollWrapper) return;
  
  const { scrollLeft, scrollWidth, clientWidth } = elements.categoryScrollWrapper;
  
  if (elements.scrollLeftIndicator) {
    elements.scrollLeftIndicator.style.display = scrollLeft > 0 ? 'block' : 'none';
  }
  
  if (elements.scrollRightIndicator) {
    elements.scrollRightIndicator.style.display = scrollLeft < scrollWidth - clientWidth - 5 ? 'block' : 'none';
  }
}

/* ================== イベントリスナー ================== */
function setupEventListeners() {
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
  
  // 初期言語設定（startContinuousRecognitionで上書きされる）
  recognition.lang = gameState.language === 'cantonese' ? 'zh-HK' : 'cmn-Hans-CN';
  console.log('🎤 音声認識初期化、言語:', recognition.lang);
  
  recognition.onstart = () => {
    console.log('🎤 音声認識開始、設定言語:', recognition.lang);
    updateDebug('status', '音声認識中...', 'processing');
    // マイクインジケーターをON状態に更新
    updateMicIndicator(true);
  };
  
  recognition.onresult = (event) => {
    try {
      const last = event.results[event.results.length - 1];
      const transcript = last[0].transcript.trim();
      
      console.log('📢 音声結果:', transcript, 'isFinal:', last.isFinal);
      
      if (last.isFinal) {
        // 確定結果のみ処理
        if (!transcript) {
          console.log('⚠️ 確定結果が空です');
          return;
        }
        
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
        
        // 中間結果が変わらず2秒経過したら確定として処理
        if (transcript && transcript.length > 0) {
          lastInterimResult = transcript;
          
          // 既存のタイマーをクリア
          if (interimResultTimer) {
            clearTimeout(interimResultTimer);
          }
          
          // 2秒後に自動確定
          interimResultTimer = setTimeout(() => {
            if (lastInterimResult === transcript && gameState.isPlaying) {
              console.log('🔔 中間結果を自動確定:', transcript);
              updateDebug('final', transcript, 'success');
              const processingTime = speechStartTime ? Date.now() - speechStartTime : 0;
              updateDebug('time', processingTime + 'ms', '');
              handleSpeechResult(transcript);
              speechStartTime = null;
              lastInterimResult = '';
            }
          }, 2000);
        }
      }
    } catch (error) {
      console.error('❌ onresultエラー:', error);
    }
  };
  
  recognition.onerror = (event) => {
    console.error('❌ 音声認識エラー:', event.error, '言語:', recognition.lang);
    updateDebug('status', 'エラー: ' + event.error, 'error');
    isRecognizing = false;
    // マイクインジケーターをOFF状態に更新
    updateMicIndicator(false);
    
    // no-speechエラーは無視（音を出していないだけ）
    if (event.error === 'no-speech') {
      return;
    }
    
    // language-not-supportedエラーの場合
    if (event.error === 'language-not-supported') {
      console.error('⚠️ 言語がサポートされていません:', recognition.lang);
      console.warn('💡 ヒント: ブラウザが広東語をサポートしていない可能性があります');
    }
    
    // マイクアクセス拒否エラーの場合
    if (event.error === 'not-allowed' || event.error === 'permission-denied') {
      console.error('⚠️ マイクへのアクセスが拒否されました');
      alert('マイクへのアクセスが必要です。ブラウザの設定でマイクを許可してください。');
    }
  };
  
  recognition.onend = () => {
    console.log('🔚 音声認識終了');
    isRecognizing = false;
    // マイクインジケーターをOFF状態に更新
    updateMicIndicator(false);
    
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
  if (!recognition || !gameState.isPlaying) {
    console.warn('⚠️ 音声認識を開始できません: recognition=', !!recognition, 'isPlaying=', gameState.isPlaying);
    updateMicIndicator(false);
    return;
  }
  
  // 既に認識中なら起動しない（重複防止）
  if (isRecognizing) {
    console.log('⚠️ 音声認識は既に起動中');
    return;
  }
  
  // 言語設定（広東語はzh-HKを使用、yue-Hant-HKは多くのブラウザで未対応）
  const lang = gameState.language === 'cantonese' ? 'zh-HK' : 'cmn-Hans-CN';
  recognition.lang = lang;
  
  try {
    recognition.start();
    isRecognizing = true;
    console.log('🎤 音声認識開始:', lang);
    // マイクインジケーターをON状態に更新（onstartで再度更新されるが、念のため）
    updateMicIndicator(true);
  } catch (error) {
    console.error('音声認識開始エラー:', error);
    updateMicIndicator(false);
    
    // エラーメッセージを表示
    if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
      alert('マイクへのアクセスが必要です。ブラウザの設定でマイクを許可してください。');
    }
  }
}


function handleMicClick() {
  // マイクボタンは表示のみ（クリック不要）
  console.log('マイクは常時ONです');
}

/* ================== マイクインジケーター更新 ================== */
function updateMicIndicator(isOn) {
  const micIndicator = document.querySelector('.mic-indicator');
  const micStatus = document.querySelector('.mic-status span');
  
  if (!micIndicator) return;
  
  if (isOn) {
    micIndicator.classList.add('active');
    if (micStatus) {
      micStatus.textContent = '話してください';
    }
    console.log('🎤 マイクON');
  } else {
    micIndicator.classList.remove('active');
    if (micStatus) {
      micStatus.textContent = 'マイクOFF';
    }
    console.log('🔇 マイクOFF');
  }
}

// 文字→発音記号のマップを作成（各文字がどの発音記号を持つかを記録）
function buildCharToPronunciationMap() {
  const charToPronMap = new Map(); // 文字 -> [発音記号1, 発音記号2, ...]
  
  // カテゴリーが選択されている場合は、そのカテゴリーの単語を使用
  let wordsToProcess = [];
  
  if (gameState.selectedCategoryId && currentCategoryWords.length > 0) {
    wordsToProcess = currentCategoryWords;
  } else {
    // フォールバック: 全レベルの単語を走査
    for (const levelKey of ['level1', 'level2', 'level3']) {
      const wordList = gameWords[gameState.language]?.[levelKey] || [];
      wordsToProcess = wordsToProcess.concat(wordList);
    }
  }
  
  // 単語を処理
  for (const word of wordsToProcess) {
    if (word.pronunciation && word.text) {
      // 発音記号を分割（スペースで区切られた各音節）
      const pronunciations = word.pronunciation.toLowerCase().trim().split(/\s+/);
      const chars = Array.from(word.text);
      
      // 各文字に発音記号を割り当て（文字数と発音記号数が一致する場合）
      if (pronunciations.length === chars.length) {
        for (let i = 0; i < chars.length; i++) {
          const char = chars[i];
          const pron = pronunciations[i];
          
          if (!charToPronMap.has(char)) {
            charToPronMap.set(char, []);
          }
          
          // 発音記号を追加（重複を避ける）
          if (!charToPronMap.get(char).includes(pron)) {
            charToPronMap.get(char).push(pron);
          }
        }
      } else {
        // 文字数と発音記号数が一致しない場合、単語全体の発音記号を各文字に割り当て
        const fullPron = pronunciations.join(' ');
        for (const char of chars) {
          if (!charToPronMap.has(char)) {
            charToPronMap.set(char, []);
          }
          if (!charToPronMap.get(char).includes(fullPron)) {
            charToPronMap.get(char).push(fullPron);
          }
        }
      }
      
      // alternativesも追加
      if (word.alternatives && Array.isArray(word.alternatives)) {
        for (const alt of word.alternatives) {
          const altChars = Array.from(alt);
          if (pronunciations.length === altChars.length) {
            for (let i = 0; i < altChars.length; i++) {
              const char = altChars[i];
              const pron = pronunciations[i];
              
              if (!charToPronMap.has(char)) {
                charToPronMap.set(char, []);
              }
              if (!charToPronMap.get(char).includes(pron)) {
                charToPronMap.get(char).push(pron);
              }
            }
          }
        }
      }
    }
  }
  
  return charToPronMap;
}

// 同音異字マップを作成（発音記号が同じ文字をグループ化）
function buildHomophoneMap() {
  const homophoneMap = new Map(); // pronunciation -> [文字1, 文字2, ...]
  const charToPronMap = buildCharToPronunciationMap();
  
  // 文字→発音記号マップから、発音記号→文字マップを作成
  for (const [char, prons] of charToPronMap.entries()) {
    for (const pron of prons) {
      // 発音記号を正規化（数字を除いても比較）
      const pronNormalized = pron.toLowerCase().trim();
      const pronWithoutTone = pronNormalized.replace(/[0-9]/g, '');
      
      // 数字付きと数字なしの両方を登録
      if (!homophoneMap.has(pronNormalized)) {
        homophoneMap.set(pronNormalized, []);
      }
      if (!homophoneMap.get(pronNormalized).includes(char)) {
        homophoneMap.get(pronNormalized).push(char);
      }
      
      if (pronWithoutTone && pronWithoutTone !== pronNormalized) {
        if (!homophoneMap.has(pronWithoutTone)) {
          homophoneMap.set(pronWithoutTone, []);
        }
        if (!homophoneMap.get(pronWithoutTone).includes(char)) {
          homophoneMap.get(pronWithoutTone).push(char);
        }
      }
    }
  }
  
  return homophoneMap;
}

function handleSpeechResult(result) {
  try {
    console.log('🔍 判定開始:', result);
    
    // 既に正解済み or 壁がない → 何もしない
    if (!currentObject || currentObject.isCorrect) {
      console.log('⏭️ スキップ: オブジェクト固定済み');
      return;
    }
    
    // 最も手前の壁を取得（progressが最大の壁）
    const unclearedWalls = walls.filter(w => !w.cleared);
    if (unclearedWalls.length === 0) {
      console.log('⏭️ スキップ: 壁なし');
      return;
    }
    // progressが最大（最も手前）の壁
    const currentWall = unclearedWalls.reduce((max, wall) => 
      wall.progress > max.progress ? wall : max
    );
    
    console.log('🎯 対象壁:', currentWall.word.text, 'progress:', currentWall.progress.toFixed(2));
    
    // 正規化関数
    const normalized = (text) => {
      if (!text) return '';
      return text.replace(/[\s\.\,、。？！？!]/g, '');
    };
    
    const userInput = normalized(result);
    const targetText = normalized(currentWall.word.text);
    const targetPronunciation = (currentWall.word.pronunciation || '').toLowerCase().trim();
    
    console.log('📊 比較:', userInput, 'vs 漢字:', targetText, 'vs 発音:', targetPronunciation);
    
    // 判定: 完全一致 or 含む
    const isMatch = (a, b) => {
      if (!a || !b) return false;
      return a === b || a.includes(b) || b.includes(a);
    };
    
    // 1. 漢字との直接比較（完全一致 or 含む）
    let isCorrect = isMatch(userInput, targetText);
    
    // 2. 音声認識結果から各文字を抽出してチェック（重要！）
    // 「倒倒」→「倒」「倒」の各文字が正解と一致するか
    if (!isCorrect) {
      const targetChars = Array.from(targetText);
      const userChars = Array.from(userInput);
      
      // ユーザー入力の各文字が、正解の文字と一致するかチェック
      for (const userChar of userChars) {
        if (targetChars.includes(userChar)) {
          isCorrect = true;
          console.log('✅ 文字一致:', userChar, 'in', targetText);
          break;
        }
      }
    }
    
    // 3. 同音異字チェック（発音記号ベースの判定）
    if (!isCorrect && targetPronunciation) {
      const charToPronMap = buildCharToPronunciationMap();
      const homophoneMap = buildHomophoneMap();
      
      // 正解の単語の発音記号を分割
      const targetPronunciations = targetPronunciation.toLowerCase().trim().split(/\s+/);
      const targetChars = Array.from(targetText);
      const userChars = Array.from(userInput);
      
      console.log('🔍 同音異字検索開始');
      console.log('  正解:', targetText, '→', targetPronunciations);
      console.log('  入力:', userInput);
      
      // 文字数が同じ場合、各文字を1対1で比較
      if (targetChars.length === userChars.length && targetPronunciations.length === targetChars.length) {
        let allMatch = true;
        for (let i = 0; i < targetChars.length; i++) {
          const targetChar = targetChars[i];
          const userChar = userChars[i];
          const targetPron = targetPronunciations[i];
          
          // 同じ文字ならOK
          if (targetChar === userChar) {
            continue;
          }
          
          // ユーザー入力の文字の発音記号を取得
          const userCharProns = charToPronMap.get(userChar) || [];
          const targetCharProns = charToPronMap.get(targetChar) || [];
          
          // 発音記号が一致するかチェック
          const pronMatch = userCharProns.some(up => {
            const upNormalized = up.toLowerCase().trim();
            const upWithoutTone = upNormalized.replace(/[0-9]/g, '');
            const targetPronNormalized = targetPron.toLowerCase().trim();
            const targetPronWithoutTone = targetPronNormalized.replace(/[0-9]/g, '');
            
            return upNormalized === targetPronNormalized || 
                   upWithoutTone === targetPronWithoutTone ||
                   upNormalized === targetPronWithoutTone ||
                   upWithoutTone === targetPronNormalized;
          }) || targetCharProns.some(tp => {
            const tpNormalized = tp.toLowerCase().trim();
            const tpWithoutTone = tpNormalized.replace(/[0-9]/g, '');
            const userPronNormalized = targetPron.toLowerCase().trim();
            const userPronWithoutTone = userPronNormalized.replace(/[0-9]/g, '');
            
            return userCharProns.some(up => {
              const upNormalized = up.toLowerCase().trim();
              const upWithoutTone = upNormalized.replace(/[0-9]/g, '');
              return upNormalized === tpNormalized || 
                     upWithoutTone === tpWithoutTone ||
                     upNormalized === tpWithoutTone ||
                     upWithoutTone === tpNormalized;
            });
          });
          
          if (!pronMatch) {
            allMatch = false;
            console.log(`  ❌ 位置${i}: ${userChar} vs ${targetChar} (発音: ${targetPron})`);
            break;
          } else {
            console.log(`  ✅ 位置${i}: ${userChar} ↔ ${targetChar} (同音異字)`);
          }
        }
        
        if (allMatch) {
          isCorrect = true;
          console.log('✅ 同音異字で完全一致！');
        }
      } else {
        // 文字数が異なる場合、発音記号ベースで判定
        // 正解の各文字の発音記号を取得
        const targetCharPronMap = new Map();
        for (let i = 0; i < targetChars.length; i++) {
          const char = targetChars[i];
          const pron = i < targetPronunciations.length ? targetPronunciations[i] : targetPronunciation;
          targetCharPronMap.set(char, pron);
        }
        
        // ユーザー入力の各文字が、正解のいずれかの文字と同音異字かチェック
        let matchedCount = 0;
        for (const userChar of userChars) {
          const userCharProns = charToPronMap.get(userChar) || [];
          
          // 正解の各文字と比較
          for (const [targetChar, targetPron] of targetCharPronMap.entries()) {
            if (userChar === targetChar) {
              matchedCount++;
              break;
            }
            
            // 発音記号が一致するかチェック
            const pronMatch = userCharProns.some(up => {
              const upNormalized = up.toLowerCase().trim();
              const upWithoutTone = upNormalized.replace(/[0-9]/g, '');
              const targetPronNormalized = targetPron.toLowerCase().trim();
              const targetPronWithoutTone = targetPronNormalized.replace(/[0-9]/g, '');
              
              return upNormalized === targetPronNormalized || 
                     upWithoutTone === targetPronWithoutTone ||
                     upNormalized === targetPronWithoutTone ||
                     upWithoutTone === targetPronNormalized;
            });
            
            if (pronMatch) {
              matchedCount++;
              console.log(`  ✅ 同音異字マッチ: ${userChar} ↔ ${targetChar}`);
              break;
            }
          }
        }
        
        // 全ての文字がマッチしたら正解
        if (matchedCount === userChars.length && matchedCount > 0) {
          isCorrect = true;
          console.log('✅ 同音異字で一致！');
        }
      }
    }
    
    // 4. 登録されているalternativesとの比較
    if (!isCorrect && currentWall.word.alternatives) {
      isCorrect = currentWall.word.alternatives.some(alt => 
        isMatch(userInput, normalized(alt))
      );
    }
    
    // 5. 発音記号との直接比較（音声認識が発音記号を返す場合）
    if (!isCorrect && targetPronunciation) {
      isCorrect = isMatch(userInput.toLowerCase(), targetPronunciation);
      // 発音記号の数字を除いて比較（例: "hou2" vs "hou"）
      const pronunciationWithoutTone = targetPronunciation.replace(/[0-9]/g, '');
      if (!isCorrect && pronunciationWithoutTone) {
        isCorrect = isMatch(userInput.toLowerCase(), pronunciationWithoutTone);
      }
    }
    
    // 6. 英語が返された場合の警告（デバッグ用）
    if (/^[a-zA-Z]+$/.test(userInput) && userInput.length < 5) {
      console.warn('⚠️ 音声認識が英語を返しています:', userInput, '言語設定:', recognition.lang);
    }
    
  // 結果処理
  if (isCorrect) {
    // ✅ 正解: オブジェクト固定 + 即座に通過処理
    console.log('✅ 正解！壁を通過させます');
    currentObject.shape = currentWall.holeShape;
    currentObject.isCorrect = true;
    currentObject.shakeAmount = 0;
    
    // 即座に通過処理
    currentWall.cleared = true;
    gameState.score++;
    gameState.correctCount++;
    gameState.combo++;
    
    if (gameState.combo > gameState.maxCombo) {
      gameState.maxCombo = gameState.combo;
    }
    
    updateScoreDisplay();
    console.log('🎉 スコア:', gameState.score, '枚');
    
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
  console.log('カテゴリー:', gameState.selectedCategoryId);
  console.log('単語数:', currentCategoryWords.length);
  console.log('Canvas要素:', elements.gameCanvas);
  console.log('Canvas Context:', ctx);
  
  // カテゴリーが選択されているか確認
  if (!gameState.selectedCategoryId) {
    alert('カテゴリーを選択してください');
    return;
  }
  
  // カテゴリーがアンロックされているか確認
  if (!isCategoryUnlocked(gameState.selectedCategoryId)) {
    alert('このカテゴリーはまだアンロックされていません');
    return;
  }
  
  // 単語リストが空の場合は警告（後でデータを追加する予定）
  if (currentCategoryWords.length === 0) {
    console.warn('⚠️ このカテゴリーにはまだ単語データがありません');
    // 警告は出すが、ゲームは開始できるようにする（テスト用）
  }
  
  // 画面切り替え
  elements.startScreen.style.display = 'none';
  elements.gameScreen.style.display = 'flex';
  
  // レイアウト確定を待ってからCanvasリサイズ
  await new Promise(resolve => setTimeout(resolve, 100));
  resizeAttempts = 0;
  resizeCanvas();
  
  // BGM再生
  if (bgmAudio) {
    bgmAudio.currentTime = 0; // 最初から再生
    bgmAudio.play().catch(err => console.warn('BGM再生エラー:', err));
  }
  
  // ゲーム状態リセット
  gameState.score = 0;
  gameState.timeRemaining = GAME_CONFIG.GAME_DURATION;
  gameState.combo = 0;
  gameState.maxCombo = 0;
  gameState.correctCount = 0;
  gameState.totalAttempts = 0;
  gameState.isPlaying = false;
  walls = [];
  
  // 単語リストをリセット（新しいゲーム開始時に全ての単語を再度使用可能にする）
  availableWords = [];
  usedWords = [];
  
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
  
  // 最初の1枚を奥（画面外）から生成
  spawnWall(-0.3); // 奥の奥から開始
  
  // 初期オブジェクト生成（最初の壁の穴と違う形）
  spawnInitialObject();
  
  // タイマー開始
  startGameTimer();
  
  // 壁の自動生成を開始（一定間隔で奥から出現）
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
  // 定期的に壁の数をチェックし、3枚未満なら奥から追加
  wallSpawnerInterval = setInterval(() => {
    if (!gameState.isPlaying) return;
    
    const unclearedWalls = walls.filter(w => !w.cleared);
    
    // 壁が3枚未満なら、奥から新しい壁を追加
    if (unclearedWalls.length < GAME_CONFIG.MAX_WALLS) {
      // 最も奥にある壁の位置を取得
      let newPosition = -0.3; // デフォルト位置
      
      if (unclearedWalls.length > 0) {
        // 最も奥の壁を見つける（progressが最小）
        const backWall = unclearedWalls.reduce((min, wall) => 
          wall.progress < min.progress ? wall : min
        );
        // その壁よりもWALL_SPACING分奥に配置
        newPosition = backWall.progress - GAME_CONFIG.WALL_SPACING;
      }
      
      spawnWall(newPosition);
      console.log('🆕 新しい壁を奥から追加 位置:', newPosition.toFixed(2), '（現在:', unclearedWalls.length + 1, '枚）');
    }
  }, 500); // 0.5秒ごとにチェック（より頻繁に）
}

function endGame() {
  console.log('ゲーム終了');
  
  gameState.isPlaying = false;
  
  // BGM停止
  if (bgmAudio) {
    bgmAudio.pause();
    bgmAudio.currentTime = 0;
  }
  
  // 音声認識停止
  stopSpeechRecognition();
  
  // タイマー停止
  if (gameTimer) {
    clearInterval(gameTimer);
    gameTimer = null;
  }
  
  // 壁生成タイマー停止
  if (wallSpawnerInterval) {
    clearInterval(wallSpawnerInterval);
    wallSpawnerInterval = null;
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
  
  // クリア判定と次のカテゴリーアンロック
  checkAndUnlockNextCategory(gameState.score, accuracy);
  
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
  // 最も手前の壁を取得
  const unclearedWalls = walls.filter(w => !w.cleared);
  if (unclearedWalls.length === 0) return;
  
  const currentWall = unclearedWalls.reduce((max, wall) => 
    wall.progress > max.progress ? wall : max
  );
  
  // 壁の穴と違う形をランダム選択
  const shapes = ['circle', 'square', 'triangle'];
  const differentShapes = shapes.filter(s => s !== currentWall.holeShape);
  const randomShape = differentShapes[Math.floor(Math.random() * differentShapes.length)];
  
  currentObject = {
    x: canvas.width * 0.05,   // 壁の穴の最手前位置と一致
    y: canvas.height * 0.88,  // 壁の穴の最手前位置と一致
    shape: randomShape,
    size: GAME_CONFIG.SHAPE_SIZE,
    isCorrect: false,
    shakeAmount: 0.3, // 微震動
    shakeTime: 0
  };
  
  console.log('🔷 新オブジェクト:', randomShape, '/ 最手前の壁:', currentWall.word.text, currentWall.holeShape);
  
  // 音声認識を必ず再開（停止していれば）
  if (!isRecognizing && gameState.isPlaying) {
    console.log('🔄 音声認識を再開します');
    startContinuousRecognition();
  } else if (isRecognizing) {
    console.log('✅ 音声認識は既に動作中');
  }
}

function spawnWall(initialProgress = 0) {
  // カテゴリーが選択されている場合は、そのカテゴリーの単語を使用
  let wordList = [];
  
  if (gameState.selectedCategoryId && currentCategoryWords.length > 0) {
    // カテゴリーから単語を取得
    wordList = currentCategoryWords;
    console.log('🔍 spawnWall - カテゴリー:', gameState.selectedCategoryId, '単語数:', wordList.length);
  } else {
    // フォールバック: 従来のgameWordsから取得
    const levelKey = `level${gameState.level}`;
    wordList = gameWords[gameState.language]?.[levelKey] || [];
    console.log('🔍 spawnWall - フォールバック: 言語:', gameState.language, 'レベル:', levelKey, '単語数:', wordList.length);
  }
  
  if (!wordList || wordList.length === 0) {
    console.error('❌ 単語リストが空です');
    return;
  }
  
  // 使用可能な単語が空の場合、全ての単語をシャッフルしてリセット
  if (availableWords.length === 0) {
    console.log('🔄 全ての単語を使い切りました。再度シャッフルします');
    availableWords = [...wordList]; // 元のリストをコピー
    usedWords = []; // 使用済みリストをリセット
    
    // シャッフル（Fisher-Yatesアルゴリズム）
    for (let i = availableWords.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [availableWords[i], availableWords[j]] = [availableWords[j], availableWords[i]];
    }
    console.log('✅ 単語をシャッフルしました:', availableWords.length, '個');
  }
  
  // 使用可能な単語から1つ選択（先頭から取り出す）
  const word = availableWords.shift(); // 配列の先頭から取り出し
  usedWords.push(word); // 使用済みリストに追加
  
  console.log('🎲 選択された単語:', word.text, '-', word.pronunciation, `(残り: ${availableWords.length}個)`);
  
  const wall = {
    progress: initialProgress, // 初期位置（0: 奥, 0.35: 中央, 0.7: 手前）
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
  
  console.log('壁を生成:', word.text, word.shape, '位置:', initialProgress);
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

// 道路の描画
function drawConveyorBelt() {
  ctx.save();
  
  // 道路のレーン（3D斜め：右上→左下、ほぼ水平、下寄り）
  const topY = canvas.height * 0.5;       // 奥（中央）
  const bottomY = canvas.height * 0.95;   // 手前（画面の最下部まで）- 5番の位置
  const topX = canvas.width * 0.9;        // 奥は右端ギリギリ
  const bottomX = canvas.width * 0.05;    // 手前は左端（5番の位置）
  const topWidth = canvas.width * 0.2;    // 奥の幅
  const bottomWidth = canvas.width * 0.8; // 手前はもっと広く
  
  // 道路の台形（黒いアスファルト）
  ctx.fillStyle = '#2D2D2D';
  ctx.beginPath();
  ctx.moveTo(topX - topWidth / 2, topY);           // 左上
  ctx.lineTo(topX + topWidth / 2, topY);           // 右上
  ctx.lineTo(bottomX + bottomWidth / 2, bottomY);  // 右下
  ctx.lineTo(bottomX - bottomWidth / 2, bottomY);  // 左下
  ctx.closePath();
  ctx.fill();
  
  // 道路の端のライン（グレー）
  ctx.strokeStyle = '#666666';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(topX - topWidth / 2, topY);
  ctx.lineTo(bottomX - bottomWidth / 2, bottomY);
  ctx.moveTo(topX + topWidth / 2, topY);
  ctx.lineTo(bottomX + bottomWidth / 2, bottomY);
  ctx.stroke();
  
  // 白い中央線（縦の破線）- 壁と同期して動く
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 4;
  
  // アニメーションオフセットを適用（0〜1の範囲でループ）
  const dashLength = 40; // 破線の長さ
  const animOffset = (beltState.animationOffset * 1000) % dashLength;
  ctx.setLineDash([20, 20]); // 破線のパターン
  ctx.lineDashOffset = -animOffset; // 負の値で奥から手前に流れる
  
  // 道路の中央に縦線を描画（奥から手前まで）
  ctx.beginPath();
  ctx.moveTo(topX, topY);        // 奥の中央
  ctx.lineTo(bottomX, bottomY);  // 手前の中央
  ctx.stroke();
  
  ctx.setLineDash([]); // 破線をリセット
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
  
  // すべての壁を移動
  walls.forEach(wall => {
    wall.progress += moveSpeed;
  });
  
  // 後退完了チェック（最も手前の壁がターゲット位置に到達したら）
  if (beltState.isReversing) {
    const unclearedWalls = walls.filter(w => !w.cleared);
    if (unclearedWalls.length > 0) {
      const frontWall = unclearedWalls.reduce((max, wall) => 
        wall.progress > max.progress ? wall : max
      );
      
      if (frontWall.progress <= beltState.reverseTarget) {
        console.log('🔄 後退完了:', frontWall.progress, '→', beltState.reverseTarget);
        beltState.isReversing = false;
        // 後退完了後は再チャレンジ可能にするが、一定時間待つ
        setTimeout(() => {
          walls.forEach(w => w.collisionChecked = false);
          console.log('♻️ 衝突判定リセット - 再チャレンジ可能');
        }, 1500);
      }
    }
  }
  
  // 壁の削除とフィルタリング
  walls = walls.filter(wall => {
    // クリアした壁がゴール地点（手前）に到達したら即座に削除
    if (wall.cleared && wall.progress > 1.0) {
      console.log('✅ 壁がゴール通過、消去');
      // wallSpawnerIntervalが自動的に新しい壁を追加する
      
      // 新しいオブジェクトを生成して音声認識を再開
      setTimeout(() => {
        spawnInitialObject();
      }, 100);
      
      return false;
    }
    
    // 後退しすぎた壁も削除（ただし後退中は削除しない）
    if (!beltState.isReversing && wall.progress < -0.5) {
      console.log('壁が画面外（奥）に消えました');
      return false;
    }
    
    return true;
  });
  
  // 壁を奥から手前の順にソート（progressが小さい順）
  const sortedWalls = [...walls].sort((a, b) => a.progress - b.progress);
  
  // ソートした順序で描画（奥の壁から先に描画）
  sortedWalls.forEach(wall => {
    drawWall(wall, wall.progress);
    checkCollision(wall, wall.progress);
  });
}

function drawWall(wall, actualProgress) {
  // 画面外の壁は描画しない
  if (actualProgress < -0.5 || actualProgress > 1.5) {
    return;
  }
  
  ctx.save();
  
  // スケール計算用にprogressを0-1に制限（見た目用）
  const progressForScale = Math.max(0, Math.min(1, actualProgress));
  
  // 遠近法スケール（0=奥、1=手前）
  const scale = GAME_CONFIG.PERSPECTIVE_SCALE_MIN + 
                (GAME_CONFIG.PERSPECTIVE_SCALE_MAX - GAME_CONFIG.PERSPECTIVE_SCALE_MIN) * progressForScale;
  
  // 位置計算（右上→左下の斜め移動）
  // progress = 0.85 でオブジェクトと重なるように設定
  const collisionZone = GAME_CONFIG.COLLISION_ZONE; // 0.85
  const startX = canvas.width * 0.75;  // 奥
  const targetX = canvas.width * 0.05; // オブジェクト位置
  const startY = canvas.height * 0.5;  // 奥
  const targetY = canvas.height * 0.88; // オブジェクト位置
  
  // progressを0-1にクランプしてから、collisionZoneで正規化
  const clampedProgress = Math.max(0, Math.min(1, actualProgress));
  const normalizedProgress = clampedProgress / collisionZone; // 0.85で1.0になる
  const wallX = startX + (targetX - startX) * normalizedProgress;
  const wallY = startY + (targetY - startY) * normalizedProgress;
  
  // スケールに応じたサイズ
  const wallWidth = wall.width * scale;
  const wallHeight = wall.height * scale;
  
  // 不透明度（遠いほど薄い）
  const opacity = 0.5 + 0.5 * clampedProgress;
  
  // レンガの壁 - 道路の幅いっぱいに広げる
  const topWidth = canvas.width * 0.2;
  const bottomWidth = canvas.width * 0.6;
  const beltWidth = topWidth + (bottomWidth - topWidth) * clampedProgress;
  
  // 壁の幅を道路の幅の95%に（両端ギリギリまで）
  const adjustedWallWidth = Math.min(wallWidth, beltWidth * 0.95);
  
  // レンガのサイズ
  const brickWidth = 40 * scale;
  const brickHeight = 20 * scale;
  const mortarWidth = 2 * scale;
  
  // レンガを一つずつ描画
  const wallLeft = wallX - adjustedWallWidth / 2;
  const wallTop = wallY - wallHeight / 2;
  
  const rows = Math.ceil(wallHeight / (brickHeight + mortarWidth));
  const cols = Math.ceil(adjustedWallWidth / (brickWidth + mortarWidth));
  
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      // レンガのオフセット（千鳥配置）
      const offsetX = (row % 2) * (brickWidth / 2);
      const x = wallLeft + col * (brickWidth + mortarWidth) + offsetX;
      const y = wallTop + row * (brickHeight + mortarWidth);
      
      // 壁の範囲外は描画しない
      if (x > wallLeft + adjustedWallWidth) continue;
      
      // レンガの色（少しランダムに）
      const colorVariation = Math.sin(row * col) * 10;
      const r = 210 + colorVariation;
      const g = 125 + colorVariation;
      const b = 80;
      
      // レンガを描画
      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.fillRect(x, y, brickWidth, brickHeight);
      
      // レンガの影（立体感）
      ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
      ctx.fillRect(x + brickWidth - 3 * scale, y, 3 * scale, brickHeight);
      ctx.fillRect(x, y + brickHeight - 2 * scale, brickWidth, 2 * scale);
    }
  }
  
  // 目地（グレー）を描画
  ctx.strokeStyle = '#A0A0A0';
  ctx.lineWidth = mortarWidth;
  
  // 横の目地
  for (let row = 0; row <= rows; row++) {
    const y = wallTop + row * (brickHeight + mortarWidth);
    ctx.beginPath();
    ctx.moveTo(wallLeft, y);
    ctx.lineTo(wallLeft + adjustedWallWidth, y);
    ctx.stroke();
  }
  
  // 縦の目地
  for (let row = 0; row < rows; row++) {
    const offsetX = (row % 2) * (brickWidth / 2);
    for (let col = 0; col <= cols; col++) {
      const x = wallLeft + col * (brickWidth + mortarWidth) + offsetX;
      const y = wallTop + row * (brickHeight + mortarWidth);
      
      if (x > wallLeft + adjustedWallWidth) continue;
      
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + brickHeight + mortarWidth);
      ctx.stroke();
    }
  }
  
  // 壁の外枠
  ctx.strokeStyle = '#8B4513';
  ctx.lineWidth = 4 * scale;
  ctx.strokeRect(wallLeft, wallTop, adjustedWallWidth, wallHeight);
  
  // 文字を表示（漢字と発音記号）
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.3)';
  ctx.shadowBlur = 2;
  
  // 漢字（大きく表示）
  ctx.font = `bold ${Math.max(28, 42 * scale)}px Arial`;
  ctx.textBaseline = 'top';
  ctx.fillText(wall.word.text, wallX, wallY - wallHeight / 2 + 15 * scale);
  
  // 発音記号（小さく、漢字の下に表示）
  ctx.font = `${Math.max(14, 20 * scale)}px Arial`;
  ctx.fillStyle = '#FCD34D'; // 黄色
  ctx.fillText(wall.word.pronunciation, wallX, wallY - wallHeight / 2 + 15 * scale + Math.max(32, 48 * scale));
  
  ctx.shadowBlur = 0;
  
  // くり抜かれた穴を描画（壁の中央に配置）
  const holeX = wallX;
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
      
      // オブジェクトをリセット（次の壁で誤通過を防ぐ）
      currentObject.isCorrect = false;
      currentObject.shakeAmount = 0.3;
      
      // 壁が完全に画面から消えるまで待ってから次の準備
      // updateAndDrawWalls()内で壁が削除されたときに処理する
      
    } else {
      // 💥 衝突！ベルトコンベア全体を後退
      if (!beltState.isReversing) {
        beltState.isReversing = true;
        // 1/3距離を後退するターゲットを設定
        beltState.reverseTarget = wall.progress - GAME_CONFIG.REVERSE_DISTANCE;
        console.log('💥 衝突！後退開始:', wall.progress, '→', beltState.reverseTarget);
      }
      wall.collisionChecked = false; // 再チャレンジ可能にする
      
      gameState.combo = 0;
      hideCombo();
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
document.addEventListener('DOMContentLoaded', async () => {
  // 単語リストの読み込みを待つ
  if (typeof loadGameWords === 'function') {
    await loadGameWords();
  } else if (typeof gameWordsLoadPromise === 'object' && gameWordsLoadPromise instanceof Promise) {
    await gameWordsLoadPromise;
  } else {
    // gameData.jsが読み込まれていない場合、少し待つ
    await new Promise(resolve => setTimeout(resolve, 100));
    if (typeof loadGameWords === 'function') {
      await loadGameWords();
    }
  }
  
  // 単語リストが読み込まれているか確認
  if (!gameWords || Object.keys(gameWords).length === 0) {
    console.warn('⚠️ 単語リストがまだ読み込まれていません。再試行します...');
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  
  init();
});

