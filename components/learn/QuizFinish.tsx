"use client";

import Link from "next/link";
import { useState } from "react";
import { itemById } from "@/lib/learn/catalog";
import { todayInHongKong } from "@/lib/learn/storage";

const quizUrl = "https://slang-cantonese-app.vercel.app/quiz";
const weekKey = "onren-quiz-week";

export function quizTitle(score: number, total: number) {
  const points = total === 10 ? score : Math.max(0, Math.min(10, Math.round(total > 0 ? (score / total) * 10 : 0)));
  if (points >= 10) return { grade: "S", title: "香港通", comment: "好叻！耳がもう香港人。茶餐廳の注文も余裕。" };
  if (points >= 9) return { grade: "A", title: "街の常連", comment: "常連の耳。店員の一言がちゃんと届く。" };
  if (points >= 8) return { grade: "B", title: "耳が開いた", comment: "広東語の音が、言葉として入ってきた。" };
  if (points >= 7) return { grade: "C", title: "会話の入口", comment: "ドアは開いた。あとは中に入るだけ。" };
  if (points >= 6) return { grade: "D", title: "折り返し地点", comment: "半分を超えた。ここからが本番。" };
  if (points >= 5) return { grade: "E", title: "修行中", comment: "耳の修行、真っ最中。続ければ開く。" };
  if (points >= 3) return { grade: "F", title: "耳慣らし中", comment: "広東語の音が、耳に残り始めた。" };
  if (points >= 1) return { grade: "G", title: "第一声", comment: "聞き取れた最初の一言。ここから始まる。" };
  return { grade: "", title: "耳、準備中", comment: "0点も一歩。明日は一問取ろう。" };
}

function weekInHongKong(day: string) {
  const [year, month, date] = day.split("-").map(Number);
  const civil = new Date(Date.UTC(year, month - 1, date));
  const weekday = civil.getUTCDay() || 7;
  civil.setUTCDate(civil.getUTCDate() + 4 - weekday);
  const start = new Date(Date.UTC(civil.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((civil.getTime() - start.getTime()) / 86400000 + 1) / 7);
  return `${civil.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

function rememberWeek(score: number, total: number) {
  const week = weekInHongKong(todayInHongKong());
  const savedName = (window.localStorage.getItem("onren-rank-name") || "").trim().slice(0, 16);
  const row = { week, score, total, name: savedName };
  window.localStorage.setItem(weekKey, JSON.stringify(row));
  return { ...row, people: 1, place: 1, label: savedName || "あなた" };
}

export function QuizFinish(props: {
  score: number;
  total: number;
  best: number;
  missedIds: string[];
  genreId?: string;
  onExit: () => void;
}) {
  const earned = quizTitle(props.score, props.total);
  const line = earned.grade ? `${earned.grade} ${earned.title}` : earned.title;
  const missed = props.missedIds.map((id) => itemById(id)).find((item) => item != null) ?? null;
  const [standing] = useState(() => rememberWeek(props.score, props.total));
  const text = missed
    ? `広東語クイズ ${props.score}/${props.total} ${earned.title} これ分かる？ ${missed.hanzi}`
    : `広東語クイズ ${props.score}/${props.total} ${earned.title}`;
  const intent = `https://x.com/intent/tweet?${new URLSearchParams({ text, url: quizUrl })}`;

  return (
    <section>
      <article className="lr-result" aria-label={`${props.score}/${props.total} ${earned.title}`}>
        <p className="lr-result-kicker">広東語クイズ</p>
        <p className="lr-result-score">{props.score} / {props.total}</p>
        <p className="lr-grade">{line}</p>
        <p className="lr-result-note">{earned.comment}</p>
        <p className="lr-result-note">いちばん長い連続 {props.best}</p>
        {missed && (
          <>
            <p className="lr-result-note">これ分かる？</p>
            <p className="quiz-hanzi">{missed.hanzi}</p>
          </>
        )}
      </article>
      <p className="lr-muted">今週</p>
      <p>{standing.people}人中{standing.place}位</p>
      <div className="rank-head"><span>順位</span><span>名前</span><span>スコア</span></div>
      <div className="rank-line" data-mine="true">
        <span>{standing.place}</span>
        <span>{standing.label}</span>
        <strong>{standing.score}/{standing.total}</strong>
      </div>
      <div className="lr-row">
        <button className="lr-go" type="button" onClick={props.onExit}>もう一回</button>
        <a className="lr-card" href={intent} target="_blank" rel="noopener noreferrer">Xで共有する</a>
        <Link className="lr-card" href="/dashboard">記録を見る</Link>
      </div>
    </section>
  );
}
