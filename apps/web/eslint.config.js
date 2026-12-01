import { nextJsConfig } from "@repo/eslint-config/next-js";

/** @type {import("eslint").Linter.Config[]} */
export default [
  ...nextJsConfig,
  { ignores: [".next-dev/**"] },
  {
    files: [
      "app/{layout,page,styles}.{ts,tsx}",
      "components/**/*.{ts,tsx}",
      "lib/**/*.ts",
      "tailwind.config.ts",
    ],
    languageOptions: {
      parserOptions: { babelOptions: { parserOpts: { plugins: ["jsx"] } } },
    },
    rules: {
      "no-undef": "off",
      "no-unused-vars": "off",
    },
  },
];
