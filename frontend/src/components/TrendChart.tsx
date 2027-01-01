import { PointerEvent, useState } from "react";
import type { TrendPoint } from "../types";

const W = 640;
const H = 220;
const LEFT = 30;
const RIGHT = 10;
const TOP = 12;
const BOTTOM = 26;

const shortDay = (day: string) =>
  new Date(`${day}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });

export default function TrendChart({ points }: { points: TrendPoint[] }) {
  const [active, setActive] = useState<number | null>(null);
  const peak = Math.max(1, ...points.flatMap((p) => [p.created, p.completed]));
  const step = Math.ceil(peak / 4);
  const max = step * Math.ceil(peak / step);
  const ticks = Array.from({ length: max / step + 1 }, (_, i) => i * step);

  const x = (i: number) => LEFT + (i * (W - LEFT - RIGHT)) / Math.max(1, points.length - 1);
  const y = (v: number) => TOP + (1 - v / max) * (H - TOP - BOTTOM);
  const line = (key: "created" | "completed") =>
    points.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p[key])}`).join("");

  function move(event: PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - box.left) / box.width) * W;
    const i = Math.round(((px - LEFT) / (W - LEFT - RIGHT)) * (points.length - 1));
    setActive(Math.min(points.length - 1, Math.max(0, i)));
  }

  const point = active === null ? null : points[active];
  const tipX = active === null ? 0 : Math.min(x(active) + 8, W - 130);

  return (
    <>
      <div className="legend">
        <span><i className="swatch open" /> Created</span>
        <span><i className="swatch done" /> Completed</span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="trend"
        role="img"
        aria-label="Tasks created and completed per day, last 14 days"
        onPointerMove={move}
        onPointerLeave={() => setActive(null)}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={LEFT} x2={W - RIGHT} y1={y(t)} y2={y(t)} className="gridline" />
            <text x={LEFT - 8} y={y(t) + 3} textAnchor="end">{t}</text>
          </g>
        ))}
        {points.map((p, i) =>
          i % 3 === (points.length - 1) % 3 ? (
            <text key={p.day} x={x(i)} y={H - 8} textAnchor={i === points.length - 1 ? "end" : "middle"}>
              {shortDay(p.day)}
            </text>
          ) : null,
        )}
        <path d={`${line("created")}L${x(points.length - 1)},${y(0)}L${x(0)},${y(0)}Z`} className="area" />
        <path d={line("created")} className="series created" />
        <path d={line("completed")} className="series completed" />
        {point && active !== null && (
          <g>
            <line x1={x(active)} x2={x(active)} y1={TOP} y2={y(0)} className="crosshair" />
            <circle cx={x(active)} cy={y(point.created)} r="4.5" className="dot created" />
            <circle cx={x(active)} cy={y(point.completed)} r="4.5" className="dot completed" />
            <g transform={`translate(${tipX}, ${TOP})`} className="tip">
              <rect width="122" height="58" rx="8" />
              <text x="10" y="17" className="tip-title">{shortDay(point.day)}</text>
              <text x="10" y="34">Created: {point.created}</text>
              <text x="10" y="49">Completed: {point.completed}</text>
            </g>
          </g>
        )}
      </svg>
      <table className="sr-only">
        <caption>Tasks per day</caption>
        <thead><tr><th>Day</th><th>Created</th><th>Completed</th></tr></thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.day}><td>{p.day}</td><td>{p.created}</td><td>{p.completed}</td></tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
