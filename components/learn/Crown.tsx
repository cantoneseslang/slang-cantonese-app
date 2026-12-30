const crowns = {
  1: { width: 48, stops: ["#FFE98A", "#F5B301", "#B8860B"] },
  2: { width: 42, stops: ["#FFFFFF", "#C9D1D9", "#8A94A6"] },
  3: { width: 42, stops: ["#F5C396", "#CD7F32", "#8C5A2B"] },
} as const;

export function Crown({ place, width, idPrefix = "board" }: { place: 1 | 2 | 3; width?: number; idPrefix?: string }) {
  const crown = crowns[place];
  const stars = place === 1 ? 3 : 2;
  const gradientId = `${idPrefix}-crown-${place}`;
  return (
    <span className={`rank-crown rank-crown-${place}`}>
      <svg className="rank-crown-icon" style={{ width: width ?? crown.width }} viewBox="0 0 64 52" aria-hidden="true">
        <defs>
          <linearGradient id={gradientId} x1="32" y1="2" x2="32" y2="50" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={crown.stops[0]} />
            <stop offset="52%" stopColor={crown.stops[1]} />
            <stop offset="100%" stopColor={crown.stops[2]} />
          </linearGradient>
        </defs>
        <path fill={`url(#${gradientId})`} stroke={crown.stops[2]} strokeWidth="1.6" strokeLinejoin="round" d="M4 38 L8 18 L16 30 L22 14 L28 30 L32 6 L36 30 L42 14 L48 30 L56 18 L60 38 V48 H4 Z" />
        <path d="M6 38 H58" fill="none" stroke="rgba(0,0,0,0.22)" strokeWidth="1.4" />
        <circle cx="32" cy="43" r="3.1" fill="#D92D20" />
      </svg>
      {Array.from({ length: stars }, (_, index) => (
        <svg key={index} className={`rank-spark rank-spark-${index + 1}`} viewBox="0 0 16 16" aria-hidden="true">
          <path fill="currentColor" d="M8 0 L9.4 6.2 L16 8 L9.4 9.8 L8 16 L6.6 9.8 L0 8 L6.6 6.2 Z" />
        </svg>
      ))}
      <b>{place}</b>
    </span>
  );
}
