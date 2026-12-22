import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  {
    ignores: [".next/**", "node_modules/**", "public/r/**", "next-env.d.ts"],
  },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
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
];

export default eslintConfig;
