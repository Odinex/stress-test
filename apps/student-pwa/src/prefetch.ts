import type { ScenarioGraph } from "@kbnp/schemas";

export const SCENARIOS_CACHE = "kbnp-scenarios";
export const SUBTITLES_CACHE = "kbnp-subtitles";
export const MEDIA_CACHE = "kbnp-media";

export const HELPLINES_PATH = "/scenarios/helplines.bg.v1.json";

export function getScenarioPath(search: string): string {
  const params = new URLSearchParams(search);
  const scenarioParam = params.get("scenario");
  return scenarioParam === "prototype"
    ? "/scenarios/prototype-house-party.v0.json"
    : "/scenarios/bg/house-party.v1.json";
}

export function isPreloadMode(search: string): boolean {
  return new URLSearchParams(search).get("preload") === "1";
}

export function cacheNameForUrl(url: string): string {
  if (url.includes("/scenarios/")) return SCENARIOS_CACHE;
  if (url.includes("/subtitles/")) return SUBTITLES_CACHE;
  return MEDIA_CACHE;
}

export function getBaseAssetUrls(search: string): string[] {
  return [getScenarioPath(search), HELPLINES_PATH];
}

export function collectGraphAssetUrls(graph: ScenarioGraph, fromNodeId?: string): string[] {
  const urls = new Set<string>();
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const stack: string[] = [fromNodeId ?? graph.entryNodeId];
  const seen = new Set<string>();
  while (stack.length > 0) {
    const id = stack.pop();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const node = byId.get(id);
    if (!node) continue;
    if (node.media?.src) urls.add(node.media.src);
    if (node.media?.subtitles) urls.add(node.media.subtitles);
    if (node.nextNodeId) stack.push(node.nextNodeId);
    for (const choice of node.choices ?? []) stack.push(choice.nextNodeId);
  }
  return [...urls];
}

export interface PrefetchProgress {
  done: number;
  total: number;
  current?: string;
}

export async function prefetchUrls(
  urls: string[],
  onProgress?: (progress: PrefetchProgress) => void,
  requested?: Set<string>,
): Promise<void> {
  const queue = urls.filter((u) => !requested?.has(u));
  let done = 0;
  for (const url of queue) {
    requested?.add(url);
    try {
      const res = await fetch(url);
      if (res.ok && typeof caches !== "undefined") {
        const cache = await caches.open(cacheNameForUrl(url));
        await cache.put(url, res);
      }
    } catch {
      // Network failure: previously cached entries remain usable offline.
    }
    done += 1;
    onProgress?.({ done, total: queue.length, current: url });
  }
}

export function scheduleIdlePrefetch(
  graph: ScenarioGraph,
  currentNodeId: string,
  requested: Set<string>,
): void {
  const urls = collectGraphAssetUrls(graph, currentNodeId);
  const run = () => {
    void prefetchUrls(urls, undefined, requested);
  };
  if (typeof requestIdleCallback === "function") {
    requestIdleCallback(run);
  } else {
    setTimeout(run, 0);
  }
}
