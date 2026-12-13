import tseslint from "typescript-eslint";
import nextPlugin from "@next/eslint-plugin-next";

export default [
  { ignores: [".next*/**", "next-env.d.ts", ".love-space/**", "dist/**", "dist-test/**", "playwright-report/**", "test-results/**"] },
  ...tseslint.configs.recommended,
  { plugins: { "@next/next": nextPlugin }, rules: nextPlugin.configs["core-web-vitals"].rules }
];
