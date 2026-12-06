import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

/** O que nenhum addon pode alcançar direto: o app só se fala pelo host (shared/host). */
const bridgeSyntax = [
  { selector: "MemberExpression[property.name=/^nextparty/]", message: "Addon não fala direto com o app: use shared/host." },
  { selector: "CallExpression[callee.name='eveHost']", message: "Use as funções de shared/host/*: é por elas que a checagem de permissões enxerga o uso." },
];

export default tseslint.config(
  { ignores: ["dist/**", "**/node_modules/**", "public/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
      // O TypeScript já confere os nomes; o no-undef não conhece os tipos do DOM.
      "no-undef": "off",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "@typescript-eslint/no-explicit-any": "error",
    },
  },
  {
    // Cada addon é revisado sozinho: o que ele usa de fora vem de shared/, nunca de outro addon.
    files: ["addons/*/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["../../*", "**/addons/*"], message: "Addon não importa outro addon: o que é comum vai para shared/." },
            { group: ["@shared/dev-host", "@shared/host/connect", "@shared/host/index"], message: "Só shared/page.tsx liga o host; o addon usa shared/host/*." },
          ],
        },
      ],
      "no-restricted-syntax": ["error", ...bridgeSyntax],
    },
  },
  {
    files: ["shared/**/*.{ts,tsx}"],
    ignores: ["shared/host/**", "shared/dev-host.ts", "shared/page.tsx"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [{ group: ["**/addons/*"], message: "shared/ não depende de addon." }] }],
      "no-restricted-syntax": ["error", ...bridgeSyntax],
    },
  },
);
