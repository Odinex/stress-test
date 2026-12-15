import { useEffect, useRef, useState } from "react";
import { SESSION_CODE_REGEX } from "@kbnp/schemas";

export interface JoinResult {
  participantToken: string;
  sessionId: string;
}

interface SessionJoinViewProps {
  onJoined: (result: JoinResult) => void;
  onExpired: () => void;
}

type JoinError = "invalid_code" | "locked" | "expired" | "network";

const ERROR_MESSAGES: Record<JoinError, string> = {
  invalid_code: "Невалиден код. Провери кода и опитай отново.",
  locked: "Твърде много неуспешни опити. Изчакай малко и опитай отново.",
  expired: "Тази сесия вече е изтекла. Поискай нов код от учителя.",
  network: "Няма връзка със сървъра. Опитай отново.",
};

interface JoinSuccessResponse {
  sessionId: string;
  sessionParticipantToken: string;
}

function scrubCodeFromUrl(): void {
  const params = new URLSearchParams(window.location.search);
  params.delete("code");
  params.delete("session");
  const qs = params.toString();
  window.history.replaceState(null, "", window.location.pathname + (qs ? `?${qs}` : ""));
}

export function SessionJoinView({ onJoined, onExpired }: SessionJoinViewProps) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<JoinError | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const autoJoinAttempted = useRef(false);

  const submit = async (rawCode: string) => {
    if (!SESSION_CODE_REGEX.test(rawCode)) {
      setError("invalid_code");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const params = new URLSearchParams(window.location.search);
      const sessionId = params.get("session");
      const res = await fetch("/api/sessions/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          sessionId ? { sessionCode: rawCode, sessionId } : { sessionCode: rawCode },
        ),
      });
      if (res.ok) {
        const data = (await res.json()) as JoinSuccessResponse;
        scrubCodeFromUrl();
        onJoined({ participantToken: data.sessionParticipantToken, sessionId: data.sessionId });
        return;
      }
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (res.status === 401 || body?.error === "invalid_code") setError("invalid_code");
      else if (res.status === 429 || body?.error === "locked") setError("locked");
      else if (res.status === 410 || body?.error === "expired") {
        setError("expired");
        onExpired();
      } else setError("network");
    } catch {
      setError("network");
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (autoJoinAttempted.current) return;
    const preset = new URLSearchParams(window.location.search).get("code");
    if (preset === null) return;
    autoJoinAttempted.current = true;
    if (SESSION_CODE_REGEX.test(preset)) {
      setCode(preset);
      void submit(preset);
    } else {
      setCode("");
      setError("invalid_code");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section aria-label="Присъединяване към сесия" style={{ textAlign: "center", padding: "1rem 0" }}>
      <h1 style={{ fontSize: "1.75rem" }}>Присъедини се към сесията</h1>
      <p>Въведи 6-цифрения код, който получи от учителя.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit(code);
        }}
        style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "1rem" }}
      >
        <label htmlFor="session-code" style={{ fontWeight: "bold", fontSize: "1.1rem" }}>
          6-цифрен код
        </label>
        <input
          id="session-code"
          name="session-code"
          type="text"
          inputMode="numeric"
          pattern="[0-9]{6}"
          maxLength={6}
          autoComplete="off"
          aria-describedby={error ? "join-error" : undefined}
          aria-invalid={error ? true : undefined}
          value={code}
          onChange={(e) => {
            setCode(e.target.value.replace(/\D/g, "").slice(0, 6));
            if (error) setError(null);
          }}
          style={{
            fontSize: "1.75rem",
            letterSpacing: "0.5rem",
            textAlign: "center",
            padding: "0.75rem",
            width: "100%",
            maxWidth: 320,
            border: "3px solid #1a1a2e",
            borderRadius: 8,
            background: "#fff",
            color: "#1a1a2e",
          }}
        />
        {error && (
          <p id="join-error" role="alert" style={{ color: "#c0392b", fontWeight: "bold", margin: 0 }}>
            {ERROR_MESSAGES[error]}
          </p>
        )}
        <button
          type="submit"
          disabled={submitting || code.length !== 6}
          style={{
            padding: "0.9rem 2rem",
            fontSize: "1.1rem",
            fontWeight: "bold",
            background: submitting || code.length !== 6 ? "#6b7280" : "#1a1a2e",
            color: "#fff",
            border: "none",
            borderRadius: 8,
            cursor: submitting || code.length !== 6 ? "not-allowed" : "pointer",
          }}
        >
          {submitting ? "Присъединяване…" : "Присъедини се"}
        </button>
      </form>
    </section>
  );
}
