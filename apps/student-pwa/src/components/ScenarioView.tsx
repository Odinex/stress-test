import type { ScenarioNode } from "@kbnp/schemas";

interface ScenarioViewProps {
  node: ScenarioNode;
  onAcknowledgeWarning: () => void;
  onSceneFinished: () => void;
  onChoose: (choiceIndex: number) => void;
  onFeedbackAcknowledged: () => void;
  onStopSkip: () => void;
  state: string;
}

const btnStyle: React.CSSProperties = {
  display: "block",
  width: "100%",
  padding: "1rem",
  margin: "0.5rem 0",
  fontSize: "1rem",
  border: "2px solid #1a1a2e",
  borderRadius: 8,
  background: "#fff",
  cursor: "pointer",
  textAlign: "left",
};

export function ScenarioView({
  node,
  onAcknowledgeWarning,
  onSceneFinished,
  onChoose,
  onFeedbackAcknowledged,
  onStopSkip,
  state,
}: ScenarioViewProps) {
  return (
    <section aria-label={node.title}>
      {node.contentWarning && state === "content_warning" && (
        <div style={{ background: "#fff3cd", padding: "1rem", borderRadius: 8, marginBottom: "1rem" }}>
          <strong>Предупреждение:</strong> {node.contentWarning}
        </div>
      )}
      <h2>{node.title}</h2>
      <p>{node.body}</p>

      {state === "content_warning" && (
        <button type="button" style={btnStyle} onClick={onAcknowledgeWarning}>
          Разбрах, продължи
        </button>
      )}

      {state === "scene_playing" && (
        <button type="button" style={btnStyle} onClick={onSceneFinished}>
          Продължи
        </button>
      )}

      {state === "decision_prompt" && node.choices?.map((c, i) => (
        <button key={c.id} type="button" style={btnStyle} onClick={() => onChoose(i)}>
          {c.label}
        </button>
      ))}

      {state === "pedagogical_feedback" && (
        <button type="button" style={btnStyle} onClick={onFeedbackAcknowledged}>
          Продължи
        </button>
      )}

      {state === "debrief_summary" && (
        <p style={{ fontStyle: "italic" }}>Сценарият приключи. Благодарим ти за участието.</p>
      )}

      {state !== "calm_pause" && state !== "debrief_summary" && (
        <button
          type="button"
          onClick={onStopSkip}
          style={{
            ...btnStyle,
            borderColor: "#c0392b",
            color: "#c0392b",
            marginTop: "1.5rem",
          }}
        >
          Стоп / Пропусни сцена
        </button>
      )}

      {state === "calm_pause" && (
        <div style={{ textAlign: "center", padding: "2rem" }}>
          <p>Всичко е наред. Можеш да си починеш.</p>
        </div>
      )}
    </section>
  );
}
