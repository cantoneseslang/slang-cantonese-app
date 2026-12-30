"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { bandLabel, itemById, plainJapanese, type BandId, type LearnItem } from "@/lib/learn/catalog";
import { chooseItem, makeHeardQuestion, makeMeaningQuestion, nextBand, questionSeed, type BuiltQuestion, type QuestionKind } from "@/lib/learn/quiz";
import { dictionarySpeech, playDictionaryAudio } from "@/lib/learn/speak";
import { publishScore } from "@/lib/learn/rank-client";
import { recordSession } from "@/lib/learn/storage";
import { useReadings } from "@/components/learn/useReadings";

type PlayProps = {
  pool: LearnItem[];
  kind: QuestionKind;
  seconds: number | null;
  length: number;
  adaptive: boolean;
  drill: boolean;
  startBand: BandId;
  mode: string;
  ordered?: boolean;
  day?: string;
  onExit: () => void;
  finishView?: (stats: { score: number; total: number; best: number; missedIds: string[] }) => ReactNode;
};

export function Player(props: PlayProps) {
  const readings = useReadings();
  const asked = useRef(new Set<string>());
  const left = useRef(props.pool.map((item) => item.id));
  const band = useRef(props.startBand);
  const streak = useRef(0);
  const best = useRef(0);
  const correct = useRef(0);
  const missed = useRef(new Set<string>());
  const cleared = useRef(new Set<string>());
  const saved = useRef(false);
  const [question, setQuestion] = useState<BuiltQuestion | null>(null);
  const [readyQuestion, setReadyQuestion] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [leftSec, setLeftSec] = useState(props.seconds);
  const [step, setStep] = useState(0);
  const [bandNow, setBandNow] = useState(props.startBand);
  const [score, setScore] = useState(0);
  const [bestNow, setBestNow] = useState(0);
  const [audioState, setAudioState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [place, setPlace] = useState<number | null>(null);
  const questionTop = useRef<HTMLElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const correctSound = useRef<HTMLAudioElement | null>(null);
  const wrongSound = useRef<HTMLAudioElement | null>(null);
  const answered = useRef(false);
  const [heard, setHeard] = useState(props.kind !== "sound");
  const [mark, setMark] = useState<"good" | "bad" | "time" | null>(null);
  const total = props.drill ? props.pool.length : props.length;
  const audioOnly = props.kind === "sound";

  function questionFor(item: LearnItem) {
    const seed = props.day ? questionSeed(props.day, item.id) : undefined;
    if (props.kind === "sound" && item.genres.includes("kowloon_walled_city_characters")) return makeHeardQuestion(item, seed);
    return makeMeaningQuestion(item, seed);
  }

  function build(): BuiltQuestion | null {
    const pool = props.drill
      ? props.pool.filter((item) => left.current.includes(item.id))
      : props.pool.filter((item) => !asked.current.has(item.id));
    if (!pool.length) return null;
    if (props.ordered) {
      for (const item of pool) {
        const next = questionFor(item);
        if (next) return next;
        asked.current.add(item.id);
      }
      return null;
    }
    for (let attempt = 0; attempt < 24; attempt += 1) {
      const item = chooseItem(pool, band.current, props.adaptive, asked.current);
      if (!item) return null;
      const next = questionFor(item);
      if (next) return next;
      asked.current.add(item.id);
    }
    return null;
  }

  useEffect(() => {
    const correct = new Audio("/quiz-correct.mp3");
    const wrong = new Audio("/quiz-wrong.mp3");
    correct.preload = "auto";
    wrong.preload = "auto";
    correctSound.current = correct;
    wrongSound.current = wrong;
    return () => {
      correct.pause();
      wrong.pause();
    };
  }, []);

  useEffect(() => {
    const next = build();
    setQuestion(next);
    setReadyQuestion(true);
    // The first card only. Later cards come from the answer button.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.kind]);

  useEffect(() => {
    if (!audioOnly || !question) return;
    const item = itemById(question.itemId);
    if (!item) return;
    let cancelled = false;
    setAudioState("loading");
    audioRef.current?.pause();
    dictionarySpeech(item.hanzi, item.japanese)
      .then((src) => {
        if (cancelled) return;
        const audio = audioRef.current ?? new Audio();
        audioRef.current = audio;
        setAudioState("ready");
        playDictionaryAudio(audio, src);
        audio.onended = () => {
          if (!cancelled) setHeard(true);
        };
      })
      .catch(() => {
        if (!cancelled) {
          setAudioState("error");
          setHeard(true);
        }
      });
    return () => {
      cancelled = true;
      audioRef.current?.pause();
    };
  }, [audioOnly, question]);

  useEffect(() => {
    answered.current = false;
    setMark(null);
    setHeard(!audioOnly);
  }, [question, audioOnly]);

  useEffect(() => {
    const node = questionTop.current;
    if (!node) return;
    const header = document.querySelector(".home-header");
    const offset = (header?.getBoundingClientRect().height ?? 0) + 8;
    const top = window.scrollY + node.getBoundingClientRect().top - offset;
    window.scrollTo({ top: Math.max(0, top), behavior: "auto" });
  }, [question, mark]);

  useEffect(() => {
    if (!question || answered.current || props.seconds == null || !heard) return;
    setLeftSec(props.seconds);
    const timer = window.setInterval(() => {
      setLeftSec((value) => (value == null ? value : value - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [question, props.seconds, heard]);

  useEffect(() => {
    if (leftSec === 0 && question && !answered.current) settle(null, "time");
    // The clock hitting zero is the only trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leftSec, question]);

  function settle(key: string | null, reason?: "time") {
    if (!question || answered.current) return;
    answered.current = true;
    const answer = question.choices.find((choice) => choice.key === question.answerKey);
    const chosen = question.choices.find((choice) => choice.key === key);
    const ok = key != null && (key === question.answerKey || (answer != null && chosen != null && chosen.label === answer.label));
    const result = reason === "time" ? null : ok ? correctSound.current : wrongSound.current;
    audioRef.current?.pause();
    if (result) {
      result.pause();
      result.currentTime = 0;
      result.play().catch(() => {});
    }
    setMark(reason === "time" ? "time" : ok ? "good" : "bad");
    setPicked(key ?? "skip");
    asked.current.add(question.itemId);
    left.current = left.current.filter((id) => id !== question.itemId);
    const moved = props.adaptive ? nextBand(band.current, ok, streak.current) : { bandId: band.current, streak: ok ? streak.current + 1 : 0 };
    band.current = moved.bandId;
    streak.current = moved.streak;
    setBandNow(moved.bandId);
    if (ok) {
      correct.current += 1;
      cleared.current.add(question.itemId);
      best.current = Math.max(best.current, streak.current || best.current);
    } else {
      missed.current.add(question.itemId);
      streak.current = 0;
    }
    setScore(correct.current);
    setBestNow(Math.max(best.current, streak.current));
  }

  function advance() {
    if (props.drill ? left.current.length === 0 : asked.current.size >= props.length) {
      finish();
      return;
    }
    const next = build();
    if (!next) {
      finish();
      return;
    }
    answered.current = false;
    setMark(null);
    setPicked(null);
    setHeard(!audioOnly);
    setQuestion(next);
    setStep((value) => value + 1);
    setLeftSec(props.seconds);
  }

  function finish() {
    if (!saved.current) {
      saved.current = true;
      const answered = props.drill ? props.pool.length : Math.min(props.length, asked.current.size);
      const state = recordSession({
        mode: props.mode,
        correct: correct.current,
        total: answered,
        bandId: band.current,
        missedIds: [...missed.current],
        clearedIds: [...cleared.current],
      });
      publishScore({
        sessionId: crypto.randomUUID(),
        correct: correct.current,
        total: answered,
        bestStreak: state.bestStreak,
      }).then((row) => {
        if (row) setPlace(row.place);
      });
    }
    setDone(true);
  }

  if (!readyQuestion && !done) return <p>出題しています。</p>;
  if (!question && !done) return <p>この範囲では問題を作れません。</p>;

  if (done) {
    if (props.finishView) {
      const answered = props.drill ? props.pool.length : Math.min(total, asked.current.size || total);
      return props.finishView({
        score,
        total: answered,
        best: bestNow,
        missedIds: [...missed.current],
      });
    }
    return (
      <section>
        <p className="lr-muted">ここまで</p>
        <h1>{score} / {props.drill ? props.pool.length : Math.min(total, asked.current.size || total)}</h1>
        <p>いちばん長い連続 {bestNow}</p>
        <p>範囲 {bandLabel(props.startBand)} から {bandLabel(bandNow)}</p>
        <p className="lr-muted">この教材の中での位置です。検定の合否ではありません。外した語はこのブラウザに残ります。</p>
        {place != null && <p>正解数で {place}位</p>}
        <div className="lr-row">
          <button className="lr-go" type="button" onClick={props.onExit}>もう一回</button>
          <Link className="lr-card" href="/ranking">順位の絵を共有する</Link>
          <Link className="lr-card" href="/dashboard">記録を見る</Link>
        </div>
      </section>
    );
  }

  if (!question) return null;
  const item = itemById(question.itemId);
  const reading = item ? readings.read(item) : null;
  const shown = Math.min(step + 1, total);

  const cast = Boolean(item?.genres.includes("kowloon_walled_city_characters"));
  const answerCard = mark && item ? (
    <div className="lr-card">
      <strong>{mark === "good" ? "正解" : mark === "time" ? "時間切れ" : "はずれ"}</strong>
      {audioOnly && <p className="quiz-hanzi">{item.hanzi}</p>}
      <p>{cast && audioOnly ? `出演者 ${plainJapanese(item.japanese)}` : plainJapanese(item.japanese)}</p>
      {reading?.ok && <p className="lr-reading">{reading.kana}<br />{reading.jyutping}</p>}
      <Link href={`/words/${item.id}`}>この語の詳細</Link>
      <div><button className="lr-go" type="button" onClick={advance}>つぎへ</button></div>
    </div>
  ) : null;

  return (
    <section ref={questionTop}>
      <p className="lr-muted">{props.drill ? `残り ${left.current.length}` : `${shown} / ${total}`}　{props.seconds == null ? "時間制限なし" : `${leftSec ?? props.seconds}秒`}　連続 {streak.current}</p>
      {audioOnly ? (
        <>
          <button className="lr-go" type="button" onClick={() => {
            const current = itemById(question.itemId);
            if (!current) return;
            setAudioState("loading");
            dictionarySpeech(current.hanzi, current.japanese)
              .then((src) => {
                const audio = audioRef.current ?? new Audio();
                audioRef.current = audio;
                setAudioState("ready");
                playDictionaryAudio(audio, src);
                audio.onended = () => setHeard(true);
              })
              .catch(() => {
                setAudioState("error");
                setHeard(true);
              });
          }} disabled={audioState === "loading"}>
            {audioState === "loading" ? "音声を準備しています" : "もう一度聞く"}
          </button>
          <p>{cast ? "音声だけを聞いて、聞こえた名前を選ぶ" : "漢字は出さない。音声だけを聞いて、日本語を選ぶ"}</p>
        </>
      ) : (
        <>
          <p className="quiz-hanzi">{question.prompt}</p>
          <p>{cast ? "広東語を見て、出演者を選ぶ" : "広東語を見て、日本語を選ぶ"}</p>
        </>
      )}
      {answerCard}
      <div>
        {question.choices.map((choice) => {
          let state = "";
          if (mark) {
            const answer = question.choices.find((item) => item.key === question.answerKey);
            if (choice.key === question.answerKey || (answer != null && choice.label === answer.label)) state = "good";
            else if (choice.key === picked) state = "bad";
          }
          return (
            <button key={choice.key} className="lr-choice" type="button" data-state={state} disabled={Boolean(mark)} onClick={() => settle(choice.key)}>
              {choice.label}
            </button>
          );
        })}
      </div>
      {!mark && <button className="lr-ghost" type="button" onClick={() => settle(null)}>分からない</button>}
    </section>
  );
}
