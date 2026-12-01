"""Configuration and environment setup.

This module must be imported first, before any other app imports,
to ensure .env variables are loaded into the environment.
"""

import logging
import os
from pathlib import Path
from dotenv import load_dotenv

# Load .env from backend root directory
env_path = Path(__file__).parent.parent / ".env"
load_dotenv(env_path)

if not os.getenv("ANTHROPIC_API_KEY", "").strip():
    logging.getLogger(__name__).warning(
        "ANTHROPIC_API_KEY is not configured; test failure analysis is unavailable."
    )
