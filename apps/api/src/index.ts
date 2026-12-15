import { serve } from "@hono/node-server";
import { Pool } from "pg";
import { createApp } from "./middleware.js";
import { PostgresSessionStore } from "./postgres-store.js";
import type { SessionStore } from "./session-store.js";

let store: SessionStore | undefined;

if (process.env.DATABASE_URL) {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  store = new PostgresSessionStore(pool);
  console.log("Using PostgresSessionStore");
} else {
  console.log("DATABASE_URL not set, using InMemorySessionStore");
}

const app = createApp(store);
const port = Number(process.env.PORT ?? 3000);

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`API listening on :${info.port}`);
});
