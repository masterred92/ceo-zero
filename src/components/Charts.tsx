interface BarItem {
  label: string;
  value: number;
  color?: string;
}

export function BarChart({ items, max }: { items: BarItem[]; max?: number }) {
  const ceiling = max ?? Math.max(1, ...items.map((item) => Math.abs(item.value)));
  const width = 720;
  const rowH = 28;
  const height = Math.max(120, items.length * rowH + 16);
  const labelW = 230;
  const chartW = width - labelW - 70;

  return (
    <svg className="chart" viewBox={`0 0 ${width} ${height}`} role="img" style={{ height }}>
      {items.map((item, index) => {
        const y = 10 + index * rowH;
        const w = (Math.abs(item.value) / ceiling) * chartW;
        return (
          <g key={`${item.label}-${index}`}>
            <text x={0} y={y + 16} fill="#c5d0dc" fontSize="11">
              {item.label}
            </text>
            <rect
              x={labelW}
              y={y + 4}
              width={Math.max(w, 2)}
              height={16}
              rx={4}
              fill={item.color ?? "#3dffb0"}
            />
            <text x={labelW + w + 8} y={y + 16} fill="#e8eef6" fontSize="11">
              {Number.isFinite(item.value) ? item.value.toFixed(item.value % 1 === 0 ? 0 : 2) : "0"}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function SplitChart({
  left,
  right,
  leftLabel,
  rightLabel,
}: {
  left: number;
  right: number;
  leftLabel: string;
  rightLabel: string;
}) {
  const total = Math.max(left + right, 1);
  const leftW = (left / total) * 560;
  return (
    <svg className="chart" viewBox="0 0 640 120" role="img">
      <rect x="40" y="36" width={leftW} height="28" rx="6" fill="#4fd2ff" />
      <rect x={40 + leftW} y="36" width={560 - leftW} height="28" rx="6" fill="#3dffb0" />
      <text x="40" y="24" fill="#8b97a8" fontSize="12">
        {leftLabel}
      </text>
      <text x="600" y="24" textAnchor="end" fill="#8b97a8" fontSize="12">
        {rightLabel}
      </text>
      <text x="40" y="92" fill="#e8eef6" fontSize="13">
        {left.toLocaleString(undefined, { maximumFractionDigits: 0 })}
      </text>
      <text x="600" y="92" textAnchor="end" fill="#e8eef6" fontSize="13">
        {right.toLocaleString(undefined, { maximumFractionDigits: 0 })}
      </text>
    </svg>
  );
}
