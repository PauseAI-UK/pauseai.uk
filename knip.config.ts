import type { KnipConfig } from "knip";

// Unused files, exports and dependencies (npm run lint:unused). Knip finds
// most entry points itself, from Next, Vitest, Playwright and package.json.
const config: KnipConfig = {
  // A type exported for the signature of something else exported from its
  // file is part of that file's interface, even if nothing names it yet.
  ignoreExportsUsedInFile: { interface: true, type: true },
  // The backup Worker and its container: a package of its own, with its own
  // packages, which CI's lint job doesn't install (backup/README.md).
  ignore: ["backup/**"],
  workspaces: {
    ".": {
      // scripts/storyboard.mjs starts the first with spawn(), and scripts/serve-fixture.mjs loads the second
      // into the server with Node's --import, neither of which Knip can follow. The third is run by
      // hand with node (docs/briefings-and-marches.md, "Adding a week's briefing"), and scripts/fresh-database.mjs
      // runs the fourth with execFileSync.
      entry: [
        "scripts/serve-main.mjs",
        "scripts/record-requests.mjs",
        "scripts/briefing-images.mjs",
        "scripts/link-supporters.mjs",
        // For a script in tmp/ to import (docs/development.md, "Trying a form as several people").
        "scripts/form-page.mjs",
        "!app/[(]sites[)]/pauseai-uk/[(]tools[)]/gallery/**",
        "!**/*.gallery{,.client}.tsx",
      ],
      // The component gallery imports every component, so it would make them all
      // look used: it's left out of the graph altogether, with the examples beside
      // components. tests/checks/gallery.test.ts checks the other direction, that
      // every component has an example there.
      project: [
        "**/*.{js,mjs,cjs,ts,tsx}",
        "!app/[(]sites[)]/pauseai-uk/[(]tools[)]/gallery/**",
        "!**/*.gallery{,.client}.tsx",
      ],
      ignoreDependencies: [
        // Nothing imports it: having it installed is what gives Netlify deploys
        // a database.
        "@netlify/database",
        // Comes with next, at the same version. scripts/db-reset.mjs loads
        // .env.local with it, as next does.
        "@next/env",
        // netlify.toml names it as a build plugin, and Netlify installs it for
        // the build, at the version Netlify chooses.
        "@netlify/plugin-nextjs",
      ],
      // Postgres's own tools, installed with Postgres rather than from npm, and
      // OpenSSL's, which scripts/measure-replay.mjs makes a certificate with.
      ignoreBinaries: ["pg_dump", "psql", "initdb", "createdb", "openssl"],
    },
  },
};

export default config;
