# Main's frame of a staff email names a different staff member

Size: S. Kind: tools.

## Problem

A flow's staff member has an address made from the test's ID (`staffEmail()` in `tests/storyboard/login-steps.ts` and its copies). The phone frame of "Mail that matches nothing" (imports) shows that address in the email's To and Reply-To lines. On the branch it's the same every run, but main's run of the same flow shows another, so the frame differs from main's for every branch that pictures it. The desktop frame of the same flow matches. Why main's test ID differs for the phone project isn't known yet.

## Fix

Find what makes the test ID differ between main's run and the branch's (the project's ID, or the path the suite runs from), and build the address from something both share, such as the spec file's name and the flow's title.

## Hits

- 2026-12-02: a spot check of a branch that doesn't touch imports showed the email as changed (`staff-c13c136d` on the branch, `staff-9ccd0b2e` on main); three branch runs gave the same frame. ~10 min
- 2026-12-03: a full review of a branch that doesn't touch imports listed the same email as changed, on a phone; looked at its diff to rule it out. ~5 min
- 2026-12-03: another full review, of a branch about supporters' addresses, listed the same phone frame as changed; opened its diff to rule it out. ~3 min
- 2026-12-07: a full review of the fixture-data branch listed the same phone frame as changed; opened its diff to rule it out. ~3 min
