import js from "@eslint/js";
import tseslint from "typescript-eslint";
import astroPlugin from "eslint-plugin-astro";
import react from "@eslint-react/eslint-plugin";
import jsxA11yX from "eslint-plugin-jsx-a11y-x";
import globals from "globals";

const tsconfigRootDir = import.meta.dirname;

export default [
  {
    ignores: [
      "dist/**",
      "node_modules/**",
      ".astro/**",
      ".mastra/**",
      ".agents/**",
      ".comment-preview/**",
      ".opencode/**",
      ".vscode/**",
      "data/**",
      "coverage/**",
      "playwright-report/**",
      "test-results/**",
      ".vercel/**",
      "*.db",
      "*.db-*",
      "*.tsbuildinfo",
      "public/**",
      // The Sanity Studio is a separate package with its own dependency graph
      // and ESLint config; site lint must not load that config.
      "studio/**",
    ],
  },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  {
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: {
        ...globals.browser,
        ...globals.node,
        ...globals.es2021,
      },
      parserOptions: {
        tsconfigRootDir,
      },
    },
  },

  ...astroPlugin.configs["flat/recommended"],
  ...astroPlugin.configs["flat/jsx-a11y-recommended"],

  {
    files: ["**/*.{jsx,tsx}"],
    ...react.configs.recommended,
  },

  {
    files: ["**/*.{jsx,tsx}"],
    plugins: {
      "jsx-a11y-x": jsxA11yX,
    },
    languageOptions: {
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    rules: {
      ...jsxA11yX.configs.recommended.rules,
      "jsx-a11y-x/no-autofocus": "warn",
      "jsx-a11y-x/anchor-has-content": "error",
    },
  },

  {
    rules: {
      "@typescript-eslint/no-explicit-any": "warn",
      "no-console": ["warn", { allow: ["warn", "error"] }],
      "no-duplicate-imports": "error",
      "prefer-const": "error",
    },
  },
];
