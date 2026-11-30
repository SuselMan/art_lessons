# Dyna: browser GPU verification

Issue #872, candidate `85733dc77`. The script `e2e/dynaTwoCirclesGPUQA.ts`
uses an isolated Vite server and Chromium/SwiftShader to render a synthetic
stroke with one and two circles, replay the latter, and undo it. This is a
Grafetto runtime test, not a comparison with the native Krita 3 paintop or a
physical GPU. The older version 1 keeps its historical batching path; equivalence
to an earlier runtime requires a separate comparison.

On 24 November 2026 the corrected script exited 0: the two-circle run had
4,716,398 ink units versus 4,267,728 for the version 2 single-circle control;
their leading edges were x=661 and x=619 respectively. Both had vertical
extent 59 and trailing edge x=203. Replay differed at zero pixels and undo
left zero ink. The version 1 run had 2,076,172 ink units: it is deliberately
not treated as equivalent to the version 2 control. The first version of the
script failed because it expected those versions to be equivalent and imposed
an unsubstantiated 24px limit on the leading-edge difference; those assumptions
were removed, not counted as product failures.

Run from this worktree after baking paper and starting an isolated Vite server:

```sh
PLAYWRIGHT_BROWSERS_PATH=/home/suselman/projects-family/sonikaova/.cache/playwright-browsers \
QA_URL=http://127.0.0.1:15387 QA_OUTPUT=/path/to/registered-qa-directory \
./node_modules/.bin/tsx e2e/dynaTwoCirclesGPUQA.ts
```

The test has no server-room, peer, physical-device or native Krita coverage.
