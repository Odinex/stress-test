import type {
  ScenarioGraph,
  ScenarioNode,
  BranchStep,
  SkipEvent,
} from "@kbnp/schemas";

export type EngineState =
  | "content_warning"
  | "scene_playing"
  | "decision_prompt"
  | "pedagogical_feedback"
  | "calm_pause"
  | "debrief_summary";

export interface EngineContext {
  graph: ScenarioGraph;
  currentNodeId: string;
  state: EngineState;
  branchPath: BranchStep[];
  skipEvents: SkipEvent[];
  visitedNodeIds: string[];
}

export type EngineEvent =
  | { type: "acknowledge_warning" }
  | { type: "scene_finished" }
  | { type: "choose"; choiceIndex: number }
  | { type: "feedback_acknowledged" }
  | { type: "stop_skip" }
  | { type: "resume" }
  | { type: "exit_to_debrief" };

export function createEngine(graph: ScenarioGraph): EngineContext {
  const entry = graph.nodes.find((n) => n.id === graph.entryNodeId);
  const initialState: EngineState = entry?.contentWarning
    ? "content_warning"
    : "scene_playing";
  return {
    graph,
    currentNodeId: graph.entryNodeId,
    state: initialState,
    branchPath: [],
    skipEvents: [],
    visitedNodeIds: [graph.entryNodeId],
  };
}

export function getNode(ctx: EngineContext): ScenarioNode | undefined {
  return ctx.graph.nodes.find((n) => n.id === ctx.currentNodeId);
}

function transition(
  ctx: EngineContext,
  node: ScenarioNode,
  nextNodeId: string,
): EngineContext {
  const next = ctx.graph.nodes.find((n) => n.id === nextNodeId);
  if (!next) return ctx;
  const state: EngineState = next.kind === "decision"
    ? "decision_prompt"
    : next.kind === "feedback"
      ? "pedagogical_feedback"
      : next.kind === "debrief"
        ? "debrief_summary"
        : next.contentWarning
          ? "content_warning"
          : "scene_playing";
  return {
    ...ctx,
    currentNodeId: nextNodeId,
    state,
    visitedNodeIds: [...ctx.visitedNodeIds, nextNodeId],
  };
}

export function dispatch(ctx: EngineContext, event: EngineEvent): EngineContext {
  const node = getNode(ctx);
  if (!node) return ctx;

  switch (event.type) {
    case "acknowledge_warning":
      if (ctx.state !== "content_warning") return ctx;
      if (node.kind === "content_warning" && node.nextNodeId) {
        return transition(ctx, node, node.nextNodeId);
      }
      return { ...ctx, state: "scene_playing" };

    case "scene_finished": {
      if (ctx.state !== "scene_playing") return ctx;
      if (node.kind === "decision" || node.choices?.length) {
        return { ...ctx, state: "decision_prompt" };
      }
      if (node.nextNodeId) return transition(ctx, node, node.nextNodeId);
      return { ...ctx, state: "debrief_summary" };
    }

    case "choose": {
      if (ctx.state !== "decision_prompt" || !node.choices) return ctx;
      const choice = node.choices[event.choiceIndex];
      if (!choice) return ctx;
      const withPath: EngineContext = {
        ...ctx,
        branchPath: [
          ...ctx.branchPath,
          { nodeId: node.id, choiceIndex: event.choiceIndex },
        ],
      };
      return transition(withPath, node, choice.nextNodeId);
    }

    case "feedback_acknowledged": {
      if (ctx.state !== "pedagogical_feedback") return ctx;
      if (node.nextNodeId) return transition(ctx, node, node.nextNodeId);
      return { ...ctx, state: "debrief_summary" };
    }

    case "stop_skip": {
      const skipEvents: SkipEvent[] = [
        ...ctx.skipEvents,
        { nodeId: node.id, reason: "stop_skip" },
      ];
      return { ...ctx, state: "calm_pause", skipEvents };
    }

    case "resume": {
      if (ctx.state !== "calm_pause") return ctx;
      const resumedState: EngineState = node.kind === "decision" || node.choices?.length
        ? "decision_prompt"
        : node.kind === "feedback"
          ? "pedagogical_feedback"
          : node.kind === "debrief"
            ? "debrief_summary"
            : "scene_playing";
      return { ...ctx, state: resumedState };
    }

    case "exit_to_debrief": {
      const skipEvents: SkipEvent[] = [
        ...ctx.skipEvents,
        { nodeId: node.id, reason: "stop_skip" },
      ];
      const debrief = ctx.graph.nodes.find((n) => n.kind === "debrief");
      if (debrief) {
        return {
          ...ctx,
          currentNodeId: debrief.id,
          state: "debrief_summary",
          skipEvents,
          visitedNodeIds: [...ctx.visitedNodeIds, debrief.id],
        };
      }
      return { ...ctx, state: "debrief_summary", skipEvents };
    }

    default:
      return ctx;
  }
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateScenarioGraph(graph: ScenarioGraph): ValidationResult {
  const errors: string[] = [];
  const nodeIds = new Set(graph.nodes.map((n) => n.id));

  if (!nodeIds.has(graph.entryNodeId)) {
    errors.push(`Entry node "${graph.entryNodeId}" not found in nodes`);
  }

  for (const node of graph.nodes) {
    if (node.nextNodeId && !nodeIds.has(node.nextNodeId)) {
      errors.push(
        `Node "${node.id}" references unknown nextNodeId "${node.nextNodeId}"`,
      );
    }
    for (const choice of node.choices ?? []) {
      if (!nodeIds.has(choice.nextNodeId)) {
        errors.push(
          `Node "${node.id}" choice "${choice.id}" references unknown nextNodeId "${choice.nextNodeId}"`,
        );
      }
      if (choice.fiveRTag === "record" && choice.legalNoForwardWarning !== true) {
        errors.push(
          `Node "${node.id}" choice "${choice.id}" is a Record mechanic without legalNoForwardWarning`,
        );
      }
    }
  }

  const reachable = new Set<string>();
  const stack: string[] = [graph.entryNodeId];
  while (stack.length > 0) {
    const id = stack.pop();
    if (!id || reachable.has(id)) continue;
    reachable.add(id);
    const node = graph.nodes.find((n) => n.id === id);
    if (!node) continue;
    if (node.nextNodeId) stack.push(node.nextNodeId);
    for (const c of node.choices ?? []) stack.push(c.nextNodeId);
  }
  for (const node of graph.nodes) {
    if (!reachable.has(node.id)) {
      errors.push(`Node "${node.id}" is unreachable from entry`);
    }
  }

  const cycleErrors = detectCycle(graph);
  errors.push(...cycleErrors);

  return { valid: errors.length === 0, errors };
}

function detectCycle(graph: ScenarioGraph): string[] {
  const errors: string[] = [];
  const WHITE = 0, GRAY = 1, BLACK = 2;
  const color = new Map<string, number>();
  for (const n of graph.nodes) color.set(n.id, WHITE);

  const adj = new Map<string, string[]>();
  for (const n of graph.nodes) {
    const targets: string[] = [];
    if (n.nextNodeId) targets.push(n.nextNodeId);
    for (const c of n.choices ?? []) targets.push(c.nextNodeId);
    adj.set(n.id, targets);
  }

  function dfs(id: string, path: string[]): void {
    color.set(id, GRAY);
    path.push(id);
    for (const next of adj.get(id) ?? []) {
      const c = color.get(next);
      if (c === GRAY) {
        const cycleStart = path.indexOf(next);
        errors.push(
          `Infinite cycle detected: ${[...path.slice(cycleStart), next].join(" -> ")}`,
        );
      } else if (c === WHITE) {
        dfs(next, path);
      }
    }
    path.pop();
    color.set(id, BLACK);
  }

  for (const n of graph.nodes) {
    if (color.get(n.id) === WHITE) dfs(n.id, []);
  }
  return errors;
}
