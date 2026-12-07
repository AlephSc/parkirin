"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Eye, EyeOff, LoaderCircle, LogIn, ShieldCheck } from "lucide-react";

type DemoAccount = { role: string; username: string; password: string };

export default function LoginForm({ demoAccounts = [] }: { demoAccounts?: DemoAccount[] }) {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: window.location.origin,
        },
        body: JSON.stringify({ username, password }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(body?.error?.message || "Tidak dapat masuk. Coba lagi.");
      }
      const role = body?.user?.role;
      const tujuan = role === "admin" ? "/admin" : role === "petugas" ? "/petugas" : "/owner";
      router.replace(tujuan);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Tidak dapat masuk. Coba lagi.");
      setBusy(false);
    }
  }

  function isiDemo(item: DemoAccount) {
    setUsername(item.username);
    setPassword(item.password);
    setError("");
  }

  return (
    <div className="login-card">
      <div className="login-brand mobile-brand">
        <span className="brand-mark" aria-hidden="true">
          <ShieldCheck size={22} />
        </span>
        <span>
          <strong>Parkirin</strong>
          <span>Parkir tertib, angka akurat.</span>
        </span>
      </div>

      <h2>Masuk ke ruang kerja</h2>
      <p className="login-sub">
        Gunakan akun yang diberikan administrator. Hak akses mengikuti peran Anda.
      </p>

      {error ? (
        <p className="notice error" role="alert">
          <AlertCircle size={16} aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : null}

      <form className="login-form" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="username">Username</label>
          <input
            id="username"
            name="username"
            className="input"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="contoh: petugas"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            maxLength={50}
            required
            autoFocus
          />
        </div>

        <div className="field">
          <label htmlFor="password">Kata sandi</label>
          <div className="password-wrap">
            <input
              id="password"
              name="password"
              className="input"
              type={show ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Masukkan kata sandi"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              maxLength={200}
              required
            />
            <button
              type="button"
              className="password-toggle"
              onClick={() => setShow((value) => !value)}
              aria-label={show ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
              aria-pressed={show}
            >
              {show ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
            </button>
          </div>
        </div>

        <button className="btn btn-primary" type="submit" disabled={busy || !username || !password}>
          {busy ? <LoaderCircle size={16} className="spin" aria-hidden="true" /> : <LogIn size={16} aria-hidden="true" />}
          {busy ? "Memeriksa akun…" : "Masuk"}
        </button>
      </form>

      {demoAccounts.length > 0 ? (
        <div className="demo-box">
          <div className="demo-title">
            <ShieldCheck size={13} aria-hidden="true" /> Akun demo — data contoh
          </div>
          <div className="demo-grid">
            {demoAccounts.map((item) => (
              <button
                type="button"
                key={item.username}
                className="demo-item"
                onClick={() => isiDemo(item)}
                title={`Isi formulir dengan akun ${item.role}`}
              >
                <b>{item.role}</b>
                <span>{item.username}</span>
              </button>
            ))}
          </div>
          <p className="hint" style={{ margin: "9px 0 0", fontSize: 11 }}>
            Klik akun untuk mengisi formulir. Ganti kata sandi sebelum dipakai di produksi.
          </p>
        </div>
      ) : null}
    </div>
  );
}
