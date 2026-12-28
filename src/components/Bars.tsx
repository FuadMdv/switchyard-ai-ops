type Bar = { id: string; label: string; count: number; /** The bar in words. */ says: string };
type BarsProps = { bars: Bar[]; litId?: string; onPress: (id: string) => void };

/** Gray columns that stand shoulder to shoulder over a scale, and one of them is lit. */
export function Bars({ bars, litId, onPress }: BarsProps) {
  const top = Math.ceil((Math.max(1, ...bars.map(({ count }) => count)) + 1) / 2) * 2;
  return (
    <div className="bars">
      <div className="bars-scale" aria-hidden>{[top, top / 2, 0].map((value) => <span key={value}>{value}</span>)}</div>
      {bars.map(({ id, label, count, says }) => (
        <button key={id} aria-pressed={id === litId} aria-label={says} onClick={() => onPress(id)}>
          <span><i style={{ height: `${(count / top) * 100}%` }}><b>{count}</b></i></span>
          <small>{label}</small>
        </button>
      ))}
    </div>
  );
}
