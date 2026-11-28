# HopBot RL: game đi cảnh nguyên bản + agent tự học qua hết màn

Ngày: 2026-11-28. Project mới tại `/Users/mac/Desktop/PROJECT/pytorch/hopbot-rl` (git riêng).

## Ý định
Người dùng muốn một project thứ hai giống project Mario A3C: một game đi cảnh, agent tự học chơi,
có trang web demo, và agent chơi mượt, qua **hết mọi màn**. Máy chỉ có CPU (i7-9750H 6 nhân/12 luồng, 16 GB,
macOS Intel), nên game phải do mình làm để mô phỏng nhanh và chỉnh được độ khó.

## Mục tiêu
- Game đi cảnh nguyên bản "HopBot": một con robot nhỏ chạy, nhảy, tránh gai/hố, đạp quái, tới cờ đích.
- **8 màn**, 3 thế giới: Đồng cỏ (1-1, 1-2, 1-3), Hang (2-1, 2-2, 2-3), Lâu đài (3-1, 3-2), độ khó tăng dần.
- **Một** model chung cho cả 8 màn. Lần train chính ≤ **2 giờ** trên máy này (các lần thử ngắn vài phút để chỉnh không tính).
- Nếu sau 2 giờ chưa đạt 8/8: nới màn trong giới hạn ở mục "Sàn độ khó" rồi train tiếp từ checkpoint (không train lại từ đầu); báo người dùng màn nào được nới.
- Tiêu chí xong: chơi greedy (deterministic) qua **8/8 màn**, mỗi màn không chết lần nào, và không đứng khựng
  / giật qua lại (đo bằng: không quá N bước liên tiếp không tiến, tỉ lệ đổi hướng trái-phải thấp).
- Trang web demo giống project Mario: chế độ trực tiếp (FastAPI + WebSocket) và bản ghi tĩnh (GitHub Pages),
  bảng "agent đang nghĩ gì" (xác suất từng hành động, value, tiến độ màn).

## Không làm (non-goals)
- Không làm lại game có sẵn nào (không nhân vật, hình, nhạc, màn của Mario/Sonic...).
- Không port engine sang TypeScript để chơi trực tiếp trong trình duyệt (có thể làm sau).
- Không âm thanh. Không người chơi tự chơi trên web (để sau).
- Không màn sinh ngẫu nhiên vô hạn.

## Anti-goals (coi là thất bại dù chạy được)
- Agent qua màn nhờ "ăn may" (chỉ qua được với một seed cụ thể như 4 màn Mario).
- Chỉnh game dễ tới mức nhàm (ví dụ bỏ hết hố/quái) chỉ để agent qua.
- Phải chạy GPU hoặc train quá 2 giờ.

## Ràng buộc
- Python 3.13, PyTorch 2.14 CPU (conda-forge, như env mario-a3c), Gymnasium API.
- Engine thuần Python + NumPy, xác định (deterministic): cùng hành động → cùng kết quả, vật lý bước cố định 60 Hz,
  số nguyên/fixed-point để không trôi số.
- Không ROM, không tài sản bản quyền: hình vẽ pixel do code tự định nghĩa (sprite ASCII trong code).
- Web: React + TS + Vite như project Mario; GitHub Pages dùng đường dẫn tương đối.

## Các hướng đã cân nhắc
- A. Mario Lost Levels (32 màn NES): game thật nhưng train vài tuần trên CPU, không chắc qua hết. Bỏ.
- **B. Game nguyên bản viết bằng Python (đã chọn)**: nhanh hơn giả lập hàng chục lần, chỉnh độ khó được, không vướng bản quyền.

## Thiết kế (phần đã quyết)
### Game
- Màn là file ASCII (`levels/1-1.txt`...), ô 16 px, cao 15 ô, dài 120–250 ô.
  Ký tự: `#` đất, `B` gạch, `^` gai, `o` xu, `e` quái đi qua lại, `s` lò xo, `=` sàn di chuyển, `F` cờ, `P` điểm xuất phát.
- Vật lý: trọng lực, tăng tốc/giảm tốc ngang, nhảy cao thấp tùy giữ nút (tối đa ~4 ô), coyote time vài frame.
- Chết khi: rơi hố, chạm gai, chạm quái từ bên cạnh. Đạp lên quái thì quái chết. Hết giờ (mỗi màn có giới hạn bước) cũng tính thua.
- Render ra ảnh RGB 256×240 (khung nhìn cuộn theo robot) để làm video/web; agent không cần ảnh này.
- Bộ "giải" kiểm chứng (solver tìm kiếm theo hành động) chứng minh mỗi màn qua được, trước khi train.

### Agent
- Quan sát: lưới ô quanh robot (khoảng 16 ô phía trước, 4 ô sau, 12 ô cao), mỗi loại vật một kênh,
  thêm vận tốc và trạng thái đứng/không đứng. Nhỏ, học nhanh hơn ảnh pixel rất nhiều.
  (Mario học từ ảnh; ở đây là "ảnh" mức ô. Ghi rõ điều này trên trang About.)
- Hành động (7): đứng yên, trái, phải, nhảy, phải+nhảy, trái+nhảy, phải+chạy nhanh+nhảy. Lặp mỗi hành động 4 frame.
- Thuật toán: **PPO** (hiện đại, ổn định hơn A3C), nhiều env song song trên CPU, mạng CNN nhỏ + MLP (không LSTM).
- Thưởng: tiến về phải, xu nhỏ, +lớn khi chạm cờ, −lớn khi chết, −nhỏ mỗi bước; phạt nhỏ khi đổi hướng liên tục để chơi mượt.
- Train trên cả 8 màn cùng lúc, có curriculum (màn mới mở khi màn trước đạt tỉ lệ qua cao),
  điểm xuất phát/thời gian bắt đầu xáo nhẹ để model bền, không học thuộc.
- Nếu một màn không đạt: được phép chỉnh màn đó (ví dụ nới khoảng cách hố 1 ô) nhưng ghi lại thay đổi; không bỏ thử thách.

### Demo
- CLI: `python play.py 2-3 [--record out.mp4]`, `python play.py --all` in bảng N/8.
- Server FastAPI: `GET /api/levels`, `WS /ws/play/{id}` stream khung hình + xác suất + value (như Mario).
- Static: `make static` tạo mp4 + JSON từng màn, ghép vào site cho GitHub Pages.
- Web: lưới chọn màn theo thế giới, màn hình game, bảng 7 nút hành động sáng lên + thanh xác suất, biểu đồ value,
  thanh tiến độ màn. Tiếng Việt.

### Kiểm thử
- pytest: vật lý (nhảy cao đúng, va chạm, chết vì gai/hố, đạp quái), đọc màn, xác định (replay cùng kết quả),
  solver qua mọi màn, env API, server, build static. Vitest cho phần web.
- `make verify`: model qua 8/8 màn, in bảng số bước, số xu, chỉ số mượt.

## Các quyết định bổ sung (sau builder check, là lựa chọn của tôi)
- **"Không ăn may" đo thế nào:** mỗi màn chạy greedy từ 10 điểm xuất phát lệch (dịch ±0–2 ô, chờ 0–30 frame đầu);
  qua màn khi ≥ 9/10 lần chạm cờ, và lần xuất phát chuẩn phải qua. `make verify` in tỉ lệ này cho từng màn.
- **"Mượt" bằng số:** không quá 60 bước (≈4 giây) liền không tiến về phía cờ; số lần đổi trái↔phải ≤ 1 lần mỗi 40 bước.
  Lùi có chủ đích (đợi sàn di chuyển/quái) được phép vì nằm trong ngưỡng.
- **Sàn độ khó:** Đồng cỏ có hố rộng tới 3 ô + quái; Hang thêm trần thấp, gai trần và sàn di chuyển, hố tới 4 ô;
  Lâu đài thêm lửa (vùng chết, cố định) và lò xo, hố tới 5 ô, chuỗi nhảy liên tiếp. Mỗi màn có ≥ 6 chướng ngại chết người.
  Được nới tối đa 1 ô/chướng ngại và tổng ≤ 10% chướng ngại; mọi lần nới ghi vào `levels/CHANGELOG.md`.
- **Thế giới mới có cơ chế mới:** như trên (trần thấp, sàn di chuyển, lửa, lò xo); mỗi cơ chế có test vật lý riêng.
- **Solver dùng đúng điều khiển của agent:** 7 hành động × 4 frame; chọn "nhảy" ở bước liền sau vẫn tính là giữ nút
  (nhảy cao hơn). Solver cũng báo độ khó (hố rộng nhất, cửa sổ thời gian hẹp nhất) để kiểm sàn độ khó.

## Để builder tự quyết
Tên file/hàm, chi tiết sprite và bảng màu, số env song song, siêu tham số PPO, hình dạng màn cụ thể.
