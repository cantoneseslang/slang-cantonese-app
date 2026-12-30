import { Crown } from "@/components/learn/Crown";
import { boardLabel, formatScore, scoreUnit, type RankCard } from "@/lib/learn/rank-types";

function sharedLabel(iso: string) {
  const value = new Date(iso);
  if (Number.isNaN(value.getTime())) return "共有したときの順位";
  const when = new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Hong_Kong",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(value);
  return `${when} の順位`;
}

export function RankPoster({ card }: { card: RankCard }) {
  return (
    <article className="rank-poster" aria-label={`${boardLabel(card.board)} ${card.place}位`}>
      <div className="rank-poster-main">
        <p className="rank-poster-brand"><span>音</span>音れん</p>
        <p className="rank-poster-board">{boardLabel(card.board)}</p>
        <p className="rank-poster-place">{card.place}位</p>
        <p className="rank-poster-above">{card.place === 1 ? "いま先頭" : `上には${card.above}人`}</p>
        <p className="rank-poster-name">{card.name}</p>
        <p className="rank-poster-score">{formatScore(card.score)}{scoreUnit(card.board)}</p>
        {card.sharedAt && <p className="rank-poster-when">{sharedLabel(card.sharedAt)}</p>}
      </div>
      <ol className="rank-poster-list">
        {card.rows.map((row) => (
          <li key={`${row.place}-${row.name}`} data-mine={row.mine ? "true" : undefined} data-place={row.place <= 3 ? row.place : undefined}>
            {row.place <= 3 ? <Crown place={row.place as 1 | 2 | 3} width={row.place === 1 ? 28 : 24} idPrefix="poster" /> : <b>{row.place}</b>}
            <span>{row.name}</span>
            <em>{formatScore(row.score)}</em>
          </li>
        ))}
      </ol>
    </article>
  );
}
