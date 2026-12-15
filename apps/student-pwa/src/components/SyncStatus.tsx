interface SyncStatusProps {
  pendingCount: number;
  syncing: boolean;
  onRetry: () => void;
}

export function SyncStatus({ pendingCount, syncing, onRetry }: SyncStatusProps) {
  if (pendingCount === 0 && !syncing) return null;

  return (
    <div
      data-testid="sync-status"
      style={{
        position: "fixed",
        bottom: 16,
        left: 16,
        padding: "0.5rem 1rem",
        background: "#1a1a2e",
        color: "#fff",
        borderRadius: 8,
        fontSize: "0.85rem",
        zIndex: 998,
        display: "flex",
        alignItems: "center",
        gap: "0.75rem",
      }}
      role="status"
      aria-live="polite"
    >
      {syncing ? (
        <span>Синхронизиране…</span>
      ) : (
        <>
          <span>
            {pendingCount} {pendingCount === 1 ? "запис" : "записа"} в опашката
          </span>
          <button
            type="button"
            data-testid="retry-sync"
            aria-label="Повтори синхронизацията"
            onClick={onRetry}
            style={{
              padding: "0.35rem 0.75rem",
              fontSize: "0.85rem",
              fontWeight: "bold",
              background: "#fff",
              color: "#1a1a2e",
              border: "none",
              borderRadius: 6,
              cursor: "pointer",
            }}
          >
            Повтори синхронизацията
          </button>
        </>
      )}
    </div>
  );
}
