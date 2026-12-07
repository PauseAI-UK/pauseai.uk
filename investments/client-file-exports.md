# Data exported from a client file

Size: S. Kind: small fixes.

## Problem

A constant exported from a `"use client"` file is undefined when a server file reads it: Next hands the server a reference to the client's module, not its values. The types don't know, so nothing fails until the build renders the page, which for a gallery example is minutes into a storyboard run.

## Fix

An Oxlint rule, or a check in `tests/checks/`, that a `"use client"` file exports only components, hooks and types. Its message says to put shared data in a file of its own, such as `Component.examples.ts`.

## Hits

- 2026-12-03: a gallery group's example data in its `.client.tsx` file failed the fixture build, after the types and the linters had passed, ~10 min
