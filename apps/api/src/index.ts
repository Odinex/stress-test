import { serve } from "@hono/node-server";
import { Pool } from "pg";
import { createApp } from "./middleware.js";
import { PostgresSessionStore } from "./postgres-store.js";
import { PostgresTelemetryStore } from "./postgres-telemetry-store.js";
import type { SessionStore } from "./session-store.js";
import type { TelemetryStore } from "./telemetry-store.js";

let store: SessionStore | undefined;
let telemetryStore: TelemetryStore | undefined;

if (process.env.DATABASE_URL) {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  store = new PostgresSessionStore(pool);
  telemetryStore = new PostgresTelemetryStore(pool);
  console.log("Using PostgresSessionStore + PostgresTelemetryStore");
} else {
  console.log("DATABASE_URL not set, using InMemorySessionStore + InMemoryTelemetryStore");
}

const app = createApp(store, telemetryStore);
const port = Number(process.env.PORT ?? 3000);

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`API listening on :${info.port}`);
});
