import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { build as esbuild } from "esbuild";
import { defineConfig, type Plugin } from "vite";

const host = process.env.TAURI_DEV_HOST;
const mdxRunnerId = "virtual:mdx-runner";
const resolvedMdxRunnerId = `\0${mdxRunnerId}`;

/**
 * Bundles the MDX sandbox runner into a single self-contained script so it can
 * be inlined into an iframe `srcdoc`. A module script loaded from a sandboxed
 * (opaque-origin) iframe would need CORS, while inline scripts do not.
 */
function mdxRunnerPlugin(): Plugin {
	return {
		name: "file-viewers:mdx-runner",
		resolveId(id) {
			if (id === mdxRunnerId) return resolvedMdxRunnerId;
		},
		async load(id) {
			if (id !== resolvedMdxRunnerId) return;
			const result = await esbuild({
				entryPoints: [resolve(import.meta.dirname, "src/mdx-runner/main.tsx")],
				bundle: true,
				write: false,
				format: "iife",
				platform: "browser",
				target: ["chrome107", "safari16"],
				jsx: "automatic",
				minify: true,
				define: {
					"process.env.NODE_ENV": '"production"',
				},
			});
			const code = result.outputFiles?.[0]?.text ?? "";
			return `export default ${JSON.stringify(code)};`;
		},
	};
}

// https://vite.dev/config/
export default defineConfig(async () => ({
	plugins: [tailwindcss(), react(), mdxRunnerPlugin()],
	resolve: {
		alias: {
			"@": resolve(import.meta.dirname, "src"),
		},
	},
	build: {
		// Preserve the previous desktop WebView targets after upgrading Vite.
		target: ["chrome107", "edge107", "firefox104", "safari16"],
		chunkSizeWarningLimit: 3000,
	},
	optimizeDeps: {
		exclude: ["@duckdb/duckdb-wasm"],
	},
	clearScreen: false,
	server: {
		port: 1420,
		strictPort: true,
		host: host || false,
		hmr: host
			? {
					protocol: "ws",
					host,
					port: 1421,
				}
			: undefined,
		watch: {
			ignored: ["**/src-tauri/**"],
		},
	},
}));
