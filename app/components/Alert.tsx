import { AlertCircle, CheckCircle2, Info, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

type Tone = "info" | "success" | "error" | "warn";

const ICON = {
  info: Info,
  success: CheckCircle2,
  error: AlertCircle,
  warn: TriangleAlert,
} as const;

/** Toast/alert dengan ikon + teks; error memakai role alert, sisanya status. */
export default function Alert({
  tone = "info",
  children,
  className = "",
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  const Icon = ICON[tone];
  return (
    <div
      className={`notice ${tone} ${className}`.trim()}
      role={tone === "error" ? "alert" : "status"}
      aria-live={tone === "error" ? "assertive" : "polite"}
    >
      <Icon size={16} aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}
