# A page's load is only ever watched in Chromium

Size: M. Kind: tools.

## Problem

Every check of how a page loads runs in Chromium: the component tests, the storyboard at both sizes, and `npm run measure`, whose slow connection is Chromium's own. Firefox and Safari differ in what they fetch and when, and nothing here would notice.

Two differences found by hand on the home page:

- Safari's engine fetches a preloaded image a second time for an `<img loading="lazy">`. Six of the hero's photos were downloaded twice on a wide window, and one on a phone.
- A grid for the hero's rows, right in Chromium and Firefox, opened a gap of over 2,000px in Safari's engine where a row's two copies join. Every test and the storyboard passed it.

Finding them took a scratch setup: the build behind a proxy that slows every connection and logs each request, the stand-in for other sites reached through a second proxy (neither browser can be pointed at it by a flag, as Chromium can), and a script that loads the page in each engine and compares what was asked for with what the markup wants.

## Fix

Give `npm run measure` an `--engine` option. Its stand-in and its page-watching script work in any engine already. What's Chromium's alone is the slow connection and the film, so both would come from a proxy and from screenshots instead, for every engine alike. Its report would then list, per engine, any file fetched twice and any image fetched before its turn.

## Hits

- 2026-11-19: wrote the proxy, the per-engine loader and its summary in tmp/ to check the home page's loading in Firefox and WebKit, ~2 hours
- 2026-12-18: Firefox put the March to Freeze AI form's chosen lozenge back on a reload, out of step with the form React drew, which no Chromium test could show; found by a person, then a Firefox script in tmp/, ~20 minutes
