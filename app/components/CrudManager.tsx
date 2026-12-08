"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import Alert from "./Alert";
import DataTable, { type Column } from "./DataTable";
import ModalKonfirmasiHapus from "./ModalKonfirmasiHapus";

export type CrudField = {
  name: string;
  label: string;
  type?: "text" | "number" | "password" | "select" | "checkbox" | "textarea";
  options?: { value: string; label: string }[];
  required?: boolean;
  placeholder?: string;
  hint?: string;
  min?: number;
  max?: number;
  maxLength?: number;
  step?: number;
  full?: boolean;
  /** Kolom kata sandi saat mengubah data: kosong berarti tidak diubah. */
  editOptional?: boolean;
  defaultValue?: string | number | boolean;
};

type Props<T extends Record<string, unknown>> = {
  title: string;
  description?: string;
  endpoint: string;
  idKey: keyof T & string;
  items: T[];
  columns: Column<T>[];
  fields: CrudField[];
  createLabel: string;
  labelOf: (row: T) => string;
  searchText?: (row: T) => string;
  emptyTitle?: string;
  emptyDescription?: string;
  deleteDescription?: string;
};

function nilaiAwal(fields: CrudField[], row?: Record<string, unknown>): Record<string, string | boolean> {
  const values: Record<string, string | boolean> = {};
  for (const field of fields) {
    if (field.type === "checkbox") {
      values[field.name] = row ? Boolean(row[field.name]) : Boolean(field.defaultValue ?? false);
    } else if (field.type === "password" && row) {
      values[field.name] = "";
    } else {
      values[field.name] = String(row?.[field.name] ?? field.defaultValue ?? "");
    }
  }
  return values;
}

/**
 * Manajer CRUD generik: tabel + form modal + konfirmasi hapus.
 * Sumber kebenaran tetap server; setelah mutasi halaman di-refresh.
 */
export default function CrudManager<T extends Record<string, unknown>>({
  title,
  description,
  endpoint,
  idKey,
  items,
  columns,
  fields,
  createLabel,
  labelOf,
  searchText,
  emptyTitle,
  emptyDescription,
  deleteDescription,
}: Props<T>) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<T | null>(null);
  const [values, setValues] = useState<Record<string, string | boolean>>(() => nilaiAwal(fields));
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [akanHapus, setAkanHapus] = useState<T | null>(null);
  const [hapusBusy, setHapusBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !busy) {
        setOpen(false);
        setEditing(null);
        setFormError("");
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, busy]);

  const terfilter = useMemo(() => {
    const kata = q.trim().toLowerCase();
    if (!kata) return items;
    return items.filter((row) =>
      (searchText ? searchText(row) : JSON.stringify(row)).toLowerCase().includes(kata),
    );
  }, [items, q, searchText]);

  function bukaTambah() {
    setEditing(null);
    setValues(nilaiAwal(fields));
    setFormError("");
    setOpen(true);
  }

  function bukaUbah(row: T) {
    setEditing(row);
    setValues(nilaiAwal(fields, row));
    setFormError("");
    setOpen(true);
  }

  function tutup() {
    if (busy) return;
    setOpen(false);
    setEditing(null);
    setFormError("");
  }

  async function simpan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const payload: Record<string, unknown> = {};
    for (const field of fields) {
      const raw = values[field.name];
      if (field.type === "checkbox") {
        payload[field.name] = Boolean(raw);
        continue;
      }
      const text = String(raw ?? "").trim();
      if (field.type === "password" && editing && !text) continue;
      if (field.required && !text) {
        setFormError(`${field.label} wajib diisi.`);
        return;
      }
      if (field.type === "number") {
        if (text === "") {
          payload[field.name] = 0;
        } else {
          const number = Number(text);
          if (!Number.isFinite(number)) {
            setFormError(`${field.label} harus berupa angka.`);
            return;
          }
          payload[field.name] = number;
        }
      } else {
        payload[field.name] = text;
      }
    }

    setBusy(true);
    setFormError("");
    try {
      const target = editing ? `${endpoint}/${editing[idKey]}` : endpoint;
      const response = await fetch(target, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
      if (!response.ok) throw new Error(body?.error?.message || "Data gagal disimpan.");
      setToast({
        tone: "success",
        text: editing ? `Perubahan ${labelOf(editing)} tersimpan.` : `${labelOf(body as T)} ditambahkan.`,
      });
      setOpen(false);
      setEditing(null);
      router.refresh();
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : "Data gagal disimpan.");
    } finally {
      setBusy(false);
    }
  }

  async function hapus() {
    if (!akanHapus || hapusBusy) return;
    setHapusBusy(true);
    try {
      const response = await fetch(`${endpoint}/${akanHapus[idKey]}`, { method: "DELETE" });
      const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null;
      if (!response.ok) throw new Error(body?.error?.message || "Data gagal dihapus.");
      setToast({ tone: "success", text: `${labelOf(akanHapus)} dihapus.` });
      setAkanHapus(null);
      router.refresh();
    } catch (caught) {
      setToast({
        tone: "error",
        text: caught instanceof Error ? caught.message : "Data gagal dihapus.",
      });
      setAkanHapus(null);
    } finally {
      setHapusBusy(false);
    }
  }

  const aksiColumn: Column<T> = {
    key: "aksi",
    label: "Aksi",
    align: "right",
    render: (row) => (
      <div className="table-actions">
        <button
          type="button"
          className="icon-btn"
          aria-label={`Ubah ${labelOf(row)}`}
          title="Ubah"
          onClick={() => bukaUbah(row)}
        >
          <Pencil size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label={`Hapus ${labelOf(row)}`}
          title="Hapus"
          onClick={() => setAkanHapus(row)}
        >
          <Trash2 size={16} aria-hidden="true" />
        </button>
      </div>
    ),
  };

  return (
    <>
      {toast ? (
        <Alert tone={toast.tone} className="toast">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <span>{toast.text}</span>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setToast(null)}
              aria-label="Tutup pemberitahuan"
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        </Alert>
      ) : null}

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>{title}</h2>
            {description ? <p>{description}</p> : null}
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <div className="search-field">
              <Search size={15} aria-hidden="true" />
              <label className="sr-only" htmlFor={`cari-${title}`}>
                Cari {title}
              </label>
              <input
                id={`cari-${title}`}
                className="input"
                type="search"
                placeholder="Cari…"
                value={q}
                onChange={(event) => setQ(event.target.value)}
              />
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={bukaTambah}>
              <Plus size={15} aria-hidden="true" />
              {createLabel}
            </button>
          </div>
        </div>
        <div className="panel-body flush">
          <DataTable
            columns={[...columns, aksiColumn]}
            rows={terfilter}
            getKey={(row) => String(row[idKey])}
            emptyTitle={q ? "Tidak ada hasil" : emptyTitle}
            emptyDescription={q ? `Tidak ada data yang cocok dengan “${q}”.` : emptyDescription}
          />
        </div>
      </section>

      {open ? (
        <div
          className="overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) tutup();
          }}
        >
          <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="crud-title" style={{ width: "min(560px, 100%)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "start" }}>
              <div>
                <h2 id="crud-title">{editing ? `Ubah ${labelOf(editing)}` : createLabel}</h2>
                <p>Isi kolom bertanda wajib. Perubahan langsung berlaku setelah disimpan.</p>
              </div>
              <button type="button" className="icon-btn" onClick={tutup} aria-label="Tutup formulir" disabled={busy}>
                <X size={17} aria-hidden="true" />
              </button>
            </div>

            {formError ? <Alert tone="error">{formError}</Alert> : null}

            <form onSubmit={simpan}>
              <div className="form-grid">
                {fields.map((field) => {
                  const id = `field-${field.name}`;
                  if (field.type === "checkbox") {
                    return (
                      <label
                        key={field.name}
                        htmlFor={id}
                        className={`field ${field.full ? "full" : ""}`}
                        style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 }}
                      >
                        <input
                          id={id}
                          type="checkbox"
                          checked={Boolean(values[field.name])}
                          onChange={(event) =>
                            setValues((current) => ({ ...current, [field.name]: event.target.checked }))
                          }
                          style={{ width: 18, height: 18, accentColor: "var(--accent)" }}
                        />
                        <span style={{ fontSize: 13.5 }}>{field.label}</span>
                      </label>
                    );
                  }

                  return (
                    <div key={field.name} className={`field ${field.full ? "full" : ""}`}>
                      <label htmlFor={id}>
                        {field.label}
                        {field.required ? <span aria-hidden="true"> *</span> : null}
                      </label>
                      {field.type === "select" ? (
                        <select
                          id={id}
                          className="select"
                          value={String(values[field.name] ?? "")}
                          onChange={(event) =>
                            setValues((current) => ({ ...current, [field.name]: event.target.value }))
                          }
                          required={field.required}
                        >
                          {!field.required ? <option value="">— Pilih —</option> : null}
                          {(field.options ?? []).map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      ) : field.type === "textarea" ? (
                        <textarea
                          id={id}
                          className="textarea"
                          value={String(values[field.name] ?? "")}
                          placeholder={field.placeholder}
                          maxLength={field.maxLength}
                          onChange={(event) =>
                            setValues((current) => ({ ...current, [field.name]: event.target.value }))
                          }
                          required={field.required}
                        />
                      ) : (
                        <input
                          id={id}
                          className="input"
                          type={field.type === "number" ? "number" : field.type === "password" ? "password" : "text"}
                          value={String(values[field.name] ?? "")}
                          placeholder={field.placeholder}
                          maxLength={field.type === "number" ? undefined : field.maxLength}
                          min={field.type === "number" ? field.min : undefined}
                          max={field.type === "number" ? field.max : undefined}
                          step={field.type === "number" ? field.step : undefined}
                          autoComplete={field.type === "password" ? "new-password" : "off"}
                          onChange={(event) =>
                            setValues((current) => ({ ...current, [field.name]: event.target.value }))
                          }
                          required={field.required && !(field.type === "password" && editing)}
                          autoFocus={field === fields[0]}
                        />
                      )}
                      {field.hint || (field.type === "password" && editing) ? (
                        <span className="hint">
                          {field.type === "password" && editing ? "Kosongkan bila kata sandi tidak diubah." : field.hint}
                        </span>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              <div className="form-actions">
                <button type="button" className="btn btn-secondary" onClick={tutup} disabled={busy}>
                  Batal
                </button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? <LoaderCircle size={16} className="spin" aria-hidden="true" /> : null}
                  {busy ? "Menyimpan…" : editing ? "Simpan perubahan" : "Simpan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <ModalKonfirmasiHapus
        open={!!akanHapus}
        target={akanHapus ? labelOf(akanHapus) : undefined}
        description={deleteDescription}
        busy={hapusBusy}
        onCancel={() => setAkanHapus(null)}
        onConfirm={hapus}
      />
    </>
  );
}
