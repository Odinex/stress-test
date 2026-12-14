import { useState } from "react";
import { createCookieLessStorage } from "./storage.js";

const storage = createCookieLessStorage();

export function App() {
  const [token] = useState<string | null>(() => storage.getSessionToken());

  return (
    <main style={{ fontFamily: "system-ui, sans-serif", maxWidth: 480, margin: "0 auto", padding: "1rem" }}>
      <h1>Какво би направил?</h1>
      <p>Платформа за превенция на насилие сред връстници.</p>
      {token ? <p>Активна сесия.</p> : <p>Въведете 6-цифрен код на сесията, за да започнете.</p>}
      <button
        type="button"
        style={{
          position: "fixed",
          bottom: 16,
          right: 16,
          padding: "0.75rem 1.5rem",
          fontSize: "1rem",
          fontWeight: "bold",
          background: "#c0392b",
          color: "#fff",
          border: "none",
          borderRadius: 8,
          cursor: "pointer",
        }}
      >
        Помощ сега
      </button>
    </main>
  );
}
