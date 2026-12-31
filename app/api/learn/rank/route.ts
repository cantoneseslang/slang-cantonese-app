import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { addScore, createShare, loadBoard, RankError, updateProfile, type RankOwner } from "@/lib/learn/rank-store";
import type { RankBoard } from "@/lib/learn/rank-types";

export const dynamic = "force-dynamic";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function boardOf(value: unknown): RankBoard {
  return value === "streak" ? "streak" : "correct";
}

async function ownerFrom(playerKey: unknown): Promise<RankOwner | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) {
    return { userId: user.id, playerKey: null, username: String(user.user_metadata?.username || "") };
  }
  const key = String(playerKey || "");
  if (!uuid.test(key)) return null;
  return { userId: null, playerKey: key, username: "" };
}

function fail(error: unknown) {
  if (error instanceof RankError) return NextResponse.json({ error: error.message }, { status: error.status });
  console.error("learn rank:", error instanceof Error ? error.message : "unknown");
  return NextResponse.json({ error: "順位を更新できませんでした" }, { status: 500 });
}

export async function GET(request: NextRequest) {
  try {
    const board = boardOf(request.nextUrl.searchParams.get("board"));
    const owner = await ownerFrom(request.nextUrl.searchParams.get("playerKey"));
    return NextResponse.json(await loadBoard(owner, board));
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const owner = await ownerFrom(body?.playerKey);
    if (!owner) return NextResponse.json({ error: "順位に載る人が分かりません" }, { status: 400 });
    if (body?.kind === "profile") return NextResponse.json(await updateProfile(owner, String(body.displayName || ""), Boolean(body.showName)));
    if (body?.kind === "share") return NextResponse.json(await createShare(owner, body.board));
    return NextResponse.json(await addScore(owner, {
      sessionId: String(body?.sessionId || ""),
      correct: Number(body?.correct),
      total: Number(body?.total),
      bestStreak: Number(body?.bestStreak),
      displayName: String(body?.displayName || ""),
      showName: body?.showName !== false,
    }));
  } catch (error) {
    return fail(error);
  }
}
