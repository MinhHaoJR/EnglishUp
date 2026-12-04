# EnglishUp — cấu trúc và nội dung dự án

> Bản đồ repository được rà soát ngày 22/11/2026. Nội dung seed được đếm từ các file JSON hiện có trong `src/data`; số bản ghi thực tế trên Supabase có thể khác vì quản trị viên có thể thêm, sửa, ẩn hoặc xóa nội dung.

## 1. Tổng quan

EnglishUp là ứng dụng luyện tiếng Anh cho người Việt, có lựa chọn đăng nhập để đồng bộ, điểm, thành tích, trò chơi và gia sư AI. Người học có thể luyện trên trình duyệt không cần tài khoản. Client dùng React 18, TypeScript strict, Vite, Tailwind CSS, Zustand, Dexie/IndexedDB, Zod và PWA. Backend tùy chọn là ASP.NET Core 9 Web API, EF Core/Npgsql và PostgreSQL trên Supabase.

```mermaid
flowchart LR
  Browser[React + TypeScript + Vite/PWA]
  Local[(Dexie / IndexedDB)]
  API[ASP.NET Core 9 API]
  DB[(PostgreSQL / Supabase)]
  Gemini[Gemini API]
  Seed[src/data JSON seed]

  Browser -->|dữ liệu học, cache, tiến độ| Local
  Browser -->|same-origin /api| API
  API --> DB
  API -->|seed khi DB trống| Seed
  API -->|embedding và câu trả lời RAG| Gemini
  API -->|nội dung hiện hành| Browser
```

Trình duyệt chỉ gọi API qua `/api`; Vite proxy chuyển yêu cầu sang API ở cổng 5080. Trình duyệt không kết nối trực tiếp Supabase. Nếu API chưa dùng được, client thử lấy thư viện tiếng Anh đã lưu trong Dexie. Lần đầu mở app cần tải thư viện từ API. PWA cache app và tài nguyên sau lần tải đầu; các tính năng cần server vẫn cần mạng.

## 2. Luồng khởi chạy và các route

- `index.html` tạo phần tử root; `src/main.tsx` nạp font Be Vietnam Pro, CSS, React Strict Mode, lazy-loaded `App` và Error Boundary.
- `src/app/App.tsx` định nghĩa router, app shell, sidebar, session restore, auto-sync/presence, language workspace, chat widget, điều hướng và cổng kiểm tra trình độ.
- `src/app/gate.ts` đưa người chưa có kết quả kiểm tra trình độ tới `/placement`, ngoại trừ `/placement`, `/login` và `/admin`.
- `src/app/store.ts` giữ settings, bộ lọc trình độ/chủ đề và trạng thái tải nội dung bằng Zustand.
- Phần lớn trang được lazy-load; `/login` và `/admin` có shell riêng. Gia sư mini xuất hiện trong app shell.

| Route | Khu vực |
|---|---|
| `/` | Dashboard và workspace ngôn ngữ nếu chọn tiếng Nhật/Trung |
| `/placement` | Bài kiểm tra trình độ A1–C2 và kết quả |
| `/roadmap` | Lộ trình học theo trình độ |
| `/vocabulary` | Từ vựng, dịch và đồng nghĩa/trái nghĩa |
| `/reading`, `/listening`, `/speaking`, `/writing` | Bốn kỹ năng |
| `/grammar` | Mẫu câu và các thì |
| `/game` | Đua từ vựng hoặc ngữ pháp trong 60 giây |
| `/assistant` | Trang gia sư AI và danh sách hội thoại |
| `/achievements` | Điểm, thành tích và bảng xếp hạng |
| `/account`, `/login` | Hồ sơ, đồng bộ, quyền riêng tư, đăng nhập/tạo tài khoản |
| `/settings` | Ngôn ngữ, theme, phát âm, mục tiêu và sao lưu |
| `/admin` | Quản trị người dùng và nội dung; trang riêng cho admin |

## 3. Cây thư mục

```text
.
├── AGENTS.md                 # hướng dẫn repo, kiến trúc, quy ước và kiểm tra
├── README.md                 # chạy app, cách dùng, kiến trúc và giới hạn
├── package.json              # scripts/dependencies client
├── package-lock.json         # lockfile npm
├── index.html                # HTML entry
├── eslint.config.js          # lint
├── tsconfig.json              # TypeScript
├── tailwind.config.js         # Tailwind
├── postcss.config.js          # PostCSS
├── .prettierrc.json           # Prettier
├── .claude/launch.json        # cấu hình chạy app/API trong Claude Code
├── vite.config.ts            # React, PWA, proxy /api, chunking và Vitest
├── public/
│   ├── art/                   # minh họa dashboard, học, dữ liệu và từ vựng
│   ├── bg/                    # SVG nền
│   ├── icons/                 # favicon, PWA và Apple touch icons
│   └── tutor/                 # Tom, ảnh London và avatar/hero chat
├── scripts/
│   ├── README.md              # bản đồ các script sinh nội dung
│   ├── content/               # nguồn text cho từ vựng/collocation/synonym
│   ├── create-*.py            # sinh nội dung và guide theo chủ đề
│   ├── expand-vocabulary.mjs  # tạo catalog tiếng Anh mở rộng
│   └── build-language-vocabulary.mjs # dựng catalog Nhật/Trung
├── src/
│   ├── app/                   # App/router, gate trình độ, Zustand store
│   ├── components/            # UI chung: câu hỏi, từ điển, âm thanh, browser bài học
│   ├── data/                  # schema Zod, JSON seed, catalog Nhật/Trung (xem mục 5)
│   ├── features/              # các trang/luồng sản phẩm (xem mục 4)
│   ├── i18n/                  # nhãn giao diện vi/en
│   ├── services/              # nghiệp vụ, persistence, API, SRS, speech, sync
│   ├── styles.css             # CSS bố cục nền
│   └── styles/theme.css       # design tokens, theme và style feature
├── server/
│   ├── EnglishUp.Api/         # API, Identity, content, sync, game, community, RAG, giọng đọc
│   │   └── Data/Migrations/   # EF Core migrations và model snapshot
│   ├── EnglishUp.Api.Tests/   # xUnit tests; fake Gemini components
│   ├── tts/                   # giọng VieNeu (vieneu_server.py) và preset Hải Đăng, Quỳnh Anh
│   └── tools/                 # Piper, VieNeu đã tải về (không đưa lên git)
└── docs/
    ├── README.md              # mục lục tài liệu
    ├── CONTENT.md             # schema và cách biên soạn nội dung gốc
    ├── DATABASE.md            # bảng server/client và quy tắc dữ liệu
    ├── TESTING.md             # kiểm tra tự động và checklist thiết bị
    ├── languages.md           # catalog Nhật/Trung
    ├── project-structure.md   # tệp này
    ├── design/                # DESIGN.md và ảnh xem trước giao diện
    ├── plans/                 # PLAN.md, kế hoạch đưa lên Vercel, kế hoạch game
    ├── eval/                  # bộ câu hỏi và kết quả đánh giá RAG
    ├── screenshots/           # ảnh màn hình theo feature và README ảnh
    ├── skills-index.md        # index skill thiết kế (chưa đưa lên git)
    └── CauTrucBackend.docx    # tài liệu kiến trúc backend (chưa đưa lên git)
```

### Các thư mục feature

```text
src/features/
├── account/       # Account.tsx, SignIn.tsx
├── achievements/ # điểm, huy hiệu, bảng xếp hạng
├── admin/         # Admin.tsx, ContentManager.tsx, ContentForm.tsx, RagManager.tsx, RagIntake.tsx
├── assistant/    # trang chat, chat dùng chung, widget, chat head kéo thả
├── dashboard/    # tổng quan, daily plan và gợi ý học
├── game/          # hai chế độ đua 60 giây
├── grammar/       # mẫu câu và tenses
├── languages/     # picker và workspace Nhật/Trung
├── listening/ reading/ speaking/ writing/
├── roadmap/       # placement, learning paths và targets
├── settings/      # tuỳ chọn và backup
├── vocabulary/    # thư viện, thực hành, dịch, quan hệ từ
└── welcome/       # Welcome.tsx hiện có; chưa được router hiện tại route tới
```

Trong `src/components/` còn có `Flag`, `LessonBrowser`, `LessonContinue`, `OfflineSign`, `Questions`, `SkillIcon`, `SpeakButton`, `DictionaryText`, `WordDiff`, `WordEditor` và `shared`. `src/test/` chứa setup và flow tests; các service/data cũng có test cạnh implementation.

## 4. Tính năng và nội dung

### Học tập

- **Từ vựng tiếng Anh:** bốn chế độ học; lọc theo cấp/chủ đề; nhóm 20 từ; bỏ qua, tiếp tục và học lại nhóm; SRS; thư viện phân trang/tìm kiếm; xuất CSV. Từ mới hiện được quản trị viên thêm trong thư viện. Các từ người học đã lưu trước đây vẫn được quản lý theo luồng hiện có.
- **Dịch:** luyện từ hoặc câu hai chiều Anh–Việt/Việt–Anh. Đáp án tương đương ngoài đáp án mẫu dùng đánh giá thủ công theo nhãn trong app.
- **Quan hệ từ:** bài học đồng nghĩa/trái nghĩa theo CEFR, có ngữ cảnh và ghi chú sử dụng.
- **Nhật/Trung:** màn hình và catalog riêng, tìm kiếm chữ/phiên âm. Có 4.000 từ trong `language-vocabulary.json`; catalog này là JSON cục bộ, không thuộc danh sách seed tiếng Anh của server. `languages.json` có 6 bài đọc-nghe ngắn song ngữ.
- **Reading:** bài đọc gốc, câu hỏi, bằng chứng, tra từ, tính thời gian/WPM.
- **Listening:** hội thoại/bài nói, câu hỏi, nghe lại câu, giọng/tốc độ và transcript theo setting.
- **Speaking:** ba tab. Đọc & nhại mẫu và Nói theo chủ đề: ghi âm tạm trong bộ nhớ, phát lại, tùy chọn nhận dạng giọng nói và tự đánh giá. Thi nói IELTS với AI (cần đăng nhập): giám khảo AI đọc câu hỏi từ `speaking-exam.json`, Gemini chép lời và chấm band theo 4 tiêu chí, kèm lỗi phát âm; tối đa 3 lượt mỗi người và 30 lượt toàn hệ thống mỗi ngày; hình camera chỉ xử lý trên máy.
- **Writing:** đề theo genre (200 trong 300 đề là dạng VSTEP), autosave, câu hỏi gợi ý, đếm từ; người đã đăng nhập được Gemini chấm (giới hạn lượt mỗi ngày), hết lượt hoặc mất mạng thì chấm theo quy tắc offline; lịch sử và so sánh bản nộp.
- **Grammar:** 100 mẫu câu theo nhóm; 13 mục phần Tenses (12 thì và “be going to”), mỗi mục có quick check.
- **Placement:** 7 câu thích ứng, xen kẽ điền chỗ trống ngữ pháp và nghĩa từ, không lặp. Câu đầu ở cấp người học tự chọn; đúng thì câu sau khó hơn một cấp, sai thì dễ hơn một cấp (trong A1–C2). Mức đạt là cấp cao nhất đúng ít nhất 60% ở cấp đó và ở mọi cấp thấp hơn đã hỏi.
- **Learning paths:** 5 lộ trình liên tiếp A1→A2 đến C1→C2, vẽ thành 5 thế giới trên bản đồ (8 đến 16 tuần). `journey.ts` chia mỗi tuần thành 5 ngày học và một cửa ải, các tuần rải trên 4 chặng; mỗi ngày gồm một nhóm từ và một bài (đọc, nghe, nói, viết hoặc một thì) theo trọng tâm của chặng; cửa ải hỏi nghĩa 10 từ của tuần (cửa ải cuối 15 từ), qua ở 70%. Ngày và cửa ải mở lần lượt; tiến độ đọc từ attempt log nên đồng bộ theo tài khoản. Khách học thử được nhóm từ của Ngày 1.
- **Game:** đua từ vựng hoặc ngữ pháp 60 giây; server giữ đáp án và chấm điểm. Cần tài khoản/server.

### Tài khoản, cộng đồng và AI

- Đăng nhập/tạo tài khoản dùng ASP.NET Identity. Tài khoản là tùy chọn cho thực hành; một số tính năng cộng đồng, game, gia sư và đồng bộ cần đăng nhập.
- Điểm cộng từ attempt đồng bộ; có giới hạn điểm ngày theo quy tắc server. Thành tích gồm 6 huy hiệu một lần và bảng xếp hạng theo lựa chọn hiển thị của người học.
- Admin có presence, số liệu tổng quan, tìm kiếm/khoá tài khoản, ẩn learner khỏi leaderboard và quản lý nội dung theo loại.
- Tutor Tom là trợ giảng RAG. Server tìm chunk nội dung bằng Gemini embeddings + pgvector rồi gọi Gemini để trả lời kèm citations. Có widget nổi kéo thả và trang hội thoại. Chỉ dành cho tài khoản đã đăng nhập; README ghi giới hạn 20 câu/ngày.
- `docs/eval/assistant-questions.json` là bộ 30 câu đánh giá; `docs/eval/RESULTS.md` lưu kết quả benchmark gần nhất trong repo. Kết quả benchmark không đảm bảo chất lượng câu trả lời ở mọi câu hỏi.

## 5. Kho nội dung

`src/data/seed.ts` ghép các file JSON thành seed rows cho test và server. `src/data/content.ts` giữ các mảng tiếng Anh rỗng lúc bundle; `src/services/content.ts` tải nội dung hiện hành qua `GET /api/content`, kiểm tra từng row bằng Zod rồi đưa vào các mảng này. Server seed `ContentItems` từ JSON khi DB trống; nội dung quản trị sống trong database.

Các file dữ liệu chính: `vocabulary.json`, `vocabulary-it.json`, `vocabulary-phrasal.json`, `vocabulary-collocations.json`, `vocabulary-verbs.json`, `vocabulary-synonyms.json`, `vocabulary-vstep.json`, `vocabulary-ielts-collocations.json`, `vocabulary-ielts-phrasal.json`, `structures.json`, `tenses.json`, `grammar-quiz.json`, `reading.json`, `listening.json`, `dictation.json`, `speaking.json`, `writing.json`, `translations.json`, `wordRelations-basic.json`, `wordRelations-advanced.json`, `roadmaps.json` và `guides.json`. `schema.ts` định nghĩa Zod schemas; `topicSections.ts` nhóm chủ đề từ vựng; `wordRelations.ts` ghép catalog quan hệ từ; `languages.ts`/`languageVocabulary.ts` xử lý nội dung đa ngôn ngữ; `content.test.ts` và test cạnh data xác thực seed.

| Loại seed tiếng Anh | File nguồn chính | Số bản ghi hiện tại |
|---|---|---:|
| Từ vựng | `vocabulary*.json` | 5.124 |
| Mẫu câu | `structures.json` | 100 |
| Bài đọc | `reading.json` | 300 |
| Bài nghe | `listening.json` | 300 |
| Dictation | `dictation.json` | 12 |
| Bài nói | `speaking.json` | 300 |
| Đề viết | `writing.json` | 300 |
| Câu dịch song ngữ | `translations.json` | 16 |
| Quan hệ đồng nghĩa/trái nghĩa | `wordRelations-basic.json`, `wordRelations-advanced.json` | 72 |
| Câu hỏi grammar race/placement | `grammar-quiz.json` | 133 |
| Lộ trình | `roadmaps.json` | 5 |
| Thì | `tenses.json` | 13 |
| Tutor guide | `guides.json` | 260 |
| **Tổng seed tiếng Anh** | `src/data/seed.ts` | **6.935** |

5.124 từ gồm 1.920 mục cơ bản, 160 mục IT, 200 phrasal verbs, 1.615 collocations IELTS Writing, 61 verbs, 417 advanced synonyms, 250 từ VSTEP, 200 collocations IELTS và 301 phrasal verbs IELTS, trong 139 topic. Đây là số lượng file seed, không phải số row đang hiện trên Supabase: nội dung quản trị có thể làm số live khác.

Chi tiết schema, ví dụ, generator và quy tắc biên soạn nằm trong `docs/CONTENT.md`. Không sửa JSON sinh tự động nếu tài liệu yêu cầu cập nhật file nguồn trong `scripts/content/` rồi chạy generator phù hợp.

Các nhóm logic trong `src/services/`: `storage`/`sync`/`auth`/`content` (lưu trữ, tài khoản, tải thư viện); `vocabulary`/`vocabularyStudy`/`srs`/`wordRelations`/`translation`/`csv`; `progress`/`recommend`/`daily`/`placement`/`journey`/`lessonNavigation`; `speech`/`useRecorder`/`speaking`; `feedback`/`diff`; `game`/`community`/`admin`/`assistant`; cùng các schema validators và service tests đi kèm.

## 6. Persistence, đồng bộ và sao lưu

### IndexedDB/Dexie

`src/services/storage.ts` định nghĩa các bảng:

- `settings`, `attempts`, `words`, `reviews`, `drafts`, `submissions`, `vocabularyStudy`: dữ liệu người học.
- `lessons`: cache thư viện server để tiếp tục học offline; không nằm trong backup, reset hay import.

Dexie đang ở schema version 3. Mọi kỹ năng ghi attempt qua `logAttempt`. Backup JSON version 1 gồm settings, attempts, words, reviews, drafts, submissions và vocabularyStudy; auth tokens và cache lessons không được export. Import kiểm tra schema/ID rồi thay dữ liệu trong transaction. Audio không được lưu lâu dài.

### API sync

`src/services/sync.ts` gửi attempts riêng và merge sáu store `settings`, `words`, `reviews`, `drafts`, `submissions`, `vocabularyStudy` với `POST /api/sync`. Version record dùng `updated`, `lastReviewed` hoặc `timestamp`; phiên bản mới hơn thắng. Server giữ record chung trong `SyncRecords`. Hiện không có tombstone cho thao tác xoá; bản đã xoá trên một thiết bị có thể quay lại từ account khi sync.

Access/refresh tokens lưu trong `localStorage`, không lưu trong Dexie hay backup. Secret Gemini và connection string chỉ ở server qua user-secrets/environment variables.

## 7. Backend và database

`server/EnglishUp.Api/Program.cs` cấu hình Identity, EF Core, database, seed, endpoint groups và các lệnh CLI. `Data/AppDbContext.cs` có DbSet chính: `Attempts`, `SyncRecords`, `PointLedger`, `LearnerProfiles`, `UserAchievements`, `GameSessions`, `KnowledgeChunks`, `KnowledgeDocuments`, `Conversations`, `ChatMessages`, `MessageCitations`, `Presence`, `ContentItems`. ASP.NET Identity thêm các bảng `AspNet*`. Migrations nằm trong `Data/Migrations/`.

| File API | Trách nhiệm chính |
|---|---|
| `Admin.cs` | `/api/me`, `/api/presence`, `/api/admin/*`, quản lý user và dashboard admin |
| `Content.cs` | `GET /api/content`; CRUD/ẩn nội dung dưới `/api/admin/content/*`; ETag/cache content |
| `Sync.cs` | merge attempts và record người dùng tại `/api/sync` |
| `Points.cs` | `/api/points` và sổ điểm |
| `Community.cs` | profile, achievements, leaderboard |
| `Game.cs` | `/api/game/start`, answer, finish, records, leaderboard; chấm trên server |
| `Knowledge.cs` | `/api/knowledge/search`, embedding, pgvector, đồng bộ chunk nội dung |
| `Documents.cs` | tài liệu admin nạp cho Tom: dò xét, xem trước, lưu, xoá dưới `/api/admin/rag/documents*` |
| `Assistant.cs` | `/api/assistant/ask`, conversations và citations |
| `Gemini.cs` | abstraction/client Gemini và embedder/answerer |
| `Evaluation.cs` | lệnh đánh giá tutor/RAG |
| `Demo.cs` | tạo/xóa learner demo cho leaderboard |
| `ContentImport.cs` | nhập hàng loạt `/api/admin/content/{kind}/bulk`, bỏ trùng, AI điền từ |
| `GoogleAuth.cs` | `/api/auth/providers`, `/api/auth/google` (đăng nhập bằng Google) |
| `Writing.cs` | chấm bài viết bằng Gemini và hạn mức chấm |
| `RateLimits.cs` | giới hạn tần suất đăng ký, chấm viết, giọng đọc |
| `Speech.cs` | `/api/tts/status`, `/api/tts` (Piper), `/api/tts/stream`; chọn giọng theo `Tts:Provider` |
| `VieNeuVoice.cs` | chạy giọng Hải Đăng / Quỳnh Anh (VieNeu, Python) cạnh API trên máy cá nhân |
| `GeminiVoice.cs` | giọng đọc Gemini cho bản online (Charon, Kore) |

`server/EnglishUp.Api.Tests/` có xUnit tests trên database in-memory và fake embedder/answerer; tests không gọi Gemini thật. Secret/configuration nhạy cảm phải ở user-secrets hoặc environment variables.

## 8. Giao diện và PWA

- `docs/design/DESIGN.md` mô tả design system. Bản “Calm canvas” ngày 22/11/2026 là cập nhật mới nhất: nền trung tính, card viền mảnh, indigo cho hành động, màu skill chỉ làm dấu nhận diện; giữ điểm nhấn riêng như overview, placement và hình Tom. Các phần cũ trong file là lịch sử và cần đọc theo thời gian.
- `src/styles.css` là lớp CSS cấu trúc; `src/styles/theme.css` chứa tokens, light/dark mode, layout và feature styles.
- Font Be Vietnam Pro được tự host từ `@fontsource/be-vietnam-pro`; Nhật/Trung dùng fallback hệ điều hành.
- `public/art/`, `public/tutor/`, `public/bg/`, `public/icons/` là asset cục bộ.
- Vite PWA tạo manifest và precache cho build production. API responses không thuộc offline cache; nội dung học tải về được giữ trong IndexedDB.
- App có skip link, focus rõ, semantic controls và `prefers-reduced-motion` theo CSS/tài liệu thiết kế.

## 9. Scripts, kiểm thử và tài liệu

### Scripts nội dung

`scripts/create-*.py` sinh bài nghe, bài đọc, speaking prompts, writing prompts, grammar quiz, roadmap, tenses, collocations, phrasal verbs, verbs, synonyms và tutor guide. `scripts/guide_*.py` sinh nội dung trợ giảng. Nguồn text ở `scripts/content/`. `scripts/build-language-vocabulary.mjs` tạo catalog Nhật/Trung. Sau khi sinh nội dung tiếng Anh cần seed database; nội dung RAG mới/đổi cần ingest theo README.

### Kiểm thử và chạy

- Client: 37 file `*.test.ts`/`*.test.tsx` trong `src/` (đếm file, không phải số test case).
- Server: 10 file `*Tests.cs` trong `server/EnglishUp.Api.Tests/`.
- Client checks: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.
- Server tests: từ `server/`, chạy `dotnet test`.
- Dev: `npm run dev`; API: `dotnet run --project EnglishUp.Api` từ `server/`; Vite proxy `/api` tới `localhost:5080`.
- Runtime documented in README: Node.js 22.12+ and .NET 9 SDK.
- Seed/AI tooling: `dotnet run --project EnglishUp.Api -- seed`; `... -- ingest`; `... -- eval <questions.json> <report.md>`; `... -- admin <email>`; `... -- demo` (xem README để biết cwd, secrets và tham số chính xác).

### Tài liệu trong `docs/`

- `README.md`: mục lục tài liệu.
- `design/`: `DESIGN.md` (design system) và các ảnh `*-preview.jpg`.
- `plans/`: `PLAN.md` (milestone, nhật ký thay đổi), `DEPLOY-VERCEL.md` (đưa lên Vercel + Render), `GAMIFICATION-PLAN.md` (vừa học vừa chơi, bạn bè).
- `CONTENT.md`: schema và hướng dẫn tác giả nội dung.
- `DATABASE.md`: thiết kế bảng, quan hệ, quy tắc sync/điểm và hạn chế.
- `TESTING.md`: automated coverage và checklist thiết bị.
- `languages.md`: catalog tiếng Nhật/Trung.
- `eval/`: bộ câu hỏi RAG và báo cáo kết quả.
- `screenshots/`: ảnh các màn hình, kèm danh mục giải thích trong `screenshots/README.md`.
- `CauTrucBackend.docx`: tài liệu kiến trúc backend trong repo.
- `skills-index.md`: index skill thiết kế; bản hiện tại báo nguồn skills chưa có trong repository.

## 10. Giới hạn và lưu ý khi đọc tài liệu

- `/api` features như account, sync, points, game, community/admin và tutor cần server hoặc đăng nhập tùy route. Practice đã tải/cache có thể dùng offline.
- Thư viện tiếng Anh runtime lấy từ `ContentItems`; JSON là seed/test. Catalog Nhật/Trung hiện vẫn là JSON cục bộ.
- Writing feedback (Gemini chấm, hoặc chấm theo quy tắc khi hết lượt hay mất mạng) chỉ là gợi ý, không phải chứng nhận trình độ. Placement là bài 7 câu thích ứng ước lượng mức học, không phải bài thi chuẩn hoá. Speaking score có thể tự đánh giá; recognition và TTS phụ thuộc trình duyệt/thiết bị.
- Gemini quota, quyền riêng tư, PWA/offline và đồng bộ có giới hạn như mô tả trong README/DATABASE/TESTING.
- Một số đoạn README/DATABASE giữ số liệu từ milestone cũ (ví dụ tổng seed 4.235 hoặc RAG chỉ có vài bài). Seed hiện tại trong repository là 6.935 row tiếng Anh. Khi tài liệu mâu thuẫn, ưu tiên code và đếm từ `src/data/seed.ts` cùng JSON thực tế.
- Chưa kết nối Supabase để đếm live rows hoặc trạng thái chunks. Bản đồ này mô tả repository/seed, không phải snapshot production.
