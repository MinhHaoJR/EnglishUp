# Bộ dữ liệu mẫu nhập hàng loạt (Bulk Import)

Thư mục này chứa các tệp mẫu để kiểm thử tính năng nhập hàng loạt trong trình quản lý học liệu của EnglishUp. Các tệp CSV và bảng dùng dấu ` | ` để ngăn cách nhiều giá trị trong một ô dạng danh sách (`examples`, `en`, `vi`, `options`).

## Danh sách tệp

1. **`vocab.csv`** — Tệp CSV mã hoá UTF-8 cho loại nội dung `word` (`word,ipa,pos,meaning,definition,examples,level,topic`), gồm 12 dòng dữ liệu:
   - **Dòng dữ liệu hợp lệ mới (6 dòng):** dòng 1 (`boarding pass`), dòng 2 (`mentor`), dòng 3 (`syllabus`), dòng 5 (`burnout`), dòng 7 (`reforestation`), dòng 10 (`wellness`).
   - **Trùng với từ đã có trong ứng dụng (3 dòng):**
     - Dòng dữ liệu 4 (dòng 5 của tệp): `passport`
     - Dòng dữ liệu 6 (dòng 7 của tệp): `career`
     - Dòng dữ liệu 9 (dòng 10 của tệp): `climate change`
   - **Trùng lặp trong cùng tệp, khác chữ hoa/thường (2 dòng):**
     - Dòng dữ liệu 8 (dòng 9 của tệp): `Boarding Pass` — lặp lại dòng dữ liệu 1 (`boarding pass`)
     - Dòng dữ liệu 11 (dòng 12 của tệp): `MENTOR` — lặp lại dòng dữ liệu 2 (`mentor`)
   - **Không hợp lệ (1 dòng):**
     - Dòng dữ liệu 12 (dòng 13 của tệp): `insomnia` — để trống cột `meaning`.

2. **`vocab-lines.docx`** — Tệp Word gồm 15 đoạn văn bản theo dạng `Từ: nghĩa tiếng Việt` thuộc các chủ đề giáo dục, xã hội và môi trường:
   - **Có 2 dòng dạng `Từ = từ gợi ý/đồng nghĩa: nghĩa`:**
     - Dòng 2: `Tuition = course fee: học phí`
     - Dòng 9: `Afforestation = tree planting: trồng rừng mới`
   - **Trùng với từ đã có trong ứng dụng (3 dòng):**
     - Dòng 3: `Passport: hộ chiếu`
     - Dòng 7: `Career: sự nghiệp`
     - Dòng 12: `Flood: lũ lụt`
   - **Trùng lặp trong cùng tệp (1 dòng):**
     - Dòng 13: `Urbanization: quá trình đô thị hóa` — lặp lại dòng 4.

3. **`vocab-table.docx`** — Tệp Word chứa 1 bảng duy nhất với hàng tiêu đề `word | meaning | pos | level | topic | definition | examples` và 6 hàng dữ liệu hợp lệ đầy đủ các trường (`commute`, `layover`, `semester`, `smog`, `nutrition`, `telehealth`), không có dòng trùng lặp hay lỗi.

4. **`translation.csv`** — Tệp CSV cho loại nội dung `translation` (`level,topic,en,vi`), gồm 5 dòng dữ liệu:
   - **Hợp lệ mới (4 dòng):** dòng dữ liệu 1–4.
   - **Trùng lặp trong cùng tệp (1 dòng):** dòng dữ liệu 5 (dòng 6 của tệp) lặp lại nguyên văn dòng dữ liệu 2 (`Please send the meeting notes to everyone before noon.`).

5. **`structure.csv`** — Tệp CSV cho loại nội dung `structure` (`group,formula,meaning,example,key,options,translation`), gồm 5 dòng dữ liệu:
   - **Hợp lệ mới (4 dòng):** dòng dữ liệu 1–4.
   - **Trùng lặp trong cùng tệp (1 dòng):** dòng dữ liệu 5 (dòng 6 của tệp) lặp lại nguyên văn dòng dữ liệu 2 (`Promise + to-V`).

6. **`make_docx.py`** — Script Python thuần thư viện chuẩn (`zipfile`, `xml.sax.saxutils`) dùng để tạo `vocab-lines.docx` và `vocab-table.docx`.
