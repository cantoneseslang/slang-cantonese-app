import type { BandId } from "@/lib/learn/catalog";

const key = "onren-learn-v1";

export type LearnHistory = {
  at: string;
  mode: string;
  correct: number;
  total: number;
  bandId: BandId;
};

export type LearnState = {
  lastDay: string;
  streak: number;
  bestStreak: number;
  quizCount: number;
  correctTotal: number;
  answerTotal: number;
  bandId: BandId;
  missed: string[];
  history: LearnHistory[];
};

const empty: LearnState = {
  lastDay: "",
  streak: 0,
  bestStreak: 0,
  quizCount: 0,
  correctTotal: 0,
  answerTotal: 0,
  bandId: "open",
  missed: [],
  history: [],
};

export function todayInHongKong() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Hong_Kong" }).format(new Date());
}

function yesterdayInHongKong() {
  const today = new Date(`${todayInHongKong()}T12:00:00+08:00`);
  today.setDate(today.getDate() - 1);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Hong_Kong" }).format(today);
}

export function loadState(): LearnState {
  if (typeof window === "undefined") return empty;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as LearnState;
    return { ...empty, ...parsed, missed: parsed.missed ?? [], history: parsed.history ?? [] };
  } catch {
    return empty;
  }
}

function writeState(state: LearnState) {
  window.localStorage.setItem(key, JSON.stringify(state));
  return state;
}

export function rememberDay() {
  const state = loadState();
  const today = todayInHongKong();
  if (state.lastDay === today) return state;
  const streak = state.lastDay === yesterdayInHongKong() ? state.streak + 1 : 1;
  return writeState({ ...state, lastDay: today, streak, bestStreak: Math.max(state.bestStreak, streak) });
}

export function recordSession(input: {
  mode: string;
  correct: number;
  total: number;
  bandId: BandId;
  missedIds: string[];
  clearedIds: string[];
}) {
  const state = rememberDay();
  const missed = new Set(state.missed);
  input.clearedIds.forEach((id) => missed.delete(id));
  input.missedIds.forEach((id) => missed.add(id));
  return writeState({
    ...state,
    quizCount: state.quizCount + 1,
    correctTotal: state.correctTotal + input.correct,
    answerTotal: state.answerTotal + input.total,
    bandId: input.bandId,
    missed: [...missed],
    history: [
      { at: new Date().toISOString(), mode: input.mode, correct: input.correct, total: input.total, bandId: input.bandId },
      ...state.history,
    ].slice(0, 20),
  });
}
