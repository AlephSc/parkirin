import { SquareParking } from "lucide-react";
import { formatDateTime, formatRupiah, durasiLabel } from "@/lib/format";
import type { StrukData } from "@/lib/types";

/** Tampilan struk siap cetak; CSS @media print menyembunyikan navigasi dan aksi. */
export default function StrukPrintView({ struk }: { struk: StrukData }) {
  const kode = `TRX-${String(struk.id_parkir).padStart(6, "0")}`;
  return (
    <article className="receipt" aria-label={`Struk parkir ${struk.plat_nomor}`}>
      <header className="receipt-head">
        <div className="receipt-logo" aria-hidden="true">
          <SquareParking size={24} />
        </div>
        <h1>Parkirin</h1>
        <p>Layanan Parkir · Bukti Pembayaran</p>
        <div className="receipt-code">{kode}</div>
      </header>

      <section className="receipt-section" aria-label="Data kendaraan">
        <dl style={{ margin: 0 }}>
          <div className="receipt-row">
            <dt>Plat nomor</dt>
            <dd style={{ fontFamily: "var(--mono)", letterSpacing: "0.04em" }}>{struk.plat_nomor}</dd>
          </div>
          <div className="receipt-row">
            <dt>Jenis kendaraan</dt>
            <dd style={{ textTransform: "capitalize" }}>{struk.jenis_kendaraan}</dd>
          </div>
          <div className="receipt-row">
            <dt>Warna</dt>
            <dd>{struk.warna || "—"}</dd>
          </div>
          <div className="receipt-row">
            <dt>Pemilik</dt>
            <dd>{struk.pemilik || "—"}</dd>
          </div>
        </dl>
      </section>

      <section className="receipt-section" aria-label="Data parkir">
        <dl style={{ margin: 0 }}>
          <div className="receipt-row">
            <dt>Area parkir</dt>
            <dd>{struk.nama_area}</dd>
          </div>
          <div className="receipt-row">
            <dt>Waktu masuk</dt>
            <dd>{formatDateTime(struk.waktu_masuk)}</dd>
          </div>
          <div className="receipt-row">
            <dt>Waktu keluar</dt>
            <dd>{formatDateTime(struk.waktu_keluar)}</dd>
          </div>
          <div className="receipt-row">
            <dt>Durasi</dt>
            <dd>{durasiLabel(struk.durasi_jam)}</dd>
          </div>
        </dl>
      </section>

      <section className="receipt-section" aria-label="Rincian biaya">
        <dl style={{ margin: 0 }}>
          <div className="receipt-row">
            <dt>Tarif per jam</dt>
            <dd>{formatRupiah(struk.tarif_per_jam)}</dd>
          </div>
          <div className="receipt-row">
            <dt>Perhitungan</dt>
            <dd>
              {struk.durasi_jam ?? 0} jam × {formatRupiah(struk.tarif_per_jam)}
            </dd>
          </div>
        </dl>
        <div className="receipt-total">
          <span>Total bayar</span>
          <strong>{formatRupiah(struk.biaya_total ?? 0)}</strong>
        </div>
      </section>

      <footer className="receipt-foot">
        <strong>Terima kasih atas kunjungan Anda</strong>
        <p style={{ margin: "0 0 6px" }}>
          Petugas: {struk.nama_petugas} · Dicetak {formatDateTime(struk.dicetak_pada)}
        </p>
        <p style={{ margin: 0 }}>
          Simpan struk ini sebagai bukti pembayaran. Biaya dihitung per jam dan dibulatkan ke atas, minimal satu jam.
        </p>
      </footer>
    </article>
  );
}
