"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { LearnFrame } from "@/components/learn/LearnFrame";
import { Player } from "@/components/learn/Player";
import { QuizFinish } from "@/components/learn/QuizFinish";
import { genres, itemsInGenre, plainJapanese, quizItems, type BandId, type LearnItem } from "@/lib/learn/catalog";
import { loadState, todayInHongKong } from "@/lib/learn/storage";
import { dailyDeck, hashSeed, seededShuffle, type QuestionKind } from "@/lib/learn/quiz";

type Mode = "daily" | "list" | "review" | "drill";

export function QuizScreen() {
  const params = useSearchParams();
  const initialGenre = params.get("genre") ?? "";
  const requested = params.get("mode");
  const initialMode: Mode = requested === "list" || requested === "review" || requested === "drill" || requested === "daily"
    ? requested
    : initialGenre ? "list" : "daily";
  const [mode, setMode] = useState<Mode>(initialMode);
  const [day, setDay] = useState("");
  const [kind, setKind] = useState<QuestionKind>("meaning");
  const [seconds, setSeconds] = useState<number | null>(15);
  const [genreId, setGenreId] = useState(initialGenre);
  const [run, setRun] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [missed, setMissed] = useState<string[]>([]);
  const [savedBand, setSavedBand] = useState<BandId>("open");
  useEffect(() => {
    const saved = loadState();
    setMissed(saved.missed);
    setSavedBand(saved.bandId);
    setDay(todayInHongKong());
  }, [playing]);

  const pool = useMemo(() => {
    const order = (list: LearnItem[], salt: string) => (day ? seededShuffle(list, hashSeed(`${day}:${salt}`)) : list);
    if (mode === "daily") return day ? dailyDeck(quizItems, day, 10) : [];
    if (mode === "review") return order(quizItems.filter((item) => missed.includes(item.id)), "review");
    if (mode === "drill") return order(genreId ? itemsInGenre(genreId).filter((item) => plainJapanese(item.japanese)) : [], genreId);
    if (mode === "list") {
      const genreRows = genreId ? itemsInGenre(genreId).filter((item) => plainJapanese(item.japanese)) : [];
      const opaque = genreRows.filter((item) => quizItems.some((row) => row.id === item.id));
      return order(opaque.length >= 4 ? opaque : genreRows, genreId);
    }
    return day ? dailyDeck(quizItems, day, 10) : [];
  }, [mode, genreId, missed, day]);

  const ready = mode === "daily" || (mode === "review" || mode === "drill" ? pool.length > 0 : pool.length >= 4);

  return (
    <LearnFrame>
      {playing ? (
        <Player
          key={run}
          pool={pool}
          kind={kind}
          seconds={seconds}
          length={mode === "drill" ? pool.length : 10}
          adaptive={false}
          drill={mode === "drill"}
          startBand={savedBand}
          mode={mode}
          ordered
          day={day}
          onExit={() => { setPlaying(false); setRun((value) => value + 1); }}
          finishView={(stats) => (
            <QuizFinish
              score={stats.score}
              total={stats.total}
              best={stats.best}
              missedIds={stats.missedIds}
              genreId={genreId}
              onExit={() => { setPlaying(false); setRun((value) => value + 1); }}
            />
          )}
        />
      ) : (
        <>
          <h1>クイズ</h1>
          <p className="lr-count">
            漢字を見て選ぶか、漢字を出さずに音声だけ聞いて選ぶ。字を見れば分かる語は出さない。
            <br />
            順位はランキングに載ります。
            <br />
            日付が変わると、自動で入れ替わります。
          </p>
          <div className="lr-row">
            {([
              ["daily", "今日の10問"],
              ["list", "単語帳"],
              ["review", `復習 ${missed.length}`],
              ["drill", "全問"],
            ] as [Mode, string][]).map(([id, label]) => (
              <button key={id} className="lr-chip" type="button" data-on={mode === id} onClick={() => setMode(id)}>
                {label}
                {id === "daily" && <span className="lr-new">NEW</span>}
              </button>
            ))}
          </div>
          <div className="lr-row">
            <button className="lr-chip" type="button" data-on={kind === "meaning"} onClick={() => setKind("meaning")}>漢字</button>
            <button className="lr-chip" type="button" data-on={kind === "sound"} onClick={() => setKind("sound")}>音声<span className="lr-new">NEW</span></button>
          </div>
          <div className="lr-row">
            <button className="lr-chip" type="button" data-on={seconds === 15} onClick={() => setSeconds(15)}>15秒</button>
            <button className="lr-chip" type="button" data-on={seconds === 30} onClick={() => setSeconds(30)}>30秒</button>
            <button className="lr-chip" type="button" data-on={seconds == null} onClick={() => setSeconds(null)}>制限なし</button>
          </div>
          {(mode === "list" || mode === "drill") && (
            <div className="lr-row">
              {genres.map((genre) => (
                <button key={genre.id} className="lr-chip" type="button" data-on={genreId === genre.id} onClick={() => setGenreId(genre.id)}>{genre.title}</button>
              ))}
            </div>
          )}
          {mode === "review" && pool.length === 0 && <p>復習する語はまだありません。クイズで外すとここに残ります。</p>}
          <button className="lr-go" type="button" disabled={!ready || !day} onClick={() => { setDay(todayInHongKong()); setPlaying(true); }}>始める</button>
          <PoolHint pool={pool} />
        </>
      )}
    </LearnFrame>
  );
}

function PoolHint({ pool }: { pool: LearnItem[] }) {
  return <p className="lr-muted">{pool.length}語から出します。</p>;
}
