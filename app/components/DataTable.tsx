import type { ReactNode } from "react";
import { Inbox } from "lucide-react";

export type Column<T> = {
  key: string;
  label: string;
  align?: "right";
  className?: string;
  render: (row: T) => ReactNode;
};

type Props<T> = {
  columns: Column<T>[];
  rows: T[];
  getKey: (row: T) => string | number;
  emptyTitle?: string;
  emptyDescription?: string;
  minWidth?: number;
  caption?: string;
};

/**
 * Tabel data dengan header, empty state, dan scroll horizontal.
 * Dipakai tabel admin, transaksi, log, dan rekap agar tampilan konsisten.
 */
export default function DataTable<T>({
  columns,
  rows,
  getKey,
  emptyTitle = "Belum ada data",
  emptyDescription = "Data akan muncul di sini setelah ada aktivitas.",
  minWidth = 680,
  caption,
}: Props<T>) {
  if (rows.length === 0) {
    return (
      <div className="empty" role="status">
        <div className="empty-icon" aria-hidden="true">
          <Inbox size={21} />
        </div>
        <h3>{emptyTitle}</h3>
        <p>{emptyDescription}</p>
      </div>
    );
  }

  return (
    <div className="table-wrap">
      <table className="data" style={{ minWidth }}>
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} scope="col" className={column.align === "right" ? "num" : undefined}>
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={getKey(row)}>
              {columns.map((column) => (
                <td
                  key={column.key}
                  className={[column.align === "right" ? "num" : "", column.className ?? ""].join(" ").trim() || undefined}
                >
                  {column.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
