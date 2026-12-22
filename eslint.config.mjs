import js from "@eslint/js"
import { defineConfig, globalIgnores } from "eslint/config"
import jsxA11y from "eslint-plugin-jsx-a11y"
import reactHooks from "eslint-plugin-react-hooks"
import globals from "globals"
import tseslint from "typescript-eslint"

export default defineConfig([
  globalIgnores(["dist/", "public/r/"]),
  {
    files: ["**/*.{ts,tsx,mts}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      jsxA11y.flatConfigs.recommended,
    ],
  },
  {
    files: ["app/**", "registry/**"],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ["scripts/**"],
    languageOptions: { globals: globals.node },
  },
  {
    // The core is framework-agnostic: plain TypeScript, free of React imports.
    files: ["registry/**/*-core.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^react(-dom)?(/|$)",
              message:
                "Core files are framework-agnostic. Move React code to the component.",
            },
          ],
        },
      ],
    },
  },
])
