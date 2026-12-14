import { useState } from "react";
import type { ScenarioNode } from "@kbnp/schemas";
import { ScenarioMediaPlayer } from "./ScenarioMediaPlayer.js";
import { DecisionCards } from "./DecisionCards.js";

interface ScenarioViewProps {
  node: ScenarioNode;
  onAcknowledgeWarning: () => void;
  onSceneFinished: () => void;
  onChoose: (choiceIndex: number) => void;
  onFeedbackAcknowledged: () => void;
  onStopSkip: () => void;
  onResume: () => void;
  onExitToDebrief: () => void;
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
  onResume,
  onExitToDebrief,
  state,
}: ScenarioViewProps) {
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const isWarning = state === "content_warning";

  return (
    <section aria-label={node.title}>
      {isWarning && node.contentWarning && (
        <div style={{ background: "#fff3cd", padding: "1rem", borderRadius: 8, marginBottom: "1rem" }} role="alert">
          <strong>Предупреждение:</strong> {node.contentWarning}
        </div>
      )}

      <h2>{node.title}</h2>

      {!isWarning && node.body && <p>{node.body}</p>}

      {!isWarning && node.media && state === "scene_playing" && (
        <ScenarioMediaPlayer
          media={node.media}
          paused={state !== "scene_playing"}
          onEnded={onSceneFinished}
        />
      )}

      {state === "content_warning" && (
        <button type="button" style={btnStyle} onClick={onAcknowledgeWarning}>
          Разбрах, продължи
        </button>
      )}

      {state === "scene_playing" && !node.media && (
        <button type="button" style={btnStyle} onClick={onSceneFinished}>
          Продължи
        </button>
      )}

      {state === "decision_prompt" && node.choices && (
        <DecisionCards
          choices={node.choices}
          selectedIndex={selectedChoice}
          onSelect={(i) => {
            setSelectedChoice(i);
            onChoose(i);
          }}
        />
      )}

      {state === "pedagogical_feedback" && (
        <button type="button" style={btnStyle} onClick={onFeedbackAcknowledged}>
          Продължи
        </button>
      )}

      {state === "debrief_summary" && (
        <p style={{ fontStyle: "italic" }}>Сценарият приключи. Благодарим ти за участието.</p>
      )}

      {state === "calm_pause" && (
        <div style={{ textAlign: "center", padding: "2rem" }}>
          <p>Всичко е наред. Можеш да си починеш.</p>
          <button type="button" style={btnStyle} onClick={onResume}>
            Продължи, когато си готов/а
          </button>
          <button
            type="button"
            style={{ ...btnStyle, borderColor: "#c0392b", color: "#c0392b" }}
            onClick={onExitToDebrief}
          >
            Към обобщението
          </button>
        </div>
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
    </section>
  );
}
