import { getChangeTone } from "../lib/format";

/** Today's price path, with a dashed line at the previous close. */
export function Sparkline({ spark, width = 96, height = 32 }) {
  if (!spark || spark.closes.length < 2) {
    return <span className="sparkline-empty" style={{ width, height }} aria-hidden="true" />;
  }

  const { closes, previousClose, changePercent } = spark;
  const values = previousClose ? [...closes, previousClose] : closes;
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  const pad = 2;
  const x = (i) => (i / (closes.length - 1)) * width;
  const y = (v) => pad + (1 - (v - min) / span) * (height - pad * 2);
  const line = closes.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");

  return (
    <svg
      className={`sparkline ${getChangeTone(changePercent)}`}
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {previousClose ? (
        <line className="sparkline-base" x1="0" x2={width} y1={y(previousClose)} y2={y(previousClose)} />
      ) : null}
      <path className="sparkline-area" d={`${line}L${width} ${height}L0 ${height}Z`} />
      <path className="sparkline-line" d={line} />
    </svg>
  );
}
