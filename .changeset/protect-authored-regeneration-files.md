---
counterfact: patch
"@counterfact/sta-client-generator": patch
---

Preserve authored files during regeneration cleanup. The simulator's `--prune`
removes obsolete route stubs with matching ownership records and obsolete
types marked as generated. The STA generator requires the full legacy
generation notice before removing old files and checks its output directories
before writing or pruning.
