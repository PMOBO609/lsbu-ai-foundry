import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// In development the React app runs on :5173 and sends /api requests to the backend on :4000.
// In production the backend serves the built files from frontend/dist, so no proxy is needed.
// "prototype" mode builds ONE self-contained HTML file (no server, works offline).
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), ...(mode === "prototype" ? [viteSingleFile()] : [])],
  server: {
    port: 5173,
    fs: { allow: [".."] }, // lets us import ../shared/constants.js
    proxy: { "/api": process.env.VITE_API_PROXY || "http://localhost:4000" },
  },
}));
