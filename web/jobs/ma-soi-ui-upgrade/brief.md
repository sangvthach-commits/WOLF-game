# Brief — Nâng cấp UI Ma Sói

## Mục tiêu
- Nâng cấp giao diện web game Ma Sói lên mức chuyên nghiệp, hiện đại, có bản sắc riêng (dark/mystery/social-deduction).
- Giữ nguyên toàn bộ chức năng game/socket hiện có (tạo phòng, vào phòng, vai trò, chat, vote, timer/pha, QR, reconnect flow).

## Sản phẩm / bối cảnh
- Project: `werewolf-game` (Express + Socket.IO, frontend tĩnh trong `public/`).
- Đối tượng: nhóm bạn chơi cùng nhau trên điện thoại/laptop.
- Job chính: vào làng nhanh, hiểu trạng thái phòng/pha, đọc vai rõ, thao tác vote/chat dễ trên mobile.

## Ràng buộc
- Không sửa logic socket/game/server.
- Chỉ sửa UI trong phạm vi: `public/index.html`, `public/tailwind.css`, `public/fonts.css`, `tailwind.css`, `tailwind.input.css`; `public/client.js` chỉ khi thật sự cần cho UI (class/style/render), không đổi logic socket/game.
- Không sửa: `server.js`, `package.json`, scripts, `den-lang-lam/*`, `tools/*`.
- Không bịa asset/nội dung. Nếu thiếu asset: `[CẦN BỔ SUNG]`.

## Tiêu chí thành công (Definition of Done)
- UI có direction rõ (dark mystery, sạch/sang), không generic AI template.
- Mobile-first, dùng tốt ở 390/768/1280.
- CTA/lobby/role/vote/chat/QR rõ ràng, dễ đọc.
- Không icon/emoji trang trí; dùng chữ/monogram/hình học đơn giản khi cần.
- A11y cơ bản đạt: label/focus-visible/keyboard/heading/contrast hợp lý.
- Không lỗi console nghiêm trọng ở flow chính.
- QA PASS >= 80/100, không lỗi critical. Có screenshot + report.
- `python tools/web_lint.py web/jobs/ma-soi-ui-upgrade` PASS.

## Nội dung/flow cần giữ
- Màn vào phòng (tên + avatar + vào làng).
- Lobby (danh sách người, cài đặt vai, QR/copy link, bắt đầu).
- Màn game (pha đêm/ngày, role card giữ-để-xem, roster, vote, chat làng/sói, nhật ký).
- Màn kết thúc (winner + bảng vai trò + về phòng chờ).
- Modal QR mời.