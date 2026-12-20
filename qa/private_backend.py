"""Local only. Reuse the same synthetic model as the builder unit tests."""
import os
import runpy
from pathlib import Path
import sys

if __name__ == "__main__":
    os.environ.update(OPENAI_API_KEY="placeholder", EVAL_TOKEN="", VERIDEX_ALLOW_EXTRA_ORIGINS="1",
                      CORS_ALLOWED_ORIGINS="http://localhost:3178", REFINE_SECRET="local-test-only")
    root = Path(__file__).resolve().parents[1] / "backend"
    sys.path.insert(0, str(root))
    import uvicorn
    from app.main import app
    from app.services import critics
    critics._call_openai = runpy.run_path(str(root / "tests/test_builder.py"))["_stub"]([])
    uvicorn.run(app, host="127.0.0.1", port=8443, ssl_keyfile=sys.argv[1], ssl_certfile=sys.argv[2])
