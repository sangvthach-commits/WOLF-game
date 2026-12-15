# Ma Sói (Werewolf Game)

Web game Ma Sói realtime cho nhóm bạn, chạy bằng Node.js + Express + Socket.IO.

## Chạy local

```bash
npm install
npm start
```

Mở: `http://localhost:3000`

## Scripts

- `npm start` — chạy server
- `npm run check` — kiểm tra cú pháp `server.js`
- `npm run lint` — lint cơ bản
- `npm test` — smoke check (syntax)

## Luồng chơi chính

- Tạo phòng/lobby, chia vai tự động (Ma Sói, Tiên tri, Bảo vệ, Phù thủy, Thợ săn, Dân thường)
- Pha đêm/ngày, chat ngày và chat sói
- Bỏ phiếu treo cổ, bỏ phiếu phụ khi hòa
- Host có thể cấu hình role và đặt lại phòng

## Cấu trúc

- `server.js` — server + luật game + socket events
- `public/` — UI tĩnh (`index.html`, `client.js`, `tailwind.css`, fonts)
- `scripts/with_server.py` — helper chạy server cho test tự động
- `test_werewolf.py` — smoke test Playwright (cần Python + Playwright)

## Ghi chú

- Đây là bản MVP cho nhóm bạn (in-memory, 1 phòng).
- Không dùng cho môi trường public khi chưa bổ sung hardening/auth đầy đủ.
