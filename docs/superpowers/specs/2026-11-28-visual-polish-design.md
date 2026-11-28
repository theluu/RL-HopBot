# Đồ hoạ đẹp + mượt: một bộ vẽ trong trình duyệt cho mọi chế độ

Người dùng chọn hướng B: mọi chế độ xem (AI trực tiếp, AI bản ghi, tự chơi, Hành trình học) đều mô phỏng bằng engine TS
(đã khớp Python từng bước) và vẽ bằng một renderer canvas mới. Không còn video mp4/JPEG.

- Dữ liệu: bản ghi tĩnh chỉ còn JSON từng bước (hành động, xác suất, value…); server trực tiếp gửi hành động thay vì ảnh;
  Hành trình học lưu chuỗi hành động của từng snapshot.
- Renderer: vẽ ở tỉ lệ 3× để camera trôi mượt; nền nhiều lớp parallax theo thế giới; hoạt ảnh robot (đứng/chạy/nhảy/rơi,
  co giãn khi tiếp đất), quái phập phồng, xu xoay, lửa sủi, cờ bay; hạt (bụi, lấp lánh, mảnh vỡ, pháo giấy);
  camera êm + nhìn trước + rung nhẹ; ánh sáng hắt ở hang/lâu đài.
- Tự chơi: đếm ngược 3-2-1, HUD trên màn hình, thông báo thắng có hiệu ứng.
- Không đổi luật chơi, không train lại. `play.py --record` vẫn dùng renderer Python.
- Tôn trọng prefers-reduced-motion (tắt rung, giảm hạt).
