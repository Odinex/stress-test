import { serve } from "@hono/node-server";
import { createApp } from "./middleware.js";

const app = createApp();
const port = Number(process.env.PORT ?? 3000);

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`API listening on :${info.port}`);
});
