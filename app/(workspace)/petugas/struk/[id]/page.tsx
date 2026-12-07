import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, TriangleAlert } from "lucide-react";
import { requireRole } from "@/lib/server/auth";
import { getStruk } from "@/lib/server/services/transaksi";
import { AppError } from "@/lib/server/errors";
import StrukPrintView from "@/app/components/StrukPrintView";
import PrintButton from "@/app/components/PrintButton";

export const metadata = { title: "Struk Parkir" };

export default async function StrukPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireRole("petugas");
  const { id } = await params;
  const nomor = Number(id);
  if (!Number.isSafeInteger(nomor) || nomor <= 0) notFound();

  let struk;
  try {
    struk = await getStruk(actor, nomor);
  } catch (error) {
    if (error instanceof AppError && error.status === 404) notFound();
    const pesan = error instanceof AppError ? error.message : "Struk tidak dapat dimuat.";
    return (
      <div className="receipt-page">
        <div className="receipt-toolbar no-print">
          <Link className="btn btn-secondary btn-sm" href="/petugas/transaksi">
            <ArrowLeft size={15} aria-hidden="true" />
            Kembali
          </Link>
        </div>
        <section className="panel" style={{ width: "min(560px, 100%)" }} role="alert">
          <div className="empty">
            <div className="empty-icon" style={{ color: "var(--danger)", background: "var(--danger-soft)" }} aria-hidden="true">
              <TriangleAlert size={21} />
            </div>
            <h3>Struk belum tersedia</h3>
            <p>{pesan}</p>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="receipt-page">
      <div className="receipt-toolbar no-print">
        <Link className="btn btn-secondary btn-sm" href="/petugas/transaksi">
          <ArrowLeft size={15} aria-hidden="true" />
          Kembali ke transaksi
        </Link>
        <PrintButton />
      </div>
      <StrukPrintView struk={struk} />
    </div>
  );
}
