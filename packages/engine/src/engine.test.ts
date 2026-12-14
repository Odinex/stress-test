import { describe, it, expect } from "vitest";
import {
  createEngine,
  dispatch,
  validateScenarioGraph,
  getNode,
} from "./index.js";
import type { ScenarioGraph } from "@kbnp/schemas";

function makeGraph(overrides?: Partial<ScenarioGraph>): ScenarioGraph {
  return {
    id: "test",
    version: "v1",
    title: "Test Scenario",
    language: "bg",
    entryNodeId: "warning",
    nodes: [
      {
        id: "warning",
        kind: "content_warning",
        title: "Предупреждение",
        body: "Съдържанието е чувствително.",
        contentWarning: "Сцени на тормоз.",
        nextNodeId: "scene1",
      },
      {
        id: "scene1",
        kind: "scene",
        title: "Сцена 1",
        body: "Група приятели на парти.",
        nextNodeId: "decision1",
      },
      {
        id: "decision1",
        kind: "decision",
        title: "Какво правиш?",
        body: "Избери действие.",
        choices: [
          {
            id: "c1",
            label: "Говоря с приятеля",
            fiveRTag: "respond",
            nextNodeId: "feedback1",
          },
          {
            id: "c2",
            label: "Документирам и не споделям",
            fiveRTag: "record",
            legalNoForwardWarning: true,
            nextNodeId: "feedback1",
          },
        ],
      },
      {
        id: "feedback1",
        kind: "feedback",
        title: "Обратна връзка",
        body: "Добър избор.",
        nextNodeId: "debrief",
      },
      {
        id: "debrief",
        kind: "debrief",
        title: "Заключение",
        body: "Благодарим ти.",
      },
    ],
    ...overrides,
  };
}

describe("validateScenarioGraph", () => {
  it("accepts a valid graph", () => {
    const result = validateScenarioGraph(makeGraph());
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it("rejects Record choice without legalNoForwardWarning", () => {
    const graph = makeGraph();
    const decision = graph.nodes.find((n) => n.id === "decision1");
    decision?.choices?.forEach((c) => {
      if (c.fiveRTag === "record") c.legalNoForwardWarning = false;
    });
    const result = validateScenarioGraph(graph);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes("legalNoForwardWarning"))).toBe(true);
  });

  it("rejects unreachable orphan node", () => {
    const graph = makeGraph();
    graph.nodes.push({
      id: "orphan",
      kind: "scene",
      title: "Orphan",
      body: "Никой не достига до мен.",
    });
    const result = validateScenarioGraph(graph);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes("unreachable"))).toBe(true);
  });

  it("rejects infinite cycle", () => {
    const graph = makeGraph();
    const scene1 = graph.nodes.find((n) => n.id === "scene1");
    if (scene1) scene1.nextNodeId = "decision1";
    const decision = graph.nodes.find((n) => n.id === "decision1");
    decision?.choices?.forEach((c) => {
      c.nextNodeId = "scene1";
    });
    const result = validateScenarioGraph(graph);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes("cycle"))).toBe(true);
  });
});

describe("engine FSM traversal", () => {
  it("walks full path: warning -> scene -> decision -> feedback -> debrief", () => {
    let ctx = createEngine(makeGraph());
    expect(ctx.state).toBe("content_warning");

    ctx = dispatch(ctx, { type: "acknowledge_warning" });
    expect(ctx.state).toBe("scene_playing");

    ctx = dispatch(ctx, { type: "scene_finished" });
    expect(ctx.state).toBe("decision_prompt");

    ctx = dispatch(ctx, { type: "choose", choiceIndex: 0 });
    expect(ctx.state).toBe("pedagogical_feedback");
    expect(ctx.branchPath).toEqual([{ nodeId: "decision1", choiceIndex: 0 }]);

    ctx = dispatch(ctx, { type: "feedback_acknowledged" });
    expect(ctx.state).toBe("debrief_summary");
  });

  it("stop_skip moves to calm_pause and records event", () => {
    let ctx = createEngine(makeGraph());
    ctx = dispatch(ctx, { type: "acknowledge_warning" });
    ctx = dispatch(ctx, { type: "stop_skip" });
    expect(ctx.state).toBe("calm_pause");
    expect(ctx.skipEvents).toHaveLength(1);
    expect(ctx.skipEvents[0]?.reason).toBe("stop_skip");
  });

  it("exit_to_debrief jumps to debrief node", () => {
    let ctx = createEngine(makeGraph());
    ctx = dispatch(ctx, { type: "acknowledge_warning" });
    ctx = dispatch(ctx, { type: "exit_to_debrief" });
    expect(ctx.state).toBe("debrief_summary");
    expect(getNode(ctx)?.id).toBe("debrief");
  });

  it("scene node with contentWarning stays on scene after acknowledge", () => {
    const graph = makeGraph();
    const scene1 = graph.nodes.find((n) => n.id === "scene1");
    if (scene1) scene1.contentWarning = "Сцена с чувствително съдържание.";
    let ctx = createEngine(graph);
    ctx = dispatch(ctx, { type: "acknowledge_warning" });
    expect(ctx.currentNodeId).toBe("scene1");
    expect(ctx.state).toBe("content_warning");
    ctx = dispatch(ctx, { type: "acknowledge_warning" });
    expect(ctx.state).toBe("scene_playing");
    expect(ctx.currentNodeId).toBe("scene1");
  });

  it("resume from calm_pause on a decision node restores decision_prompt", () => {
    const graph = makeGraph();
    let ctx = createEngine(graph);
    ctx = dispatch(ctx, { type: "acknowledge_warning" });
    ctx = dispatch(ctx, { type: "scene_finished" });
    expect(ctx.state).toBe("decision_prompt");
    ctx = dispatch(ctx, { type: "stop_skip" });
    expect(ctx.state).toBe("calm_pause");
    ctx = dispatch(ctx, { type: "resume" });
    expect(ctx.state).toBe("decision_prompt");
  });
});
