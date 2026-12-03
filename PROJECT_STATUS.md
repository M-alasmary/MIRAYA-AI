# Phase II recovery
Recovered from c671f83 with 5dd395c in its ancestry. The permanent checkout is C:\Projects\MIRAYA-AI. All 335 original files matched by SHA-256 immediately after copying, including the independent .git directory. Git fsck passed. The original remains in place.

The active base evaluation started in the original checkout. It uses all 221 benchmark prompts, greedy decoding, NF4, batch size one and 160 or 420 output tokens depending on item type. Results are written at the end. No completed score has been verified.

The permanent copy passed 55 engine tests and the tool smoke runner. See models/dataset-recovery-audit.json for per-split tokenizer and schema results. Only 15 distinct tools appear as final training targets. The longest training sample is 2441 tokens. The current trainer skips 3124 of 4111 rows at 1024 tokens. Reserve the short context for smoke testing.
Baseline recovered and verified against 221 ordered benchmark IDs. Base score 101/221. Native Windows smoke run launched.
Smoke completed 10 updates, loss 1.0363, validation loss 0.5118 (19 short rows), peak allocated 6.34 GiB. Pilot launched at 2464 tokens with 160 training and 64 validation rows.
