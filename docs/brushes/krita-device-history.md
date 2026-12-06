# Krita brush history and collaboration

The `digitalBrush` scenario in `e2e/specs/allToolsCollaboration.spec.ts`
imports the authored `collaboration-brush.kpp` through the server, selects
it in the room, draws through the UI and observes the operation on a second
connection. The scenario runs undo and redo, opens the room on a fresh
connection and compares a grid of pixel samples with the author's canvas.

| Environment | Result |
| --- | --- |
| VPS Chromium, SwiftShader | Passed the complete scenario against local commit `c300e81fc`. |
| Physical Linux laptop, headed Chrome | Passed the same scenario against `c300e81fc` with three isolated browser contexts. ANGLE reported AMD Radeon Graphics, OpenGL 4.6 and no context loss. Playwright drove Chrome through a temporary SSH tunnel. The completed run took 5.2 minutes. |

These runs use automated desktop pointer input. Physical pen and touch,
Safari on iPad and Android Chrome remain open. On the development host the
logs are under `~/.local/share/grafetto/issue-872/device-history/`, in
`e2e-retry.log` and `laptop-e2e-warm.log`.
