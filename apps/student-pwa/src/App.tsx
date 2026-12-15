import { useEffect, useMemo, useRef, useState } from "react";
import { createEngine, dispatch, getNode, type EngineContext } from "@kbnp/engine";
import { ScenarioGraphSchema, type HelplineConfig } from "@kbnp/schemas";
import { HelpNowOverlay, loadHelplineConfig } from "./components/HelpNowOverlay.js";
import { PreloadStatus } from "./components/PreloadStatus.js";
import { ScenarioView } from "./components/ScenarioView.js";
import { SessionJoinView } from "./components/SessionJoinView.js";
import { createCookieLessStorage } from "./storage.js";
import {
  collectGraphAssetUrls,
  getBaseAssetUrls,
  getScenarioPath,
  isPreloadMode,
  prefetchUrls,
  scheduleIdlePrefetch,
  type PrefetchProgress,
} from "./prefetch.js";

async function loadScenario(): Promise<ReturnType<typeof ScenarioGraphSchema.parse>> {
  const res = await fetch(getScenarioPath(window.location.search));
  if (!res.ok) throw new Error(`Failed to load scenario: ${res.status}`);
  return ScenarioGraphSchema.parse(await res.json());
}

export function App() {
  const storage = useMemo(() => createCookieLessStorage(), []);
  const [participantToken, setParticipantToken] = useState<string | null>(() =>
    storage.getSessionToken(),
  );
  const [ctx, setCtx] = useState<EngineContext | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [helplineConfig, setHelplineConfig] = useState<HelplineConfig | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const preload = isPreloadMode(window.location.search);
  const [preloadProgress, setPreloadProgress] = useState<PrefetchProgress | null>(null);
  const [preloadComplete, setPreloadComplete] = useState(false);
  const requestedAssets = useRef(new Set<string>());

  useEffect(() => {
    loadHelplineConfig().then(setHelplineConfig).catch(() => setHelplineConfig(null));
  }, []);

  useEffect(() => {
    if (!participantToken) return;
    loadScenario()
      .then((graph) => setCtx(createEngine(graph)))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Грешка при зареждане"));
  }, [participantToken]);

  useEffect(() => {
    if (!preload || !ctx) return;
    const urls = [...getBaseAssetUrls(window.location.search), ...collectGraphAssetUrls(ctx.graph)];
    void prefetchUrls(urls, setPreloadProgress, requestedAssets.current).then(() => {
      setPreloadComplete(true);
      (window as unknown as { __kbnpPreloadDone?: boolean }).__kbnpPreloadDone = true;
    });
  }, [preload, ctx]);

  const currentNodeId = ctx?.currentNodeId;
  useEffect(() => {
    if (!ctx || !currentNodeId) return;
    scheduleIdlePrefetch(ctx.graph, currentNodeId, requestedAssets.current);
  }, [ctx, currentNodeId]);

  const mainStyle: React.CSSProperties = {
    fontFamily: "system-ui, sans-serif",
    maxWidth: 480,
    margin: "0 auto",
    padding: "1rem",
  };

  let content: React.ReactNode;
  if (error) {
    content = <p>Грешка: {error}</p>;
  } else if (!participantToken) {
    content = (
      <SessionJoinView
        onJoined={({ participantToken, sessionId }) => {
          storage.setSessionToken(participantToken);
          storage.setSessionId(sessionId);
          setParticipantToken(participantToken);
        }}
        onExpired={() => {
          storage.clearSessionToken();
          storage.clearSessionId();
        }}
      />
    );
  } else if (!ctx) {
    content = <p>Зареждане…</p>;
  } else {
    const node = getNode(ctx);
    content = node ? (
      <>
        {preload && <PreloadStatus progress={preloadProgress} complete={preloadComplete} />}
        <ScenarioView
          node={node}
          state={ctx.state}
          onAcknowledgeWarning={() => setCtx(dispatch(ctx, { type: "acknowledge_warning" }))}
          onSceneFinished={() => setCtx(dispatch(ctx, { type: "scene_finished" }))}
          onChoose={(i) => setCtx(dispatch(ctx, { type: "choose", choiceIndex: i }))}
          onFeedbackAcknowledged={() => setCtx(dispatch(ctx, { type: "feedback_acknowledged" }))}
          onStopSkip={() => setCtx(dispatch(ctx, { type: "stop_skip" }))}
          onResume={() => setCtx(dispatch(ctx, { type: "resume" }))}
          onExitToDebrief={() => setCtx(dispatch(ctx, { type: "exit_to_debrief" }))}
        />
      </>
    ) : (
      <p>Грешка.</p>
    );
  }

  return (
    <main style={mainStyle}>
      {content}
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
