"""Writes src/data/guides.json: the AI tutor's guide, 350 entries: 55 about EnglishUp itself (2026-11-11,
updated 2026-11-21 when the level test became the way in, 2026-12-03 for the bigger library, guest access
and AI writing marks, 2026-12-04 for the path map with days and gates, the new Dashboard and the AI
speaking test), 40 grammar mistakes Vietnamese learners often make and 20 study tips (2026-11-12), 40 confusing word pairs and 20 everyday situations with phrases
(2026-11-18), 30 pronunciation entries and 25 on writing skills and IELTS Writing (2026-11-21, in
guide_skills.py), then 30 more (2026-12-03): 5 about the app (MORE_APP below), 7 advanced grammar
structures, 6 confusing word groups, 4 workplace situations, 3 pronunciation entries and 5 on writing,
VSTEP included, then 50 conversational and communication phrases (2026-12-06, in guide_communication.py),
then 40 website, basic everyday communication and user Yes/No guides (2026-12-06, in guide_web_and_comm.py).
All original. New batches go last in the JSON, after every earlier one.

Each entry answers one thing learners ask the tutor: greetings and who the tutor is, what the app offers,
the level test, the learning paths, how each practice page works, accounts and study habits. The facts
follow the app's real rules (README, services/placement.ts, services/journey.ts, roadmaps.json); update an
entry here when a rule changes. Each tuple: id suffix, category, question (vi), question (en), answer (vi),
answer (en), other ways to ask (help retrieval). Edit entries here, never in guides.json: the script
rewrites the whole file.
Run: python scripts/create-guides.py
"""
import json
import pathlib

CATEGORIES = ["greeting", "about", "placement", "roadmap", "practice", "account", "grammar", "study", "words", "phrases",
              "pronunciation", "writing"]

G = [
    # ---------- greeting: small talk and who the tutor is ----------
    ("hello", "greeting", "Xin chào", "Hello",
     "Chào bạn! Mình là Tom, trợ giảng AI của EnglishUp. Mình có thể giải thích từ vựng, ngữ pháp và các thì, gợi ý bài luyện phù hợp, và hướng dẫn bạn dùng app, như bài kiểm tra trình độ hay lộ trình học. Hôm nay bạn muốn học gì?",
     "Hi! I'm Tom, EnglishUp's AI tutor. I can explain words, grammar and tenses, suggest lessons that suit you and show you how to use the app, such as the level test and the learning paths. What would you like to learn today?",
     ["chào", "hi", "hey", "chào bạn", "good morning", "chào buổi sáng", "alo"]),
    ("who-are-you", "greeting", "Bạn là ai?", "Who are you?",
     "Mình là Tom, trợ giảng AI của EnglishUp, không phải giáo viên thật. Mình ưu tiên trả lời dựa trên bài học, từ vựng và hướng dẫn của trang web kèm số nguồn như [1] để bạn mở lại bài gốc, và cũng có thể giải đáp các câu hỏi tiếng Anh mở rộng hoặc ngoài trang web.",
     "I'm Tom, EnglishUp's AI tutor, not a human teacher. I answer from EnglishUp's own lessons, vocabulary and guides with source numbers like [1], and I can also help with broader English or general questions outside the website.",
     ["bạn tên gì", "giới thiệu bản thân", "introduce yourself", "what are you", "bạn là gì", "Tom là ai", "what is your name"]),
    ("what-can-you-do", "greeting", "Bạn có thể giúp gì cho tôi?", "What can you help me with?",
     "Mình có thể: giải thích từ vựng, đồng nghĩa/trái nghĩa, cấu trúc câu, 13 thì và câu hỏi ngữ pháp; dạy mẫu câu giao tiếp cơ bản, công sở và cách trả lời Có/Không; tìm bài đọc, nghe, nói, viết trong web; hướng dẫn sử dụng trang web EnglishUp và giải đáp các câu hỏi mở rộng ngoài trang web.",
     "I can explain words, synonyms/antonyms, sentence patterns, 13 tenses and grammar questions; teach everyday, workplace communication and Yes/No replies; find lessons in the app; explain how the EnglishUp website works; and answer broader questions outside the website.",
     ["bạn làm được gì", "trợ giảng dùng để làm gì", "how can you help", "bạn hỗ trợ những gì"]),
    ("thanks", "greeting", "Cảm ơn bạn", "Thank you",
     "Không có gì! Chúc bạn học tốt. Khi nào cần giải thích thêm một từ, một thì hay muốn tìm bài luyện mới, cứ hỏi mình nhé.",
     "You're welcome! Enjoy your practice. Whenever you need another word, tense or lesson explained, just ask.",
     ["thanks", "cám ơn", "thank you so much", "cảm ơn nhiều"]),
    ("goodbye", "greeting", "Tạm biệt", "Goodbye",
     "Tạm biệt bạn! Trước khi nghỉ, bạn có thể ôn nhanh các thẻ từ vựng đến hạn ở trang Từ vựng. Hẹn gặp lại!",
     "Goodbye! Before you go, you could review the vocabulary cards that are due on the Vocabulary page. See you soon!",
     ["bye", "hẹn gặp lại", "see you", "chào nhé"]),
    ("human", "greeting", "Bạn có phải người thật không?", "Are you a real person?",
     "Không, mình là AI. Mình dùng mô hình Gemini của Google để viết câu trả lời từ các bài học tìm được trong EnglishUp. Mình có thể nhầm, vì vậy mỗi câu trả lời đều kèm nguồn để bạn kiểm tra.",
     "No, I'm an AI. I use Google's Gemini model to write answers from the lessons I find in EnglishUp. I can make mistakes, so every answer comes with sources you can check.",
     ["bạn là robot à", "are you human", "có phải AI không", "bạn là chatbot"]),
    ("language", "greeting", "Tôi hỏi bằng tiếng Việt được không?", "Can I ask in Vietnamese?",
     "Được! Bạn hỏi bằng tiếng Việt thì mình trả lời tiếng Việt, hỏi bằng tiếng Anh thì mình trả lời tiếng Anh. Từ, ví dụ và câu trích từ bài học tiếng Anh vẫn được giữ nguyên bằng tiếng Anh.",
     "Yes! Ask in Vietnamese and I reply in Vietnamese; ask in English and I reply in English. English words, examples and quotes from the lessons stay in English.",
     ["nói tiếng Việt", "can you speak English", "trả lời bằng tiếng Anh", "ngôn ngữ trả lời"]),
    ("limits", "greeting", "Tôi được hỏi bao nhiêu câu mỗi ngày?", "How many questions can I ask a day?",
     "Mỗi tài khoản được hỏi 20 câu mỗi ngày, tính lại từ nửa đêm giờ Việt Nam. Xoá một cuộc trò chuyện không làm tăng số câu còn lại. Câu hỏi được gửi tới dịch vụ miễn phí của Google, nên đừng nhập thông tin cá nhân.",
     "Each account can ask 20 questions a day, reset at midnight Vietnam time. Deleting a conversation does not give questions back. Questions go to Google's free service, so do not type personal information.",
     ["giới hạn câu hỏi", "hết lượt hỏi", "daily limit", "tại sao không hỏi được nữa"]),
    ("start", "greeting", "Tôi không biết bắt đầu học từ đâu", "I don't know where to start",
     "Lần đầu mở app, bạn trả lời 3 câu khảo sát ngắn (mục tiêu, trình độ, thời gian học mỗi ngày) rồi làm bài Kiểm tra trình độ: 7 câu, khoảng 3 phút. Làm xong, app cho xem trình độ của bạn và lộ trình hợp với trình độ đó, rồi mở mọi trang; bấm Bắt đầu lộ trình để vào trang Tổng quan. Từ đó, mỗi ngày bấm Bắt đầu lộ trình (đã học rồi thì là Tiếp tục lộ trình) ở mục Lộ trình của bạn trên trang Tổng quan, rồi làm Nhiệm vụ hôm nay để ôn thẻ từ đến hạn và kỹ năng bạn ít luyện.",
     "The first time you open the app, you answer three short profile questions (your goal, your level and your daily study time), then take the Level test: 7 questions, about three minutes. When you finish, the app shows your level and the path for it and opens every page; press Start my path to open the Dashboard. From then on, press Start the path (Continue the path once you have begun) in the Your path section of the Dashboard each day, then do Today's tasks for due word cards and the skills you practise least.",
     ["mới bắt đầu", "beginner", "học từ đâu", "người mới", "where should I begin", "lần đầu dùng app"]),

    # ---------- about EnglishUp ----------
    ("what-is", "about", "EnglishUp là gì?", "What is EnglishUp?",
     "EnglishUp là ứng dụng học tiếng Anh dành cho người Việt. App có: Từ vựng 5.124 từ với ôn tập ngắt quãng, gồm 1.615 collocation IELTS Writing, 200 collocation IELTS, 301 cụm động từ IELTS, 250 từ VSTEP và 417 từ đồng nghĩa nâng cao; Luyện nghe, Luyện nói, Luyện đọc, Luyện viết mỗi phần 300 bài từ A1 đến C2; Ngữ pháp với 100 cấu trúc câu và 13 thì; trò chơi đua 60 giây; Kiểm tra trình độ bắt buộc lúc mới vào; lộ trình học riêng theo trình độ; điểm, huy hiệu và trợ giảng AI.",
     "EnglishUp is an English learning app for Vietnamese speakers. It has Vocabulary with 5,124 words and spaced review, including 1,615 IELTS Writing collocations, 200 IELTS collocations, 301 IELTS phrasal verbs, 250 VSTEP words and 417 advanced synonyms; Listening, Speaking, Reading and Writing with 300 lessons each from A1 to C2; Grammar with 100 sentence patterns and 13 tenses; 60-second races; a Level test you take on your first visit; a learning path chosen for your level; points, badges and the AI tutor.",
     ["giới thiệu app", "about the app", "trang web này là gì", "app này dùng để làm gì", "website"]),
    ("sections", "about", "App có những phần nào?", "What sections does the app have?",
     "Thanh bên trái có: Tổng quan, Lộ trình học, Kiểm tra trình độ; Từ vựng, Luyện nghe, Luyện nói, Luyện đọc, Luyện viết, Ngữ pháp; Trợ giảng Tom, Trò chơi, Thành tích, Cài đặt. Các mục này mở ra sau khi bạn làm xong bài Kiểm tra trình độ lần đầu. Trợ giảng còn mở được từ nút tròn có hình Tom, lúc đầu nằm ở góc dưới bên phải mọi trang; bạn kéo được nút này đến chỗ khác.",
     "The left sidebar has: Dashboard, Learning paths, Level test; Vocabulary, Listening, Speaking, Reading, Writing, Grammar; Tutor Tom, Games, Achievements, Settings. They open once you have finished your first Level test. The tutor also opens from the round Tom button, which starts in the bottom-right corner of every page; you can drag it elsewhere.",
     ["menu", "các mục trong app", "trang nào", "navigation", "sidebar"]),
    ("account-needed", "about", "Có cần tạo tài khoản không?", "Do I need an account?",
     "Không bắt buộc. Chưa đăng nhập, bạn vẫn làm bài Kiểm tra trình độ, học Từ vựng và học thử Ngày 1 của lộ trình; tiến độ lưu trên trình duyệt. Luyện nghe, Luyện nói, Luyện đọc, Luyện viết, Ngữ pháp, các ngày sau của lộ trình, trò chơi và trợ giảng AI Tom cần tài khoản (miễn phí). Tài khoản còn thêm: đồng bộ giữa các thiết bị (kể cả kết quả kiểm tra trình độ), điểm và huy hiệu, bảng xếp hạng.",
     "No. Without signing in you can take the Level test, study Vocabulary and try Day 1 of your path, and progress stays in your browser. Listening, Speaking, Reading, Writing, Grammar, the later days of your path, the games and Tutor Tom, the AI tutor, need a free account. An account also adds syncing across devices (including your level test result), points and badges, and the leaderboard.",
     ["đăng ký", "sign up", "tạo tài khoản", "có cần đăng nhập", "login", "khách", "guest", "mở khoá kỹ năng", "unlock"]),
    ("offline", "about", "Có học được khi không có mạng không?", "Can I study offline?",
     "Được. EnglishUp cài được như một ứng dụng. Sau lần mở đầu có mạng, bài học được lưu trên máy nên bạn luyện từ vựng, nghe, nói, đọc, viết và ngữ pháp khi mất mạng. Trò chơi, trợ giảng AI và đồng bộ tài khoản thì cần mạng.",
     "Yes. EnglishUp can be installed like an app. After the first visit online, lessons are kept on your device, so vocabulary, listening, speaking, reading, writing and grammar work without a connection. Games, the AI tutor and account sync need the internet.",
     ["mất mạng", "không có internet", "offline", "cài app", "install"]),
    ("progress-data", "about", "Tiến độ học của tôi được lưu ở đâu?", "Where is my progress saved?",
     "Tiến độ, thẻ ôn tập, bài viết và cài đặt được lưu trong trình duyệt của bạn. Nếu đăng nhập, app tự đồng bộ chúng với máy chủ. Dữ liệu trình duyệt có thể bị xoá, nên hãy thường xuyên xuất bản sao lưu ở Cài đặt.",
     "Your progress, review cards, writing and settings are stored in your browser. If you sign in, the app syncs them with the server. Browser data can be cleared, so export a backup from Settings regularly.",
     ["mất dữ liệu", "lưu tiến độ", "data", "tiến độ có mất không"]),
    ("interface-language", "about", "Làm sao đổi giao diện sang tiếng Anh?", "How do I switch the interface language?",
     "Vào Cài đặt và chọn ngôn ngữ giao diện tiếng Việt hoặc tiếng Anh. Nội dung bài học tiếng Anh vẫn giữ nguyên tiếng Anh, còn nghĩa và giải thích tiếng Việt vẫn hiện để hỗ trợ bạn.",
     "Open Settings and choose Vietnamese or English for the interface. English lesson content stays in English, and the Vietnamese meanings and explanations still appear to help you.",
     ["đổi ngôn ngữ", "change language", "giao diện tiếng Anh", "English interface"]),
    ("content-origin", "about", "Bài học trong EnglishUp lấy từ đâu?", "Where do the lessons come from?",
     "Bài học được viết riêng cho EnglishUp, không sao chép từ sách hay trang web khác. Quản trị viên có thể thêm, sửa hoặc ẩn bài trong trang Quản trị, và mọi thay đổi đến với bạn ở lần mở app tiếp theo.",
     "The lessons are written for EnglishUp, not copied from books or other websites. Admins can add, edit or hide lessons on the admin page, and changes reach you the next time you open the app.",
     ["nguồn bài học", "nội dung có bản quyền không", "ai viết bài", "lesson source"]),
    ("dashboard", "about", "Trang Tổng quan cho tôi biết gì?", "What does the Dashboard show?",
     "Trên cùng là bảng chào: ngọn lửa chuỗi ngày học (mỗi ngày học một bài để giữ lửa), số phút hôm nay so với mục tiêu, số nhiệm vụ đã xong, điểm và hạng tuần (khi đăng nhập). Ngay dưới là mục Lộ trình của bạn: thang A1 đến C2, nút Bắt đầu lộ trình và chặng tiếp theo. Sau đó là Nhiệm vụ hôm nay, bảng xếp hạng, Tuần này, điểm từng kỹ năng và bài gần đây. Nhiệm vụ hôm nay gồm tối đa 3 kỹ năng (thẻ từ đến hạn ôn đứng đầu, rồi kỹ năng chưa thử, điểm thấp hoặc lâu chưa luyện), một bài đạt từ 80% và đủ số phút mục tiêu.",
     "At the top is the greeting board: your streak flame (do one lesson a day to keep it lit), minutes today against your goal, tasks done, and points and weekly rank when signed in. Right below is the Your path section: the A1 to C2 line, the Start the path button and the next stop. Then come Today's tasks, the leaderboard, This week, each skill's score and recent lessons. Today's tasks are up to three skills (due word cards first, then skills you have not tried, score low in or have left for a while), one lesson at 80% or more, and your daily minutes.",
     ["nhiệm vụ hôm nay", "kế hoạch hôm nay", "daily plan", "streak", "chuỗi ngày học", "ngọn lửa", "mục tiêu hằng ngày", "trang chủ"]),

    # ---------- placement: the level test ----------
    ("placement-what", "placement", "Bài kiểm tra trình độ là gì?", "What is the level test?",
     "Kiểm tra trình độ là bước đầu tiên khi vào EnglishUp: chưa làm thì mọi trang đều đưa bạn về bài này. Bài có 7 câu trắc nghiệm, xen kẽ câu ngữ pháp điền chỗ trống và câu chọn nghĩa của từ. Câu đầu ở cấp ứng với mức bạn tự chọn trước đó (mới bắt đầu: A1, cơ bản: A2, trung bình: B1, khá giỏi: B2); trả lời đúng thì câu sau khó hơn một cấp, sai thì dễ hơn một cấp, nên các câu hỏi xoay quanh trình độ thật của bạn. Câu hỏi được rút ngẫu nhiên từ kho bài và không giới hạn thời gian.",
     "The level test is your first step in EnglishUp: until you take it, every page leads you back to it. It has 7 multiple-choice questions, taking turns between grammar blanks and word meanings. The first is at the level for the self-rating you chose just before (complete beginner: A1, basic: A2, intermediate: B1, advanced: B2); a right answer makes the next question one level harder and a wrong one one level easier, so the questions settle around your real level. They are drawn at random from the library and have no time limit.",
     ["kiểm tra trình độ", "placement test", "level test", "test đầu vào", "đánh giá trình độ"]),
    ("placement-required", "placement", "Vì sao tôi phải làm bài kiểm tra trước khi vào app?", "Why must I take the level test before using the app?",
     "Vì EnglishUp xếp mọi thứ theo trình độ của bạn. Kết quả bài kiểm tra chọn lộ trình học riêng, và mỗi ngày trong lộ trình đưa bạn nhóm từ và bài học ở đúng cấp. Nếu bỏ qua bước này, bạn dễ học bài quá dễ hoặc quá khó. Chỉ cần làm một lần; sau đó mọi trang đều mở và bạn làm lại lúc nào cũng được.",
     "Because EnglishUp arranges everything around your level. The test result picks your own learning path, and each day on it gives you words and a lesson at the right level. Without it, lessons can easily be too easy or too hard. You only need to take it once; after that every page opens, and you can retake it any time.",
     ["bắt buộc", "tại sao phải kiểm tra", "không vào được app", "bị chuyển về bài kiểm tra", "required test"]),
    ("placement-skip", "placement", "Tôi có bỏ qua bài kiểm tra trình độ được không?", "Can I skip the level test?",
     "Không. Bài kiểm tra là bước bắt buộc và câu nào cũng cần một đáp án, không có nút bỏ qua. Câu nào không biết, bạn cứ chọn đáp án thấy gần đúng nhất: trả lời sai thì câu sau sẽ dễ hơn. Người mới học hoàn toàn có thể nhận kết quả chưa đạt A1 và bắt đầu từ lộ trình A1 → A2. Bài chỉ có 7 câu và không giới hạn thời gian.",
     "No. The test is a required step and every question needs an answer; there is no skip button. When you do not know, pick the option that seems closest: after a wrong answer the next question is easier. Complete beginners may get a below-A1 result and start on the A1 → A2 path. The test has only 7 questions and no time limit.",
     ["bỏ qua bài kiểm tra", "skip the test", "không muốn làm bài kiểm tra", "mới học không biết gì"]),
    ("placement-other-device", "placement", "Tôi đã làm bài kiểm tra trên máy khác rồi", "I already took the level test on another device",
     "Nếu lần trước bạn đã đăng nhập, hãy bấm Đã có tài khoản? Đăng nhập ở góc trên màn hình kiểm tra. Sau khi đồng bộ, kết quả cũ được tải về và app mở luôn, không phải làm lại. Nếu lần trước không đăng nhập, kết quả chỉ nằm trên máy cũ nên bạn cần làm lại bài.",
     "If you were signed in last time, press Have an account? Sign in at the top of the test screen. After syncing, your earlier result comes back and the app opens without a retake. If you were not signed in, the result stayed on the old device, so take the test again.",
     ["máy khác", "điện thoại khác", "đã làm rồi", "another device", "phải làm lại"]),
    ("placement-score", "placement", "Điểm và trình độ được tính thế nào?", "How are the score and level worked out?",
     "Điểm = số câu đúng / 7 × 100. Trình độ ước tính là cấp cao nhất mà bạn đúng ít nhất 60% số câu ở chính cấp đó và ở mọi cấp thấp hơn đã được hỏi; cấp nào bài không hỏi tới thì không tính. Vì vậy đoán trúng một câu ở cấp cao sẽ không được tính nếu cấp thấp hơn chưa đạt. Nếu điểm cao mà bạn tự đánh giá mình ở mức cao hơn, app có thể nâng trình độ lên cho sát hơn.",
     "Score = right answers / 7 × 100. Your estimated level is the highest level where you got at least 60% right on it and on every lower level the test asked about; levels it never asked about do not count. So a lucky guess at a high level does not count if a lower level was not passed. If your score is high and you rated yourself higher, the app may raise the level to fit better.",
     ["cách tính điểm", "đánh giá mức độ", "chấm điểm", "how is my level calculated", "60%", "adaptive test"]),
    ("placement-below-a1", "placement", "Nếu tôi chưa đạt A1 thì sao?", "What if I don't reach A1?",
     "Nếu bạn đúng dưới 60% số câu ở cấp A1, kết quả sẽ là chưa đạt A1. Bạn vẫn được gợi ý lộ trình A1 → A2, bắt đầu từ từ vựng đời sống và các câu giao tiếp cơ bản. Đó là điểm xuất phát bình thường, không có gì phải lo.",
     "If you get fewer than 60% of the A1 questions right, the result is below A1. You are still pointed to the A1 → A2 path, which starts with everyday vocabulary and basic communication. That is a normal starting point, nothing to worry about.",
     ["dưới A1", "chưa đạt", "điểm thấp", "below A1", "mất gốc"]),
    ("placement-retake", "placement", "Tôi có làm lại bài kiểm tra được không?", "Can I retake the level test?",
     "Được, bạn làm lại bao nhiêu lần cũng được, từ mục Kiểm tra trình độ ở thanh bên. Mỗi lần câu hỏi được rút ngẫu nhiên nên sẽ khác lần trước. Kết quả mới nhất chọn lại lộ trình theo trình độ mới. Tiến độ cũ không mất: ngày đã xong và cửa ải đã qua được tính từ lịch sử luyện tập, nên quay lại lộ trình cũ vẫn thấy đủ. Nên làm lại sau khi xong một lộ trình để xem tiến bộ.",
     "Yes, as often as you like, from Level test in the sidebar. Questions are drawn at random each time, so they differ from the last attempt. Your latest result picks the path for your new level again. Nothing is lost: finished days and cleared gates are worked out from your practice history, so the old path still shows them if you go back. Retake it after finishing a path to see your progress.",
     ["làm lại", "retake", "kiểm tra lại", "thi lại"]),
    ("placement-saved", "placement", "Kết quả kiểm tra trình độ được lưu ở đâu?", "Where is my level test result saved?",
     "Kết quả được lưu như một lượt luyện ngữ pháp trong lịch sử và trong cài đặt của bạn, và được đồng bộ nếu có tài khoản. Trả lời xong câu cuối, app cho xem ngay trình độ ước tính, số câu đúng, thang trình độ từ A1 đến C2 và lộ trình đã chọn cho bạn; bấm Bắt đầu lộ trình để vào trang Tổng quan. Mục Lộ trình của bạn ở đó vẫn hiện trình độ và điểm bài đánh giá.",
     "The result is saved as a grammar attempt in your history and in your settings, and synced if you have an account. After the last question the app shows your estimated level, how many answers were right, the levels from A1 to C2 and the path chosen for you; press Start my path to open the Dashboard. The Your path section there keeps showing your level and your score.",
     ["xem lại kết quả", "lịch sử kiểm tra", "test result", "kết quả lưu"]),
    ("cefr", "placement", "A1, A2, B1, B2, C1, C2 là gì?", "What do A1 to C2 mean?",
     "Đó là sáu cấp của Khung tham chiếu châu Âu (CEFR). A1–A2 là sơ cấp: giao tiếp đơn giản về bản thân và đời sống. B1–B2 là trung cấp: xử lý tình huống quen thuộc, nêu ý kiến rõ ràng. C1–C2 là cao cấp: dùng tiếng Anh linh hoạt, chính xác, hiểu sắc thái. Mỗi bài trong app được gắn một cấp.",
     "They are the six levels of the Common European Framework (CEFR). A1–A2 are basic: simple communication about yourself and daily life. B1–B2 are intermediate: handling familiar situations and giving clear opinions. C1–C2 are advanced: flexible, precise English with nuance. Every lesson in the app has a level.",
     ["CEFR", "cấp độ", "trình độ là gì", "level meaning", "B1 là gì"]),
    ("placement-ielts", "placement", "Kết quả có quy đổi ra điểm IELTS không?", "Does the result convert to an IELTS score?",
     "Không. Kết quả là ước tính để định hướng học trong EnglishUp, không phải chứng chỉ và không quy đổi chính xác sang IELTS hay TOEIC. Nếu bạn ôn IELTS, app có 1.615 collocation IELTS Writing trong 25 chủ đề, 200 collocation và 301 cụm động từ IELTS, 417 từ đồng nghĩa nâng cao để diễn đạt lại ý, từ vựng thi và bài đọc, nghe C1–C2.",
     "No. The result is an estimate to guide your study in EnglishUp, not a certificate, and it does not convert exactly to IELTS or TOEIC. If you are preparing for IELTS, the app has 1,615 IELTS Writing collocations in 25 topics, 200 IELTS collocations and 301 IELTS phrasal verbs, 417 advanced synonyms for paraphrasing, exam vocabulary and C1–C2 readings and listening.",
     ["IELTS", "TOEIC", "chứng chỉ", "quy đổi", "band"]),
    ("placement-wrong", "placement", "Tôi thấy kết quả không đúng với trình độ của mình", "My result doesn't feel right",
     "Bài kiểm tra chỉ có 7 câu nên có thể lệch một cấp. Bạn có thể làm lại, hoặc chọn lộ trình mình thấy hợp hơn: chọn lộ trình thấp hơn nếu thấy bài quá khó, cao hơn nếu thấy quá dễ. Sau vài tuần luyện, hãy làm lại để kiểm tra.",
     "The test has only 7 questions, so it can be one level off. Retake it, or choose the path that feels right: a lower one if lessons are too hard, a higher one if they are too easy. After a few weeks, take the test again.",
     ["sai trình độ", "kết quả không chính xác", "too easy", "too hard", "không đúng"]),

    # ---------- roadmap: learning paths ----------
    ("roadmap-what", "roadmap", "Lộ trình học là gì?", "What are the learning paths?",
     "Có 5 lộ trình, mỗi lộ trình là một thế giới trên bản đồ: A1 → A2 Đồng cỏ bình minh, A2 → B1 Rừng tre, B1 → B2 Phố cảng, B2 → C1 Núi tuyết và C1 → C2 Đài thiên văn. Lộ trình đi theo tuần, mỗi tuần 5 ngày học và một cửa ải cuối tuần; các tuần chia thành 4 chặng, ví dụ Từ vựng đời sống hay Câu đơn và các thì cơ bản. Mỗi ngày có một nhóm từ và một bài đọc, nghe, nói, viết hoặc một thì. Ngày học và cửa ải mở lần lượt: xong cái trước thì cái sau mới mở.",
     "There are 5 paths, each a world on the map: A1 → A2 Dawn Meadow, A2 → B1 Bamboo Grove, B1 → B2 Harbour Town, B2 → C1 Snow Peaks and C1 → C2 Star Observatory. A path goes week by week, each week with 5 study days and a gate at the end; the weeks form 4 stages, such as Everyday words or Simple sentences and basic tenses. Each day has a word group and one reading, listening, speaking or writing lesson or a tense. Days and gates open in order: finish one to open the next.",
     ["lộ trình", "roadmap", "learning path", "lộ trình học tập", "kế hoạch học", "thế giới", "bản đồ"]),
    ("roadmap-mine", "roadmap", "Mục Lộ trình của bạn trên trang Tổng quan là gì?", "What is the Your path section on the Dashboard?",
     "Đó là lộ trình app chọn theo kết quả kiểm tra trình độ, nằm ngay dưới bảng chào trên trang Tổng quan. Thang từ A1 đến C2 đánh dấu các trình độ bạn đã đạt, chỗ bạn đang đứng (Bạn ở đây) và mục tiêu của lộ trình, kèm điểm bài đánh giá đầu vào. Bấm Bắt đầu lộ trình (sau đó là Tiếp tục lộ trình, học xong là Xem lại lộ trình) để mở bản đồ lộ trình. Bên dưới là số ngày và cửa ải đã qua, cùng chặng tiếp theo với nút Học Ngày N hoặc Vào cửa ải N. Khách thấy Học thử Ngày 1 và chỉ học được nhóm từ của ngày đó.",
     "It is the path the app picked from your level test result, right under the greeting board on the Dashboard. A line from A1 to C2 marks the levels you have reached, where you are (You are here) and the path's goal, with your level test score. Start the path (Continue the path once you have begun, Review the path when it is done) opens the map of that path. Below are the days and gates you have cleared and the next stop, with Start Day N or Enter the gate N. Guests see Try Day 1 and can only study that day's words.",
     ["lộ trình của tôi", "your path", "nhiệm vụ tiếp theo", "bắt đầu lộ trình", "tiếp tục lộ trình", "next task", "start day"]),
    ("roadmap-choose", "roadmap", "Tôi nên chọn lộ trình nào?", "Which path should I choose?",
     "Bạn không cần tự chọn: làm xong bài Kiểm tra trình độ, app chọn lộ trình bắt đầu từ trình độ của bạn. Kết quả B1 cho lộ trình B1 → B2, chưa đạt A1 cho A1 → A2, còn đạt C2 thì giữ C1 → C2 để duy trì. Nếu thấy chưa hợp, vào trang Lộ trình học, chọn thế giới khác ở hàng trên cùng rồi bấm Theo lộ trình này; lộ trình bạn đang theo ghi Đang theo.",
     "You do not have to choose: when you finish the Level test, the app picks the path that starts at your level. A B1 result gives B1 → B2, below A1 gives A1 → A2, and a C2 result keeps C1 → C2 for maintenance. If it does not feel right, open the Learning paths page, pick another world in the top row and press Follow this path; the path you follow is marked Following.",
     ["chọn lộ trình", "lộ trình phù hợp", "which roadmap", "b1 lên b2", "nên học lộ trình nào"]),
    ("roadmap-duration", "roadmap", "Mỗi lộ trình học trong bao lâu?", "How long does each path take?",
     "Với 5 ngày học mỗi tuần: A1 → A2 dài 8 tuần (40 ngày học, 8 cửa ải), A2 → B1 10 tuần (50 ngày), B1 → B2 12 tuần (60 ngày), còn B2 → C1 và C1 → C2 mỗi lộ trình 16 tuần (80 ngày). Tuần nào cũng kết thúc bằng một cửa ải. Ngày học không khoá theo lịch: xong ngày này là ngày sau mở ra, nên bạn đi nhanh hay chậm hơn đều được.",
     "At 5 study days a week: A1 → A2 takes 8 weeks (40 study days, 8 gates), A2 → B1 10 weeks (50 days), B1 → B2 12 weeks (60 days), and B2 → C1 and C1 → C2 16 weeks each (80 days). Every week ends with a gate. Days are not tied to the calendar: finishing one opens the next, so you can go faster or slower.",
     ["bao lâu", "mấy tuần", "how long", "thời gian học", "bao nhiêu tuần", "bao nhiêu ngày"]),
    ("roadmap-progress", "roadmap", "Làm sao để một ngày trong lộ trình được tính là xong?", "How does a day on my path count as done?",
     "Không cần đánh dấu: app đọc lịch sử luyện tập của bạn. Một ngày xong khi bạn đã chấm mọi từ trong nhóm từ của ngày đó ít nhất một lần (Again, Hard, Good hoặc Easy; từ bỏ qua không tính) và làm xong bài học của ngày. Cửa ải được tính là qua khi bạn đạt từ 70%. Từ và bài bạn đã học ở trang khác cũng được tính, và tiến độ đồng bộ theo tài khoản. Đầu trang Lộ trình học ghi số ngày đã xong, số cửa ải đã qua và phần trăm hoàn thành.",
     "There is nothing to tick: the app reads your practice history. A day is done when you have rated every word in its group at least once (Again, Hard, Good or Easy; skipped words do not count) and finished its lesson. A gate counts as cleared at 70% or more. Words and lessons you studied on other pages count too, and progress syncs with your account. The top of the Learning paths page shows days done, gates cleared and the share complete.",
     ["đánh dấu", "tick", "hoàn thành nhiệm vụ", "tiến độ lộ trình", "mark done", "ngày đã xong", "chưa xong ngày"]),
    ("roadmap-switch", "roadmap", "Tôi có đổi sang lộ trình khác được không?", "Can I switch to another path?",
     "Được. Ở trang Lộ trình học, chọn thế giới khác ở hàng trên cùng để xem bản đồ của nó, rồi bấm Theo lộ trình này; mục Lộ trình của bạn ở Tổng quan sẽ theo lộ trình mới. Tiến độ không mất, vì ngày đã xong được tính từ lịch sử luyện tập: bạn quay lại lộ trình cũ lúc nào cũng được.",
     "Yes. On the Learning paths page, pick another world in the top row to see its map, then press Follow this path; the Your path section on the Dashboard then follows the new one. No progress is lost, because finished days are worked out from your practice history: you can go back to the old path at any time.",
     ["đổi lộ trình", "chuyển lộ trình", "switch path", "học lộ trình khác"]),
    ("roadmap-tasks", "roadmap", "Mỗi ngày học trong lộ trình gồm những gì?", "What is in each day of a path?",
     "Mỗi ngày có hai việc. Một là nhóm từ: tối đa 20 từ cùng chủ đề, đúng nhóm đó trên trang Từ vựng; bấm Học từ để mở. Nửa đầu lộ trình dùng từ của cấp bắt đầu, nửa sau dùng từ của cấp đích. Hai là một bài trong kho: bài đọc, nghe, nói, viết hoặc một thì ở trang Ngữ pháp; bấm Mở bài để vào. Loại bài theo trọng tâm của chặng, ví dụ chặng ngữ pháp xen kẽ các thì với bài đọc. Ngày đã xong vẫn mở được, với nút Làm lại để ôn.",
     "Each day has two parts. First, a word group: up to 20 words on one topic, the same group as on the Vocabulary page; Study opens it. The first half of a path uses words of the starting level, the second half the target level. Second, one lesson from the library: a reading, listening, speaking or writing lesson, or a tense on the Grammar page; Open takes you there. The lesson type follows the stage's focus, for example the grammar stage mixes tenses with readings. Finished days stay open, with Again to review.",
     ["nhiệm vụ", "task", "làm gì trong lộ trình", "các bước học", "ngày học", "học từ", "mở bài"]),
    ("roadmap-gate", "roadmap", "Cửa ải trong lộ trình là gì?", "What is a gate on my path?",
     "Cuối mỗi tuần có một cửa ải: 10 câu hỏi về các từ bạn đã học trong tuần, mỗi câu chọn nghĩa tiếng Việt đúng của từ trong 4 đáp án. Đạt từ 70% là qua và tuần sau mở ra; chưa đạt thì ôn lại các từ của tuần rồi thử lại, không giới hạn số lần, và app giữ điểm cao nhất. Cửa ải cuối có 15 câu về các từ của chặng cuối; qua cửa ải này là bạn hoàn thành lộ trình. Cửa ải cần tài khoản.",
     "Each week ends with a gate: 10 questions on the words you studied that week, each asking for the word's Vietnamese meaning among 4 options. At 70% or more you pass and the next week opens; below that, review the week's words and try again, as often as you like, and your best score is kept. The final gate has 15 questions on the words of the last stage; passing it completes the path. Gates need an account.",
     ["cửa ải", "gate", "qua cửa ải", "không qua được cửa ải", "kiểm tra cuối tuần", "70%", "final gate"]),
    ("roadmap-daily", "roadmap", "Mỗi ngày tôi nên học bao nhiêu?", "How much should I study each day?",
     "Đều đặn quan trọng hơn học dồn: khoảng 20 đến 30 phút mỗi ngày là tốt. Đặt số phút mục tiêu ở Cài đặt; Tổng quan theo dõi nó ở ô phút hôm nay và trong Nhiệm vụ hôm nay. Mỗi ngày nên ôn thẻ từ đến hạn trước, rồi học một ngày của lộ trình: một nhóm từ và một bài học. Còn thời gian thì làm tiếp Nhiệm vụ hôm nay.",
     "Consistency matters more than long sessions: about 20 to 30 minutes a day works well. Set a daily minute goal in Settings; the Dashboard tracks it in the minutes-today tile and in Today's tasks. Each day, review due word cards first, then do one day of your path: a word group and a lesson. With time left, carry on with Today's tasks.",
     ["học bao lâu", "mỗi ngày", "daily goal", "mục tiêu phút", "bao nhiêu phút"]),
    ("roadmap-finish", "roadmap", "Xong một lộ trình rồi tôi làm gì tiếp?", "What do I do after finishing a path?",
     "Qua cửa ải cuối là bạn hoàn thành thế giới đó, và trang Lộ trình học có nút sang thế giới kế tiếp, ví dụ từ Phố cảng sang Núi tuyết. Hãy làm lại Kiểm tra trình độ: nếu đã lên cấp, app chuyển bạn sang lộ trình mới; bạn cũng có thể mở thế giới kế tiếp và bấm Theo lộ trình này. Nếu chưa lên cấp, mở lại các ngày và cửa ải đã qua để ôn, và luyện thêm bài cùng cấp.",
     "Passing the final gate finishes that world, and the Learning paths page offers a button on to the next one, for example from Harbour Town to Snow Peaks. Retake the Level test: if you have moved up, the app moves you to the new path; you can also open the next world and press Follow this path. If not yet, reopen finished days and gates to review, and practise more lessons at the same level.",
     ["hoàn thành lộ trình", "xong lộ trình", "next path", "lên cấp", "thế giới tiếp theo"]),

    # ---------- practice: how each page works ----------
    ("vocabulary", "practice", "Học từ vựng trong app như thế nào?", "How does vocabulary practice work?",
     "Từ vựng chia thành 9 nhóm chủ đề: Hằng ngày, Công việc & học tập, Chuyên ngành, Ôn thi nâng cao, Từ vựng VSTEP, Collocation IELTS Writing, Collocation IELTS, Cụm động từ IELTS và Từ đồng nghĩa nâng cao. Mỗi chủ đề chia thành nhóm 20 từ với 4 chế độ luyện. Sau mỗi thẻ bạn tự chấm Again, Hard, Good hoặc Easy, và app hẹn ngày ôn lại theo thuật toán SM-2.",
     "Words are grouped into nine sections: Everyday, Work & study, Specialist, Advanced exam, VSTEP vocabulary, IELTS Writing collocations, IELTS Collocations, IELTS Phrasal Verbs and Advanced synonyms. Each topic splits into sets of 20 with four practice modes. After each card you rate it Again, Hard, Good or Easy, and the app schedules the next review with SM-2.",
     ["học từ", "flashcard", "ôn tập", "SRS", "spaced repetition", "thẻ từ"]),
    ("vocab-sections", "practice", "Collocation IELTS và Từ đồng nghĩa nâng cao học ở đâu?", "Where are the IELTS collocations and advanced synonyms?",
     "Trong trang Từ vựng, chọn nhóm Collocation IELTS Writing (1.615 cụm từ trong 25 chủ đề như Giáo dục, Môi trường, Du lịch), Collocation IELTS (200 cụm trong 15 chủ đề như sách, phim, lễ hội), Cụm động từ IELTS (301 cụm trong 30 chủ đề) hoặc Từ đồng nghĩa nâng cao (417 từ trong 11 chủ đề). Định nghĩa của mỗi từ đồng nghĩa ghi nó thay cho từ cơ bản nào, ví dụ huge thay cho big, giúp bạn diễn đạt lại ý khi viết.",
     "On the Vocabulary page, choose IELTS Writing collocations (1,615 phrases in 25 topics such as Education, Environment and Tourism), IELTS Collocations (200 phrases in 15 topics such as books, films and festivals), IELTS Phrasal Verbs (301 in 30 topics) or Advanced synonyms (417 words in 11 topics). Each synonym's definition names the basic word it replaces, such as huge for big, which helps you paraphrase in writing.",
     ["collocation", "từ đồng nghĩa", "synonyms", "IELTS vocabulary", "paraphrase", "nhóm từ vựng", "phrasal verbs", "cụm động từ"]),
    ("listening", "practice", "Trang Luyện nghe hoạt động thế nào?", "How does the Listening page work?",
     "Có 300 bài hội thoại và bài nói từ A1 đến C2, cùng phần Chép chính tả. Bài được đọc bằng giọng máy của trình duyệt; bạn chỉnh được tốc độ và nghe lại từng câu. Trả lời câu hỏi xong thì bản chép lời, giải thích và câu làm bằng chứng mới hiện ra.",
     "There are 300 dialogues and talks from A1 to C2, plus Dictation. Lessons are read by your browser's voice; you can change the speed and replay each sentence. The transcript, explanations and evidence appear after you answer.",
     ["luyện nghe", "listening", "nghe không rõ", "bản chép lời", "transcript", "chép chính tả"]),
    ("speaking", "practice", "Luyện nói có chấm phát âm không?", "Does speaking practice score my pronunciation?",
     "Luyện nói có ba phần. Ở Đọc & nhại mẫu và Nói theo chủ đề (60 đến 120 giây), bạn ghi âm rồi nghe lại; bật nhận dạng giọng nói (mặc định tắt, chạy tốt nhất trên Chrome và Edge) thì app so khớp lời bạn với câu mẫu, tức là so khớp chữ chứ không chấm phát âm. Âm thanh không được lưu. Thi nói IELTS với AI (cần đăng nhập) thì có chấm: giám khảo AI đọc câu hỏi, Google Gemini chấm câu trả lời mà không lưu lại, và bạn nhận band ước lượng theo 4 tiêu chí, có cả Phát âm, kèm các từ phát âm chưa đúng. Mỗi ngày tối đa 3 lượt thi.",
     "Speaking has three parts. In Read & shadow and Topic talk (60 to 120 seconds) you record yourself and listen back; turn on speech recognition (off by default, best in Chrome and Edge) and the app matches what you said to the model text, a word match rather than a pronunciation rating. Audio is never saved. The IELTS test with AI (sign-in needed) does mark you: an AI examiner reads the questions, Google Gemini marks your answers without storing them, and you get an estimated band on four criteria, Pronunciation included, with the words you mispronounced. You can take up to 3 tests a day.",
     ["luyện nói", "phát âm", "speaking", "ghi âm", "micro", "microphone", "thi nói", "IELTS speaking", "giám khảo AI", "band"]),
    ("reading", "practice", "Luyện đọc có gì?", "What is in Reading practice?",
     "Có 300 bài đọc từ A1 đến C2, mỗi bài 5 câu hỏi: trắc nghiệm, Đúng/Sai/Không có thông tin và trả lời ngắn. Sau khi bấm Kiểm tra, bạn xem giải thích và câu trong bài làm bằng chứng. Bấm vào một từ trong bài để tra nghĩa.",
     "There are 300 readings from A1 to C2 with 5 questions each: multiple choice, True/False/Not Given and short answers. After Check answer you see explanations and the sentence that proves each answer. Tap a word in the text to look it up.",
     ["luyện đọc", "reading", "true false not given", "tra từ", "bài đọc"]),
    ("writing", "practice", "Bài viết của tôi được chấm thế nào?", "How is my writing checked?",
     "Có 300 đề viết từ A1 đến C2: thư, nghị luận, miêu tả và kể chuyện, gồm 200 đề dạng VSTEP. Bản nháp tự lưu. Khi nộp, trợ giảng AI chấm 4 tiêu chí (Hoàn thành đề bài, Mạch lạc & liên kết, Từ vựng, Ngữ pháp & chính tả), trích lỗi kèm cách sửa, ước lượng trình độ bài viết và gợi ý bản viết lại. Lượt chấm AI mỗi ngày có hạn và trang cho biết số lượt còn lại; khi hết lượt, AI bận hoặc mất mạng, app chấm theo quy tắc trên máy: độ dài, từ nối, dấu câu và lỗi thường gặp. Đây là gợi ý để sửa bài, không phải điểm chứng chỉ.",
     "There are 300 writing tasks from A1 to C2: emails, opinions, descriptions and stories, 200 of them in VSTEP format. Drafts save as you type. When you submit, the AI tutor marks four criteria (Task achievement, Coherence & cohesion, Vocabulary, Grammar & accuracy), quotes your mistakes with corrections, estimates the level your text shows and suggests a rewrite. AI gradings are limited each day and the page shows how many are left; when they run out, or the AI is busy or offline, the app checks on your device with simple rules: length, linking words, punctuation and common mistakes. It is guidance for revising, not an exam score.",
     ["luyện viết", "writing", "chấm bài viết", "nhận xét", "feedback", "bản nháp"]),
    ("grammar", "practice", "Trang Ngữ pháp có những gì?", "What is on the Grammar page?",
     "Ngữ pháp có hai phần: Cấu trúc câu với 100 mẫu câu kèm bài điền chỗ trống, và Các thì với 13 thì xếp trên trục quá khứ, hiện tại, tương lai. Mỗi thì có công thức khẳng định, phủ định, nghi vấn, cách dùng kèm ví dụ, dấu hiệu nhận biết, lưu ý và 3 câu luyện nhanh.",
     "Grammar has two parts: Sentence patterns, with 100 patterns and gap-fill practice, and Tenses, with 13 tenses on a past, present and future timeline. Each tense shows affirmative, negative and question forms, uses with examples, signal words, a tip and 3 quick checks.",
     ["ngữ pháp", "grammar", "các thì", "tenses", "cấu trúc câu", "12 thì"]),
    ("games", "practice", "Trò chơi trong app là gì?", "What games are there?",
     "Có hai cuộc đua 60 giây: Đua từ vựng (chọn nghĩa tiếng Việt) và Đua ngữ pháp (chọn từ đúng cho chỗ trống, 133 câu về 15 chủ điểm). Điểm = 10 × số câu đúng + 5 × chuỗi đúng dài nhất. Trò chơi cần tài khoản và mạng, và mỗi cuộc đua có bảng xếp hạng tuần (từ thứ Hai, giờ Việt Nam) và mọi thời điểm.",
     "There are two 60-second races: the vocabulary race (choose the Vietnamese meaning) and the grammar race (choose the right word for the blank, 133 questions on 15 grammar points). Score = 10 × correct + 5 × best combo. Games need an account and the internet, and each race has a weekly leaderboard (from Monday, Vietnam time) and an all-time one.",
     ["trò chơi", "game", "đua", "race", "bảng xếp hạng trò chơi"]),
    ("lesson-list", "practice", "Làm sao tìm bài phù hợp nhanh?", "How do I find the right lesson quickly?",
     "Ở các trang Đọc, Nghe, Nói, Viết: chọn cấp trên dải trình độ (mỗi ô hiện số bài đã làm trên 50), lọc chủ đề, tìm theo tên bài hoặc bật Chỉ bài chưa làm. Nút Bài tiếp theo mở ngay bài chưa làm đầu tiên.",
     "On Reading, Listening, Speaking and Writing: pick a level on the level band (each step shows done out of 50), filter by topic, search by title or switch on Not done yet. The Next lesson button opens the first lesson you have not done.",
     ["tìm bài", "lọc bài", "bài tiếp theo", "find lesson", "chưa làm"]),
    ("points", "practice", "Điểm và huy hiệu được tính thế nào?", "How do points and badges work?",
     "Khi đăng nhập, mỗi lượt luyện mới được 1 + (điểm bài / 25, làm tròn xuống), tức 1 đến 5 điểm, tối đa 300 điểm mỗi ngày. Có 6 huy hiệu cộng điểm thưởng: lần luyện đầu tiên, chuỗi 3 và 7 ngày, luyện đủ 5 kỹ năng, 10 bài điểm tuyệt đối và ôn 100 từ. Bảng xếp hạng chỉ hiện người đã bật hiển thị ở trang Tài khoản.",
     "When signed in, each new attempt earns 1 + floor(score / 25), so 1 to 5 points, up to 300 points a day. Six badges add bonus points: first practice, 3- and 7-day streaks, all five skills, ten perfect scores and 100 reviewed words. The leaderboard shows only learners who opted in on the Account page.",
     ["điểm", "points", "huy hiệu", "badge", "thành tích", "bảng xếp hạng", "leaderboard"]),

    ("tutor-chat", "practice", "Mở và dùng trợ giảng Tom thế nào?", "How do I open and use Tutor Tom?",
     "Bấm nút tròn có hình Tom (lúc đầu ở góc dưới bên phải mọi trang) để mở khung chat nhỏ; khung mở ngay cạnh nút và vẫn mở khi bạn chuyển trang. Muốn Tom ở chỗ khác, hãy kéo nút đi, hoặc chọn nút rồi dùng phím mũi tên; phím Home đưa Tom về góc. Trang Trợ giảng Tom ở thanh bên có danh sách các cuộc trò chuyện. Enter để gửi, Shift + Enter để xuống dòng, Esc để đóng. Bấm số nguồn dưới câu trả lời để mở bài học liên quan.",
     "Press the round Tom button (at first in the bottom-right corner of every page) to open the mini chat; it opens beside the button and stays open as you move between pages. To put Tom elsewhere, drag the button, or select it and use the arrow keys; Home puts Tom back in the corner. The Tutor Tom page in the sidebar lists your conversations. Enter sends, Shift + Enter adds a line and Escape closes. Click a source under an answer to open the related lesson.",
     ["mở trợ giảng", "trợ giảng AI", "khung chat", "chat", "how to use the tutor", "lịch sử trò chuyện", "di chuyển trợ giảng", "kéo nút Tom", "move the tutor"]),

    # ---------- account and study habits ----------
    ("sync", "account", "Học trên nhiều thiết bị thì làm sao?", "How do I study on several devices?",
     "Đăng nhập cùng một tài khoản trên các thiết bị. App tự đồng bộ khi mở, ngay sau mỗi lượt luyện mới và khi bạn bấm đồng bộ. Lưu ý: khi đăng nhập, tiến độ đang có trên trình duyệt đó sẽ được gộp vào tài khoản.",
     "Sign in with the same account on each device. The app syncs when it opens, shortly after each new attempt and when you ask it to. Note that signing in merges the progress already in that browser into your account.",
     ["đồng bộ", "sync", "điện thoại và máy tính", "nhiều máy", "devices"]),
    ("backup", "account", "Sao lưu và khôi phục dữ liệu thế nào?", "How do I back up and restore my data?",
     "Vào Cài đặt, chọn xuất bản sao lưu để tải về một tệp JSON chứa cài đặt, lịch sử luyện, thẻ ôn tập, bản nháp và bài viết. Khi cần, nhập lại tệp đó để khôi phục. Bản sao lưu không chứa mật khẩu hay mã đăng nhập.",
     "In Settings, export a backup to download a JSON file with your settings, practice history, review cards, drafts and writing. Import that file later to restore. Backups never contain passwords or sign-in tokens.",
     ["sao lưu", "backup", "khôi phục", "restore", "xuất dữ liệu"]),
    ("privacy", "account", "Trò chuyện với trợ giảng có an toàn không?", "Is it safe to chat with the tutor?",
     "Câu hỏi của bạn được gửi tới bản miễn phí của Google Gemini để tạo câu trả lời, và Google có thể dùng chúng để cải thiện sản phẩm. Vì vậy đừng nhập họ tên, số điện thoại, địa chỉ hay thông tin cá nhân khác. Cuộc trò chuyện được lưu trên máy chủ của EnglishUp và bạn có thể xoá.",
     "Your questions go to the free tier of Google Gemini to produce answers, and Google may use them to improve its products. So do not type your name, phone number, address or other personal details. Conversations are kept on EnglishUp's server and you can delete them.",
     ["bảo mật", "privacy", "thông tin cá nhân", "xoá cuộc trò chuyện", "an toàn"]),
    ("study-tips", "account", "Làm sao để nhớ từ vựng lâu hơn?", "How can I remember words longer?",
     "Ôn đúng hẹn: thẻ đến hạn ở trang Từ vựng được xếp lịch để bạn ôn ngay trước khi quên. Học từ trong câu ví dụ, nghe phát âm, tự đặt câu mới và gặp lại từ trong bài đọc, bài nghe. Mỗi ngày một nhóm nhỏ hiệu quả hơn học dồn nhiều từ một lúc.",
     "Review on time: due cards on the Vocabulary page are scheduled just before you would forget them. Learn words in example sentences, listen to them, make your own sentences and meet them again in readings and listening. A small group each day works better than many words at once.",
     ["nhớ từ", "quên từ", "remember words", "mẹo học từ", "học từ vựng hiệu quả"]),
    ("speaking-fear", "account", "Tôi ngại nói vì sợ sai", "I'm afraid of making mistakes when speaking",
     "Sai là một phần bình thường của việc học. Hãy bắt đầu với Đọc và nhại mẫu: nghe câu mẫu, ghi âm, nghe lại và so sánh. Khi đã quen, chuyển sang Nói theo chủ đề, bám theo 3 gợi ý của đề. Ghi âm chỉ ở trên máy bạn và không được lưu lại.",
     "Mistakes are a normal part of learning. Start with Read and shadow: listen to the model, record yourself, listen back and compare. When you feel ready, move to Topic talk and follow the task's three cues. Recordings stay on your device and are never saved.",
     ["sợ nói", "ngại nói", "tự tin", "nói tiếng Anh", "confidence"]),
    ("which-skill", "account", "Tôi nên học kỹ năng nào trước?", "Which skill should I learn first?",
     "Nếu mới bắt đầu, hãy ưu tiên từ vựng và nghe, vì chúng là nền cho nói, đọc và viết. Cách dễ nhất là theo lộ trình hợp với trình độ: ngày nào cũng có một nhóm từ, còn bài học đổi dần qua đọc, nghe, nói, viết và các thì. Nhiệm vụ hôm nay ở Tổng quan cũng nhắc kỹ năng bạn chưa thử, điểm thấp hoặc lâu chưa luyện.",
     "If you are starting out, put vocabulary and listening first, because they support speaking, reading and writing. The easiest way is to follow the path for your level: every day has a word group, and the lessons move through reading, listening, speaking, writing and tenses. Today's tasks on the Dashboard also point out skills you have not tried, score low in or have left for a while.",
     ["kỹ năng nào", "học gì trước", "which skill", "ưu tiên", "thứ tự học"]),
]

# ---------- 2026-12-03: accounts, two pages and other languages ----------
MORE_APP = [
    ("google-signin", "account", "Đăng nhập hoặc đăng ký bằng tài khoản Gmail thế nào?", "How do I sign in or register with a Gmail account?",
     "Trên trang Đăng nhập, bấm nút Google rồi chọn tài khoản Gmail. Nếu nút ghi Tiếp tục với tài khoản Gmail (ở tab Tạo tài khoản là Đăng ký bằng tài khoản Gmail), hãy nhập địa chỉ @gmail.com và mật khẩu ở trên rồi bấm nút. Tài khoản mới là Học viên và, như mọi tài khoản, phải trả lời 3 câu khảo sát và làm bài Kiểm tra trình độ 7 câu trước khi vào học; kết quả chọn lộ trình cho bạn. Nếu vừa làm bài trên máy này rồi mới tạo tài khoản, kết quả được giữ lại; nếu tài khoản đã làm bài trên máy khác, kết quả được đồng bộ về.",
     "On the Sign-in page, press the Google button and choose your Gmail account. If the button says Continue with Gmail (Sign up with Gmail on the Create account tab), first type your @gmail.com address and password above, then press it. A new account is a Learner account and, like every account, answers three profile questions and takes the 7-question Level test before the learning pages open; the result picks your path. If you took the test on this device just before creating the account, that result is kept; if the account took it on another device, the result syncs back.",
     ["đăng nhập gmail", "đăng ký gmail", "google login", "sign in with google", "tài khoản google", "vào trang học tập"]),
    ("admin-approval", "account", "Tài khoản Học viên và Quản trị viên khác nhau thế nào?", "What is the difference between a Learner account and an Admin account?",
     "Mọi tài khoản đăng ký mới hoặc đăng nhập bằng Gmail đều mặc định là Học viên và chỉ truy cập khu vực học tập. Chỉ những tài khoản được Quản trị viên bấm Duyệt quản trị và Xác nhận duyệt trong danh sách Người dùng của trang Quản trị (/admin) mới có quyền Quản trị để xem thống kê hệ thống, quản lý học liệu và quản lý dữ liệu RAG.",
     "Every newly registered or Gmail account defaults to a Learner and only accesses the learning workspace. Only accounts explicitly approved by an existing administrator via Grant admin and Confirm admin in the Users list of the Admin page (/admin) receive the Admin role to view system metrics, manage lessons and manage RAG chunks.",
     ["quyền admin", "duyệt quản trị", "học viên", "quản trị viên", "trang admin", "grant admin"]),
    ("tutor-voice", "practice", "Làm sao hỏi Tom bằng giọng nói và nghe Tom đọc câu trả lời?", "How do I ask Tom by voice and hear answers read aloud?",
     "Trong khung chat của Trợ giảng Tom, bấm nút VI hoặc EN để chọn ngôn ngữ nói, rồi bấm biểu tượng micro (Hỏi bằng giọng nói) để đọc câu hỏi; chữ sẽ hiện trực tiếp trong ô nhập để bạn kiểm tra trước khi bấm Gửi. Để nghe Tom đọc, bấm nút Nghe dưới từng câu trả lời hoặc bật công tắc Tự đọc câu trả lời ở thanh đầu khung chat.",
     "In Tutor Tom's chat box, click the VI or EN button to pick your speaking language, then click the microphone button (Ask by voice) to dictate your question; the transcript appears in the input box so you can review it before pressing Send. To hear Tom speak, click Listen under any reply or turn on Read answers aloud in the chat header.",
     ["hỏi bằng giọng nói", "tự đọc câu trả lời", "micro trợ giảng", "nghe tom đọc", "voice input", "read answers aloud"]),
    ("vstep-practice", "practice", "Ôn thi VSTEP B1, B2, C1 trong EnglishUp như thế nào?", "How do I prepare for the VSTEP B1, B2 and C1 exam in EnglishUp?",
     "EnglishUp có bộ 250 từ vựng VSTEP chia theo 8 chủ đề ở trang Từ vựng (nhóm Từ vựng VSTEP) và 200 đề viết theo đúng cấu trúc VSTEP từ B1 đến C2 ở trang Luyện viết: 100 đề Task 1 viết thư hoặc email phản hồi (tối thiểu 120 từ) và 100 đề Task 2 viết bài luận học thuật (tối thiểu 250 từ) kèm câu hỏi gợi ý dàn bài và chấm điểm tự động.",
     "EnglishUp includes 250 VSTEP vocabulary words across 8 topics on the Vocabulary page (under the VSTEP section) and 200 VSTEP-format writing tasks from B1 to C2 on the Writing page: 100 Task 1 email reply prompts (120+ words) and 100 Task 2 essay prompts (250+ words) with guiding outline questions and automatic feedback.",
     ["vstep", "ôn thi vstep", "vstep b1 b2 c1", "vstep writing task 1 task 2", "từ vựng vstep"]),
    ("multi-language", "about", "EnglishUp có học tiếng Nhật và tiếng Trung được không?", "Can I also practise Japanese and Chinese in EnglishUp?",
     "EnglishUp hiện tập trung vào tiếng Anh từ A1 đến C2. Tiếng Nhật và tiếng Trung mới ở mức thử nghiệm và sẽ được phát triển sau: chọn Tiếng Nhật hoặc Tiếng Trung ở ô Đang học trên thanh bên thì có 2.000 từ cho mỗi thứ tiếng, chia theo 20 chủ đề, kèm cách đọc (romaji hoặc pinyin) và nghĩa tiếng Việt, cùng 3 bài nhập môn. Hai thứ tiếng này chưa chia cấp JLPT hay HSK, chưa có câu ví dụ, bài kiểm tra trình độ hay lộ trình học, và Tom chỉ trả lời từ bài học tiếng Anh.",
     "EnglishUp currently focuses on English from A1 to C2. Japanese and Chinese are only a trial for now and will be developed later: choosing Japanese or Chinese under Learning in the sidebar gives 2,000 words for each language in 20 topics, with romaji or pinyin readings and Vietnamese meanings, plus 3 starter lessons. They have no JLPT or HSK levels, example sentences, level test or learning path yet, and Tom answers only from the English lessons.",
     ["tiếng nhật", "tiếng trung", "japanese", "chinese", "jlpt", "hsk", "ngôn ngữ học"]),
]


from guide_grammar import GRAMMAR, STUDY, ADVANCED_GRAMMAR  # noqa: E402
from guide_words import WORDS, PHRASES, MORE_WORDS, WORK_PHRASES  # noqa: E402
from guide_skills import PRONUNCIATION, WRITING, MORE_PRONUNCIATION, MORE_WRITING  # noqa: E402
from guide_communication import COMMUNICATION_PHRASES  # noqa: E402
from guide_web_and_comm import WEB_AND_BASIC_GUIDES  # noqa: E402

G += GRAMMAR + STUDY + WORDS + PHRASES + PRONUNCIATION + WRITING
# Newer batches follow all of the above in the JSON, so they go last and earlier order never changes.
G += MORE_APP + ADVANCED_GRAMMAR + MORE_WORDS + WORK_PHRASES + MORE_PRONUNCIATION + MORE_WRITING
G += COMMUNICATION_PHRASES + WEB_AND_BASIC_GUIDES


def main():
    out = []
    for slug, category, qvi, qen, avi, aen, keywords in G:
        assert category in CATEGORIES, slug
        assert len(qvi) + len(qen) + 3 < 180, slug
        assert len(avi.split()) <= 120 and len(aen.split()) <= 120, slug
        out.append({"id": f"g-{slug}", "category": category, "question": {"vi": qvi, "en": qen},
                    "answer": {"vi": avi, "en": aen}, "keywords": keywords})
    assert len({g["id"] for g in out}) == len(out) == 350, len(out)
    path = pathlib.Path(__file__).resolve().parent.parent / "src" / "data" / "guides.json"
    path.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(len(out), "guide entries", {c: sum(1 for g in out if g["category"] == c) for c in CATEGORIES})


main()
