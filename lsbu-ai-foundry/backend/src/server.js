// Starts the API (and, in production, serves the React app from ../frontend/dist)
import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";
import { prisma } from "./db.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT) || 4000;

const app = createApp({ frontendDir: path.join(here, "..", "..", "frontend", "dist") });

const server = app.listen(port, () => console.log(`LSBU AI Foundry API running on http://localhost:${port}`));

// close the database connection cleanly when the host stops the app
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    server.close();
    await prisma.$disconnect();
    process.exit(0);
  });
}
