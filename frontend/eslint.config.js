import tseslint from "typescript-eslint";
export default tseslint.config(
  { ignores: ["dist/**", "src/lib/schema.ts"] },
  ...tseslint.configs.recommended,
);
