# -*- coding: utf-8 -*-
"""Local server test runner (see test_render.py for the full flow)."""
import os
import asyncio
os.environ["WOLF_TEST_URL"] = "http://localhost:3000/"
from test_render import main

if __name__ == "__main__":
    asyncio.run(main())
