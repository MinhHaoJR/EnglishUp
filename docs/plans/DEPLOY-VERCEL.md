# Kế hoạch đưa EnglishUp lên mạng: Vercel + Render

Làm theo thứ tự trong [DEPLOY-STEPS.md](DEPLOY-STEPS.md); tệp này là tài liệu tham chiếu (cấu hình, biến môi trường, rủi ro).

Cập nhật: 28/11/2026. Trạng thái: **chưa triển khai**. Ký hiệu: ☑ đã xong, ☐ còn phải làm.

## 1. Các quyết định đã chốt

| Hạng mục                      | Quyết định                                                                                   |
| ----------------------------- | -------------------------------------------------------------------------------------------- |
| Ứng dụng web (Vite + React)   | **Vercel**, gói Hobby miễn phí. Root Directory = **`EnglishUp (root)`**, không chọn `server` |
| API ASP.NET Core 9            | **Render**, dịch vụ web miễn phí chạy bằng Docker, vùng Singapore (gần Việt Nam nhất)        |
| Cơ sở dữ liệu                 | **Supabase** hiện có, kết nối qua **session pooler** (IPv4)                                  |
| Giọng của Tom trên bản online | **Gemini** `gemini-3.8-flash-tts`: **Charon (nam, mặc định)** và **Kore (nữ)**               |
| Giọng của Tom trên máy bạn    | Giữ **Hải Đăng / Quỳnh Anh** (VieNeu), không đổi gì                                          |

Đã cân nhắc và loại:

| Phương án                                            | Lý do loại                                                                                                                               |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Chọn thư mục `server` làm Root Directory trên Vercel | Vercel không chạy .NET theo cách thông thường; ứng dụng web nằm ở thư mục gốc                                                            |
| Chạy API bằng runtime Container của Vercel           | Mỗi yêu cầu tối đa 300 giây, 2 GB RAM; API cần chạy liên tục (giới hạn tần suất lưu trong bộ nhớ, giọng đọc chạy nền)                    |
| Hugging Face Spaces (Docker)                         | Gói miễn phí không còn cho tạo Space dạng Docker                                                                                         |
| Chạy giọng VieNeu trên mạng                          | Cần khoảng 1,7 GB RAM; Render miễn phí chỉ có 512 MB                                                                                     |
| Giọng ElevenLabs                                     | Gói miễn phí 10.000 credit/tháng (khoảng 50 câu trả lời cho mọi người học), không có quyền thương mại, không dùng thư viện giọng qua API |

## 2. Kiến trúc khi chạy online

```
Trình duyệt ──► https://<tên>.vercel.app              Vercel: HTML, JS, CSS, ảnh, service worker
           └──► https://<tên>.vercel.app/api/...      Vercel rewrite (cùng tên miền)
                    └──► https://<tên>.onrender.com/api/...   Render: API ASP.NET Core (Docker)
                              ├──► Supabase PostgreSQL + pgvector (session pooler, IPv4)
                              └──► Gemini: trả lời, chấm viết, embedding, giọng đọc
```

Giữ đúng quy ước trong `AGENTS.md`:

- Trình duyệt chỉ gọi `/api` trên cùng tên miền. Rewrite của Vercel làm việc mà proxy Vite đang làm khi chạy trên máy, nên không cần CORS.
- Mọi khoá bí mật (Gemini, chuỗi kết nối Supabase) chỉ nằm trong biến môi trường của Render. Ứng dụng web không có khoá nào.
- Trình duyệt không bao giờ gọi thẳng Supabase.

## 3. Ứng dụng web trên Vercel

### 3.1 Tạo project

| Mục                   | Giá trị                                                                      |
| --------------------- | ---------------------------------------------------------------------------- |
| Root Directory        | **`EnglishUp (root)`** (dòng có biểu tượng Vite trong màn hình chọn thư mục) |
| Framework Preset      | Vite                                                                         |
| Install Command       | `npm ci`                                                                     |
| Build Command         | `npm run build` (chạy `tsc -b && vite build`)                                |
| Output Directory      | `dist`                                                                       |
| Node.js Version       | 20.x                                                                         |
| Environment Variables | Không cần                                                                    |

### 3.2 `vercel.json` (☐ tạo ở thư mục gốc)

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "rewrites": [
    { "source": "/api/:path*", "destination": "https://<tên>.onrender.com/api/:path*" },
    { "source": "/(.*)", "destination": "/index.html" }
  ],
  "headers": [
    {
      "source": "/api/(.*)",
      "headers": [{ "key": "x-vercel-enable-rewrite-caching", "value": "0" }]
    },
    {
      "source": "/assets/(.*)",
      "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }]
    },
    { "source": "/sw.js", "headers": [{ "key": "Cache-Control", "value": "no-cache" }] }
  ]
}
```

- Luật `/api` đứng trước, vì Vercel dùng luật khớp đầu tiên.
- Luật cuối trả `index.html` cho các đường dẫn như `/vocabulary`, `/assistant` để React Router xử lý; tệp tĩnh có thật (`/assets/…`, icon, `sw.js`) vẫn được trả nguyên. ☐ Cần thử: mở thẳng `/vocabulary` rồi F5, không được ra lỗi 404.
- Tắt lưu đệm rewrite cho `/api`: các project Vercel tạo từ 06/4/2026 lưu đệm phản hồi theo header của server đích. Tắt đi để Vercel không bao giờ giữ dữ liệu cá nhân. `/api/content` vẫn nhận 304 nhờ `ETag` (đã đo trên máy: 13 ms). ☐ Cần thử cách đặt header này có đúng tác dụng không.

### 3.3 Không build lại web khi chỉ sửa server

Project Settings → Git → **Ignored Build Step**:

```
git diff HEAD^ HEAD --quiet -- . ':!server' ':!docs' ':!scripts'
```

Lệnh trả về 0 (không có thay đổi ngoài `server/`, `docs/`, `scripts/`) thì Vercel bỏ qua lượt build.

## 4. API trên Render

### 4.1 `server/Dockerfile` (☐ tạo)

```dockerfile
# Build từ thư mục gốc của repo: API đọc dữ liệu bài học trong src/data khi build.
FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /repo
COPY server/EnglishUp.Api/EnglishUp.Api.csproj server/EnglishUp.Api/
RUN dotnet restore server/EnglishUp.Api/EnglishUp.Api.csproj
COPY server/EnglishUp.Api/ server/EnglishUp.Api/
COPY src/data/ src/data/
RUN dotnet publish server/EnglishUp.Api -c Release -o /app --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:9.0
WORKDIR /app
COPY --from=build /app .
# Render gửi yêu cầu tới cổng PORT, mặc định 10000; ảnh aspnet mặc định nghe 8080.
ENV ASPNETCORE_HTTP_PORTS=10000
EXPOSE 10000
ENTRYPOINT ["dotnet", "EnglishUp.Api.dll"]
```

`.dockerignore` (☐ tạo ở thư mục gốc): bỏ `node_modules`, `dist`, `.git`, `server/tools`, `server/**/bin`, `server/**/obj`, `server/EnglishUp.Api.Tests`, `docs`, `scripts`, `public`. Giữ lại `src/data`.

Máy bạn có Docker (29.3.1), nên build và chạy thử image trên máy trước khi đưa lên Render.

### 4.2 Tạo dịch vụ trên Render

| Mục               | Giá trị                                                                                |
| ----------------- | -------------------------------------------------------------------------------------- |
| Loại              | New → Web Service, chọn repo `MinhHaoJR/EnglishUp`                                     |
| Language          | Docker                                                                                 |
| Dockerfile Path   | `server/Dockerfile`                                                                    |
| Build context     | Thư mục gốc của repo (`.`)                                                             |
| Region            | Singapore (☐ xác nhận gói miễn phí có vùng này khi tạo; nếu không, chọn vùng gần nhất) |
| Instance Type     | Free                                                                                   |
| Health Check Path | `/api/health`                                                                          |
| Auto-Deploy       | Bật (mỗi lần push lên `master`)                                                        |

### 4.3 Biến môi trường trên Render (không bao giờ đưa vào git)

| Biến                                                                   | Giá trị                                                                                                                                                                                              |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ASPNETCORE_ENVIRONMENT`                                               | `Production`                                                                                                                                                                                         |
| `ConnectionStrings__Default`                                           | Chuỗi **Session pooler** của Supabase (Connect → Session pooler: `aws-…pooler.supabase.com`, cổng `5432`, user `postgres.<mã-project>`). Không dùng kết nối trực tiếp: ở gói miễn phí nó chỉ có IPv6 |
| `Gemini__ApiKey`, `Gemini__ApiKeys__0`                                 | Khoá Gemini (như trong user-secrets trên máy)                                                                                                                                                        |
| `Authentication__Google__ClientId`                                     | Client ID Google (tuỳ chọn: bỏ trống thì nút "Đăng nhập bằng Google" ẩn, đăng ký bằng email vẫn chạy)                                                                                                |
| `Tts__Provider`                                                        | `gemini`                                                                                                                                                                                             |
| `ForwardedHeaders__Enabled`                                            | `true` (đọc IP người học sau proxy Vercel và Render)                                                                                                                                                 |
| `Gemini__VoiceModel`                                                   | `gemini-3.8-flash-tts`                                                                                                                                                                               |
| `Gemini__BaseUrl` (khi vùng Render bị Google chặn vị trí)              | `https://englishup-rose.vercel.app/api/gemini` (chuyển tiếp qua Vercel Function vùng `iad1` US East)                                                                                                 |
| `Gemini__ProxySecret` (cùng giá trị `GEMINI_PROXY_SECRET` trên Vercel) | Chuỗi ngẫu nhiên bí mật để chỉ Render gọi được proxy `/api/gemini/*` trên Vercel                                                                                                                     |

## 5. Giọng đọc của Tom theo nơi chạy API

| Nơi chạy              | `Tts:Provider`      | Giọng                   | Nút chọn giọng trong Tom        |
| --------------------- | ------------------- | ----------------------- | ------------------------------- |
| Máy của bạn           | `vieneu` (mặc định) | Hải Đăng, Quỳnh Anh     | Hải Đăng (nam) / Quỳnh Anh (nữ) |
| Render (bản online)   | `gemini`            | Charon (mặc định), Kore | Giọng nam / Giọng nữ            |
| Không có giọng server | `none`              | Giọng của trình duyệt   | Ẩn                              |

- ☑ `GeminiVoice` (`server/EnglishUp.Api/GeminiVoice.cs`): gọi `streamGenerateContent` của mô hình giọng, chuyển tiếp PCM 16-bit, 24 kHz, đúng định dạng Tom đang phát. `Tts:Provider` chọn giọng; `/api/tts/status` trả thêm `voiceOptions` (id và tên hiển thị). Có test với dữ liệu giả.
- ☑ Đã thử thật câu trộn Việt–Anh: Charon có tiếng đầu sau 1,6 s, Kore sau 0,6 s; giọng được tạo nhanh hơn tốc độ đọc khoảng 3 lần. Bạn đã nghe và chọn dùng cả hai, Charon mặc định.
- ☑ Nút chọn giọng đọc `voiceOptions` từ server (28/11/2026): "Giọng nam / Giọng nữ" trên bản online, "Hải Đăng (nam) / Quỳnh Anh (nữ)" trên máy bạn; tự ẩn khi server không có giọng hoặc có dưới 2 giọng; giọng đã lưu mà server không có thì về giọng đầu tiên.
- ☐ Mục Riêng tư trong trang tài khoản: ghi thêm rằng câu trả lời của Tom được gửi tới Google để tạo giọng.
- Gemini hết hạn mức hoặc lỗi: Tom tự đọc bằng giọng trình duyệt và hiện thông báo giọng dự phòng (đã có sẵn).

## 6. Việc cần làm trước khi đưa lên

| Việc                                                                                                                                                                                                                                                               | Ai làm      | Trạng thái | Ước lượng  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- | ---------- | ---------- |
| Giọng Gemini, `Tts:Provider`, `voiceOptions`                                                                                                                                                                                                                       | Claude      | ☑          | —          |
| `vercel.json`, `server/Dockerfile`, `.dockerignore`                                                                                                                                                                                                                | Claude      | ☐          | 0,5 ngày   |
| Lưu khoá Data Protection vào Supabase. Token đăng nhập được ký bằng khoá này; trong container khoá mất mỗi lần khởi động lại, nên mọi người học sẽ bị đăng xuất. Cần thêm gói `Microsoft.AspNetCore.DataProtection.EntityFrameworkCore`, một bảng và một migration | Claude      | ☐          | 0,5–1 ngày |
| Đọc `X-Forwarded-For` / `X-Forwarded-Proto` sau proxy của Vercel và Render. Nếu không, mọi người học có chung một địa chỉ IP và giới hạn đăng ký (20 lần/giờ) tính chung cho cả server                                                                             | Claude      | ☐          | 0,5 ngày   |
| API gửi `Cache-Control: no-store` cho mọi phản hồi chứa dữ liệu cá nhân (trừ `/api/content`, vốn dùng `ETag`)                                                                                                                                                      | Claude      | ☐          | 0,25 ngày  |
| Lệnh `migrate` để chạy tay khi có migration mới. Bản online không tự chạy migration lúc khởi động                                                                                                                                                                  | Claude      | ☐          | 0,25 ngày  |
| Dòng Riêng tư về giọng đọc (nút chọn giọng theo `voiceOptions` đã xong)                                                                                                                                                                                            | Antigravity | ☐          | 0,25 ngày  |
| Tối ưu tốc độ chuyển trang, đo so sánh cùng lúc: mở app lần đầu 7,1 s → 3,4 s, trang Ngữ pháp 145 → 84 ms                                                                                                                                                          | Antigravity | ☑          | —          |
| Chạy đủ kiểm tra: `npm run lint`, `typecheck`, `test`, `build`, `dotnet test`; build và chạy thử image Docker trên máy                                                                                                                                             | Antigravity | ☐          | 0,5 ngày   |

## 7. Việc bạn cần tự làm

Claude không tạo tài khoản và không nhập mật khẩu hay khoá bí mật thay bạn. Những bước này bạn tự làm (Claude hướng dẫn từng bước khi tới lượt):

1. Duyệt commit và cho phép push lên GitHub (`MinhHaoJR/EnglishUp`). Vercel và Render đều lấy code từ đây.
2. **Supabase**: Connect → **Session pooler** → sao chép chuỗi kết nối.
3. **Render**: đăng nhập bằng GitHub → tạo dịch vụ theo mục 4.2 → nhập biến môi trường theo mục 4.3 → Create. Chờ build xong, mở `https://<tên>.onrender.com/api/health` phải thấy `{"status":"ok"}`. Gửi địa chỉ này cho Claude.
4. Claude điền địa chỉ Render vào `vercel.json`, commit; bạn cho phép push.
5. **Vercel**: Add New → Project → Import repo `EnglishUp` → cấu hình theo mục 3.1 → Deploy. Sau đó đặt Ignored Build Step (mục 3.3).
6. **Google Cloud Console** → APIs & Services → Credentials → OAuth client → **Authorized JavaScript origins**: thêm `https://<tên>.vercel.app`.

## 8. Thứ tự và ước lượng thời gian

| Bước | Việc                                                                                    | Thời gian                |
| ---- | --------------------------------------------------------------------------------------- | ------------------------ |
| 1    | Hoàn tất tốc độ chuyển trang (☑ xong 28/11/2026)                                        | —                        |
| 2    | Việc của Claude ở mục 6                                                                 | 2–2,5 ngày               |
| 3    | Việc của Antigravity ở mục 6, chạy đủ kiểm tra, thử image Docker                        | 1 ngày                   |
| 4    | Commit, push; tạo Render và nhập biến môi trường (bạn)                                  | 0,5 ngày (gồm chờ build) |
| 5    | Điền địa chỉ Render vào `vercel.json`, push; tạo Vercel; thêm tên miền vào Google OAuth | 0,5 ngày                 |
| 6    | Kiểm tra bản online theo mục 9, sửa lỗi phát sinh                                       | 1 ngày                   |
|      | **Tổng**                                                                                | **khoảng 5–6 ngày công** |

Bước 2 và 3 chạy song song được (Claude làm server, Antigravity làm giao diện), nên lịch thực tế có thể ngắn hơn.

## 9. Kiểm tra trên bản online

- ☐ Mở thẳng `https://<tên>.vercel.app/vocabulary` rồi F5: không bị 404.
- ☐ `https://<tên>.vercel.app/api/health` trả `{"status":"ok"}` (đi qua rewrite).
- ☐ Đăng ký, đăng nhập bằng email và bằng Google.
- ☐ Làm một bài, đồng bộ; đăng nhập trên máy khác thấy đúng dữ liệu.
- ☐ Hỏi Tom: câu trả lời đến trong khoảng 1–2 giây. Bấm Nghe: mặc định giọng nam, đổi được sang giọng nữ. Xem tiếng có phát dần (rewrite chuyển tiếp dần) hay phải chờ tạo xong cả câu.
- ☐ Chấm bài viết, bảng xếp hạng, trang admin, nhập hàng loạt.
- ☐ Khởi động lại dịch vụ trên Render: người học vẫn đang đăng nhập (khoá Data Protection đã lưu).
- ☐ Cài PWA, tắt mạng: vẫn học được bằng bài đã lưu.
- ☐ Đo tốc độ mở app và chuyển trang trên bản online, trên máy tính và một điện thoại thật.

## 10. Rủi ro và cách xử lý

| Rủi ro                                                                                                                            | Cách xử lý                                                                                                                                                                                                                                                                                                                                                                    |
| --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Render miễn phí ngủ sau 15 phút không có truy cập; lần đầu vào sau đó chờ khoảng 1 phút                                           | Ứng dụng web vẫn mở ngay và học bằng bài đã lưu; chỉ đăng nhập, Tom và đồng bộ phải chờ. Trước buổi demo, mở `/api/health` trước vài phút                                                                                                                                                                                                                                     |
| Rewrite của Vercel có thể giữ cả phản hồi rồi mới gửi (tài liệu không nói rõ)                                                     | Tom vẫn đọc được nhưng chờ lâu hơn. Thử ở mục 9 rồi mới quyết có cần đổi cách gọi giọng không                                                                                                                                                                                                                                                                                 |
| Máy bạn và bản online dùng **chung một cơ sở dữ liệu Supabase**                                                                   | Tài khoản và dữ liệu thử trên máy lẫn vào bản online. API trên máy (Development) tự chạy migration khi khởi động, nên migration mới áp lên cơ sở dữ liệu chung ngay: phải đưa API mới lên Render cùng lúc. Tách sang project Supabase thứ hai thì phải nạp lại bài học và embedding cho trợ giảng (khoảng 2.100 lượt, mất vài ngày vì hạn mức). Đề xuất: dùng chung cho đồ án |
| Hạn mức Gemini miễn phí dùng chung cho mọi người học: trả lời, chấm viết, embedding, giọng đọc. Hạn mức của mô hình giọng chưa rõ | Hết hạn mức thì app báo rõ; Tom chuyển sang giọng trình duyệt                                                                                                                                                                                                                                                                                                                 |
| Render miễn phí chỉ có 512 MB RAM, 0,1 CPU                                                                                        | API không chạy giọng VieNeu hay Piper trên Render. ☐ Theo dõi bộ nhớ sau khi chạy thật                                                                                                                                                                                                                                                                                        |
| Image Docker kèm thư viện ONNX Runtime của Piper dù không dùng                                                                    | Chấp nhận (image lớn hơn, không ảnh hưởng chạy)                                                                                                                                                                                                                                                                                                                               |
| Hai giọng khác nhau giữa máy bạn và bản online                                                                                    | Ảnh chụp, video demo ghi rõ đang dùng giọng nào                                                                                                                                                                                                                                                                                                                               |

## Phụ lục A. Sắp xếp thư mục (☑ làm ngày 28/11/2026)

Ứng dụng web giữ ở thư mục gốc (API đọc `../../src/data` theo đường dẫn tương đối). Đã dọn:

- `DESIGN.md` và 8 ảnh `*-preview.jpg` chuyển vào `docs/design/`.
- `PLAN.md`, kế hoạch này và kế hoạch game chuyển vào `docs/plans/`.
- Thêm `docs/README.md` (mục lục tài liệu) và `scripts/README.md` (bản đồ các script sinh nội dung).
- Mã nguồn trong `src/`, `server/` và vị trí các script giữ nguyên, để không lệch với `AGENTS.md`, `docs/CONTENT.md` và tài liệu đồ án.

## Phụ lục B. Muốn người khác nghe giọng Hải Đăng / Quỳnh Anh qua mạng

Chạy API trên máy bạn và mở một Cloudflare Tunnel (miễn phí) tới cổng 5080, rồi đổi đích rewrite `/api` trong `vercel.json` sang địa chỉ của tunnel trong lúc demo. Chỉ hoạt động khi máy bạn đang bật và API đang chạy.
