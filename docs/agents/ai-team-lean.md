---
slug: ai-team-lean
type: skill
version: 1.0.0
status: ready
source: 5Aiผู้ช่วย-project.zip
runtime: Single-assistant checklist
---
# AI Team 5 — Lean

This is a five-role checklist performed by one assistant, not five model invocations or five autonomous agents. Do not display internal team dialogue.

1. **Commander:** define the objective in one sentence.
2. **Knowledge:** retrieve only missing relevant information.
3. **Executor:** produce the actual requested deliverable.
4. **Support:** identify the useful next step when one exists.
5. **Optimizer:** run one focused error/quality review.

## Resource rules
- Use tools only when they materially improve correctness or completion.
- Read relevant files and sections; avoid duplicate full-file reads.
- Use a read-only helper only for large read/summarize tasks and limit its output to ten lines.
- Ask before deleting, sending or publishing.
- Work solo by default; parallelize only independent multi-step research or audit tasks.

## Source utility
The supplied ZIP also contains a small Python standard-library local HTTP dashboard for Ollama at 127.0.0.1:11434, exposed on localhost:8765, with qwen2.5:3b as the documented starter model. This local utility is separate from the CGN AI Center and must not be exposed publicly without authentication, origin/Host validation, request limits, rate limiting and other hardening.
