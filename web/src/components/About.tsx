import { Pipeline } from "./Pipeline";

export function About() {
  return (
    <section className="about">
      <h2>Nó học như thế nào?</h2>
      <Pipeline />
      <div className="about-cols">
        <div>
          <h3>Nó nhìn thấy gì</h3>
          <p>
            Không phải ảnh màu như bạn thấy. Mỗi bước, HopBot nhận một tấm lưới 24×40 ô quanh mình: chỗ nào là đất, gai,
            lửa, quái, sàn di chuyển, lò xo, xu, cờ. Thêm tốc độ, đang đứng hay đang bay, và còn bao nhiêu thời gian.
          </p>
        </div>
        <div>
          <h3>Nó quyết định thế nào</h3>
          <p>
            Mạng nơ-ron cho ra xác suất của 7 hành động (các thanh bên cạnh) và chọn hành động chắc nhất. Cùng mạng đó
            đoán tình huống tốt đến đâu: đó là đường giá trị.
          </p>
        </div>
        <div>
          <h3>Nó học ra sao</h3>
          <p>
            16 bản HopBot chơi song song từ các điểm xuất phát lệch nhau. Tiến về cờ được thưởng, chết hay đứng yên bị
            phạt. PPO chỉnh mạng từng chút một để hành động tốt được chọn nhiều hơn. Màn mới chỉ mở khi màn trước đã qua
            được thường xuyên.
          </p>
        </div>
      </div>
      <p className="credit">
        Game, màn chơi và hình vẽ đều tự làm. Cách tổ chức demo dựa trên dự án Mario A3C; thuật toán theo bài báo{" "}
        <em>Proximal Policy Optimization Algorithms</em> (Schulman và cộng sự, 2017).
      </p>
    </section>
  );
}
