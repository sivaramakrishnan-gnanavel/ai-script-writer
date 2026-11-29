import { defineConfig } from "vite";
const proxy = {
  "/api": {
    target: `http://127.0.0.1:${process.env.MOVIELABS_API_PORT || "8000"}`,
  },
};
export default defineConfig({
  esbuild: { jsx: "automatic" },
  server: {
    proxy,
    watch: { ignored: ["**/archived/**", "**/backend/data/**"] },
  },
  preview: { proxy },
});
