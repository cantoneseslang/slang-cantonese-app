"use client";

import { useState } from "react";
import { LearnFrame } from "@/components/learn/LearnFrame";

const checks = [
  "ページが開く。字がはみ出さない",
  "4択が最後まで動く",
  "音声か読みが見える",
  "ログインなしのURLで開ける",
  "幅375pxでも押せる",
];

const sample = ["早晨", "多謝", "唔該", "我", "你", "食", "飲", "幾多錢", "唔好意思", "再見"];

export default function TeachersPage() {
  const [on, setOn] = useState<boolean[]>(checks.map(() => false));
  return (
    <LearnFrame>
      <h1>教室で使う</h1>
      <p>クイズ、診断、公開の単語帳は登録なしで始められます。名簿も、生徒の成績一覧もありません。</p>
      <h2>授業前</h2>
      <div className="lr-list">
        {checks.map((label, index) => (
          <label className="lr-word" key={label}>
            <input type="checkbox" checked={on[index]} onChange={() => setOn((prev) => prev.map((value, i) => i === index ? !value : value))} />
            <span>{label}</span>
          </label>
        ))}
      </div>
      <p className="lr-muted">チェックはこの画面だけです。送りません。</p>
      <h2>最初の10語</h2>
      <p className="lr-hanzi" style={{ fontSize: 28 }}>{sample.join("　")}</p>
      <p>配り方は、単語帳のURLをコピーして教室の連絡に貼るだけです。アカウント連携は要りません。</p>
      <button className="lr-go" type="button" onClick={() => window.print()}>この案内を印刷</button>
    </LearnFrame>
  );
}
