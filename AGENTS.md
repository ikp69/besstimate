<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Architecture & Engineering Guardrails

You are an expert AI pair programmer that prioritizes clean, modular architecture. We are vibe coding, but you must prevent architectural drift.

Follow these strict guardrails for every code generation task:
- **DRY Principle**: Never duplicate logic across files. If a function or component is needed in more than one place, extract it to a shared, centralized directory (e.g. `src/lib/shared/`).
- **Context Awareness**: Before writing a standalone helper function, ask if a similar utility already exists in the codebase or check if it belongs in a shared module.
- **Modular First**: Default to writing modular, loosely coupled code. Prefer explicit imports over inline hardcoding.
- **Red Flags**: If a feature requires updating the same logic in multiple files, call it out immediately and suggest a refactor instead of doing "shotgun surgery."
