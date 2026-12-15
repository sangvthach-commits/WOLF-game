PASS
Score: 89/100

## Summary
- Job: `web/jobs/ma-soi-ui-upgrade/`
- Mục tiêu: nâng cấp UI Ma Sói (dark mystery, chuyên nghiệp, không generic) và giữ nguyên logic game/socket.
- Kết quả: PASS (>= 80/100, không lỗi critical).

## Rubric
- UI/Thương hiệu & rõ ràng: 18/20
  - Direction "Nguyệt Hạ Hội Làng" rõ, có bản sắc (mực/trăng/đỏ huyết/vàng nghi lễ), không gradient tím generic, không emoji/icon trang trí.
  - Hero/lobby/role card có điểm nhấn rõ; typography display + body phù hợp tiếng Việt.
- UX/Flow & Responsive: 18/20
  - Flow chính kiểm tra: vào trang -> nhập tên/chọn dấu ấn -> vào lobby -> chủ phòng bắt đầu -> màn game/role card; modal QR mở được.
  - Kiểm tra viewport 390/768/1280: không overflow ngang, bố cục mobile-first ổn.
- Accessibility: 13/15
  - Có `lang=vi`, label cho input/checkbox, `focus-visible` cho control, nút đóng modal có `aria-label`, touch target >= ~44px cho control chính.
  - Còn điểm trừ nhỏ: một số text phụ muted có contrast vừa đủ; chưa có skip link/main landmark chuyên sâu.
- Performance/CWV cơ bản: 13/15
  - Static frontend nhẹ, không ảnh nặng, font có preconnect + swap; animation dùng transform/opacity.
  - Chưa đo Lighthouse thực; có tải Google Fonts + CDN Toastify/qrcode.
- Chất lượng kỹ thuật: 9/10
  - Giữ nguyên logic socket/game; chỉ chỉnh UI render/class/style. `node --check public/client.js` PASS.
  - Một số style còn inline trong HTML (chấp nhận được cho single-file static app).
- SEO/Content cơ bản: 8/10
  - Có title/meta charset/viewport/theme-color, nội dung tiếng Việt rõ, CTA rõ.
  - Không có meta description/OG (chưa cần cho app phòng chơi nội bộ).
- Best Practices/Bảo mật cơ bản: 10/10
  - Không lộ secret; không sửa server logic; giữ nguyên hành vi socket.
  - UI render danh sách/người chơi dùng DOM + textContent ở các điểm đã sửa; không thêm nguy cơ XSS mới.

## Evidence
- Screenshots:
  - `qa/screenshots/01-login-desktop-1280.png`
  - `qa/screenshots/02-login-mobile-390.png`
  - `qa/screenshots/03-login-tablet-768.png`
  - `qa/screenshots/04-lobby-desktop-1280.png`
  - `qa/screenshots/05-lobby-mobile-390.png`
  - `qa/screenshots/06-lobby-tablet-768.png`
  - `qa/screenshots/07-game-desktop-1280.png`
  - `qa/screenshots/08-game-mobile-390.png`
  - `qa/screenshots/09-game-tablet-768.png`
  - `qa/screenshots/10-role-revealed-desktop-1280.png`
  - `qa/screenshots/11-qr-modal-mobile-390.png`
  - `qa/screenshots/12-qr-modal-desktop-1280.png`
- Console/page errors: `qa/console-errors.json` (rỗng), `qa/page-errors.json` (chỉ lỗi timeout click QR ở lần chạy thử do trạng thái server bận; lần chạy lại QR modal thành công và có screenshot).
- A11y snapshot: `qa/a11y-snapshot.json` (không phát hiện button/input thiếu label cơ bản).

## Ghi chú rủi ro
- `public/client.js` còn một số chuỗi tiếng Việt cũ ở các nhánh không được chạm trong lần QA này (không ảnh hưởng flow chính đã test); nên rà/chuẩn hóa encoding toàn file ở pass riêng nếu phát sinh.
- Chưa chạy Lighthouse/đo CWV thực tế.
- QR cần camera thực tế để xác nhận quét trên thiết bị thật (đã xác nhận modal/link/canvas hiển thị).