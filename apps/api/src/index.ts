import { createApp } from "./middleware.js";

const app = createApp();
const port = Number(process.env.PORT ?? 3000);

console.log(`API listening on :${port}`);

export default { port, fetch: app.fetch };
