import { useMemo, useState } from "react";
import type { EconomicClass, GraphDataset } from "../types";
import { ECONOMIC_CLASS_LABEL } from "../data/economic-class";
import {
  buildRedundancyMatrix,
  filterMatrix,
  heatColor,
  sortMatrix,
  type MatrixSortKey,
} from "../graph/matrix";

interface MatrixViewProps {
  graph: GraphDataset;
  onSelectDuty: (id: string) => void;
}

export function MatrixView({ graph, onSelectDuty }: MatrixViewProps) {
  const [query, setQuery] = useState("");
  const [captureOnly, setCaptureOnly] = useState(false);
  const [economicClass, setEconomicClass] = useState<EconomicClass | "all">("all");
  const [sortKey, setSortKey] = useState<MatrixSortKey>("redundancy");
  const [direction, setDirection] = useState<"asc" | "desc">("desc");

  const rows = useMemo(() => {
    const built = buildRedundancyMatrix(graph);
    return sortMatrix(filterMatrix(built, query, captureOnly, economicClass), sortKey, direction);
  }, [graph, query, captureOnly, economicClass, sortKey, direction]);

  const toggleSort = (key: MatrixSortKey) => {
    if (sortKey === key) setDirection((value) => (value === "desc" ? "asc" : "desc"));
    else {
      setSortKey(key);
      setDirection(key === "label" ? "asc" : "desc");
    }
  };

  return (
    <div className="matrix-wrap stack">
      <div className="banner">
        Redundancy scores are governance model estimates for illustrative comparison across company-size
        tiers. They are not measurements from any named real company.
      </div>
      <div className="row">
        <input
          className="search"
          placeholder="Filter duties or tags"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <button className={captureOnly ? "chip active" : "chip"} onClick={() => setCaptureOnly((v) => !v)}>
          Board-capture linked only
        </button>
        {(["all", "smithian", "coasean", "knightian"] as const).map((key) => (
          <button key={key} className={economicClass === key ? "chip active" : "chip"} onClick={() => setEconomicClass(key)}>
            {key === "all" ? "All classes" : ECONOMIC_CLASS_LABEL[key]}
          </button>
        ))}
      </div>
      <div className="card">
        <h3>Board-capture heatmap and redundancy matrix</h3>
        <p className="muted small">
          Compare all decomposed CEO duties across Startup, Mid-Market, and S&P 500 tiers. Sort by
          redundancy, consumer impact, or shareholder impact.
        </p>
        <table className="matrix">
          <thead>
            <tr>
              <th onClick={() => toggleSort("label")}>Duty</th>
              <th>Class</th>
              <th onClick={() => toggleSort("startup")}>Startup</th>
              <th onClick={() => toggleSort("midmarket")}>Mid-Market</th>
              <th onClick={() => toggleSort("sp500")}>S&P 500</th>
              <th onClick={() => toggleSort("redundancy")}>Redundancy</th>
              <th onClick={() => toggleSort("consumer")}>Consumer impact</th>
              <th onClick={() => toggleSort("shareholder")}>Shareholder impact</th>
              <th>Replacement</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>
                  <button className="ghost" onClick={() => onSelectDuty(row.id)}>
                    {row.label}
                  </button>
                </td>
                <td className="small">{row.economicClass ? ECONOMIC_CLASS_LABEL[row.economicClass] : ""}</td>
                <td>
                  <span className="heat" style={{ background: heatColor(row.startup) }}>
                    {row.startup}
                  </span>
                </td>
                <td>
                  <span className="heat" style={{ background: heatColor(row.midmarket) }}>
                    {row.midmarket}
                  </span>
                </td>
                <td>
                  <span className="heat" style={{ background: heatColor(row.sp500) }}>
                    {row.sp500}
                  </span>
                </td>
                <td>
                  <span className="heat" style={{ background: heatColor(row.redundancy) }}>
                    {row.redundancy}
                  </span>
                </td>
                <td>{row.consumerImpact}</td>
                <td>{row.shareholderImpact}</td>
                <td className="muted">{row.replacement}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
