# Report — ma-soi-ui-upgrade

## Kết quả
- **QA:** PASS — 89/100
- **Lint:** `python tools/web_lint.py web/jobs/ma-soi-ui-upgrade` PASS
- **Console/page errors (flow đã test):** không có

## Phạm vi đã làm
- Audit UI hiện trạng và xác định vấn đề generic + vấn đề encoding/UI.
- Viết `brief.md` và `design-spec.md` (direction “Nguyệt Hạ Hội Làng”).
- Nâng cấp UI (HTML/CSS/render) cho: login, lobby, game (role/roster/vote/chat/log), game over, QR modal.
- Giữ nguyên logic socket/game; không sửa `server.js`.

## File tạo/sửa
- Tạo: `web/jobs/ma-soi-ui-upgrade/brief.md`, `design-spec.md`, `status.json`, `report.md`, `qa/report.md`, `qa/screenshots/*`, `qa/console-errors.json`, `qa/page-errors.json`, `qa/a11y-snapshot.json`
- Sửa UI: `public/index.html`, `public/client.js` (chỉ render/class/style, không đổi logic socket/game)
- Không sửa: `server.js`, `package.json`, scripts, `den-lang-lam/*`, `tools/*`

## Screenshot
- 390/768/1280: xem `qa/screenshots/` (01–12)

## Hạn chế
- Chưa đo Lighthouse/CWV thực tế.
- Chưa test QR bằng camera thiết bị thật (đã test modal/canvas/link hiển thị).
- Nên rà thêm các nhánh UI ít gặp để chuẩn hóa hết chuỗi tiếng Việt cũ còn sót (nếu có).