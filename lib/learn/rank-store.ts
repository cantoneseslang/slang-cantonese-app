import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cleanName, makeCard, type RankBoard, type RankCard, type RankLine, type RankView } from "@/lib/learn/rank-types";

export class RankError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export type RankOwner = {
  userId: string | null;
  playerKey: string | null;
  username: string;
};

type RankRow = {
  id: string;
  display_name: string;
  show_name: boolean;
  correct_total: number;
  answer_total: number;
  best_streak: number;
  quiz_count: number;
  correct_at: string;
  streak_at: string;
};

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function admin(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new RankError(500, "順位を保存できませんでした");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function boardOf(value: unknown): RankBoard {
  return value === "streak" ? "streak" : "correct";
}

function metric(board: RankBoard) {
  return board === "streak" ? "best_streak" : "correct_total";
}

function stamp(board: RankBoard) {
  return board === "streak" ? "streak_at" : "correct_at";
}

function shownName(row: { display_name: string; show_name: boolean }) {
  return row.show_name ? cleanName(row.display_name) : "匿名";
}

function assertSession(correct: number, total: number, bestStreak: number, sessionId: string) {
  if (!uuid.test(sessionId)) throw new RankError(400, "記録を受け付けられませんでした");
  if (!Number.isInteger(correct) || !Number.isInteger(total) || !Number.isInteger(bestStreak)) {
    throw new RankError(400, "記録を受け付けられませんでした");
  }
  if (total < 1 || total > 100 || correct < 0 || correct > total || bestStreak < 0 || bestStreak > 10000) {
    throw new RankError(400, "記録を受け付けられませんでした");
  }
}

async function findRow(owner: RankOwner): Promise<RankRow | null> {
  const query = admin().from("learn_ranks").select("id, display_name, show_name, correct_total, answer_total, best_streak, quiz_count, correct_at, streak_at");
  const filtered = owner.userId ? query.eq("user_id", owner.userId) : query.eq("player_key", owner.playerKey);
  const { data, error } = await filtered.maybeSingle();
  if (error) throw new RankError(500, "順位を読めませんでした");
  return data as RankRow | null;
}

async function topLines(board: RankBoard, mineId: string | null): Promise<RankLine[]> {
  const { data, error } = await admin()
    .from("learn_ranks")
    .select("id, display_name, show_name, correct_total, best_streak")
    .gt(metric(board), 0)
    .order(metric(board), { ascending: false })
    .order(stamp(board), { ascending: true })
    .limit(20);
  if (error) throw new RankError(500, "順位を読めませんでした");
  return (data ?? []).map((row, index) => ({
    place: index + 1,
    name: shownName(row),
    score: Number(row[metric(board)]),
    mine: row.id === mineId,
  }));
}

async function placeOf(row: RankRow, board: RankBoard, listed: RankLine[]) {
  const mine = listed.find((line) => line.mine);
  if (mine) return mine.place;
  const score = Number(row[metric(board)]);
  const higher = await admin().from("learn_ranks").select("id", { count: "exact", head: true }).gt(metric(board), score);
  const earlier = await admin()
    .from("learn_ranks")
    .select("id", { count: "exact", head: true })
    .eq(metric(board), score)
    .lt(stamp(board), row[stamp(board)])
    .neq("id", row.id);
  if (higher.error || earlier.error) throw new RankError(500, "順位を読めませんでした");
  return (higher.count ?? 0) + (earlier.count ?? 0) + 1;
}

function viewOf(board: RankBoard, row: RankRow | null, rows: RankLine[], place: number): RankView {
  const score = row ? Number(row[metric(board)]) : 0;
  const me = row && score > 0
    ? { place, score, name: shownName(row), privateName: cleanName(row.display_name), showName: row.show_name }
    : null;
  return { board, me, rows, card: makeCard(board, rows, me) };
}

export async function loadBoard(owner: RankOwner | null, board: RankBoard): Promise<RankView> {
  const row = owner ? await findRow(owner) : null;
  const rows = await topLines(board, row?.id ?? null);
  const place = row ? await placeOf(row, board, rows) : 0;
  return viewOf(board, row, rows, place);
}

export async function addScore(owner: RankOwner, input: {
  sessionId: string;
  correct: number;
  total: number;
  bestStreak: number;
  displayName: string;
  showName: boolean;
}) {
  assertSession(input.correct, input.total, input.bestStreak, input.sessionId);
  const seen = await admin().from("learn_rank_events").select("session_id").eq("session_id", input.sessionId).maybeSingle();
  if (seen.error) throw new RankError(500, "順位を更新できませんでした");
  if (!seen.data) {
    const now = new Date().toISOString();
    const current = await findRow(owner);
    let rankId = current?.id;
    if (!current) {
      const inserted = await admin().from("learn_ranks").insert({
        user_id: owner.userId,
        player_key: owner.playerKey,
        display_name: cleanName(input.displayName || owner.username),
        show_name: input.showName,
        correct_total: input.correct,
        answer_total: input.total,
        best_streak: Math.min(input.bestStreak, 60),
        quiz_count: 1,
        correct_at: now,
        streak_at: now,
        updated_at: now,
      }).select("id").single();
      if (inserted.error) throw new RankError(500, "順位を更新できませんでした");
      rankId = inserted.data.id;
    } else {
      const nextStreak = input.bestStreak > current.best_streak
        ? Math.min(input.bestStreak, current.best_streak === 0 ? 60 : current.best_streak + 1)
        : current.best_streak;
      const updated = await admin().from("learn_ranks").update({
        correct_total: current.correct_total + input.correct,
        answer_total: current.answer_total + input.total,
        best_streak: nextStreak,
        quiz_count: current.quiz_count + 1,
        correct_at: now,
        streak_at: nextStreak > current.best_streak ? now : current.streak_at,
        updated_at: now,
      }).eq("id", current.id);
      if (updated.error) throw new RankError(500, "順位を更新できませんでした");
    }
    const event = await admin().from("learn_rank_events").insert({
      session_id: input.sessionId,
      rank_id: rankId,
      correct: input.correct,
      total: input.total,
    });
    if (event.error && event.error.code !== "23505") throw new RankError(500, "順位を更新できませんでした");
  }
  return loadBoard(owner, "correct");
}

export async function updateProfile(owner: RankOwner, displayName: string, showName: boolean) {
  const current = await findRow(owner);
  if (!current) throw new RankError(400, "クイズを終えると名前が載ります");
  const updated = await admin().from("learn_ranks").update({
    display_name: cleanName(displayName || owner.username),
    show_name: showName,
    updated_at: new Date().toISOString(),
  }).eq("id", current.id);
  if (updated.error) throw new RankError(500, "名前を保存できませんでした");
  return loadBoard(owner, "correct");
}

function shareId() {
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  return [...bytes].map((value) => value.toString(16).padStart(2, "0")).join("");
}

export async function createShare(owner: RankOwner, boardInput: unknown) {
  const board = boardOf(boardInput);
  const view = await loadBoard(owner, board);
  if (!view.card) throw new RankError(400, "まだ共有できる順位がありません");
  const id = shareId();
  const inserted = await admin().from("learn_rank_shares").insert({ id, card: view.card }).select("id, created_at").single();
  if (inserted.error) throw new RankError(500, "絵を作れませんでした");
  return { id, card: { ...view.card, sharedAt: inserted.data.created_at as string } };
}

export async function loadShare(id: string): Promise<RankCard | null> {
  if (!/^[0-9a-f]{10}$/.test(id)) return null;
  try {
    const { data, error } = await admin().from("learn_rank_shares").select("card, created_at").eq("id", id).maybeSingle();
    if (error || !data?.card) return null;
    const card = data.card as RankCard;
    if ((card.board !== "correct" && card.board !== "streak") || !Number.isInteger(card.place) || !Array.isArray(card.rows)) return null;
    return {
      board: card.board,
      place: card.place,
      score: Number(card.score) || 0,
      name: cleanName(String(card.name || "")),
      above: Math.max(0, card.place - 1),
      rows: card.rows.slice(0, 8).map((row) => ({
        place: Number(row.place) || 0,
        name: cleanName(String(row.name || "")),
        score: Number(row.score) || 0,
        mine: Boolean(row.mine),
      })),
      sharedAt: data.created_at as string,
    };
  } catch {
    return null;
  }
}
