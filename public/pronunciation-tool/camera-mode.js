// カメラモード: MediaPipeで顔のメッシュと口の形状を取得

let cameraMode = false;
let faceMesh = null;
let camera = null;
let videoElement = null;
let canvasElement = null;
let showLandmarks = true;
let mouthShapeData = null;
let autoZoom = true; // 口の自動ズーム機能
let mouthBoundingBox = null; // 口のバウンディングボックス
let fixedMouthBoundingBox = null; // 固定されたバウンディングボックス（拡大縮小を防ぐため）
let boundingBoxSmoothing = 0.1; // スムージング係数（0.1 = ゆっくり変化）

// MediaPipe Face Meshの口のランドマークインデックス（468点中）
const MOUTH_LANDMARKS = {
  // 外唇（上）
  outerUpper: [61, 84, 17, 314, 405, 320, 307, 375, 321, 308, 324, 318],
  // 外唇（下）
  outerLower: [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308],
  // 内唇（上）
  innerUpper: [78, 81, 80, 82, 13, 312, 311, 310, 415],
  // 内唇（下）
  innerLower: [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308],
  // 口角
  corners: [61, 291]
};

// 公開版ではカメラモードを一時非公開（ローカル編集側で継続調整）
const CAMERA_MODE_PUBLIC_ENABLED = false;

// モード切り替え（app.jsのelオブジェクトに追加するため、個別に取得）
const cameraEl = {
  btnMicMode: document.getElementById('btnMicMode'),
  btnCameraMode: document.getElementById('btnCameraMode'),
  cameraPanel: document.getElementById('cameraPanel'),
  cameraVideo: document.getElementById('cameraVideo'),
  cameraCanvas: document.getElementById('cameraCanvas'),
  demoVideo: document.getElementById('demoVideo'),
  demoCanvas: document.getElementById('demoCanvas'),
  demoVideoInput: document.getElementById('demoVideoInput'),
  btnLoadDemo: document.getElementById('btnLoadDemo'),
  btnToggleLandmarks: document.getElementById('btnToggleLandmarks'),
  btnToggleAutoZoom: document.getElementById('btnToggleAutoZoom'),
  wgraph: document.getElementById('wgraph'),
  pgraph: document.getElementById('pgraph')
};

// マイクモードとカメラモードの切り替え
if (cameraEl.btnMicMode && cameraEl.btnCameraMode) {
  cameraEl.btnMicMode.addEventListener('click', () => {
    switchToMicMode();
  });

  if (CAMERA_MODE_PUBLIC_ENABLED) {
    cameraEl.btnCameraMode.addEventListener('click', () => {
      switchToCameraMode();
    });
  }
}

function switchToMicMode() {
  cameraMode = false;
  cameraEl.btnMicMode.classList.add('active');
  cameraEl.btnCameraMode.classList.remove('active');
  cameraEl.cameraPanel.style.display = 'none';
  if (cameraEl.wgraph) {
    cameraEl.wgraph.style.display = '';
  }
  if (cameraEl.pgraph) {
    cameraEl.pgraph.style.display = '';
  }
  if (typeof syncWaveformPanel === 'function') {
    syncWaveformPanel();
  }
  if (typeof dographs === 'function') {
    requestAnimationFrame(() => dographs());
  }

  // カメラを停止
  stopCamera();
}

function switchToCameraMode() {
  if (!CAMERA_MODE_PUBLIC_ENABLED) {
    return;
  }
  cameraMode = true;
  cameraEl.btnMicMode.classList.remove('active');
  cameraEl.btnCameraMode.classList.add('active');
  cameraEl.cameraPanel.style.display = 'flex';
  cameraEl.wgraph.style.display = 'none';
  cameraEl.pgraph.style.display = 'none';
  
  // カメラを開始
  startCamera();
}

// カメラ開始
async function startCamera() {
  if (!CAMERA_MODE_PUBLIC_ENABLED) {
    return;
  }
  try {
    videoElement = cameraEl.cameraVideo;
    canvasElement = cameraEl.cameraCanvas;
    
    // カメラストリームを取得
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { 
        facingMode: 'user',
        width: { ideal: 640 },
        height: { ideal: 480 }
      }
    });
    
    videoElement.srcObject = stream;
    videoElement.onloadedmetadata = () => {
      videoElement.play();
      initializeMediaPipe();
    };
    
  } catch (error) {
    console.error('カメラエラー:', error);
    alert('カメラへのアクセスが必要です。ブラウザの設定を確認してください。');
  }
}

// カメラ停止
function stopCamera() {
  // カメラモードを無効化（ループを停止）
  cameraMode = false;
  
  if (videoElement && videoElement.srcObject) {
    videoElement.srcObject.getTracks().forEach(track => track.stop());
    videoElement.srcObject = null;
  }
  if (camera) {
    try {
      camera.stop();
    } catch (error) {
      console.error('カメラ停止エラー:', error);
    }
    camera = null;
  }
  if (faceMesh) {
    try {
      faceMesh.close();
    } catch (error) {
      console.error('FaceMeshクローズエラー:', error);
    }
    faceMesh = null;
  }
}

// MediaPipe Face Meshの初期化
function initializeMediaPipe() {
  if (!CAMERA_MODE_PUBLIC_ENABLED) {
    return;
  }
  try {
    faceMesh = new FaceMesh({
      locateFile: (file) => {
        return `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`;
      }
    });
    
    faceMesh.setOptions({
      maxNumFaces: 1,
      refineLandmarks: true,
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5
    });
    
    faceMesh.onResults(onFaceMeshResults);
    
    // Cameraユーティリティを使用
    if (typeof Camera !== 'undefined') {
      camera = new Camera(videoElement, {
        onFrame: async () => {
          // カメラモードが有効で、必要なオブジェクトが存在する場合のみ処理
          if (!cameraMode || !faceMesh || !videoElement || videoElement.readyState !== videoElement.HAVE_ENOUGH_DATA) {
            return;
          }
          try {
            await faceMesh.send({ image: videoElement });
          } catch (error) {
            // エラーが発生したらループを停止
            console.error('FaceMesh送信エラー:', error);
            if (cameraMode) {
              stopCamera();
            }
          }
        },
        width: 640,
        height: 480
      });
      camera.start();
    } else {
      // Cameraユーティリティが読み込まれていない場合、手動でフレームを処理
      processVideoFrame();
    }
  } catch (error) {
    console.error('MediaPipe初期化エラー:', error);
    alert('MediaPipeの初期化に失敗しました。ページをリロードしてください。');
  }
}

// 手動でビデオフレームを処理
let processVideoFrameId = null;
function processVideoFrame() {
  // カメラモードが無効になったら停止
  if (!cameraMode) {
    return;
  }
  
  // 必要なオブジェクトが存在しない場合は停止
  if (!videoElement || !faceMesh || videoElement.readyState !== videoElement.HAVE_ENOUGH_DATA) {
    if (cameraMode) {
      processVideoFrameId = requestAnimationFrame(processVideoFrame);
    }
    return;
  }
  
  // エラーが発生したらループを停止
  faceMesh.send({ image: videoElement }).catch(err => {
    console.error('FaceMesh送信エラー:', err);
    if (cameraMode) {
      stopCamera();
    }
  });
  
  // カメラモードが有効な場合のみ次のフレームを処理
  if (cameraMode) {
    processVideoFrameId = requestAnimationFrame(processVideoFrame);
  }
}

// MediaPipeの結果を処理
function onFaceMeshResults(results) {
  const ctx = canvasElement.getContext('2d');
  canvasElement.width = videoElement.videoWidth;
  canvasElement.height = videoElement.videoHeight;
  
  if (!results.multiFaceLandmarks || results.multiFaceLandmarks.length === 0) {
    // 顔が検出されていない場合、カメラ映像だけを表示
    ctx.clearRect(0, 0, canvasElement.width, canvasElement.height);
    ctx.drawImage(videoElement, 0, 0, canvasElement.width, canvasElement.height);
    mouthBoundingBox = null;
    return;
  }
  
  const landmarks = results.multiFaceLandmarks[0];
  
  // 口の形状を抽出
  extractMouthShape(landmarks);
  
  // 口と鼻のバウンディングボックスを計算
  if (mouthShapeData && mouthShapeData.points.outerUpper.length > 0) {
    calculateMouthBoundingBox(mouthShapeData.points, landmarks);
  }
  
  // カメラ映像を描画（口の領域を拡大）
  if (autoZoom && mouthBoundingBox) {
    drawMouthZoom(ctx, mouthBoundingBox);
  } else {
    ctx.clearRect(0, 0, canvasElement.width, canvasElement.height);
    ctx.drawImage(videoElement, 0, 0, canvasElement.width, canvasElement.height);
  }
  
  // ランドマークを描画（顔のメッシュ）
  if (showLandmarks) {
    drawFaceMesh(ctx, landmarks);
  }
}

  // 口と鼻のバウンディングボックスを計算（口を中心に、上方向に鼻を含める）
  // 拡大縮小を防ぐため、最初に検出したバウンディングボックスを固定する
  function calculateMouthBoundingBox(mouthPoints, landmarks) {
  // 口のすべての点からバウンディングボックスを計算
  const mouthPointsList = [
    ...mouthPoints.outerUpper,
    ...mouthPoints.outerLower,
    ...mouthPoints.corners
  ];
  
  if (mouthPointsList.length === 0) {
    mouthBoundingBox = null;
    return;
  }
  
  // 口のバウンディングボックスを計算（中心は口の位置）
  let mouthMinX = Infinity, mouthMinY = Infinity;
  let mouthMaxX = -Infinity, mouthMaxY = -Infinity;
  
  mouthPointsList.forEach(point => {
    if (point.x < mouthMinX) mouthMinX = point.x;
    if (point.x > mouthMaxX) mouthMaxX = point.x;
    if (point.y < mouthMinY) mouthMinY = point.y;
    if (point.y > mouthMaxY) mouthMaxY = point.y;
  });
  
  // 鼻のランドマークから最も上の点を取得（上方向の拡張用）
  let noseTopY = Infinity;
  if (landmarks) {
    const noseIndices = [
      1, 2, 5, 4, 6, 19, 20, 94, 125, 141, 235, 236, 3, 51, 48, 115, 131, 134, 102, 49, 220, 305, 290, 289
    ];
    
    noseIndices.forEach(index => {
      if (landmarks[index] && landmarks[index].y < noseTopY) {
        noseTopY = landmarks[index].y;
      }
    });
  }
  
  // 口の中心とサイズを計算
  const mouthCenterX = (mouthMinX + mouthMaxX) / 2;
  const mouthCenterY = (mouthMinY + mouthMaxY) / 2;
  const mouthWidth = mouthMaxX - mouthMinX;
  const mouthHeight = mouthMaxY - mouthMinY;
  
  // 横方向のパディング（画角を広げる）
  const paddingX = 0.8; // 80%の余白
  const paddedWidth = mouthWidth * (1 + paddingX * 2);
  
  // 縦方向のパディング（下方向と上方向で異なる、画角を広げる）
  const paddingBottom = 0.6; // 下方向は60%の余白
  const paddingTop = 0.8; // 上方向は80%の余白（鼻を含めるため）
  
  // 上方向の拡張：鼻の最上部まで含める
  let topExtension = 0;
  if (noseTopY !== Infinity && noseTopY < mouthMinY) {
    // 鼻が口より上にある場合、鼻の上端まで含める
    const noseExtension = mouthMinY - noseTopY;
    topExtension = noseExtension * 1.2; // 鼻の上に20%の余白を追加
  } else {
    // 鼻が検出されない場合、口の上にパディングを追加
    topExtension = mouthHeight * paddingTop;
  }
  
  const bottomExtension = mouthHeight * paddingBottom;
  
  // 口の中心が画面の中心に来るように、上下の拡張を計算
  // 上方向と下方向の拡張が同じになるように調整
  const totalHeight = mouthHeight + topExtension + bottomExtension;
  
  // 口の中心を画面の中心に配置するためのY座標を計算
  const centerY = mouthCenterY;
  const topY = centerY - (totalHeight / 2);
  const bottomY = centerY + (totalHeight / 2);
  
  const newBoundingBox = {
    x: Math.max(0, Math.min(1, mouthCenterX - paddedWidth / 2)),
    y: Math.max(0, Math.min(1, topY)),
    width: Math.min(1, paddedWidth),
    height: Math.min(1, Math.min(1, bottomY) - Math.max(0, topY))
  };
  
  // 固定されたバウンディングボックスが存在しない場合、または大きく変化した場合のみ更新
  if (!fixedMouthBoundingBox) {
    // 最初の検出時は固定
    fixedMouthBoundingBox = { ...newBoundingBox };
    mouthBoundingBox = { ...newBoundingBox };
  } else {
    // 固定されたバウンディングボックスを使用（拡大縮小を防ぐ）
    mouthBoundingBox = { ...fixedMouthBoundingBox };
  }
}

// 口の領域を拡大表示
function drawMouthZoom(ctx, bbox) {
  const videoWidth = videoElement.videoWidth;
  const videoHeight = videoElement.videoHeight;
  const canvasWidth = canvasElement.width;
  const canvasHeight = canvasElement.height;
  
  // ソース領域（元の映像から切り取る部分）
  const sx = bbox.x * videoWidth;
  const sy = bbox.y * videoHeight;
  const sw = bbox.width * videoWidth;
  const sh = bbox.height * videoHeight;
  
  // アスペクト比を維持して拡大
  const scale = Math.max(canvasWidth / sw, canvasHeight / sh);
  const scaledWidth = sw * scale;
  const scaledHeight = sh * scale;
  
  // 中央に配置
  const dx = (canvasWidth - scaledWidth) / 2;
  const dy = (canvasHeight - scaledHeight) / 2;
  
  ctx.clearRect(0, 0, canvasWidth, canvasHeight);
  ctx.drawImage(
    videoElement,
    sx, sy, sw, sh,  // ソース領域
    dx, dy, scaledWidth, scaledHeight  // 描画領域
  );
}

// 口の形状を抽出
function extractMouthShape(landmarks) {
  const mouthPoints = {
    outerUpper: [],
    outerLower: [],
    innerUpper: [],
    innerLower: [],
    corners: []
  };
  
  // 外唇（上）の点を取得
  MOUTH_LANDMARKS.outerUpper.forEach(idx => {
    if (landmarks[idx]) {
      mouthPoints.outerUpper.push({
        x: landmarks[idx].x,
        y: landmarks[idx].y,
        z: landmarks[idx].z || 0
      });
    }
  });
  
  // 外唇（下）の点を取得
  MOUTH_LANDMARKS.outerLower.forEach(idx => {
    if (landmarks[idx]) {
      mouthPoints.outerLower.push({
        x: landmarks[idx].x,
        y: landmarks[idx].y,
        z: landmarks[idx].z || 0
      });
    }
  });
  
  // 口角を取得
  MOUTH_LANDMARKS.corners.forEach(idx => {
    if (landmarks[idx]) {
      mouthPoints.corners.push({
        x: landmarks[idx].x,
        y: landmarks[idx].y,
        z: landmarks[idx].z || 0
      });
    }
  });
  
  // 口の開き具合を計算（口角間の距離）
  let mouthOpenness = 0;
  if (mouthPoints.corners.length >= 2) {
    const corner1 = mouthPoints.corners[0];
    const corner2 = mouthPoints.corners[1];
    const distance = Math.sqrt(
      Math.pow(corner2.x - corner1.x, 2) + 
      Math.pow(corner2.y - corner1.y, 2)
    );
    mouthOpenness = distance;
  }
  
  // 口の高さを計算（上下の唇の距離）
  let mouthHeight = 0;
  if (mouthPoints.outerUpper.length > 0 && mouthPoints.outerLower.length > 0) {
    const upperCenter = mouthPoints.outerUpper.reduce((sum, p) => sum + p.y, 0) / mouthPoints.outerUpper.length;
    const lowerCenter = mouthPoints.outerLower.reduce((sum, p) => sum + p.y, 0) / mouthPoints.outerLower.length;
    mouthHeight = Math.abs(upperCenter - lowerCenter);
  }
  
  mouthShapeData = {
    points: mouthPoints,
    openness: mouthOpenness,
    height: mouthHeight,
    timestamp: Date.now()
  };
}

// ランドマークを描画（顔のメッシュ）
function drawFaceMesh(ctx, landmarks) {
  // 注意: ctxとcanvasElementは既に設定されている前提
  const canvasWidth = canvasElement.width;
  const canvasHeight = canvasElement.height;
  
  // 自動ズームが有効な場合、ランドマークの座標をスケール調整
  let scaleX = 1;
  let scaleY = 1;
  let offsetX = 0;
  let offsetY = 0;
  
  if (autoZoom && mouthBoundingBox) {
    const videoWidth = videoElement.videoWidth;
    const videoHeight = videoElement.videoHeight;
    const bbox = mouthBoundingBox;
    
    const sx = bbox.x * videoWidth;
    const sy = bbox.y * videoHeight;
    const sw = bbox.width * videoWidth;
    const sh = bbox.height * videoHeight;
    
    const zoomScale = Math.max(canvasWidth / sw, canvasHeight / sh);
    scaleX = zoomScale;
    scaleY = zoomScale;
    
    const scaledWidth = sw * zoomScale;
    const scaledHeight = sh * zoomScale;
    offsetX = (canvasWidth - scaledWidth) / 2 - sx * zoomScale;
    offsetY = (canvasHeight - scaledHeight) / 2 - sy * zoomScale;
  }
  
  // MediaPipeのdrawing_utilsを使用してメッシュを描画
  // drawing_utilsはグローバルスコープにdrawConnectorsとdrawLandmarksを提供
  if (typeof drawConnectors !== 'undefined' && typeof drawLandmarks !== 'undefined') {
    try {
      // 自動ズームが有効な場合、座標変換を適用
      if (autoZoom && mouthBoundingBox) {
        ctx.save();
        ctx.translate(offsetX, offsetY);
        ctx.scale(scaleX, scaleY);
      }
      
      // 顔のメッシュを描画（MediaPipeの標準的な接続パターンを使用）
      // FACEMESH_*定数はface_mesh.jsから提供される
      // 半透明の灰色、太さを1/3に
      const meshColor = 'rgba(128, 128, 128, 0.3)'; // 半透明の灰色
      const meshLineWidth = 0.33; // 1/3の太さ
      
      if (typeof FACEMESH_TESSELATION !== 'undefined') {
        drawConnectors(ctx, landmarks, FACEMESH_TESSELATION, {color: meshColor, lineWidth: meshLineWidth});
      }
      if (typeof FACEMESH_RIGHT_EYE !== 'undefined') {
        drawConnectors(ctx, landmarks, FACEMESH_RIGHT_EYE, {color: meshColor, lineWidth: meshLineWidth});
      }
      if (typeof FACEMESH_RIGHT_EYEBROW !== 'undefined') {
        drawConnectors(ctx, landmarks, FACEMESH_RIGHT_EYEBROW, {color: meshColor, lineWidth: meshLineWidth});
      }
      if (typeof FACEMESH_LEFT_EYE !== 'undefined') {
        drawConnectors(ctx, landmarks, FACEMESH_LEFT_EYE, {color: meshColor, lineWidth: meshLineWidth});
      }
      if (typeof FACEMESH_LEFT_EYEBROW !== 'undefined') {
        drawConnectors(ctx, landmarks, FACEMESH_LEFT_EYEBROW, {color: meshColor, lineWidth: meshLineWidth});
      }
      if (typeof FACEMESH_FACE_OVAL !== 'undefined') {
        drawConnectors(ctx, landmarks, FACEMESH_FACE_OVAL, {color: meshColor, lineWidth: meshLineWidth});
      }
      // 口の赤い線の太さを半分に
      if (typeof FACEMESH_LIPS !== 'undefined') {
        drawConnectors(ctx, landmarks, FACEMESH_LIPS, {color: '#ff0000', lineWidth: 1}); // 2から1に変更
      }
      
      // ランドマークポイントを描画（小さな点、オプション）
      // drawLandmarks(ctx, landmarks, {color: '#00ff00', radius: 1});
      
      if (autoZoom && mouthBoundingBox) {
        ctx.restore();
      }
    } catch (error) {
      console.error('メッシュ描画エラー:', error);
      // エラーが発生した場合はフォールバック
      drawMouthOnly(ctx);
    }
  } else {
    // drawing_utilsが読み込まれていない場合のフォールバック
    drawMouthOnly(ctx);
  }
}

// 口の部分だけを描画（フォールバック）
function drawMouthOnly(ctx) {
  if (mouthShapeData && mouthShapeData.points.outerUpper.length > 0) {
    ctx.strokeStyle = '#ff0000';
    ctx.lineWidth = 2;
    
    // 外唇（上）を描画
    ctx.beginPath();
    mouthShapeData.points.outerUpper.forEach((point, idx) => {
      const x = point.x * canvasElement.width;
      const y = point.y * canvasElement.height;
      if (idx === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    });
    ctx.closePath();
    ctx.stroke();
    
    // 外唇（下）を描画
    ctx.beginPath();
    mouthShapeData.points.outerLower.forEach((point, idx) => {
      const x = point.x * canvasElement.width;
      const y = point.y * canvasElement.height;
      if (idx === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    });
    ctx.closePath();
    ctx.stroke();
  }
}

// コントロールボタン
if (cameraEl.btnToggleLandmarks) {
  cameraEl.btnToggleLandmarks.addEventListener('click', () => {
    showLandmarks = !showLandmarks;
    cameraEl.btnToggleLandmarks.textContent = showLandmarks ? 'ランドマーク非表示' : 'ランドマーク表示';
  });
}

if (cameraEl.btnToggleAutoZoom) {
  cameraEl.btnToggleAutoZoom.addEventListener('click', () => {
    autoZoom = !autoZoom;
    cameraEl.btnToggleAutoZoom.textContent = autoZoom ? '口を追尾' : '口を追尾OFF';
    cameraEl.btnToggleAutoZoom.classList.toggle('active', autoZoom);
  });
}

// お手本動画の読み込み
if (cameraEl.btnLoadDemo && cameraEl.demoVideoInput) {
  cameraEl.btnLoadDemo.addEventListener('click', () => {
    cameraEl.demoVideoInput.click();
  });
  
  cameraEl.demoVideoInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file && file.type.startsWith('video/')) {
      const url = URL.createObjectURL(file);
      cameraEl.demoVideo.src = url;
      cameraEl.demoVideo.style.display = 'block';
      
      // プレースホルダーを非表示
      const placeholder = cameraEl.demoCanvas.parentElement.querySelector('.demo-placeholder');
      if (placeholder) {
        placeholder.style.display = 'none';
      }
      
      // お手本動画にもMediaPipeを適用
      cameraEl.demoVideo.addEventListener('loadedmetadata', () => {
        initializeDemoMediaPipe();
      });
      
      cameraEl.demoVideo.play();
    }
  });
}

// お手本動画用のMediaPipe初期化
let demoFaceMesh = null;
function initializeDemoMediaPipe() {
  if (!cameraEl.demoVideo || !cameraEl.demoCanvas) return;
  
  try {
    demoFaceMesh = new FaceMesh({
      locateFile: (file) => {
        return `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`;
      }
    });
    
    demoFaceMesh.setOptions({
      maxNumFaces: 1,
      refineLandmarks: true,
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5
    });
    
    demoFaceMesh.onResults(onDemoFaceMeshResults);
    
    // お手本動画のフレームを処理
    processDemoVideoFrame();
  } catch (error) {
    console.error('お手本MediaPipe初期化エラー:', error);
  }
}

// お手本動画のフレームを処理
function processDemoVideoFrame() {
  if (!cameraEl.demoVideo || !demoFaceMesh || cameraEl.demoVideo.paused) {
    return;
  }
  
  if (cameraEl.demoVideo.readyState >= cameraEl.demoVideo.HAVE_CURRENT_DATA) {
    try {
      demoFaceMesh.send({ image: cameraEl.demoVideo });
    } catch (error) {
      console.error('お手本FaceMesh送信エラー:', error);
    }
  }
  
  requestAnimationFrame(processDemoVideoFrame);
}

// お手本動画のMediaPipe結果を処理
function onDemoFaceMeshResults(results) {
  const ctx = cameraEl.demoCanvas.getContext('2d');
  cameraEl.demoCanvas.width = cameraEl.demoVideo.videoWidth;
  cameraEl.demoCanvas.height = cameraEl.demoVideo.videoHeight;
  
  ctx.clearRect(0, 0, cameraEl.demoCanvas.width, cameraEl.demoCanvas.height);
  ctx.drawImage(cameraEl.demoVideo, 0, 0, cameraEl.demoCanvas.width, cameraEl.demoCanvas.height);
  
  if (results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0) {
    const landmarks = results.multiFaceLandmarks[0];
    
    // ランドマークを描画
    if (showLandmarks) {
      drawDemoFaceMesh(ctx, landmarks);
    }
  }
}

// お手本動画のメッシュを描画
function drawDemoFaceMesh(ctx, landmarks) {
  const canvasWidth = cameraEl.demoCanvas.width;
  const canvasHeight = cameraEl.demoCanvas.height;
  
  if (typeof drawConnectors !== 'undefined' && typeof drawLandmarks !== 'undefined') {
    try {
      const meshColor = 'rgba(128, 128, 128, 0.3)';
      const meshLineWidth = 0.33;
      
      if (typeof FACEMESH_TESSELATION !== 'undefined') {
        drawConnectors(ctx, landmarks, FACEMESH_TESSELATION, {color: meshColor, lineWidth: meshLineWidth});
      }
      if (typeof FACEMESH_RIGHT_EYE !== 'undefined') {
        drawConnectors(ctx, landmarks, FACEMESH_RIGHT_EYE, {color: meshColor, lineWidth: meshLineWidth});
      }
      if (typeof FACEMESH_RIGHT_EYEBROW !== 'undefined') {
        drawConnectors(ctx, landmarks, FACEMESH_RIGHT_EYEBROW, {color: meshColor, lineWidth: meshLineWidth});
      }
      if (typeof FACEMESH_LEFT_EYE !== 'undefined') {
        drawConnectors(ctx, landmarks, FACEMESH_LEFT_EYE, {color: meshColor, lineWidth: meshLineWidth});
      }
      if (typeof FACEMESH_LEFT_EYEBROW !== 'undefined') {
        drawConnectors(ctx, landmarks, FACEMESH_LEFT_EYEBROW, {color: meshColor, lineWidth: meshLineWidth});
      }
      if (typeof FACEMESH_FACE_OVAL !== 'undefined') {
        drawConnectors(ctx, landmarks, FACEMESH_FACE_OVAL, {color: meshColor, lineWidth: meshLineWidth});
      }
      if (typeof FACEMESH_LIPS !== 'undefined') {
        drawConnectors(ctx, landmarks, FACEMESH_LIPS, {color: '#ff0000', lineWidth: 1});
      }
    } catch (error) {
      console.error('お手本メッシュ描画エラー:', error);
    }
  }
}

// 口の形状データを取得する関数（外部から呼び出し可能）
function getMouthShape() {
  return mouthShapeData;
}

// 顔のランドマークデータを取得する関数（外部から呼び出し可能）
function getFaceLandmarks() {
  // 最新のランドマークデータを返す（実装が必要な場合は追加）
  return null;
}
