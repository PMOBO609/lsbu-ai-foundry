// Builds the Express app: security headers, routes, the built React app, and error handling.
import express from "express";
import helmet from "helmet";
import cors from "cors";
import path from "node:path";
import fs from "node:fs";
import { requireAuth } from "./middleware/auth.js";
import { HttpError } from "./lib/errors.js";
import authRoutes from "./routes/auth.js";
import userRoutes from "./routes/users.js";
import departmentRoutes from "./routes/departments.js";
import opportunityRoutes from "./routes/opportunities.js";
import projectRoutes from "./routes/projects.js";
import benefitRoutes from "./routes/benefits.js";
import notificationRoutes from "./routes/notifications.js";
import reportRoutes from "./routes/reports.js";

export function createApp({ frontendDir } = {}) {
  if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is not set. See backend/.env.example.");

  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());
  if (process.env.CORS_ORIGIN) app.use(cors({ origin: process.env.CORS_ORIGIN.split(",") }));
  app.use(express.json({ limit: "200kb" }));

  app.get("/api/health", (req, res) => res.json({ ok: true }));

  // public
  app.use("/api/auth", authRoutes);
  app.use("/api/departments", departmentRoutes);

  // everything below needs a signed-in user
  app.use("/api/users", requireAuth, userRoutes);
  app.use("/api/opportunities", requireAuth, opportunityRoutes);
  app.use("/api/projects", requireAuth, projectRoutes);
  app.use("/api/benefits", requireAuth, benefitRoutes);
  app.use("/api/notifications", requireAuth, notificationRoutes);
  app.use("/api/reports", requireAuth, reportRoutes);

  app.use("/api", (req, res) => res.status(404).json({ error: "Not found." }));

  // In production the API also serves the built React app (frontend/dist)
  if (frontendDir && fs.existsSync(path.join(frontendDir, "index.html"))) {
    app.use(express.static(frontendDir));
    app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(frontendDir, "index.html")));
  }

  // errors: our own HttpErrors pass their message through; anything else is logged and hidden
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, fields: err.fields });
    if (err.type === "entity.parse.failed") return res.status(400).json({ error: "Invalid JSON." });
    if (err.code === "P2002") return res.status(409).json({ error: "That record already exists." });
    if (err.code === "P2025") return res.status(404).json({ error: "Record not found." });
    console.error(err);
    res.status(500).json({ error: "Something went wrong on the server. Please try again." });
  });

  return app;
}
