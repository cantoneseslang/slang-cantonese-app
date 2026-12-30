"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LearnFrame } from "@/components/learn/LearnFrame";
import { bandLabel } from "@/lib/learn/catalog";
import { loadState, type LearnState } from "@/lib/learn/storage";

export default function DashboardPage() {
  const [state, setState] = useState<LearnState | null>(null);
  useEffect(() => { setState(loadState()); }, []);
  const rate = state && state.answerTotal ? Math.round((state.correctTotal / state.answerTotal) * 100) : 0;
  return (
    <LearnFrame>
      <p className="lr-muted">外した語と履歴はこのブラウザです。正解数はランキングで競います。</p>
      <h1>記録</h1>
      <div className="lr-grid">
        <div className="lr-card"><strong>{state?.streak ?? 0}日</strong>連続</div>
        <div className="lr-card"><strong>{state ? bandLabel(state.bandId) : "…"}</strong>いまの範囲</div>
        <div className="lr-card"><strong>{state?.missed.length ?? 0}</strong>復習待ち</div>
        <div className="lr-card"><strong>{rate}%</strong>{state?.quizCount ?? 0}回の正答</div>
      </div>
      <div className="lr-row">
        <Link className="lr-card" href="/quiz">クイズを始める</Link>
        <Link className="lr-card" href="/ranking">ランキング</Link>
        <Link className="lr-card" href="/quiz?mode=review">復習</Link>
      </div>
      <h2>履歴</h2>
      <div className="lr-list">
        {(state?.history ?? []).map((row) => (
          <div className="lr-word" key={row.at}>
            <b>{row.correct}/{row.total}</b>
            <span>{row.mode}　{bandLabel(row.bandId)}</span>
          </div>
        ))}
        {state && state.history.length === 0 && <p>まだ履歴はありません。</p>}
      </div>
    </LearnFrame>
  );
}
