# An organisation's icons are made by hand

Size: S. Kind: tools.

## Problem

Each organisation has four icon files in its pictures (`favicon/`: an SVG, a 96px PNG, an `.ico` and a phone's icon), which its staff pages and its site name (`lib/organisation-icons.ts`). Nothing makes them from its logo, so a new organisation, or a new logo, means a script written in `tmp/`: a square box round the logo, three sizes packed into an `.ico`, and the phone's icon on white.

## Fix

A script in `scripts/`, `npm run icons -- <logo.svg> <organisation>`, that writes the four files.

## Hits

- 2026-12-18: wrote tmp/freeze-favicon.mjs to make Safe AI Alliance US's icons from the Freeze AI logo, ~10 min
