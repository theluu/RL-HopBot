# 🤖 HopBot RL: robot tự học vượt màn bằng Học tăng cường

**HopBot** là một game đi cảnh tự làm: robot chạy, nhảy, tránh gai, hố và lửa, đạp quái, dùng lò xo và sàn di chuyển.
Không ai dạy HopBot cách chơi. Một mạng nơ-ron tự thử hàng triệu lần theo thuật toán **PPO** (Proximal Policy Optimization), và **qua được cả 8 màn sau 2 giờ train trên CPU** của một chiếc laptop, không cần GPU.

### 👉 [Xem demo trên trình duyệt](https://theluu.github.io/RL-HopBot/)

<p align="center"><img src="docs/screenshots/gameplay.gif" alt="AI vượt màn 3-2 Tháp lửa" width="400"></p>
<p align="center"><i>AI tự chơi màn khó nhất 3-2 "Tháp lửa"</i></p>

**Điểm nổi bật**
- Game viết bằng Python thuần, vật lý số nguyên 60 Hz, kết quả xác định hoàn toàn. Màn chơi là file chữ ASCII.
- Agent PPO dùng mạng CNN nhỏ, khoảng 379 nghìn trọng số. Agent học trên 16 game chạy song song, với curriculum: chỉ mở màn mới khi đã qua được các màn trước.
- Kết quả **8/8 màn**: mỗi màn chơi 10 lần từ điểm xuất phát lệch nhau, lần nào cũng về đích (10/10).
- Trang web làm được ba việc:
  - xem AI chơi, kèm xác suất từng hành động và đánh giá của critic;
  - tự chơi và đua với bóng ma của AI;
  - mục **Hiểu sâu**: model thật chạy ngay trong trình duyệt, xem được từng lớp của mạng.

---

## Ảnh chụp màn hình

### Trang chính

![Tổng quan](docs/screenshots/overview.png)

### Xem AI chơi

Bên phải màn chơi là 7 hành động AI có thể chọn, kèm xác suất của từng hành động. Bên dưới là đường **critic**: mạng tự đánh giá tình huống hiện tại tốt đến đâu.

| | |
|:---:|:---:|
| ![1-2 Đồi gió](docs/screenshots/ai-1-2.png) **1-2 Đồi gió** | ![2-2 Sông ngầm](docs/screenshots/ai-2-2.png) **2-2 Sông ngầm** |

![3-2 Tháp lửa](docs/screenshots/ai-3-2.png)
<p align="center"><b>3-2 Tháp lửa</b>: AI chắc chắn 100% sẽ "lấy đà nhảy xa"</p>

### Tự chơi và đua với AI

Bạn điều khiển robot xanh. Robot vàng mờ là bóng ma chạy lại đúng đường mà AI đã chơi. Hai thanh tiến độ cho biết ai đang dẫn.

![Đua với AI](docs/screenshots/play-race.png)

### Hành trình học

Biểu đồ số màn qua được theo thời gian train, tỉ lệ chạm cờ của từng màn, và cùng màn 3-2 ở các phút 44, 54, 64, 120.

![Hành trình học](docs/screenshots/journey.png)

### Hiểu sâu: AI học thế nào

**Vòng lặp huấn luyện**

![Sơ đồ huấn luyện](docs/screenshots/deep-pipeline.png)

**AI nhìn thấy gì**: 7 lớp lưới 24×40 ô (đất, gai và lửa, quái, sàn di chuyển, xu, lò xo, cờ), cộng thêm 6 con số về tốc độ, trạng thái và thời gian.

![AI nhìn gì](docs/screenshots/deep-what-it-sees.png)

**16 bộ lọc của lớp tích chập đầu tiên** mà model đã học. Màu xanh là trọng số khuyến khích, màu đỏ là trọng số kìm lại.

![Bộ lọc CNN](docs/screenshots/deep-filters.png)

**Xem mạng tính từng bước**: bản đồ đặc trưng của 2 lớp tích chập, 256 nơ-ron ẩn và xác suất đầu ra, cập nhật theo từng nước đi.

![Bên trong mạng](docs/screenshots/deep-layers.png)

**Buổi train 2 giờ**: 11,6 triệu bước chơi, khoảng 2.826 vòng cập nhật PPO. Model qua đủ 8/8 màn lần đầu ở phút 62.

![Buổi train](docs/screenshots/deep-training.png)

---

## Thuộc loại nào trong Machine Learning?

| Tiêu chí | Thuộc loại |
|---|---|
| Kiểu học | **Học tăng cường (Reinforcement Learning)**: không có dữ liệu gán nhãn; agent tự thử, nhận thưởng hoặc phạt từ game và chỉnh dần chính sách |
| Thuật toán | **PPO**, kiểu actor-critic: actor chọn hành động, critic ước lượng giá trị tình huống |
| Mạng nơ-ron | **CNN** nhỏ (2 lớp tích chập, 1 lớp ẩn 256 nơ-ron), viết bằng PyTorch |
| Kỹ thuật thêm | Môi trường chạy song song (16 game), curriculum learning, thiết kế hàm thưởng (reward shaping) |

## Kết quả (`make verify`)

Mỗi màn chạy 10 lần từ điểm xuất phát lệch (dịch 0–2 ô, chờ 0–30 khung hình), chọn hành động chắc nhất:

| Màn | Tên | Qua | Đứng khựng dài nhất (bước) | Đổi hướng /40 bước | Số bước |
|---|---|---|---|---|---|
| 1-1 | Đồng cỏ xanh | 10/10 | 1 | 0 | 204 |
| 1-2 | Đồi gió | 10/10 | 3 | 0 | 230 |
| 1-3 | Bậc thang mây | 10/10 | 0 | 0 | 249 |
| 2-1 | Cửa hang | 10/10 | 0 | 0 | 248 |
| 2-2 | Sông ngầm | 10/10 | 0 | 0 | 285 |
| 2-3 | Hang pha lê | 10/10 | 0 | 0 | 318 |
| 3-1 | Cổng lâu đài | 10/10 | 3 | 0 | 268 |
| 3-2 | Tháp lửa | 10/10 | 4 | 0 | 342 |

**8/8 màn.** Không màn nào phải nới cho dễ (xem `levels/CHANGELOG.md`). Model qua 8/8 lần đầu ở phút 62.

## Chạy

```bash
brew install --cask miniforge     # nếu chưa có conda
make setup                        # tạo env "hopbot" + cài web
make dev                          # xem trực tiếp: http://localhost:5174
make verify                       # chấm 8 màn
make static                       # ghi lại các lần AI chơi + build site tĩnh vào site/
make train MINUTES=120            # train lại từ đầu (ARGS="--resume" để train tiếp)
make test                         # pytest + vitest
```

CLI: `python play.py 2-3`, `python play.py 3-2 --record a.mp4`, `python play.py --all`.
Theo dõi train: `tensorboard --logdir runs`.

## Tự chơi và đua với AI

Trên trang web, chọn tab **"Tự chơi và đua với AI"**: `←`/`→` (hoặc A/D) đi, `Space`/`↑` nhảy (giữ lâu nhảy cao),
`Shift` chạy, `R` chơi lại; điện thoại có nút cảm ứng. Bóng ma vàng mờ chạy lại đúng đường AI đã chơi; về đích sẽ thấy
bạn nhanh/chậm hơn AI bao nhiêu giây, kỷ lục lưu trong trình duyệt.

Game chạy hoàn toàn trong trình duyệt nhờ `web/src/game/engine.ts`, bản TypeScript của `hopbot/engine.py`.
`scripts/export_parity.py` xuất trạng thái từng bước của engine Python (lời giải tự động + lần chơi của AI, cả 8 màn);
test `web/src/game/engine.test.ts` bắt bản TypeScript phải khớp từng bước.

## Đồ hoạ và âm thanh

Mọi chế độ (xem AI trực tiếp, bản ghi, tự chơi, Hành trình học) đều chạy engine TypeScript và vẽ bằng canvas trong trình
duyệt (`web/src/game/render.ts`): nền nhiều lớp parallax cho từng thế giới, robot có hoạt ảnh, hạt bụi/xu/pháo giấy,
camera êm 60 khung hình/giây. Bản ghi tĩnh chỉ là chuỗi hành động của AI, không có video.

Âm thanh 8-bit được tạo trực tiếp bằng Web Audio (`web/src/game/audio.ts`), không dùng file âm thanh: hiệu ứng nhảy, xu,
đạp quái, lò xo, chết, về đích, đếm ngược, và nhạc nền riêng cho mỗi thế giới. Nút bật/tắt và âm lượng ở đầu trang
(mặc định: bật hiệu ứng, tắt nhạc nền).

## Hiểu sâu

Trang web có mục **"Hiểu sâu: AI học thế nào"** (`#hieu-sau`): 10 chương về quá trình làm, phần cứng/CPU, game, quan sát,
bên trong mạng CNN (16 bộ lọc thật, bản đồ đặc trưng từng bước), PPO với công thức và ví dụ số, buổi train 2 giờ, CNN so với
Transformer, và từ điển. Model thật chạy ngay trong trình duyệt (`web/src/game/nn.ts`, trọng số xuất bởi
`scripts/export_deepdive.py`); test `nn.test.ts` bắt nó cho ra đúng từng nước đi như PyTorch.

## Cách hoạt động

- **Game** (`hopbot/engine.py`): vật lý số nguyên 60 Hz, xác định hoàn toàn. Màn là file ASCII trong `levels/`.
  `hopbot/solver.py` chứng minh mọi màn qua được bằng đúng 7 nút của agent và đo độ khó tối thiểu.
- **Agent nhìn**: lưới 7 kênh × 24×40 ô (8 px) quanh robot + vận tốc, đứng/bay, thời gian, vị trí trong ô.
- **Hành động**: 7 tổ hợp nút, giữ 4 khung hình mỗi bước.
- **Thưởng**: tiến về cờ (+), xu, chạm cờ (+50), chết hoặc đứng yên 80 bước (−10), mỗi bước −0,01, đổi hướng −0,05.
- **PPO** (`hopbot/ppo.py`): 16 game song song, CNN nhỏ, curriculum mở màn mới khi các màn đã mở qua ≥ 70%,
  màn hay hỏng được luyện nhiều hơn. ~1.650 bước/giây, 11,6 triệu bước trong 2 giờ.

## Cấu trúc

```
hopbot/      engine, levels, solver, env, render, model, ppo, player
levels/      8 màn ASCII + CHANGELOG
server/      FastAPI: /api/levels, WebSocket /ws/play/{id}
scripts/     verify, build_static, build_journey, bench_*
web/         React + TypeScript + Vite
trained_models/hopbot.pt
```

Game, màn và hình vẽ đều tự làm (không ROM, không tài sản có bản quyền).
