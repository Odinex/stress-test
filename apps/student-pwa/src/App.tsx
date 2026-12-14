import { useEffect, useState } from "react";
import { createEngine, dispatch, getNode, type EngineContext } from "@kbnp/engine";
import { ScenarioGraphSchema, type HelplineConfig } from "@kbnp/schemas";
import { HelpNowOverlay, loadHelplineConfig } from "./components/HelpNowOverlay.js";
import { ScenarioView } from "./components/ScenarioView.js";

async function loadPrototype() {
  const res = await fetch("/src/scenarios/prototype-house-party.v0.json");
  return ScenarioGraphSchema.parse(await res.json());
}

export function App() {
  const [ctx, setCtx] = useState<EngineContext | null>(null);
  const [helplineConfig, setHelplineConfig] = useState<HelplineConfig | null>(null);
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    loadPrototype().then((graph) => setCtx(createEngine(graph)));
    loadHelplineConfig().then(setHelplineConfig);
  }, []);

  if (!ctx) return <main style={{ padding: "2rem" }}>Зареждане…</main>;
  const node = getNode(ctx);
  if (!node) return <main style={{ padding: "2rem" }}>Грешка.</main>;

  return (
    <main style={{ fontFamily: "system-ui, sans-serif", maxWidth: 480, margin: "0 auto", padding: "1rem" }}>
      <ScenarioView
        node={node}
        state={ctx.state}
        onAcknowledgeWarning={() => setCtx(dispatch(ctx, { type: "acknowledge_warning" }))}
        onSceneFinished={() => setCtx(dispatch(ctx, { type: "scene_finished" }))}
        onChoose={(i) => setCtx(dispatch(ctx, { type: "choose", choiceIndex: i }))}
        onFeedbackAcknowledged={() => setCtx(dispatch(ctx, { type: "feedback_acknowledged" }))}
        onStopSkip={() => setCtx(dispatch(ctx, { type: "stop_skip" }))}
      />
      <button
        type="button"
        onClick={() => setShowHelp(true)}
        aria-label="Помощ сега"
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
          zIndex: 999,
        }}
      >
        Помощ сега
      </button>
      {showHelp && helplineConfig && (
        <HelpNowOverlay config={helplineConfig} onClose={() => setShowHelp(false)} />
      )}
    </main>
  );
}
