// ESLint's own rules that Oxlint has no counterpart for, run by Oxlint as a
// plugin of the site's (oxlint.config.mts). no-restricted-syntax takes the
// selectors our rules are written as; Oxlint has no version of it. Its
// no-restricted-imports uses regular expressions without lookahead, which
// the import layers need, and has no allowTypeImports for a pattern, so
// both import rules are ESLint's and typescript-eslint's. The other two are
// rules of Next's and React's that Oxlint's own plugins lack.
import next from "@next/eslint-plugin-next";
import typescriptEslint from "@typescript-eslint/eslint-plugin";
import { builtinRules } from "eslint/use-at-your-own-risk";
import react from "eslint-plugin-react";

const plugin = {
  meta: { name: "site" },
  rules: {
    "no-restricted-syntax": builtinRules.get("no-restricted-syntax"),
    "no-restricted-imports": builtinRules.get("no-restricted-imports"),
    "ts-no-restricted-imports": typescriptEslint.rules["no-restricted-imports"],
    "no-location-assign-relative-destination": next.rules["no-location-assign-relative-destination"],
    "no-deprecated": react.rules["no-deprecated"],
  },
};

export default plugin;
