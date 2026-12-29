# Signing up by hand on a served branch takes a script of one's own

Size: S. Kind: tools.

## Problem

To try a public form on a served branch (`npm run serve`) as several made-up people, and see whose each sign-up is, an agent writes a Playwright script in `tmp/`. It needs three things the storyboard already has and a script doesn't: the stand-in for Turnstile's script (`tests/storyboard/turnstile-steps.ts`), the served build's database address, which is only in the server's environment, and what the fixture data holds. The last cost a false alarm: the served build's list of ZIP codes has seven, so a real ZIP code is refused, and a script that doesn't wait for the form's answer reads that as a sign-up lost.

## Fix

`npm run serve` prints its database's address beside its links, and the ZIP codes its list has. A small module in `scripts/` gives a script the page set up as the storyboard's is: Turnstile's stand-in, and a wait for a form's answer.

## Hits

- 2026-12-18: wrote tmp/explore-signups.mjs to sign up for each choice of the March to Freeze AI's form in two browsers, and read the database's address out of the server's environment, ~25 min, 10 of them on a ZIP code the fixture list hasn't
