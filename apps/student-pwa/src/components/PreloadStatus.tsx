import type { PrefetchProgress } from "../prefetch.js";

interface PreloadStatusProps {
  progress: PrefetchProgress | null;
  complete: boolean;
}

export function PreloadStatus({ progress, complete }: PreloadStatusProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="preload-status"
      style={{
        background: complete ? "#e8f5e9" : "#e3f2fd",
        border: "2px solid",
        borderColor: complete ? "#2e7d32" : "#1565c0",
        borderRadius: 8,
        padding: "0.75rem 1rem",
        marginBottom: "1rem",
        fontWeight: "bold",
      }}
    >
      {complete
        ? "Всички материали са запазени офлайн. Приложението е готово за работа без мрежа."
        : `Предварително зареждане на материалите за офлайн достъп… ${
            progress ? `${progress.done}/${progress.total}` : "…"
          }`}
    </div>
  );
}
