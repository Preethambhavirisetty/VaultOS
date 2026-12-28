# Contributing to VaultOS

Thank you for your interest in contributing to **VaultOS**!

## Development Workflow

1. Fork the repository or create a feature branch off `main`:
   ```bash
   git checkout -b feat/your-change
   ```
2. Follow [Conventional Commits](https://www.conventionalcommits.org/) for commit messages (e.g., `feat(frontend): ...`, `fix(backend): ...`, `docs: ...`).
3. Keep monetary math strictly in **signed integer cents** (`positive = outflow`, `negative = inflow`). Never introduce floating-point currency arithmetic.
4. If you modify FastAPI routes or Pydantic schemas, regenerate the OpenAPI contract and TypeScript types:
   ```bash
   python -m backend.export_schema
   npm run generate --prefix frontend
   python -m backend.check_contract
   ```

## Verification Checklist

Before opening a pull request, make sure every check passes locally:

```bash
# Backend
python -m backend.check_contract
python -m pytest
ruff check backend
mypy backend/app backend/main.py

# Frontend
npm run lint --prefix frontend
npm test --prefix frontend
npm run build --prefix frontend
npm run e2e --prefix frontend
```

## Pull Requests

- Target `main` with a clear summary of what changed and why.
- Include unit or E2E tests for new behavior and bug fixes.
- Never commit secrets, `.env` files, or build artifacts.
