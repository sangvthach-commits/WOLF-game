# Design Spec — Ma Sói UI Upgrade

## Direction (chốt)
**“Nguyệt Hạ Hội Làng”** — folk ritual / lunar horror, sạch và sang.

- Cảm giác: buổi họp làng đêm trăng, nghi lễ truy tìm sói; căng thẳng nhưng tinh gọn.
- Tránh: gradient tím AI-generic, card SaaS rập khuôn, emoji/icon trang trí, glow neon quá đà.
- Một điểm nhấn chính: **Role Card “niêm phong/lật vai”** (hold-to-reveal có progress). Phần còn lại giữ kỷ luật.

## Content / Job-to-be-done
- Người chơi vào nhanh, chọn dấu ấn, vào phòng.
- Host hiểu trạng thái phòng và bắt đầu ván.
- Trong ván: nhìn pha/ngày/sống-còn rõ; xem vai riêng tư; thảo luận/vote nhanh trên mobile.

## Token (CSS variables)
- Nền: `--bg #0B0A09`, `--bg-deep #070605`, `--bg-card #141211`, `--bg-card-2 #191614`
- Viền: `--border #2A2623`, `--border-soft #3A3430`
- Chữ: `--bone #EAE0CC`, `--bone-muted #B8AEA0`, `--muted #8A8278`
- Nhấn: `--blood #8C1D1D`, `--blood-bright #C23A2B` (nguy hiểm/sói), `--gold #C9A24A`, `--gold-soft #E3C77A` (nghi lễ/chủ phòng/CTA phụ)
- Trạng thái: `--ok #8FA77A`
- Radius: 14–28px (panel lớn 28px, control 14px, chip 999px)
- Shadow: mềm, tối (`0 20px 60px rgba(0,0,0,.45)`), không shadow xám SaaS rập khuôn.

## Typography
- Display: `Cormorant Garamond` (700/600) — tiêu đề, số, dấu ấn; mang chất nghi lễ/cổ.
- Body/UI: `Be Vietnam Pro` (400–700) — đọc tiếng Việt rõ, hiện đại, gọn.
- Cỡ/nhịp: hero lớn (clamp), heading section 24–48px, body 14–16px, label 10–11px uppercase tracking rộng.
- Quy ước: label uppercase có chủ đích cho metadata; nội dung chính dùng sentence case; số tabular khi cần.

## Layout
- Mobile-first, 1 cột; max-width ~760px căn giữa.
- Lobby: header + meta + danh sách + role preview + cài đặt + action sticky theo flow (không fixed gây che).
- Game: phase strip → trạng thái bản thân → roster → role card (điểm nhấn) → action panel → log/chat.
- Grid 2 cột chỉ cho meta/cài đặt trên màn đủ rộng; mobile xếp 1 cột.

## Component
- **Button:** primary (blood), gold (hành động ngày), secondary (viền), ghost (phụ). Min height 52px, focus-visible rõ.
- **Input:** nền tối, viền ấm, focus ring vàng nhẹ, placeholder muted.
- **Avatar token:** monogram chữ trong vòng tròn (không emoji), trạng thái chọn có viền vàng.
- **Card/panel:** nền than, viền mảnh, hairline gold trên đỉnh, grain nền rất nhẹ.
- **Roster chip:** avatar + tên, trạng thái chết mờ/gạch, “bạn” có viền vàng.
- **Role card:** sigil chữ + title + team + mô tả + tip; overlay “Giữ để lật vai” + progress.
- **Chat/log:** bong bóng tối, viền trái phân kênh (làng vàng / sói đỏ).
- **Modal QR:** nền tối + QR sáng (tương phản), nút đóng rõ.

## Motion
- Vào màn hình: fade + translateY nhẹ (420ms, easing out).
- Banner/log: fadeSlide ngắn.
- Hold-to-reveal: progress 420ms, blur/opacity/scale chuyển dần; nhả ra ẩn lại.
- Hover/press: translate/brightness nhẹ, 120–180ms.
- Nền: gradient tĩnh + grain (không animation ồn).
- `prefers-reduced-motion: reduce`: tắt animation/transition gần như tức thì.

## Accessibility
- `lang="vi"`, label cho input/checkbox, `focus-visible` cho control.
- Touch target >= 44px (nút, checkbox row, chip).
- Contrast chữ chính cao trên nền tối; muted dùng cho phụ chú.
- Modal đóng bằng nút, có aria-label; overlay click đóng.
- Không dùng emoji làm icon nghĩa vụ.

## Nội dung/copy
- Tiếng Việt ngắn, rõ, trực tiếp (“Bước vào làng”, “Chia bài — Bắt đầu”, “Giữ để xem vai”).
- Không bịa số liệu/chứng nhận. Không cần placeholder ngoài [CẦN BỔ SUNG] (chưa có asset thiếu).