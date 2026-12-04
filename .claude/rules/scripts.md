---
paths:
  - "scripts/**"
---

# Scripts

- Write new scripts as plain ES-module JavaScript (`.mjs`), run by `node`
  without a build step.
- A guard exports its check. Its test calls that function per case and runs the command once, for the exit code and the printed lines.
