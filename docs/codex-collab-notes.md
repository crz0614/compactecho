# CompactEcho v0.1 engineering notes

- Both entry points call the same parser and analyzer. Raw text is used for overlapping-line comparison, then omitted from report objects. React state retains parsed input in memory until replacement or page close.
- Synthetic fixture targets use decimal KB. Tool turns 14 and 28 precede compaction. Summary records alongside explicit boundaries must not create extra intervals. One intentionally incomplete telemetry row exercises the warning drawer.
- Node 20 clean-install checks cover strict compilation, both bundles and Vitest. CLI tests bundle to a temporary directory and isolate discovery with a synthetic home. Never use an unqualified CLI invocation against a developer home for QA.
- Expected demo totals are 29,400 / 35,599 B and 22,800 / 30,200 B. Combined recovery is 79.3%. The changed route is excluded. Session code ranks first with 28,400 B.
- Chromium smoke checks use locally served production assets under the Pages subpath, with 1440×900 and 390×844 viewports. Check scroll containment, lane selection, inspector clearing on redaction, SVG and canvas PNG downloads, Chinese and light modes, and multiple malformed synthetic imports.
- Limitations include in-memory processing, best single overlap per read and no attempt to infer file content from shell output. The share card plots one recovery arc per nonzero window, with height proportional to its rate.
- Publishing requires a GitHub remote and Pages configured for Actions. The local build does not verify a live deployment.
