# Các bước đưa EnglishUp lên mạng

Danh sách làm theo thứ tự. Mỗi bước có người làm, việc cụ thể và dấu hiệu xong. Cấu hình chi tiết, biến môi trường và rủi ro nằm trong [DEPLOY-VERCEL.md](DEPLOY-VERCEL.md).

Ký hiệu: ☑ xong, ◐ đang làm, ☐ chưa làm. "Bạn" là chủ dự án; Claude không tạo tài khoản và không nhập mật khẩu hay khoá bí mật thay bạn.

## Bước 0. Commit, đẩy lên GitHub, kiểm thử

- Người làm: Claude, Antigravity
- ☑ Commit và đẩy lên `github.com/MinhHaoJR/EnglishUp`, nhánh `master` (30/11/2026, `526347a`).
- ☑ Chạy lại toàn bộ kiểm thử (30/11/2026): lint, typecheck, build đạt; `dotnet test` 186/186; `vitest` 320/322 khi chạy cả bộ, 2 test còn lại (`flows`, `vocabularyStudy`) chỉ trượt khi máy tải nặng và đạt khi chạy riêng. Lỗi chập chờn của `vocabularyStudy` có từ trước và sẽ được sửa ở bước 2.
- Xong khi: cả năm bước kiểm thử đạt.

## Bước 1. Chuẩn bị tài khoản (làm song song với bước 0–2)

- Người làm: bạn
- ☑ **Render**: vào `render.com` → Get Started → **đăng nhập bằng GitHub** (nút Google cũng được, nhưng khi tạo dịch vụ ở bước 5 vẫn phải nối GitHub). Khi Render xin quyền truy cập repo, chỉ chọn repo `EnglishUp`.
- ☑ **Vercel**: vào `vercel.com` → Sign Up → loại **Hobby** → **đăng nhập bằng GitHub**. Khi Vercel xin quyền, chỉ chọn repo `EnglishUp`.
- ☑ **Supabase**: mở project hiện có → nút **Connect** → mục **Session pooler** → giữ trang này để sao chép chuỗi kết nối ở bước 5. Không dán chuỗi này vào chat hay vào tệp nào trong repo.
- ☑ **Google Cloud Console** (tuỳ chọn, chỉ cần nếu muốn nút "Đăng nhập bằng Google"; máy bạn chưa lưu Client ID nên nút này đang tắt): mở `console.cloud.google.com`, **không** đăng ký gói dùng thử $300 (gói đó đòi thẻ). Tạo project `EnglishUp` → Google Auth Platform → Get started (Audience **External**) → Audience → giữ **Testing**, thêm Gmail của bạn (và Gmail sẽ dùng khi demo, tối đa 100) vào **Test users** → Clients → Create client loại **Web application**, Authorized JavaScript origins `http://localhost:5173` → sao chép **Client ID** (không dùng Client secret). Lưu trên máy: `dotnet user-secrets set "Authentication:Google:ClientId" "<Client ID>" --project server/EnglishUp.Api`.
- Xong khi: có tài khoản Render và Vercel gắn với GitHub, và mở được trang Session pooler của Supabase.

## Bước 2. Chuẩn bị mã cho bản online

- Người làm: Claude (server), Antigravity (giao diện, kiểm thử)
- ☑ Claude: `server/Dockerfile`, `.dockerignore`, `vercel.json` (trỏ tới `https://englishup-api-y7j3.onrender.com`).
- ☑ Claude: lưu khoá Data Protection vào Supabase ở môi trường Production (để người học không bị đăng xuất mỗi lần Render khởi động lại), migration `DataProtectionKeys` (chỉ thêm một bảng trống).
- ☑ Claude: đọc đúng địa chỉ IP người học sau proxy khi `ForwardedHeaders__Enabled=true`, gửi `Cache-Control: no-store` cho mọi phản hồi `/api` (trừ thư viện bài học), lệnh `migrate`; test `HostingTests`.
- ☑ Antigravity: khi bắt đầu luyện từ vựng, ẩn các tab thư viện ngay trước khi vẽ (`useLayoutEffect` cho `onActiveChange` trong `VocabularyPractice.tsx`), để không còn một khung hình lẫn lộn và test `vocabularyStudy` hết chập chờn.
- ☑ Antigravity: thêm dòng Riêng tư (trang Tài khoản) "trên bản online, câu trả lời Tom đọc to cũng được gửi tới Google để tạo giọng".
- ☑ Kiểm thử (30/11/2026): lint, typecheck, Prettier, build đạt; `vitest` 322/322 (cả bộ, `vocabularyStudy` đạt 3/3 lần chạy riêng); `dotnet test` 189/189. `dotnet publish -r linux-x64` (đúng lệnh trong Dockerfile) chạy được, có đủ 20 tệp bài học và thư viện ONNX cho Linux.
- ☐ (Tuỳ chọn) Chạy thử image Docker trên máy: cần mở Docker Desktop và tải khoảng 1 GB image của Microsoft. Có thể bỏ qua: Render sẽ build đúng Dockerfile này và báo lỗi trong log nếu có.
- Xong khi: kiểm thử đạt và container chạy được trên máy.

## Bước 3. Áp migration mới lên Supabase

Lưu ý: API trên máy bạn (chế độ Development) tự áp migration mỗi khi khởi động lại, nên khởi động lại API trên máy cũng sẽ tạo bảng này.

- Người làm: Claude, **khi bạn đồng ý** (thay đổi cấu trúc cơ sở dữ liệu thật)
- ☑ (30/11/2026, đã tạo bảng `DataProtectionKeys`) Từ `server/`: `dotnet run --project EnglishUp.Api -- migrate` (dùng chuỗi kết nối trong user-secrets của máy bạn).
- Xong khi: lệnh báo đã áp migration; API trên máy vẫn chạy bình thường.

## Bước 4. Commit và đẩy bước 2–3 lên GitHub

- Người làm: Claude
- ☐ Commit, đẩy lên `master`.
- Xong khi: GitHub có Dockerfile và các thay đổi server.

## Bước 5. Tạo API trên Render

- Người làm: bạn (Claude hướng dẫn trực tiếp)
- ☑ Render → **New** → **Web Service** → chọn repo `EnglishUp`.
- ☑ Language **Docker**, Dockerfile Path `server/Dockerfile`, Region **Singapore**, Instance Type **Free**, Health Check Path `/api/health`.
- ☑ Đặt tên dịch vụ **`englishup-api`**; Render thêm đuôi nên địa chỉ thật là `https://englishup-api-y7j3.onrender.com` (1/12/2026: `/api/health` trả `ok`, giọng Charon/Kore, thư viện bài học 4,8 MB).
- ☑ Nhập biến môi trường (bảng ở mục 4.3 của DEPLOY-VERCEL.md): `ASPNETCORE_ENVIRONMENT`, `ConnectionStrings__Default` (chuỗi Session pooler), `Gemini__ApiKey`, `Gemini__ApiKeys__0`, `Authentication__Google__ClientId`, `Tts__Provider=gemini`, `Gemini__VoiceModel`, `ForwardedHeaders__Enabled=true`.
- ☑ Advanced: Docker Build Context Directory `.`, Auto-Deploy **On Commit**, Build Filters → Included Paths `server/**` và `src/data/**` (sửa giao diện không làm Render build lại).
- ☑ Create Web Service, chờ build xong.
- Xong khi: mở `https://<tên>.onrender.com/api/health` thấy `{"status":"ok"}`. Gửi địa chỉ này cho Claude.

## Bước 6. Trỏ `vercel.json` tới Render

- Người làm: Claude
- ☑ Điền `https://<tên>.onrender.com` vào luật rewrite `/api`, commit, đẩy lên GitHub.
- Xong khi: GitHub có `vercel.json` với địa chỉ thật.

## Bước 7. Tạo ứng dụng web trên Vercel

- Người làm: bạn (Claude hướng dẫn trực tiếp)
- ☑ Vercel → **Add New** → **Project** → Import repo `EnglishUp`.
- ☑ Root Directory **`EnglishUp (root)`** (không chọn `server`), Framework **Vite**, Build `npm run build`, Output `dist`, không cần biến môi trường → **Deploy**.
- ☐ Project Settings → Git → **Ignored Build Step**: `git diff HEAD^ HEAD --quiet -- . ':!server' ':!docs' ':!scripts'`.
- ☑ 1/12/2026: địa chỉ `https://englishup-rose.vercel.app` (tên `englishup.vercel.app` đã có người dùng). Trang chủ, F5 ở `/vocabulary`, `/api/health` qua rewrite (`no-store`, không bị Vercel lưu đệm), thư viện bài học và giọng đọc đều đạt; `/assets` lưu đệm lâu dài, `sw.js` `no-cache`.
- Xong khi: mở `https://englishup-rose.vercel.app` thấy trang chào của EnglishUp và `https://<tên>.vercel.app/api/health` trả `{"status":"ok"}`.

## Bước 8. Cho phép đăng nhập Google trên tên miền mới

- Người làm: bạn
- ☐ Google Cloud Console → Credentials → OAuth client → **Authorized JavaScript origins** → thêm `https://englishup-rose.vercel.app` → Save.
- ☐ (Tuỳ chọn, để mọi Gmail đăng nhập được) Google Auth Platform → Branding: App home page `https://englishup-rose.vercel.app`, Privacy policy link, Authorized domains `englishup-rose.vercel.app` → Save → Audience → **Publish app**. Nút Publish bị khoá cho đến khi Branding có trang chủ và trang chính sách riêng tư công khai.
- Xong khi: nút "Đăng nhập bằng Google" trên bản online đăng nhập được (Google có thể mất vài phút để áp dụng).

## Bước 9. Kiểm tra bản online

- Người làm: bạn và Antigravity
- ☐ Làm theo danh sách ở mục 9 của DEPLOY-VERCEL.md: mở thẳng `/vocabulary` rồi F5, đăng ký và đăng nhập, làm bài và đồng bộ, hỏi Tom và nghe giọng nam/nữ, chấm viết, trang admin, khởi động lại Render mà vẫn còn đăng nhập, dùng offline, thử trên điện thoại.
- Xong khi: mọi mục đạt, hoặc lỗi đã được ghi lại để sửa.

## Bước 10. Tuỳ chọn sau khi chạy ổn

- ☐ Gắn tên miền riêng (Vercel → Domains), rồi thêm tên miền đó vào Google OAuth.
- ☐ Trước buổi demo: mở `/api/health` vài phút trước để đánh thức Render (bản miễn phí ngủ sau 15 phút không dùng).
