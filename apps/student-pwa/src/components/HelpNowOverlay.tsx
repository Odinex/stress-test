import { useEffect, useRef } from "react";
import { HelplineConfigSchema, type HelplineConfig } from "@kbnp/schemas";

interface HelpNowOverlayProps {
  config: HelplineConfig;
  onClose: () => void;
}

export function HelpNowOverlay({ config, onClose }: HelpNowOverlayProps) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const sorted = [...config.entries].sort((a, b) => a.priority - b.priority);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Помощ сега"
      ref={dialogRef}
      tabIndex={-1}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.7)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
      }}
    >
      <div
        style={{
          background: "#fff",
          borderRadius: 12,
          padding: "1.5rem",
          maxWidth: 400,
          width: "90%",
        }}
      >
        <h2 style={{ marginTop: 0 }}>Помощ сега</h2>
        <p>Ако имаш нужда от помощ веднага:</p>
        <ul style={{ listStyle: "none", padding: 0, display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          {sorted.map((entry) => (
            <li key={entry.id}>
              <a
                href={entry.telHref}
                style={{
                  display: "block",
                  padding: "0.75rem 1rem",
                  background: "#c0392b",
                  color: "#fff",
                  textDecoration: "none",
                  borderRadius: 8,
                  fontWeight: "bold",
                  textAlign: "center",
                }}
              >
                {entry.name} — {entry.number}
              </a>
              {entry.availability.map((a, i) => (
                <small key={i} style={{ display: "block", marginTop: 4, color: "#555" }}>
                  {a.label}
                </small>
              ))}
            </li>
          ))}
        </ul>
        <p style={{ fontSize: "0.9rem", color: "#555" }}>
          Или говори с доверено възрастно — учител, психолог, родител.
        </p>
        <button
          type="button"
          onClick={onClose}
          style={{ marginTop: "0.5rem", padding: "0.5rem 1rem", cursor: "pointer" }}
        >
          Затвори
        </button>
      </div>
    </div>
  );
}

export async function loadHelplineConfig(): Promise<HelplineConfig> {
  const res = await fetch("/scenarios/helplines.bg.v1.json");
  const json = await res.json();
  return HelplineConfigSchema.parse(json);
}
