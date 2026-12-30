"use client";

import { useState } from "react";
import { LearnFrame } from "@/components/learn/LearnFrame";
import { Player } from "@/components/learn/Player";
import { quizItems, type BandId } from "@/lib/learn/catalog";

const presets: { id: BandId; label: string; text: string }[] = [
  { id: "open", label: "はじめて", text: "挨拶から" },
  { id: "street", label: "やさしい", text: "店と数字" },
  { id: "food", label: "ふつう", text: "食事" },
  { id: "grammar", label: "難しめ", text: "文の部品" },
];

export default function DiagnosticPage() {
  const [band, setBand] = useState<BandId>("open");
  const [seconds, setSeconds] = useState<number | null>(15);
  const [run, setRun] = useState(0);
  const [playing, setPlaying] = useState(false);

  return (
    <LearnFrame>
      {playing ? (
        <Player
          key={run}
          pool={quizItems}
          kind="meaning"
          seconds={seconds}
          length={20}
          adaptive
          drill={false}
          startBand={band}
          mode="diagnostic"
          onExit={() => { setPlaying(false); setRun((value) => value + 1); }}
        />
      ) : (
        <>
          <p className="lr-muted">20問。この教材の中の位置を見ます。検定の合否ではありません。</p>
          <h1>診断</h1>
          <div className="lr-grid">
            {presets.map((preset) => (
              <button key={preset.id} className="lr-card" type="button" data-on={band === preset.id} onClick={() => setBand(preset.id)}>
                <strong>{preset.label}</strong>{preset.text}
              </button>
            ))}
          </div>
          <div className="lr-row">
            <button className="lr-chip" type="button" data-on={seconds === 15} onClick={() => setSeconds(15)}>15秒</button>
            <button className="lr-chip" type="button" data-on={seconds == null} onClick={() => setSeconds(null)}>制限なし</button>
          </div>
          <button className="lr-go" type="button" onClick={() => setPlaying(true)}>始める</button>
        </>
      )}
    </LearnFrame>
  );
}
