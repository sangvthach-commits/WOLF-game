# -*- coding: utf-8 -*-
"""
Playwright test for the full werewolf rules (night -> day -> win).
Run against Render by default; set WOLF_TEST_URL for local.
Updated per project RULES.md section 2 (webapp-testing).
"""
import sys
import io
import os
import asyncio
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
from playwright.async_api import async_playwright

BASE_URL = os.environ.get('WOLF_TEST_URL', 'https://wolf-game-47vj.onrender.com/')


async def clean_room(browser):
    """Dọn phòng trước mỗi kịch bản để test không bị tab đang mở của người dùng chiếm host."""
    ctx = await browser.new_context()
    page = await ctx.new_page()
    await page.goto(BASE_URL)
    await page.wait_for_load_state("networkidle", timeout=60000)
    await page.wait_for_function("socket.connected", timeout=15000)
    await page.evaluate("socket.emit('forceReset')")
    await page.wait_for_timeout(300)
    await ctx.close()


async def finish_night(page):
    """Chủ phòng bấm 'Tiếp' qua từng lượt vai trò cho tới khi sang ban ngày."""
    for _ in range(8):
        if await page.locator("#phaseLabel").inner_text() == "BAN NGÀY":
            return
        if await page.locator("#btnEndNight").is_visible():
            try:
                await page.click("#btnEndNight", timeout=3000)
            except Exception:
                pass
        try:
            await page.wait_for_function(
                "document.getElementById('phaseLabel').textContent === 'BAN NGÀY'", timeout=2500)
            return
        except Exception:
            pass
    raise AssertionError("Không chuyển được sang ban ngày")


async def advance_to_role(page, role):
    """Chủ phòng bấm Tiếp cho tới khi tới lượt của vai trò cần thao tác."""
    for _ in range(6):
        if role.upper() in (await page.locator("#nightStepLabel").inner_text()).upper():
            return
        if await page.locator("#btnEndNight").is_visible():
            try:
                await page.click("#btnEndNight", timeout=3000)
            except Exception:
                pass
        try:
            await page.wait_for_function(
                "(r) => document.getElementById('nightStepLabel').textContent.toUpperCase().includes(r)",
                arg=role.upper(), timeout=2500)
            return
        except Exception:
            pass
    raise AssertionError(f"Không tới lượt {role}")


async def join_all(browser, names, avatars=None):
    await clean_room(browser)
    contexts, pages, errors = [], [], []
    for name in names:
        ctx = await browser.new_context(viewport={"width": 390, "height": 844})
        page = await ctx.new_page()
        page.on("pageerror", lambda exc, n=name: errors.append(f"[{n}] pageerror: {exc}"))
        page.on("console", lambda m, n=name: errors.append(f"[{n}] console.error: {m.text}") if m.type == "error" else None)
        page.on("dialog", lambda d: (errors.append(f"[{name}] unexpected alert: {d.message}"), asyncio.ensure_future(d.dismiss())))
        contexts.append(ctx)
        pages.append(page)
        await page.goto(BASE_URL)
        await page.wait_for_load_state("networkidle", timeout=60000)
        await page.wait_for_function("socket.connected", timeout=15000)
        await page.fill("#username", name)
        if avatars and name in avatars:
            await page.locator("#avatarGrid button").filter(has_text=avatars[name]).first.click()
        await page.click("#screen-login button.btn-primary")
        await page.wait_for_selector("#screen-lobby.active", timeout=10000)
    await pages[0].wait_for_selector(f"#playerCount:has-text('{len(names)}/15')", timeout=10000)
    return contexts, pages, errors


async def roles_of(pages):
    out = []
    for page in pages:
        await page.wait_for_selector("#screen-game.active", timeout=15000)
        out.append((await page.locator("#roleTitle").inner_text()).strip())
    return out


async def scenario_lynch_wolf(browser):
    """3 players: 1 wolf + 2 villagers. Villagers lynch wolf -> villagers win."""
    print("\n=== KICH BAN 1: 3 nguoi, treo co Ma Soi => dan thang ===")
    contexts, pages, errors = await join_all(browser, ["Alpha", "Beta", "Gamma"])
    assert await pages[0].locator("#btnStartGame").is_visible(), "Host must see start button"
    assert not await pages[1].locator("#btnStartGame").is_visible(), "Guest must not see start button"
    await pages[0].click("#btnStartGame")
    roles = await roles_of(pages)
    print("  Vai tro:", list(zip(["Alpha", "Beta", "Gamma"], roles)))
    wolf_index = roles.index("MA SÓI")

    # Night 1: no special roles -> host ends night; expect day.
    assert await pages[0].locator("#btnEndNight").is_visible()
    await finish_night(pages[0])
    for page in pages:
        await page.wait_for_function("document.getElementById('phaseLabel').textContent === 'BAN NGÀY'", timeout=10000)
    print("  [OK] Ket thuc dem 1 -> Ban ngay")

    # Vote: everyone except wolf votes for the wolf; wolf votes blank.
    await pages[0].click("#btnDayVote")
    for page in pages:
        await page.wait_for_selector("#votingArea:not(.hidden)", timeout=10000)
    for i, page in enumerate(pages):
        if i == wolf_index:
            await page.click("#btnBlankVote")
        else:
            await page.locator(f".vote-btn:has-text('{['Alpha','Beta','Gamma'][wolf_index]}')").first.click()
    await pages[0].wait_for_selector("#screen-over.active", timeout=10000)
    winner = await pages[0].locator("#winnerTitle").inner_text()
    print("  [RESULT]", winner)
    assert "DÂN LÀNG" in winner, "Villagers must win after wolf is lynched"
    await pages[0].wait_for_timeout(300)
    revealed = await pages[0].locator("#roleRevealList").inner_text()
    assert "Ma Sói" in revealed, "Roles must be revealed at game over"
    print("  [OK] Lộ bài khi ket thuc:", " | ".join(revealed.splitlines()[:3]))
    await pages[0].screenshot(path="test_full_1.png")
    host_page = None
    for pg in pages:
        if await pg.evaluate("isHost"):
            host_page = pg
            break
    await host_page.click("#btnReset")
    await pages[0].wait_for_selector("#screen-lobby.active", timeout=5000)
    print("  [OK] Nut Ve phong cho hoat dong")
    for c in contexts:
        await c.close()
    await asyncio.sleep(0.5)
    return errors


async def scenario_night_kill(browser):
    """5 players: wolf bites, seer checks, protector protects someone else."""
    print("\n=== KICH BAN 2: 5 nguoi, dem co can/soi/bao ve ===")
    names = ["P1", "P2", "P3", "P4", "P5"]
    contexts, pages, errors = await join_all(browser, names)
    await pages[0].click("#btnStartGame")
    roles = await roles_of(pages)
    print("  Vai tro:", list(zip(names, roles)))
    idx = {r: i for i, r in enumerate(roles)}
    wolf, seer, guard = idx["MA SÓI"], idx["TIÊN TRI"], idx["BẢO VỆ"]

    # Wolf bites someone who is not a wolf and not the protected player.
    protect_target = names[(guard + 1) % 5]
    victim = next(n for n in names if n not in (names[wolf], protect_target))
    await pages[wolf].locator("#nightButtons .action-btn").filter(has_text=victim).first.click()
    await advance_to_role(pages[0], "TIÊN TRI")
    await pages[seer].locator("#nightButtons .action-btn").filter(has_text=names[(seer + 1) % 5]).first.click()
    await pages[seer].wait_for_function(
        "document.getElementById('seerResultLine')?.textContent?.length > 0", timeout=5000)
    seer_result = await pages[seer].locator("#seerResultLine").inner_text()
    print("  [SEER]", seer_result)
    assert "Ma Sói" in seer_result or "Người" in seer_result
    await pages[seer].wait_for_selector("#seerNotes:not(.hidden)", timeout=5000)
    assert (await pages[seer].locator("#seerNotes").inner_text()).count("Ngày 1") >= 1
    print("  [OK] Ghi chu Tien tri luu lai trong game")
    await advance_to_role(pages[0], "BẢO VỆ")
    await pages[guard].locator("#nightButtons .action-btn").filter(has_text=protect_target).first.click()
    await finish_night(pages[0])

    for page in pages:
        await page.wait_for_function("document.getElementById('phaseLabel').textContent === 'BAN NGÀY'", timeout=10000)
    banner = await pages[0].locator("#eventBanner").inner_text()
    print("  [RESULT]", banner)
    assert victim in banner and "đã chết" in banner, f"Expected {victim} to die"
    print("  [OK] Dem xuong: co nguoi chet, vai tro duoc lo")
    dead_row = await pages[0].locator("#playerList li:has-text('💀')").first.inner_text(timeout=5000)
    print("  [OK] Danh sach hien thay roi:", dead_row)
    await pages[0].screenshot(path="test_full_2.png")

    # Ket thuc van: treo co Ma Soi, ve phong cho de kich ban sau co cho trong.
    host_page = None
    for pg in pages:
        if await pg.evaluate("isHost"):
            host_page = pg
            break
    await host_page.click("#btnDayVote")
    living = [pg for pg in pages if not await pg.evaluate("amDead")]
    for page in living:
        await page.wait_for_selector("#votingArea:not(.hidden)", timeout=10000)
    for page in living:
        if page is pages[wolf]:
            await page.click("#btnBlankVote")
        else:
            await page.locator(f".vote-btn:has-text('{names[wolf]}')").first.click()
    await pages[0].wait_for_selector("#screen-over.active", timeout=10000)
    print("  [RESULT]", await pages[0].locator("#winnerTitle").inner_text())
    host_page = None
    for pg in pages:
        if await pg.evaluate("isHost"):
            host_page = pg
            break
    await host_page.click("#btnReset")
    await pages[0].wait_for_selector("#screen-lobby.active", timeout=5000)
    for c in contexts:
        await c.close()
    await asyncio.sleep(0.5)
    return errors


async def scenario_witch_hunter(browser):
    """11 players: witch saves, hunter shoots 1 bullet/night from 4 bullets."""
    print("\n=== KICH BAN 3: phu thu cuu + tho san 4 vien dan ===")
    names = [f"X{i}" for i in range(1, 12)]
    contexts, pages, errors = await join_all(browser, names)
    await pages[0].click("#btnStartGame")
    roles = await roles_of(pages)
    print("  Vai tro:", list(zip(names, roles)))
    idx = {}
    for i, r in enumerate(roles):
        idx.setdefault(r, i)
    wolf, witch, hunter = idx["MA SÓI"], idx["PHÙ THỦY"], idx["THỢ SĂN"]
    wolf_names = {names[i] for i, r in enumerate(roles) if r == "MA SÓI"}

    # Night 1: wolf bites, witch saves, hunter uses bullet 1.
    victim = next(n for n in names if n not in wolf_names and n not in (names[witch], names[hunter]))
    target1 = next(n for n in names if n not in wolf_names and n not in (victim, names[witch], names[hunter]))
    await pages[wolf].locator("#nightButtons .action-btn").filter(has_text=victim).first.click()
    await advance_to_role(pages[0], "PHÙ THỦY")
    await pages[witch].wait_for_selector(f"#nightButtons .action-btn:has-text('Cứu {victim}')", timeout=5000)
    await pages[witch].locator(f"#nightButtons .action-btn:has-text('Cứu {victim}')").first.click()
    await advance_to_role(pages[0], "THỢ SĂN")
    await pages[hunter].wait_for_selector("#hunterPanel:not(.hidden)", timeout=5000)
    assert "Đạn: 4/4" in await pages[hunter].locator("#hunterAmmo").inner_text()
    await pages[hunter].locator("#hunterButtons .action-btn").filter(has_text=target1).first.click()

    # A second shot in the same night must be rejected.
    await pages[hunter].evaluate("socket.emit('nightAction', {type:'hunter', target:'fake'})")
    await pages[hunter].wait_for_timeout(300)
    rejected = [e for e in errors if "đã hành động xong" in e]
    assert rejected, "Only one bullet per night"
    errors[:] = [e for e in errors if "đã hành động xong" not in e]
    await pages[0].click("#btnEndNight")
    for page in pages:
        await page.wait_for_function("document.getElementById('phaseLabel').textContent === 'BAN NGÀY'", timeout=10000)
    rows = await pages[0].locator("#playerList").inner_text()
    print("  [DEBUG rows]", rows.replace("\n", " | "))
    print("  [DEBUG banner]", await pages[0].locator("#eventBanner").inner_text())
    assert f"{target1}💀" in rows and f"{victim}💀" not in rows
    assert "Đạn: 3/4" in await pages[hunter].locator("#hunterAmmo").inner_text()
    print("  [OK] Dem 1: cuu duoc nan nhan, tran 1 vien, con 3/4")

    # Night 2: blank vote, then one more bullet.
    await pages[0].click("#btnDayVote")
    living = [pg for pg in pages if not await pg.evaluate("amDead")]
    for page in living:
        await page.wait_for_selector("#votingArea:not(.hidden)", timeout=10000)
    for page in living:
        await page.click("#btnBlankVote")
    for page in pages:
        await page.wait_for_function("document.getElementById('phaseLabel').textContent === 'ĐÊM'", timeout=10000)
    target2 = next(n for n in names if n not in wolf_names and n not in (victim, target1, names[witch], names[hunter]))
    await advance_to_role(pages[0], "THỢ SĂN")
    await pages[hunter].locator("#hunterButtons .action-btn").filter(has_text=target2).first.click()
    await finish_night(pages[0])
    for page in pages:
        await page.wait_for_function("document.getElementById('phaseLabel').textContent === 'BAN NGÀY'", timeout=10000)
    rows = await pages[0].locator("#playerList").inner_text()
    assert f"{target2}💀" in rows
    assert "Đạn: 2/4" in await pages[hunter].locator("#hunterAmmo").inner_text()
    print("  [OK] Dem 2: them 1 vien, con 2/4")
    for c in contexts:
        await c.close()
    await asyncio.sleep(0.5)
    return errors


async def scenario_stale_game_reset(browser):
    """A half-played game abandoned by everyone must not block new players."""
    print("\n=== KICH BAN 4: van bo dở, nguoi moi vao duoc phong ===")
    contexts, pages, errors = await join_all(browser, ["A", "B", "C"])
    await pages[0].click("#btnStartGame")
    await roles_of(pages)
    await finish_night(pages[0])
    await pages[0].wait_for_function("document.getElementById('phaseLabel').textContent === 'BAN NGÀY'", timeout=10000)
    for c in contexts:
        await c.close()
    await asyncio.sleep(2)

    ctx = await browser.new_context(viewport={"width": 390, "height": 844})
    page = await ctx.new_page()
    page.on("dialog", lambda d: (errors.append(f"unexpected alert: {d.message}"), asyncio.ensure_future(d.dismiss())))
    await page.goto(BASE_URL)
    await page.wait_for_load_state("networkidle", timeout=60000)
    await page.wait_for_function("socket.connected", timeout=15000)
    await page.fill("#username", "NguoiMoi")
    await page.click("#screen-login button.btn-primary")
    await page.wait_for_selector("#screen-lobby.active", timeout=10000)
    await page.wait_for_selector("#playerCount:has-text('1/15')", timeout=10000)
    print("  [OK] Nguoi moi vao phong sach, khong bi chan boi van cu")
    await ctx.close()
    return errors


async def scenario_qr_invite(browser):
    """Host gets a QR code of the live URL; guests do not see the button."""
    print("\n=== KICH BAN 5: nút QR của chủ phòng ===")
    contexts, pages, errors = await join_all(browser, ["HostQR", "GuestQR"])
    assert await pages[0].locator("#btnQR").is_visible(), "Host must see QR button"
    assert not await pages[1].locator("#btnQR").is_visible(), "Guest must not see QR button"

    await pages[0].click("#btnQR")
    await pages[0].wait_for_selector("#qrModal.open", timeout=5000)
    await pages[0].wait_for_selector("#qrCode img:visible, #qrCode svg:visible", timeout=5000)
    url = await pages[0].locator("#qrUrl").inner_text()
    print("  [OK] QR duoc tao cho:", url)
    assert BASE_URL.rstrip("/") in url.rstrip("/"), "QR must encode the live game URL"

    await pages[0].click("#btnCopyLink")
    await pages[0].wait_for_function(
        "document.getElementById('btnCopyLink').textContent.includes('Đã sao chép')", timeout=5000)
    await pages[0].keyboard.press("Escape")
    assert not await pages[0].locator("#qrModal.open").count(), "Escape must close QR modal"
    print("  [OK] Copy link + dong bang Escape")
    for c in contexts:
        await c.close()
    await asyncio.sleep(1)
    return errors


async def scenario_avatar_picker(browser):
    """Avatar chosen on the name screen propagates to lobby, game and reveal."""
    print("\n=== KICH BAN 6: chon avatar o man hinh dat ten ===")
    names = ["AvA", "AvB", "AvC"]
    contexts, pages, errors = await join_all(browser, names, {"AvA": "🧙"})
    await pages[0].wait_for_selector("#playerList li:has-text('🧙')", timeout=5000)
    print("  [OK] Phong cho hien avatar cua host")
    await pages[0].click("#btnStartGame")
    await roles_of(pages)
    host_chip = await pages[0].locator("#myAvatarChip").inner_text()
    guest_chip = await pages[1].locator("#myAvatarChip").inner_text()
    print("  [OK] Avatar trong game:", host_chip, "/", guest_chip)
    assert host_chip == "🧙" and guest_chip == "🧑‍🌾", "Selected avatar must show in game"
    for c in contexts:
        await c.close()
    await asyncio.sleep(1)
    return errors


async def scenario_no_autologin(browser):
    """Opening the site must never auto-join; the player enters their own name."""
    print("\n=== KICH BAN 7: khong tu dong dang nhap ===")
    await clean_room(browser)
    ctx = await browser.new_context(viewport={"width": 390, "height": 844})
    page = await ctx.new_page()
    errors = []
    page.on("dialog", lambda d: (errors.append(f"unexpected alert: {d.message}"), asyncio.ensure_future(d.dismiss())))
    await page.add_init_script(
        "localStorage.setItem('wolf_player_name', 'OldUser');"
        "localStorage.setItem('wolf_avatar', '🧙');")
    await page.goto(BASE_URL)
    await page.wait_for_load_state("networkidle", timeout=60000)
    await page.wait_for_function("socket.connected", timeout=15000)
    await page.wait_for_timeout(1500)
    assert await page.locator("#screen-login.active").count() == 1, "Must stay on name screen"
    assert await page.locator("#playerCount").inner_text() == "0/15", "Must not auto-join"
    assert await page.locator("#username").input_value() == "", "Name field must be empty"
    print("  [OK] van dung man hinh nhap ten, khong tu vao phong")

    await page.fill("#username", "NewUser")
    await page.click("#screen-login button.btn-primary")
    await page.wait_for_selector("#screen-lobby.active", timeout=10000)
    await page.wait_for_selector("#playerCount:has-text('1/15')", timeout=10000)
    print("  [OK] Sau khi tu nhap ten moi vao phong")
    await ctx.close()
    return errors


async def scenario_chat_and_timer(browser):
    """Countdown shows, wolf chat is private, day chat is public."""
    print("\n=== KICH BAN 8: dong ho + chat lang/sói ===")
    contexts, pages, errors = await join_all(browser, ["C1", "C2", "C3"])
    await pages[0].click("#btnStartGame")
    roles = await roles_of(pages)
    wolf = roles.index("MA SÓI")

    import re
    timer = await pages[0].locator("#phaseTimer").inner_text()
    print("  [OK] Dong ho dem:", timer)
    assert re.match(r"^\d{2}:\d{2}$", timer), "Countdown must show mm:ss"

    await pages[wolf].click("#tabWolf")
    await pages[wolf].fill("#chatInput", "Dem nay can X2")
    await pages[wolf].locator("#chatPanel button:has-text('Gửi')").click()
    await pages[wolf].wait_for_selector("#chatLog .chat-msg.wolf", timeout=5000)
    await pages[0].wait_for_timeout(300)
    others_log = await pages[(wolf + 1) % 3].locator("#chatLog").inner_text()
    assert "Dem nay can X2" not in others_log, "Wolf chat must stay private"
    print("  [OK] Chat sói chi có sói thấy")

    await finish_night(pages[0])
    for page in pages:
        await page.wait_for_function("document.getElementById('phaseLabel').textContent === 'BAN NGÀY'", timeout=10000)
    await pages[0].click("#tabDay")
    await pages[0].fill("#chatInput", "Chao ban ngay")
    await pages[0].locator("#chatPanel button:has-text('Gửi')").click()
    for page in pages:
        await page.wait_for_selector("#chatLog .chat-msg.day:has-text('Chao ban ngay')", timeout=5000)
    print("  [OK] Chat lang moi nguoi deu thay")
    for c in contexts:
        await c.close()
    await asyncio.sleep(1)
    return errors


async def scenario_runoff(browser):
    """A 4-way tie triggers a runoff vote instead of an instant no-lynch."""
    print("\n=== KICH BAN 9: ngang phieu -> bo phieu phu ===")
    names = ["R1", "R2", "R3", "R4"]
    contexts, pages, errors = await join_all(browser, names)
    await pages[0].click("#btnStartGame")
    await roles_of(pages)
    await finish_night(pages[0])
    for page in pages:
        await page.wait_for_function("document.getElementById('phaseLabel').textContent === 'BAN NGÀY'", timeout=10000)
    await pages[0].click("#btnDayVote")
    for page in pages:
        await page.wait_for_selector("#votingArea:not(.hidden)", timeout=10000)
    for i, page in enumerate(pages):
        await page.locator(f".vote-btn:has-text('{names[(i + 1) % 4]}')").first.click()
    await pages[0].wait_for_selector("#voteTally:not(.hidden)", timeout=10000)
    banner = await pages[0].locator("#eventBanner").inner_text()
    print("  [RESULT]", banner)
    assert "phiếu phụ" in banner, "Tie must start a runoff"
    await pages[0].wait_for_selector("#votingArea:not(.hidden)", timeout=10000)
    print("  [OK] Da mo vong bo phieu phu")
    for page in pages:
        await page.click("#btnBlankVote")
    for page in pages:
        await page.wait_for_function("document.getElementById('phaseLabel').textContent === 'ĐÊM'", timeout=10000)
    print("  [OK] Ket thuc phieu phu khong co ai bi treo")
    for c in contexts:
        await c.close()
    await asyncio.sleep(1)
    return errors


async def scenario_night_order(browser):
    """Roles must act in order: wolf, seer, protector, witch, then day."""
    print("\n=== KICH BAN 10: thu tu tac vu ban dem ===")
    names = [f"O{i}" for i in range(1, 12)]
    contexts, pages, errors = await join_all(browser, names)
    await pages[0].click("#btnStartGame")
    roles = await roles_of(pages)
    idx = {}
    for i, role in enumerate(roles):
        idx.setdefault(role, i)
    wolf, seer, guard, witch, hunter = (idx[r] for r in ["MA SÓI", "TIÊN TRI", "BẢO VỆ", "PHÙ THỦY", "THỢ SĂN"])
    wolf_names = {names[i] for i, r in enumerate(roles) if r == "MA SÓI"}

    assert (await pages[0].locator("#nightStepLabel").inner_text()).startswith("1/5")
    await pages[seer].evaluate("socket.emit('nightAction', {type:'seer', target:'fake'})")
    await pages[seer].wait_for_timeout(300)
    rejected = [e for e in errors if "Chưa đến lượt" in e]
    assert rejected, "Acting out of turn must be rejected"
    errors[:] = [e for e in errors if "Chưa đến lượt" not in e]
    print("  [OK] Goi sai luot bi tu choi:", rejected[0])

    victim = next(n for n in names if n not in wolf_names)
    await pages[wolf].locator("#nightButtons .action-btn").filter(has_text=victim).first.click()
    await pages[0].click("#btnEndNight")  # wolf -> seer
    await pages[seer].wait_for_function("document.getElementById('nightTitle').textContent.includes('SOI CHIẾU')", timeout=5000)
    await pages[seer].locator("#nightButtons .action-btn").first.click()
    await pages[0].click("#btnEndNight")  # seer -> protect
    await pages[guard].wait_for_function("document.getElementById('nightTitle').textContent.includes('DỰNG KHIÊN')", timeout=5000)
    guard_target = next(n for n in names if n != victim and n not in wolf_names)
    await pages[guard].locator("#nightButtons .action-btn").filter(has_text=guard_target).first.click()
    await pages[0].click("#btnEndNight")  # protect -> witch
    await pages[witch].wait_for_function("document.getElementById('nightTitle').textContent.includes('THUỐC')", timeout=5000)
    await pages[witch].locator("#nightButtons .action-btn").filter(has_text="Không dùng thuốc").first.click()
    await advance_to_role(pages[0], "THỢ SĂN")
    if victim != names[hunter]:
        await pages[hunter].wait_for_selector("#hunterPanel:not(.hidden)", timeout=5000)
        other = next(n for n in names if n not in (victim, names[hunter]))
        await pages[hunter].locator("#hunterButtons .action-btn").filter(has_text=other).first.click()
    await pages[0].click("#btnEndNight")  # hunter -> resolve

    for page in pages:
        await page.wait_for_function("document.getElementById('phaseLabel').textContent === 'BAN NGÀY'", timeout=10000)
    banner = await pages[0].locator("#eventBanner").inner_text()
    print("  [RESULT]", banner)
    assert victim in banner and "đã chết" in banner
    print("  [OK] Thu tu dung: soi -> bao ve -> phu thu -> sang ngay")
    for c in contexts:
        await c.close()
    await asyncio.sleep(1)
    return errors


async def main():
    print("BASE_URL:", BASE_URL)
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        errs = []
        errs += await scenario_lynch_wolf(browser)
        errs += await scenario_night_kill(browser)
        errs += await scenario_witch_hunter(browser)
        errs += await scenario_stale_game_reset(browser)
        errs += await scenario_qr_invite(browser)
        errs += await scenario_avatar_picker(browser)
        errs += await scenario_no_autologin(browser)
        errs += await scenario_chat_and_timer(browser)
        errs += await scenario_runoff(browser)
        errs += await scenario_night_order(browser)
        await browser.close()
        if errs:
            print("\n[!] Errors:")
            for e in errs:
                print("   ", e)
            raise AssertionError("Runtime errors detected")
        print("\n[PASS] TOAN BO LUAT CHƠI CO BAN DA CHAY DUNG (khong co runtime error).")


if __name__ == "__main__":
    asyncio.run(main())
