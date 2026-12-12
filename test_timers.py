# -*- coding: utf-8 -*-
"""Verify server-side phase timers on a fast local instance (PORT=3001)."""
import asyncio
from playwright.async_api import async_playwright

URL = "http://localhost:3001/"

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(headless=True)
        pages = []
        for name in ["T1", "T2", "T3"]:
            pg = await b.new_page(viewport={"width": 390, "height": 844})
            await pg.goto(URL)
            await pg.wait_for_load_state("networkidle")
            await pg.wait_for_function("socket.connected", timeout=10000)
            await pg.fill("#username", name)
            await pg.click("#screen-login button.btn-primary")
            await pg.wait_for_selector("#screen-lobby.active")
            pages.append(pg)
        await pages[0].wait_for_selector("#playerCount:has-text('3/15')")
        await pages[0].click("#btnStartGame")

        # Night timer expires -> day automatically (no host click).
        for pg in pages:
            await pg.wait_for_function("document.getElementById('phaseLabel').textContent === 'BAN NGÀY'", timeout=8000)
        print("  [OK] Dem tu dong sang ngay sau 2s")

        # Day timer expires -> voting opens automatically.
        for pg in pages:
            await pg.wait_for_selector("#votingArea:not(.hidden)", timeout=8000)
        print("  [OK] Ngay tu dong mo phieu bau sau 2s")

        # Vote timer expires -> blanks counted -> next night automatically.
        for pg in pages:
            await pg.wait_for_function("document.getElementById('phaseLabel').textContent === 'ĐÊM'", timeout=8000)
        print("  [OK] Het gio bau tu dong sang dem moi")
        await b.close()

asyncio.run(main())
