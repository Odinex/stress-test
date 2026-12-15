import { describe, it, expect } from "vitest";
import type { ScenarioGraph } from "@kbnp/schemas";
import {
  cacheNameForUrl,
  collectGraphAssetUrls,
  getBaseAssetUrls,
  getScenarioPath,
  isPreloadMode,
  MEDIA_CACHE,
  SCENARIOS_CACHE,
  SUBTITLES_CACHE,
} from "./prefetch.js";

function makeGraph(): ScenarioGraph {
  return {
    id: "test",
    version: "v1",
    title: "Тест",
    language: "bg",
    entryNodeId: "n1",
    nodes: [
      {
        id: "n1",
        kind: "scene",
        title: "Сцена 1",
        body: "Текст.",
        media: { type: "video", src: "/media/scene1.webm", subtitles: "/subtitles/scene1.bg.vtt" },
        nextNodeId: "n2",
      },
      {
        id: "n2",
        kind: "decision",
        title: "Избор",
        body: "Какво правиш?",
        choices: [
          { id: "c1", label: "Първи", fiveRTag: "respond", nextNodeId: "n3" },
          { id: "c2", label: "Втори", fiveRTag: "non_intervention", nextNodeId: "n4" },
        ],
      },
      {
        id: "n3",
        kind: "feedback",
        title: "Обратна връзка 1",
        body: "Добре.",
        media: { type: "image", src: "/media/fb1.png" },
        nextNodeId: "n5",
      },
      {
        id: "n4",
        kind: "feedback",
        title: "Обратна връзка 2",
        body: "Още текст.",
        nextNodeId: "n5",
      },
      { id: "n5", kind: "debrief", title: "Край", body: "Благодарим." },
    ],
  };
}

describe("getScenarioPath", () => {
  it("returns the Bulgarian v1 scenario by default", () => {
    expect(getScenarioPath("")).toBe("/scenarios/bg/house-party.v1.json");
  });

  it("returns the prototype scenario when requested", () => {
    expect(getScenarioPath("?scenario=prototype")).toBe("/scenarios/prototype-house-party.v0.json");
  });
});

describe("isPreloadMode", () => {
  it("is true only for ?preload=1", () => {
    expect(isPreloadMode("?preload=1")).toBe(true);
    expect(isPreloadMode("?preload=0")).toBe(false);
    expect(isPreloadMode("")).toBe(false);
  });
});

describe("getBaseAssetUrls", () => {
  it("includes scenario JSON and helplines config", () => {
    const urls = getBaseAssetUrls("");
    expect(urls).toContain("/scenarios/bg/house-party.v1.json");
    expect(urls).toContain("/scenarios/helplines.bg.v1.json");
  });
});

describe("cacheNameForUrl", () => {
  it("maps URL prefixes to the Workbox runtime cache names", () => {
    expect(cacheNameForUrl("/scenarios/bg/house-party.v1.json")).toBe(SCENARIOS_CACHE);
    expect(cacheNameForUrl("/subtitles/house-party.bg.vtt")).toBe(SUBTITLES_CACHE);
    expect(cacheNameForUrl("/media/scene1.webm")).toBe(MEDIA_CACHE);
  });
});

describe("collectGraphAssetUrls", () => {
  it("collects every media and subtitle URL reachable from the entry node", () => {
    const urls = collectGraphAssetUrls(makeGraph());
    expect(urls.sort()).toEqual(
      ["/media/fb1.png", "/media/scene1.webm", "/subtitles/scene1.bg.vtt"].sort(),
    );
  });

  it("collects only assets reachable from a given node (progressive prefetch)", () => {
    const urls = collectGraphAssetUrls(makeGraph(), "n3");
    expect(urls).toEqual(["/media/fb1.png"]);
  });

  it("returns an empty list when no nodes reference media", () => {
    const graph = makeGraph();
    for (const node of graph.nodes) delete node.media;
    expect(collectGraphAssetUrls(graph)).toEqual([]);
  });
});
