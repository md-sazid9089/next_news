# Project instructions

Start with [docs/MASTER_PROJECT_CONTEXT.md](docs/MASTER_PROJECT_CONTEXT.md): product, architecture, decisions, status and the next step.

Durable principles:
- Simple, mobile-friendly newsroom; no enterprise complexity; free tiers only, never paid resources.
- Manual bilingual (EN/BN) content; no translation APIs.
- Authorisation is always server-side (`src/staff/rbac.ts`, `src/cms/newsroom.ts`); never trust browser payloads.
- Additive migrations only; keep existing articles and homepage data intact.
- Never put secrets in Git, docs, memory, chat or screenshots. Variable names only.
- Production auth cutover only after the owner personally enrols; do not merge unfinished auth work to `main`.
- Tools run inside Docker: `docker compose run --rm --no-deps app pnpm <script>`.

@AGENTS.md
