export type RankBoard = "correct" | "streak";

export type RankLine = {
  place: number;
  name: string;
  score: number;
  mine: boolean;
};

export type RankView = {
  board: RankBoard;
  me: { place: number; score: number; name: string; privateName: string; showName: boolean } | null;
  rows: RankLine[];
  card: RankCard | null;
};

export type RankCard = {
  board: RankBoard;
  place: number;
  score: number;
  name: string;
  above: number;
  rows: RankLine[];
  sharedAt?: string;
};

export function boardLabel(board: RankBoard) {
  return board === "streak" ? "連続日数" : "正解数";
}

export function scoreUnit(board: RankBoard) {
  return board === "streak" ? "日" : "問";
}

export function formatScore(score: number) {
  return new Intl.NumberFormat("ja-JP").format(score);
}

export function cleanName(raw: string) {
  const name = raw.replace(/\s+/g, " ").replace(/[<>]/g, "").trim().slice(0, 16);
  return name || "匿名";
}

export function makeCard(board: RankBoard, top: RankLine[], me: { place: number; score: number; name: string } | null): RankCard | null {
  if (!me || me.score <= 0) return null;
  const head = top.slice(0, 5);
  const rows = me.place <= 5
    ? top.slice(0, 6)
    : [...head.slice(0, 3), { place: me.place, name: me.name, score: me.score, mine: true }];
  return {
    board,
    place: me.place,
    score: me.score,
    name: me.name,
    above: Math.max(0, me.place - 1),
    rows,
  };
}
