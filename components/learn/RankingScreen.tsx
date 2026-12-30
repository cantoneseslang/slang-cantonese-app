"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Crown } from "@/components/learn/Crown";
import { LearnFrame } from "@/components/learn/LearnFrame";
import { RankPoster } from "@/components/learn/RankPoster";
import { createRankShare, fetchBoard, rankIdentity, saveProfile } from "@/lib/learn/rank-client";
import { boardLabel, formatScore, scoreUnit, type RankBoard, type RankView } from "@/lib/learn/rank-types";

export function RankingScreen() {
  const [board, setBoard] = useState<RankBoard>("correct");
  const [view, setView] = useState<RankView | null>(null);
  const [name, setName] = useState("");
  const [showName, setShowName] = useState(true);
  const [notice, setNotice] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const identity = rankIdentity();
    setName(identity.name);
    setShowName(identity.showName);
    let cancelled = false;
    setLink("");
    fetchBoard(board).then((next) => {
      if (cancelled) return;
      setView(next);
      if (next.me) {
        setName(next.me.privateName);
        setShowName(next.me.showName);
      }
    }).catch((error: Error) => {
      if (!cancelled) setNotice(error.message);
    });
    return () => { cancelled = true; };
  }, [board]);

  async function onSaveName() {
    setNotice("");
    try {
      const next = await saveProfile(name, showName);
      setView(next);
      setLink("");
      setNotice("名前を保存しました");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "名前を保存できませんでした");
    }
  }

  async function onShare(kind: "x" | "link") {
    const card = view?.card;
    if (!card) return;
    setBusy(true);
    setNotice("");
    try {
      const created = await createRankShare(board);
      const url = `${window.location.origin}/ranking/s/${created.id}`;
      setLink(url);
      if (created.card) setView((current) => current ? { ...current, card: created.card } : current);
      if (kind === "x") {
        const text = `広東語クイズ、${boardLabel(card.board)}で${card.place}位。${formatScore(card.score)}${scoreUnit(card.board)}。`;
        window.open(`https://x.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, "_blank", "noopener,noreferrer");
        return;
      }
      try {
        if (navigator.share) {
          await navigator.share({ title: `${card.place}位 ${card.name}`, text: `${boardLabel(card.board)}で${card.place}位`, url });
        } else {
          await navigator.clipboard.writeText(url);
          setNotice("リンクをコピーしました");
        }
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
        setNotice("リンクは下に出ています");
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "絵を作れませんでした");
    } finally {
      setBusy(false);
    }
  }

  const me = view?.me;
  const card = view?.card;
  return (
    <LearnFrame>
      <p className="lr-muted">正解数と連続日数で並びます。絵のリンクを渡すと、そのときの自分の位置が見えます。</p>
      <h1>ランキング</h1>
      <div className="lr-row">
        {(["correct", "streak"] as RankBoard[]).map((id) => (
          <button key={id} className="lr-chip" type="button" data-on={board === id} onClick={() => setBoard(id)}>{boardLabel(id)}</button>
        ))}
      </div>
      {me && (
        <section className="lr-card rank-you">
          <div>
            <p>あなたの順位</p>
            <strong>{me.place}位</strong>
            <span>{me.privateName}</span>
          </div>
          <em>{formatScore(me.score)}<small>{scoreUnit(board)}</small></em>
        </section>
      )}
      {!me && view && <p>この項目の順位はまだありません。クイズを終えると載ります。</p>}
      <div className="rank-name">
        <input type="text" maxLength={16} value={name} placeholder="名前（16文字まで）" onChange={(event) => setName(event.target.value)} />
        <label className="rank-check">
          <input type="checkbox" checked={showName} onChange={(event) => setShowName(event.target.checked)} />
          名前を出す
        </label>
        <button className="lr-chip" type="button" onClick={onSaveName}>名前を保存</button>
      </div>
      {notice && <p>{notice}</p>}
      <h2>全体</h2>
      <div className="rank-table">
        <div className="rank-head"><span>#</span><span>名前</span><span>{boardLabel(board)}</span></div>
        {(view?.rows ?? []).map((row) => (
          <div
            className="rank-line"
            data-mine={row.mine ? "true" : undefined}
            data-place={row.place <= 3 ? row.place : undefined}
            key={`${row.place}-${row.name}`}
          >
            {row.place <= 3 ? <Crown place={row.place as 1 | 2 | 3} /> : <b className="rank-num">{row.place}</b>}
            <span>{row.name}</span>
            <em>{formatScore(row.score)}</em>
          </div>
        ))}
        {view && view.rows.length === 0 && <p>まだ誰も載っていません。</p>}
      </div>
      {card && (
        <>
          <h2>共有する絵</h2>
          <RankPoster card={card} />
          <div className="lr-row">
            <button className="lr-go" type="button" disabled={busy} onClick={() => onShare("x")}>Xで見せる</button>
            <button className="lr-ghost" type="button" disabled={busy} onClick={() => onShare("link")}>リンクを渡す</button>
          </div>
          {link && <p className="rank-link"><a href={link}>{link}</a></p>}
          {me && !me.showName && <p className="lr-muted">絵に出る名前は匿名です。名前を出すと、順位の横に名前が載ります。</p>}
        </>
      )}
      <div className="lr-row">
        <Link className="lr-card" href="/quiz">クイズで順位を上げる</Link>
      </div>
    </LearnFrame>
  );
}
