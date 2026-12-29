# The two march forms each have their own code for sending

Size: S. Kind: small fix.

## Problem

The marches' form (`app/(sites)/_components/SignupForm.tsx`) and the March to Freeze AI's own (`app/(sites)/safeai-us/_components/FreezeSignupForm.tsx`) differ in how they look and in what they ask first. What each does once it's sent is the same, and is written in both: reading its fields, sending them, saying what to fix in the form's words, the hidden field for bots, and drawing the spam check again after a refusal. A change to one of those has to be made twice, and nothing fails if it's made once.

## Fix

Move what the two share out of both, into a hook beside them in `app/(sites)/_components/` that takes the form's words and what it asks, and gives back whether it's sending, what went wrong, and the function that sends it. Each form keeps its own markup.

## Hits

- 2026-12-18: the March to Freeze AI's form was given markup of its own, and its sending was copied from the marches' form, which wasn't to be touched that day
