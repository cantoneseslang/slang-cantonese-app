"use client";

import type { RankBoard, RankView } from "@/lib/learn/rank-types";

const keyName = "onren-rank-key";
const nameName = "onren-rank-name";
const showNameKey = "onren-rank-show";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function rankIdentity() {
  let playerKey = window.localStorage.getItem(keyName) ?? "";
  if (!uuid.test(playerKey)) {
    playerKey = crypto.randomUUID();
    window.localStorage.setItem(keyName, playerKey);
  }
  return {
    playerKey,
    name: window.localStorage.getItem(nameName) ?? "",
    showName: window.localStorage.getItem(showNameKey) !== "0",
  };
}

export function saveRankIdentity(name: string, showName: boolean) {
  window.localStorage.setItem(nameName, name);
  window.localStorage.setItem(showNameKey, showName ? "1" : "0");
}

async function postRank(body: object): Promise<RankView & { id?: string; card?: RankView["card"] }> {
  const response = await fetch("/api/learn/rank", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "順位を更新できませんでした");
  return data;
}

export async function publishScore(input: { sessionId: string; correct: number; total: number; bestStreak: number }) {
  try {
    const identity = rankIdentity();
    const data = await postRank({
      kind: "score",
      ...input,
      playerKey: identity.playerKey,
      displayName: identity.name,
      showName: identity.showName,
    });
    return data.me;
  } catch {
    return null;
  }
}

export async function fetchBoard(board: RankBoard) {
  const identity = rankIdentity();
  const response = await fetch(`/api/learn/rank?board=${board}&playerKey=${encodeURIComponent(identity.playerKey)}`, { cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "順位を読めませんでした");
  return data as RankView;
}

export async function saveProfile(name: string, showName: boolean) {
  saveRankIdentity(name, showName);
  const identity = rankIdentity();
  return postRank({ kind: "profile", playerKey: identity.playerKey, displayName: name, showName });
}

export async function createRankShare(board: RankBoard) {
  const identity = rankIdentity();
  const data = await postRank({ kind: "share", board, playerKey: identity.playerKey });
  return { id: String(data.id), card: data.card };
}
