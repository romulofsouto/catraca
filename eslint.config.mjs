import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const forbidLayers = (layers) => [
  "error",
  {
    patterns: layers.map((layer) => ({
      group: [`@/${layer}/*`, `@/${layer}`],
      message: "Regra de dependência: app e infra -> usecase -> domain.",
    })),
  },
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**/*.ts", "app/**/*.{ts,tsx}"],
    ignores: ["src/config/env.ts"],
    rules: {
      "no-restricted-properties": [
        "error",
        {
          object: "process",
          property: "env",
          message: "Leia o ambiente somente em src/config/env.ts.",
        },
      ],
    },
  },
  {
    files: ["src/domain/**/*.ts"],
    rules: {
      "no-restricted-imports": forbidLayers([
        "src/usecase",
        "src/infra",
        "src/config",
        "app",
      ]),
    },
  },
  {
    files: ["src/usecase/**/*.ts"],
    ignores: ["**/*.spec.ts"],
    rules: {
      "no-restricted-imports": forbidLayers(["src/infra", "src/config", "app"]),
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "dist/**",
    "next-env.d.ts",
    ".claude/**",
    ".agents/**",
    "design-system/**",
    "test-results/**",
    "playwright-report/**",
  ]),
]);

export default eslintConfig;
