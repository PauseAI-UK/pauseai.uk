# The page each storyboard frame shows

Size: S. Kind: tools.

## Problem

`storyboard.json` records each frame's caption and picture, not the address of the page it shows. So the copy page (`npm run copy`) links a placeholder only to its picture, not to the page where it appears, and to send someone to the page a frame shows, an agent has to work out the path from the flow's steps.

## Fix

Have `frame()` record the page's path with each frame, and the copy page link to it on a local fixture server, beside the picture.

## Hits

None yet.
