import { defineConfig } from "vite";

// Relative base so the built page works from any path (e.g. GitHub Pages).
export default defineConfig({ base: "./", worker: { format: "es" } });
