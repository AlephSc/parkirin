"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";

export default function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function logout() {
    if (busy) return;
    setBusy(true);
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: { Origin: window.location.origin },
      });
    } finally {
      router.replace("/login");
      router.refresh();
    }
  }

  return (
    <button
      type="button"
      className="logout-btn"
      onClick={logout}
      disabled={busy}
      aria-label={busy ? "Sedang keluar" : "Keluar"}
      title="Keluar"
    >
      <LogOut size={15} aria-hidden="true" />
      <span>{busy ? "Keluar…" : "Keluar"}</span>
    </button>
  );
}
