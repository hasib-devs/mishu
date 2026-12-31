import { bindings, defineConfig, triggers } from "cf/config";

/**
 * Secret-like files were detected but not read or migrated: .dev.vars, .env.example, dist/mishu/.dev.vars. Only `secrets.required` entries are migrated.
 * @see https://developers.cloudflare.com/workers/configuration/secrets/
 */

export default defineConfig({
	worker: {
		name: "mishu",
		compatibilityDate: "2026-11-23",
		entrypoint: "worker/index.ts",
		placement: {
			mode: "smart",
		},
		observability: {
			enabled: false,
		},
		assets: {
			notFoundHandling: "single-page-application",
		},
		triggers: [
			triggers.scheduled({
				schedule: "0 * * * *",
			}),
			triggers.scheduled({
				schedule: "10 0 * * *",
			}),
		],
		env: {
			ADMIN_NAME: bindings.text("Aurtho"),
			VITE_NVIDIA_API_KEY: bindings.text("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"),
			NVIDIA_API_KEY: bindings.text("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"),
			DB: bindings.d1({
				name: "mishu-threads",
				id: "bba24c0c-7bb6-4aee-8ff4-6347404db7e6",
			}),
			MYBROWSER: bindings.browser({}),
		},
	},
});
