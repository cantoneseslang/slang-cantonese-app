## 発音チェックツール（Wv/Fx クローン）

このツールは、マイク入力から音声を取得して以下を表示するシンプルなウェブアプリです。
- **Wv（Waveform）**: 波形描画と時間グリッド
- **Fx（Pitch）**: 基本周波数トラック（点・折れ線・補間線）

参考実装として下記を解析し、同等の処理フローを再現しています。
- 参考: [RETONE2 - Pitch analysis and modification](https://www.speechandhearing.net/laboratory/retone/)

---

## 主要機能
- **マイク録音**: ブラウザから `getUserMedia` でモノラル音声を取得
- **Wv（波形）表示**: ミニマックス集約で高速描画、時間グリッドを重ねて視認性を向上
- **Fx（ピッチ）表示**:
  - 有声点（灰色の点）と **スタイライズ線（赤）**
  - 欠損補間 `fxinterp` を **青の連続線** で常時表示（無声区間の視覚的連続性を確保）
  - 周波数は **対数スケール** で描画
- **ズーム/スクロール**: 上下グラフで時間軸を共通化、グリッドも同期
- **軽量・スタティック**: 静的ファイルのみで動作（サーバは任意の静的サーバで可）

---

## ピッチ推定パイプライン（RETONE準拠）
- **下処理（ダウンサンプリング）**
  - 3倍ダウンサンプリング前に **4次ローパス** を適用（`lib/filter.js`）
  - 入力 `fsignal` → `ffsignal`（SRATE/3）
- **Tx 検出（ピッチ周期）**
  - Web Worker（`workers/txreaper.js` + `txreaper.wasm`）にて周期列 `txlist` とレート `txrate` を出力
  - RETONE2 の `txreaper.js` をそのまま使用
- **Tx → Fx 変換**
  - **FXRATE = 50 Hz**（20msグリッド）
  - 各ビンの候補周波数の **中央値（median）** を採用（無ければ 0）
  - `ffx`（周波数）, `fvs`（有声スコア）, `fen`（エネルギ指標）を生成
- **補間（fxinterpolate）**
  - 0区間（無声）を **線形補間** で連続化 → `fxinterp`
- **スタイライズ（fxstylise）**
  - 中点の相対誤差が **0.12未満** かつ **スパン < FXRATE/4** の点を反復削除し、
    折れ点列 `fxstyle` を抽出（平滑化）

---

## 表示仕様
- **Wv（波形）**
  - キャンバス幅に対してサンプルを集約（min/max）して垂直線で描画
  - 背景: ダーク、グリッド: 80px間隔
- **Fx（ピッチ）**
  - **有声判定しきい値**: `VSTHRESH = 0.3`（RETONEの0.7より緩和）
  - **点**: `fvs > 0.3 && fen > -35` のとき灰色の丸
  - **スタイライズ線**: `fxstyle` を赤で描画、折れ点は赤丸
  - **補間線**: `fxinterp` を青で描画（常時）
  - **周波数軸**: 10〜1000Hzの可読グリッドを自動選択、Y軸はログスケール
- **時間軸の同期**: Wv と Fx は同一の `[startTime, endTime]` を共有し、時間グリッドで視覚的に同期

---

## ディレクトリ構成
```
発音チェックツール/
├── index.html           # 画面とUI
├── styles.css           # スタイル
├── app.js               # ロジック（録音、描画、Tx→Fx、補間、スタイライズ）
├── lib/
│   └── filter.js        # 4次ローパス（ダウンサンプリング前処理）
└── workers/
    ├── txreaper.js      # Tx検出ワーカー（Emscripten生成JS）
    └── txreaper.wasm    # Tx検出ワーカーのWASM本体
```

---

## 使い方
1. ターミナルで静的サーバを起動
   ```bash
   cd /Users/sakonhiroki/発音チェックツール
   python3 -m http.server 8000
   ```
2. ブラウザで `http://localhost:8000` を開く
3. 「Record」を押して **マイク許可** → 録音停止で解析開始
4. Wv/Fx が描画され、**ズーム（＋/−）**、**スクロール（◀/▶）**、**Reset** が利用可能

- モバイルからは同一LANで `http://<MacのIP>:8000` を開きます（HTTPS環境推奨）

---

## 実装メモ（互換・安定化）
- **WASMの配置**: `txreaper.js` と **同じフォルダ** に `txreaper.wasm` を配置（相対解決）
- **録音**: `ScriptProcessorNode` を使用（互換重視）。将来は `AudioWorklet` への置換で遅延削減が可能
- **キャッシュ**: ブラウザキャッシュで更新が反映されない場合は **ハードリロード（Cmd+Shift+R）**

---

## 既知の制約・調整ポイント
- **しきい値**: 無声が長い・子音優勢など低SNR環境では `VSTHRESH` を調整（0.2〜0.5程度）
- **高F0**: 500Hz を大きく超える声種では `ffxhi` を上げると検出範囲が広がる
- **ブラウザ差**: iOS/Safari はマイク許可/自動再生ポリシーに差異あり（HTTPS推奨）

---

## クレジット / 参考
- 参考・解析先: [RETONE2](https://www.speechandhearing.net/laboratory/retone/)（University College London, Mark Huckvale）
- 本ツールは上記サイトの**処理思想（Tx→Fx、補間、スタイライズ）**に基づき、クライアントサイドで動作する簡易クローンです。
