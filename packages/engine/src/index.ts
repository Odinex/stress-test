import type { ScenarioGraph, ScenarioNode } from "@kbnp/schemas";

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
  branchPath: Array<{ nodeId: string; choiceIndex: number }>;
  skipEvents: Array<{ nodeId: string; reason: "stop_skip" | "help_now" }>;
}

export function createEngine(graph: ScenarioGraph): EngineContext {
  return {
    graph,
    currentNodeId: graph.entryNodeId,
    state: "scene_playing",
    branchPath: [],
    skipEvents: [],
  };
}

export function getNode(ctx: EngineContext): ScenarioNode | undefined {
  return ctx.graph.nodes.find((n) => n.id === ctx.currentNodeId);
}

export function validateScenarioGraph(graph: ScenarioGraph): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  const nodeIds = new Set(graph.nodes.map((n) => n.id));
  if (!nodeIds.has(graph.entryNodeId)) {
    errors.push(`Entry node "${graph.entryNodeId}" not found in nodes`);
  }
  for (const node of graph.nodes) {
    if (node.nextNodeId && !nodeIds.has(node.nextNodeId)) {
      errors.push(`Node "${node.id}" references unknown nextNodeId "${node.nextNodeId}"`);
    }
    for (const choice of node.choices ?? []) {
      if (!nodeIds.has(choice.nextNodeId)) {
        errors.push(`Node "${node.id}" choice "${choice.id}" references unknown nextNodeId "${choice.nextNodeId}"`);
      }
      if (choice.fiveRTag === "record" && choice.legalNoForwardWarning !== true) {
        errors.push(`Node "${node.id}" choice "${choice.id}" is a Record mechanic without legalNoForwardWarning`);
      }
    }
  }
  return { valid: errors.length === 0, errors };
}
