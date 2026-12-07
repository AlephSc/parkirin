"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BadgeDollarSign,
  Car,
  LayoutDashboard,
  ScrollText,
  SquareParking,
  Users,
  WalletCards,
} from "lucide-react";
import type { Role } from "@/lib/types";

type Item = { href: string; label: string; icon: typeof LayoutDashboard };

const NAV: Record<Role, Item[]> = {
  admin: [
    { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
    { href: "/admin/users", label: "User", icon: Users },
    { href: "/admin/tarif", label: "Tarif", icon: BadgeDollarSign },
    { href: "/admin/area", label: "Area Parkir", icon: SquareParking },
    { href: "/admin/kendaraan", label: "Kendaraan", icon: Car },
    { href: "/admin/log", label: "Log Aktivitas", icon: ScrollText },
  ],
  petugas: [
    { href: "/petugas", label: "Dashboard", icon: LayoutDashboard },
    { href: "/petugas/transaksi", label: "Transaksi", icon: WalletCards },
  ],
  owner: [
    { href: "/owner", label: "Ringkasan", icon: LayoutDashboard },
    { href: "/owner/rekap", label: "Rekap Transaksi", icon: ScrollText },
  ],
};

export default function SidebarNav({ role }: { role: Role }) {
  const pathname = usePathname();
  return (
    <nav className="rail-nav" aria-label="Navigasi utama">
      {NAV[role].map((item) => {
        const active = item.href === `/${role}` ? pathname === item.href : pathname.startsWith(item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            className="nav-link"
            aria-current={active ? "page" : undefined}
          >
            <Icon size={17} aria-hidden="true" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
