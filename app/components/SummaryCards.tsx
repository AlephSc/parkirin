import type { ReactNode } from "react";

export type Stat = {
  label: string;
  value: string;
  note?: ReactNode;
  icon?: ReactNode;
};

export default function SummaryCards({ items }: { items: Stat[] }) {
  return (
    <div className="stat-grid">
      {items.map((item) => (
        <div className="stat-card" key={item.label}>
          <div className="stat-top">
            <span>{item.label}</span>
            {item.icon ? <span className="stat-icon">{item.icon}</span> : null}
          </div>
          <div className="stat-value">{item.value}</div>
          {item.note ? <div className="stat-note">{item.note}</div> : null}
        </div>
      ))}
    </div>
  );
}
