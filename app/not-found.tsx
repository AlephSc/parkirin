import Link from "next/link";
import { SquareParking } from "lucide-react";

export default function NotFound() {
  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24 }}>
      <div style={{ textAlign: "center", maxWidth: 420 }}>
        <div className="brand-mark" style={{ margin: "0 auto 16px" }} aria-hidden="true">
          <SquareParking size={22} />
        </div>
        <h1 style={{ fontSize: 28, letterSpacing: "-0.03em", marginBottom: 8 }}>Halaman tidak ditemukan</h1>
        <p style={{ color: "var(--muted)", fontSize: 14, marginBottom: 20 }}>
          Alamat ini tidak tersedia atau sudah dipindahkan.
        </p>
        <Link className="btn btn-primary" href="/">
          Kembali ke dashboard
        </Link>
      </div>
    </main>
  );
}
