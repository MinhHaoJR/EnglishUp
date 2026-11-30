# Kế hoạch "Vừa học vừa chơi" cho EnglishUp

Cập nhật: 28/11/2026. Trạng thái: **kế hoạch, chưa làm**. Ước lượng tính theo **ngày công** của một người làm đồ án, có AI hỗ trợ (Claude làm server và dữ liệu, Antigravity làm giao diện và kiểm thử, như cách phân việc hiện nay).

## 1. Mục tiêu

Biến việc luyện tập thành một thế giới nhỏ người học muốn quay lại mỗi ngày, mà **phần thưởng luôn đến từ việc học thật**:

- **Vườn từ vựng**: mỗi từ là một cây, lớn lên theo lịch ôn (SRS).
- **Bạn bè**: kết bạn, tham quan vườn của nhau, thả cảm xúc, tặng quà.
- **Phòng của Tom**: trang trí, chăm Tom bằng mục tiêu học mỗi ngày.
- **Đảo kỹ năng**: 6 công trình ứng với 6 kỹ năng, nâng cấp bằng vật liệu từ đúng kỹ năng đó.
- **Nhiệm vụ và trùm tuần**: mở rộng trò đua 60 giây.

Cho đồ án, phần này còn tạo số liệu đo được: tỉ lệ ôn từ đúng hạn, số ngày học, mức cân bằng giữa các kỹ năng, trước và sau khi có game.

## 2. Nguyên tắc (áp dụng cho mọi giai đoạn)

1. **Server tính phần thưởng.** Xu, vật phẩm và vật liệu được tính trên server từ nhật ký làm bài (`Attempts`) và lịch ôn đã đồng bộ, giống cách điểm thưởng (`PointLedger`) đang làm. Trình duyệt chỉ hiển thị. Học offline vẫn được thưởng sau khi đồng bộ.
2. **Thưởng theo chất lượng, không theo số lần.** Bài đúng trình độ hoặc khó hơn được nhiều hơn; bài quá dễ hay làm lại trong ngày giảm dần; có mức trần mỗi ngày.
3. **Không bán gì, không phạt nặng.** Không nạp tiền, không "mất chuỗi là mất đồ". Bỏ một ngày thì cây chỉ héo nhẹ và hồi lại khi ôn.
4. **Không ai làm thay việc học của người khác.** Bạn bè không tưới hộ, không thu hoạch hộ, không sửa dữ liệu học của nhau.
5. **An toàn cho mọi lứa tuổi.** Không có nhắn tin tự do. Bạn bè chỉ tương tác bằng cảm xúc và nhãn dán có sẵn. Có chặn và báo cáo.
6. **Riêng tư mặc định.** Kết bạn bằng mã, không lộ email. Người học tự chọn ai được xem vườn, và có hiện tên từ trên cây hay không.
7. **Giữ quy ước dự án.** Song ngữ Việt/Anh, điều khiển bằng bàn phím, hình nguyên bản (SVG cùng phong cách Tom), không lưu âm thanh, thêm kho đồng bộ thì thêm trường phiên bản trong `sync.ts` và đăng ký trong danh sách kho của server.

## 3. Nền tảng chung: ví xu và kho đồ (giai đoạn 0)

| Thành phần        | Nội dung                                                                                                                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Xu (coin)         | Sổ ghi `CoinLedger` (UserId, Amount, Reason, SourceId, At), giống `PointLedger`. Số dư = tổng sổ. Mỗi nguồn thưởng có khoá chống trùng (`Reason` + `SourceId`) để đồng bộ lại không cộng hai lần |
| Kho đồ            | `InventoryEntry` (UserId, ItemId, Delta, Reason, At); tồn kho = tổng Delta theo ItemId                                                                                                           |
| Danh mục vật phẩm | `src/data/items.json` (id, tên vi/en, loại, giá xu, hiếm, hình SVG), kiểm tra bằng Zod lúc khởi động như các tệp dữ liệu khác; server đọc cùng tệp                                               |
| Bảng thưởng       | `Rewards.cs`: quy đổi lần làm bài thành xu, vật liệu, hạt giống theo kỹ năng, độ khó so với trình độ, đúng/sai, lần đầu hay ôn lại; mức trần mỗi ngày                                            |
| API               | `GET /api/game/wallet` (xu, kho), `POST /api/game/claim` (nhận phần thưởng mới từ các lần làm bài đã đồng bộ)                                                                                    |
| Giao diện         | Thanh xu và túi đồ ở đầu trang; trang "Túi đồ"                                                                                                                                                   |

## 4. Giai đoạn 1: Vườn từ vựng

**Cách chơi**

- Mỗi từ đang học (đã có trong kho `reviews`) là một cây. Từ mới là hạt giống.
- Ôn đúng hạn là tưới nước; cây lớn theo mức SRS: hạt, mầm, cây non, ra hoa, kết trái.
- Quá hạn ôn thì cây héo dần (3 mức), ôn lại là hồi phục. Không có cây chết.
- Mỗi **luống là một chủ đề** (79 chủ đề). Trồng đủ 20 từ của một nhóm thì mở luống tiếp theo, khớp với các nhóm 20 từ đang có.
- Cây kết trái cho **thu hoạch**: xu và hạt giống hiếm (dùng để đổi đồ trang trí vườn).
- Trang trí: đặt hàng rào, đèn, bảng tên lên ô lưới của vườn.

**Kỹ thuật**

- Trạng thái cây **tính từ `reviews`** (mức SRS, hạn ôn), không lưu riêng, nên luôn đúng với việc học thật và dựng lại được cho người khác xem.
- Bố cục trang trí: bảng `GardenLayout` (UserId, Json, Version) trên server; hoặc thêm kho đồng bộ `garden` để chỉnh offline.
- API: `GET /api/garden` (vườn của mình), `PUT /api/garden/layout`, `POST /api/garden/harvest`.
- Giao diện: trang `/garden` dạng lưới isometric nhẹ bằng SVG/CSS, không thư viện game. Bấm vào cây thì hiện từ, nghĩa, nút "Ôn ngay". Từ quá hạn được làm nổi lên để ôn. Có phiên bản danh sách cho trình đọc màn hình.

**Đo hiệu quả**: tỉ lệ ôn đúng hạn và số từ đạt "kết trái", so 2 tuần trước và sau.

## 5. Giai đoạn 2: Bạn bè và tham quan vườn

**Kết bạn**

- Mỗi người có **mã bạn bè** 8 ký tự (ví dụ `TOM-7K2P`) trong hồ sơ, kèm link mời `/friends/add/TOM-7K2P`. Không tìm bằng email.
- Lời mời: gửi, chấp nhận, từ chối, huỷ. Huỷ kết bạn. Chặn: người bị chặn không gửi lời mời và không xem vườn được.
- Giới hạn: tối đa 100 bạn, 20 lời mời mỗi ngày, có giới hạn tần suất như các API khác.
- Danh sách bạn: tên hiển thị, cấp (A1–C2), Tom của họ, lần học gần nhất ("hôm nay", "3 ngày trước").

**Tham quan vườn**

- Trang `/garden/:mã` chỉ xem: luống, cây, đồ trang trí của bạn; nút về vườn mình.
- **Cài đặt riêng tư** trong hồ sơ: ai xem được vườn (bạn bè / không ai), có hiện tên từ trên cây không (mặc định chỉ hiện chủ đề và số cây, không hiện từ).
- Tương tác, **không ảnh hưởng việc học của bạn**:
  - Thả cảm xúc (6 biểu tượng có sẵn), mỗi vườn 1 lần mỗi ngày. Chủ vườn thấy "5 người ghé thăm hôm nay".
  - Tặng quà: tặng 1 vật phẩm trang trí từ túi đồ của mình (tối đa 3 lần mỗi ngày). Người tặng mất món đó, người nhận được món đó. Quà không đổi được thành xu và không tính điểm xếp hạng, để không ai lập tài khoản phụ để "nuôi" tài khoản chính.
  - Nhãn dán lời chúc có sẵn ("Học tốt nhé!", "Vườn đẹp quá!"), không gõ chữ tự do.
- Bảng tin bạn bè trong app: "Lan vừa thu hoạch 12 trái ở luống Travel", "Minh lên B1". Mỗi người tự tắt được.
- Bảng xếp hạng thêm thẻ **"Bạn bè"** bên cạnh "Tuần" và "Tất cả".

**Kỹ thuật**

- Bảng: `Friendships` (UserLowId, UserHighId, Status, RequestedBy, CreatedAt, AcceptedAt; khoá duy nhất theo cặp), `Blocks` (UserId, BlockedId), `GardenReactions` (VisitorId, OwnerId, Day, Kind; duy nhất theo người, vườn và ngày), `Gifts` (FromId, ToId, ItemId, At), cột `FriendCode` và các tuỳ chọn riêng tư trong `LearnerProfile`.
- API: `GET/POST/DELETE /api/friends`, `POST /api/friends/requests/{id}/accept|decline`, `POST /api/friends/block`, `GET /api/friends/{code}/garden`, `POST /api/friends/{code}/react`, `POST /api/friends/{code}/gift`, `GET /api/friends/feed`.
- Server luôn kiểm tra quan hệ bạn bè và chặn trước khi trả vườn của người khác; vườn được dựng từ `reviews` của họ (chỉ đọc).
- Admin: trang quản trị thêm xem báo cáo, ẩn hồ sơ (đã có ẩn khỏi bảng xếp hạng), xoá quan hệ.
- Thông báo trong app (biểu tượng chuông); không gửi email hay thông báo đẩy.

## 6. Giai đoạn 3: Phòng của Tom

- Tom có thanh năng lượng, đầy lên khi đạt **mục tiêu phút học mỗi ngày** đã chọn lúc bắt đầu (`dailyMinutes`). Ngày không học Tom chỉ ngủ.
- Đồ ăn và đồ chơi cho Tom từ phần thưởng làm bài; nội thất, trang phục mua bằng xu.
- **Cấp của Tom = trình độ thật** (kết quả kiểm tra A1–C2), không mua được.
- Bạn bè ghé phòng Tom của nhau như ghé vườn (cùng quyền riêng tư).
- Kỹ thuật: bảng `TomRoom` (UserId, Json, Version); hình Tom và đồ đạc bằng SVG nguyên bản.

## 7. Giai đoạn 4: Đảo kỹ năng

| Kỹ năng  | Công trình     | Vật liệu nhận được từ         |
| -------- | -------------- | ----------------------------- |
| Đọc      | Thư viện       | Bài đọc                       |
| Nghe     | Đài phát thanh | Bài nghe, chính tả            |
| Nói      | Sân khấu       | Bài nói                       |
| Viết     | Bưu điện       | Bài viết (kể cả chấm bằng AI) |
| Ngữ pháp | Xưởng          | Câu hỏi ngữ pháp, các thì     |
| Từ vựng  | Vườn           | Thu hoạch vườn (giai đoạn 1)  |

- Nâng cấp công trình cần vật liệu của đúng kỹ năng đó, nên người học phải luyện đều.
- **Lộ trình học thành bản đồ**: xong một chặng (A2 → B1) thì mở một vùng đất mới.
- Kỹ thuật: bảng `IslandState` (UserId, BuildingLevels Json, Version); API `GET /api/island`, `POST /api/island/upgrade`.

## 8. Giai đoạn 5: Nhiệm vụ và trùm tuần

- Nhiệm vụ ngày (3 việc nhỏ, ví dụ "đúng 10 câu thì quá khứ", "ôn 15 từ đến hạn"), nhiệm vụ tuần.
- Trùm tuần trong trò đua 60 giây: một bộ câu khó theo chủ đề của tuần; thắng được vật liệu hiếm. Có thể thách đấu bạn bè (so điểm, không chơi trực tiếp).
- Kỹ thuật: `Quests.cs` sinh nhiệm vụ từ dữ liệu bài học, chấm từ `Attempts`; mở rộng `Game.cs`.

## 9. Ước lượng thời gian

| Giai đoạn                                   | Server (Claude) | Giao diện + hình (Antigravity) | Kiểm thử, cân bằng |                      Tổng (ngày công) |
| ------------------------------------------- | --------------: | -----------------------------: | -----------------: | ------------------------------------: |
| 0. Ví xu, kho đồ, bảng thưởng               |             2–3 |                            1–2 |                  1 |                               **4–6** |
| 1. Vườn từ vựng                             |             2–3 |                            4–5 |                1–2 |                              **7–10** |
| 2. Bạn bè + tham quan vườn                  |             3–4 |                            3–4 |                1–2 |                              **7–10** |
| 3. Phòng của Tom                            |             1–2 |                            3–4 |                  1 |                               **5–7** |
| 4. Đảo kỹ năng                              |             2–3 |                            4–5 |                1–2 |                              **7–10** |
| 5. Nhiệm vụ, trùm tuần                      |               2 |                              2 |                  1 |                                 **5** |
| 6. Đo hiệu quả cho đồ án, sửa lỗi, tài liệu |               1 |                              1 |                2–3 |                               **4–5** |
| **Cộng**                                    |                 |                                |                    | **39–53 ngày công, khoảng 8–11 tuần** |

**Bản tối thiểu để kịp bảo vệ** (nếu thời gian gấp): giai đoạn 0, 1 và 2, khoảng **18–26 ngày công (4–5 tuần)**. Đã đủ "vừa học vừa chơi", có bạn bè, và có số liệu đo được.

Những điều làm thời gian dài ra:

- **Hình ảnh** là rủi ro lớn nhất: cây theo 5 mức × nhiều loại, đồ trang trí, phòng Tom, công trình. Bộ hình tối giản (một kiểu cây đổi màu theo chủ đề) tiết kiệm 3–5 ngày.
- Cân bằng phần thưởng cần chạy thử vài ngày với người học thật.
- Máy hiện đang thiếu RAM nên chạy test và build chậm (mỗi lượt kiểm tra đầy đủ mất 30–60 phút).
- Song song với kế hoạch đưa lên Vercel (`docs/plans/DEPLOY-VERCEL.md`): bạn bè chỉ có ý nghĩa khi app đã có bản online.

## 9b. Lịch theo tuần (một kế hoạch chung cho game và bạn bè)

Tính 5 ngày công mỗi tuần, lấy mức giữa của ước lượng. Mỗi tuần kết thúc bằng một bản chạy được.

| Tuần | Việc                                                                                                                             | Xong khi                                                                                 |
| ---- | -------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 1    | **Giai đoạn 0**: ví xu, kho đồ, danh mục vật phẩm, bảng thưởng; thanh xu và túi đồ                                               | Làm bài xong thấy xu tăng; đồng bộ lại không cộng trùng                                  |
| 2–3  | **Giai đoạn 1**: vườn từ vựng (cây theo lịch ôn, luống theo chủ đề, héo khi quá hạn, thu hoạch, trang trí)                       | Ôn từ thì cây lớn; quá hạn thì héo; thu hoạch ra xu và hạt giống                         |
| 4–5  | **Giai đoạn 2**: mã bạn bè, lời mời, chặn, quyền riêng tư; tham quan vườn, thả cảm xúc, tặng quà, bảng tin, bảng xếp hạng bạn bè | Hai tài khoản kết bạn, ghé vườn nhau, tặng quà; người lạ và người bị chặn không xem được |
| —    | **Mốc tối thiểu cho buổi bảo vệ** (hết tuần 5)                                                                                   | Đã có học mà chơi + bạn bè + số liệu đo                                                  |
| 6–7  | **Giai đoạn 3**: phòng của Tom (năng lượng theo mục tiêu ngày, đồ ăn, nội thất, cấp theo trình độ); bạn bè ghé phòng Tom         | Đạt mục tiêu ngày thì Tom đầy năng lượng; mua và đặt đồ được                             |
| 7–9  | **Giai đoạn 4**: đảo kỹ năng (6 công trình, vật liệu theo kỹ năng, bản đồ mở theo lộ trình)                                      | Nâng cấp công trình bằng vật liệu đúng kỹ năng; xong chặng thì mở vùng mới               |
| 10   | **Giai đoạn 5**: nhiệm vụ ngày/tuần, trùm tuần trong trò đua 60 giây, thách đấu bạn bè                                           | Nhiệm vụ tự sinh và tự chấm từ bài làm                                                   |
| 11   | **Giai đoạn 6**: đo hiệu quả (trước/sau), cân bằng phần thưởng, sửa lỗi, tài liệu cho đồ án                                      | Có bảng số liệu và báo cáo                                                               |

Phụ thuộc: giai đoạn 0 phải xong trước mọi giai đoạn khác (mọi phần thưởng đi qua ví và kho đồ). Giai đoạn 2 cần giai đoạn 1 (tham quan vườn) và cần app có bản online để hai người ở hai máy kết bạn được. Giai đoạn 3 và 4 có thể đổi chỗ cho nhau. Giai đoạn 5 dùng vật liệu của giai đoạn 4.

## 10. Thứ tự làm và tiêu chí xong

1. Giai đoạn 0 → 1 → 2 → 3 → 4 → 5 → 6. Mỗi giai đoạn là một mốc: commit riêng, đủ 4 lệnh kiểm tra client và `dotnet test` đạt (theo `AGENTS.md`).
2. Mỗi giai đoạn xong khi:
   - phần thưởng do server tính và có test chống cộng trùng khi đồng bộ lại;
   - dùng được offline rồi đồng bộ đúng;
   - song ngữ, dùng được bằng bàn phím, không tràn ngang ở 320 px, sáng/tối đều rõ;
   - sao lưu và khôi phục dữ liệu học không mất gì (dữ liệu game nằm ở server; dữ liệu học vẫn ở Dexie);
   - riêng giai đoạn 2: test cho chặn, riêng tư, không xem được vườn khi chưa là bạn, giới hạn lời mời và quà.

## 11. Cần bạn quyết định trước khi bắt đầu

- Làm đủ 6 giai đoạn hay bản tối thiểu (0–2) trước.
- Mức chi tiết của hình ảnh (tối giản hay nhiều kiểu cây).
- Có hiện tên từ trên cây khi bạn bè xem không (đề xuất: mặc định không).
- Tên gọi trong app (ví dụ "Vườn chữ", "Đảo EnglishUp").
