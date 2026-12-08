"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";

export default function WorkspaceError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="panel" role="alert">
      <div className="empty">
        <div className="empty-icon" aria-hidden="true">
          <AlertTriangle size={22} />
        </div>
        <h3>Halaman gagal dimuat</h3>
        <p>
          Data mungkin sedang sibuk atau koneksi terputus. Coba muat ulang halaman ini.
          {error.digest ? <span className="sub">Kode: {error.digest}</span> : null}
        </p>
        <div style={{ marginTop: 16 }}>
          <button type="button" className="btn btn-secondary" onClick={reset}>
            <RotateCcw size={15} aria-hidden="true" /> Coba lagi
          </button>
        </div>
      </div>
    </div>
  );
}
