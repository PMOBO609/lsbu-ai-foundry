// Prisma 7 settings: where the schema, migrations and seed script live,
// and which database to connect to (read from the DATABASE_URL environment variable).
import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "node prisma/seed.js",
  },
  datasource: {
    // empty fallback lets `prisma generate` run before a database exists
    url: process.env.DATABASE_URL ?? "",
  },
});
