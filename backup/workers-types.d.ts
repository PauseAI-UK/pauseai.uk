// Cloudflare's Workers types, for the whole package. They're named here, not
// in tsconfig.json's "types", so that the site's lint, which reads this
// package's tsconfig without installing its packages, finds one file's
// missing reference rather than a tsconfig it can't load.
/// <reference types="@cloudflare/workers-types" />
