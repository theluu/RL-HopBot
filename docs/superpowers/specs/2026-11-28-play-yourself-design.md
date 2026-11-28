# Tự chơi HopBot trên trình duyệt + so tài với AI

## Ý định
Người xem demo muốn tự chơi HopBot (cả trên GitHub Pages, không cần server) và so với AI đã train.

## Các hướng (người dùng chọn B)
- A. Cửa sổ pygame: chỉ chơi trên máy cài sẵn.
- **B. Port engine sang TypeScript, chạy trong trình duyệt (đã chọn)**: chơi online, 60 fps, không độ trễ.
- C. Gửi phím về server Python: cần server, có độ trễ.

## Thiết kế
- `web/src/game/engine.ts`: port 1-1 của `hopbot/engine.py` (số nguyên, floor division như Python). Python vẫn là bản gốc để train.
- **Test so khớp**: `scripts/export_parity.py` xuất cho mỗi màn: chuỗi hành động (lời giải của solver + lần chơi của AI) và
  snapshot trạng thái sau mỗi bước từ engine Python → `web/src/game/parity.json`. Vitest chạy lại trong TS, mọi snapshot phải khớp.
- Màn chơi: vite import trực tiếp `levels/*.txt` (không cần mạng).
- `render.ts`: vẽ canvas 256×240 giống `render.py` (cùng sprite ASCII, cùng bảng màu).
- Điều khiển: ←/→ (hoặc A/D) đi, Space/↑/W nhảy (giữ lâu nhảy cao), Shift chạy, R chơi lại, Esc thoát.
  Điện thoại: nút cảm ứng. Mỗi khung hình đọc phím trực tiếp (người chơi không bị giới hạn 4 khung/bước như AI).
- **So tài với AI**: chuỗi hành động AI (xuất phát chuẩn) lưu trong `web/src/game/ai-runs.json`; "bóng ma" AI chạy cùng lúc,
  vẽ mờ. Kết quả: thời gian của bạn vs AI (khung hình/60), số lần chết, kỷ lục cá nhân lưu trong localStorage.
- UI: khu vực game có 2 tab "Xem AI chơi" / "Tự chơi"; chết thì hồi sinh tại đầu màn (đếm số lần chết), đồng hồ chạy tiếp.

## Không làm
Không bảng xếp hạng online, không âm thanh, không chỉnh màn, không chạy model AI trong trình duyệt (chỉ phát lại chuỗi hành động).

## Kiểm thử
Vitest: parity 8 màn (solver + AI), input → Buttons, đồng hồ/kết quả. Playwright: chơi bằng phím thật trên 1-1, mobile 390px.
