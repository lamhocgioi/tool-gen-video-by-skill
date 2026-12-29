# Explainer Video (`doorlessai/explainer-video`) — Agent Guide

Welcome! This repository is an open-source (MIT) pure-code motion graphics & YouTube explainer video studio for AI coding agents (**Google Antigravity**, **Claude Code**, **OpenAI Codex**, **Cursor**, and **Gemini CLI**).

## Key Entry Points
- **Main Skill Workflow**: [`.agents/skills/explainer-video/SKILL.md`](.agents/skills/explainer-video/SKILL.md)
- **Director & Retention Playbook**: [`.agents/skills/explainer-video/references/director-playbook.md`](.agents/skills/explainer-video/references/director-playbook.md)
- **Engine & CLI Architecture**: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- **Default & Installed Style** (`giay-cat-day-hoc`): [`styles/INDEX.md`](styles/INDEX.md)
- **Web Studio UI**: [`studio/server.mjs`](studio/server.mjs) (`npm run studio`)

## Golden Guardrails
1. **Deterministic Frame Function**: Scene visuals must depend strictly on `t` (seconds). Never use `Math.random()` or wall-clock `Date.now()`.
2. **Dual-Aspect Native**: Every scene must adapt cleanly to `16:9` (`1920×1080`) and `9:16` (`1080×1920`) using `st.isPortrait` and `st.safe`.
3. **Mandatory QA**: Always run `node core/render/readcheck.mjs <style-or-html> --aspect both` after modifying core runtime or style demos.
4. **Per-Project Output Layout**: Store custom scene sources and intermediate audio/captions in `projects/<project-slug>/`, and always export final deliverables (`.mp4`, `.srt`, `-poster.webp`) into `out/<project-slug>/`.
