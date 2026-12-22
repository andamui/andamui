// Design-system lint for the published registry sources. Run with `pnpm lint:ds`.
// Separate from eslint.config.mjs because it judges only what consumers install.
// Primitives are discovered through `aliases.ui` in components.json.
import { plugin as shadcn } from "@shadcn/lint"
import tsParser from "@typescript-eslint/parser"
import { defineConfig } from "eslint/config"

export default defineConfig([
  {
    files: ["registry/**/*.{ts,tsx}"],
    languageOptions: {
      parser: tsParser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { shadcn },
    rules: {
      "shadcn/no-unknown-classes": "error",
      "shadcn/require-static-classes": "error",
      "shadcn/no-restyle": ["error", { allow: ["layout"] }],
    },
  },
  {
    // Primitives define their own appearance.
    files: ["registry/*/ui/**/*.{ts,tsx}"],
    rules: {
      "shadcn/require-static-classes": "off",
      "shadcn/no-restyle": "off",
    },
  },
])
