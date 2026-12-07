import "./globals.css";
import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: { default: "Parkirin | Aplikasi Parkir", template: "%s · Parkirin" },
  description:
    "Aplikasi parkir tiga peran: admin mengelola data, petugas mencatat transaksi, owner membaca rekap pendapatan.",
  applicationName: "Parkirin",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#101114",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
