import { useMemo, useState } from "react";

function parseScore(val) {
  const num = Number(val);
  if (!Number.isNaN(num) && num >= 1 && num <= 12) return num;
  return null;
}

function pointColor(num) {
  if (num >= 10) return "#16a34a";
  if (num >= 7) return "#ca8a04";
  if (num >= 4) return "#ea580c";
  return "#dc2626";
}

export default function StudentGradeChart({
  grades = [],
  subject = "",
  monthKey = "2026-12",
  onSelectGrade,
}) {
  const [hoverIdx, setHoverIdx] = useState(null);

  const points = useMemo(() => {
    const filtered = grades
      .filter(
        (g) =>
          g.subject === subject &&
          String(g.date || "").startsWith(monthKey) &&
          parseScore(g.value) !== null
      )
      .sort((a, b) => String(a.date).localeCompare(String(b.date)));

    return filtered.map((g, i) => ({
      ...g,
      score: parseScore(g.value),
      dayLabel: String(g.date).slice(8, 10) || String(i + 1),
    }));
  }, [grades, subject, monthKey]);

  const avg = useMemo(() => {
    if (!points.length) return null;
    const sum = points.reduce((acc, p) => acc + p.score, 0);
    return Number((sum / points.length).toFixed(2));
  }, [points]);

  if (points.length === 0) {
    return (
      <div className="sg-chart-empty">
        Недостатньо числових оцінок за цей місяць для побудови графіка.
      </div>
    );
  }

  const width = 760;
  const height = 250;
  const padLeft = 42;
  const padRight = 24;
  const padTop = 22;
  const padBottom = 38;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const getX = (idx) => {
    if (points.length === 1) return padLeft + plotW / 2;
    return padLeft + (idx / (points.length - 1)) * plotW;
  };

  const getY = (score) => padTop + ((12 - score) / 11) * plotH;

  const coords = points.map((p, idx) => ({
    ...p,
    x: getX(idx),
    y: getY(p.score),
  }));

  const linePath = coords
    .map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");

  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(
    padTop + plotH
  ).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

  const avgY = avg !== null ? getY(avg) : null;
  const active = hoverIdx !== null ? coords[hoverIdx] : null;

  return (
    <div className="sg-chart-card">
      <div className="sg-chart-head">
        <div>
          <h3>Динаміка успішності · {subject}</h3>
          <span className="sg-chart-sub">Місяць: {monthKey}</span>
        </div>
        <div className="sg-chart-stats">
          <span className="sg-pill">Оцінок: {points.length}</span>
          <span className="sg-pill sg-pill-primary">Сер. бал: {avg}</span>
        </div>
      </div>

      <div className="sg-svg-wrap">
        <svg viewBox={`0 0 ${width} ${height}`} className="sg-svg">
          <defs>
            <linearGradient id="sgAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1d4ed8" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {[1, 4, 7, 10, 12].map((tick) => {
            const y = getY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeDasharray={tick === 12 ? undefined : "4 4"}
                />
                <text
                  x={padLeft - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="sg-axis-label"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {avgY !== null && (
            <g>
              <line
                x1={padLeft}
                y1={avgY}
                x2={width - padRight}
                y2={avgY}
                stroke="#0f766e"
                strokeWidth="1.5"
                strokeDasharray="6 4"
              />
              <text
                x={width - padRight}
                y={avgY - 6}
                textAnchor="end"
                className="sg-avg-label"
              >
                сер. {avg}
              </text>
            </g>
          )}

          {coords.length > 1 && <path d={areaPath} fill="url(#sgAreaGrad)" />}

          {coords.length > 1 && (
            <path
              d={linePath}
              fill="none"
              stroke="#1d4ed8"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {coords.map((c, idx) => (
            <g
              key={c.id || `${c.date}_${idx}`}
              className="sg-point-group"
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              onClick={() => onSelectGrade && onSelectGrade(c)}
            >
              <circle
                cx={c.x}
                cy={c.y}
                r={hoverIdx === idx ? 8 : 5.5}
                fill={pointColor(c.score)}
                stroke="#ffffff"
                strokeWidth="2.5"
              />
              <text
                x={c.x}
                y={height - 12}
                textAnchor="middle"
                className="sg-axis-label"
              >
                {c.dayLabel}
              </text>
            </g>
          ))}
        </svg>

        {active && (
          <div className="sg-tooltip">
            <strong>{active.score} балів</strong> · {active.date}
            {active.kind ? ` (${active.kind})` : ""}
            {active.topic ? ` — ${active.topic}` : ""}
          </div>
        )}
      </div>
    </div>
  );
}
