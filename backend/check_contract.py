"""Check that checked-in frontend types and OpenAPI match this backend."""

import json
import subprocess
import tempfile
from pathlib import Path

from backend.main import app


def main():
    with tempfile.TemporaryDirectory() as tmp:
        spec = Path(tmp) / "openapi.json"
        types = Path(tmp) / "schema.ts"
        spec.write_text(json.dumps(app.openapi(), sort_keys=True, indent=2) + "\n")
        subprocess.run(
            ["frontend/node_modules/.bin/openapi-typescript", str(spec), "-o", str(types)],
            check=True,
        )
        if (
            spec.read_bytes() != Path("frontend/openapi.json").read_bytes()
            or types.read_bytes() != Path("frontend/src/lib/schema.ts").read_bytes()
        ):
            raise SystemExit("Regenerate the OpenAPI contract and TypeScript types.")


if __name__ == "__main__":
    main()
