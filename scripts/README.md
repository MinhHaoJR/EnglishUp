# Script sinh nội dung

Các script ở đây ghi dữ liệu học vào `src/data/*.json`. Chạy từ thư mục gốc của repo, ví dụ `python scripts/create-tenses.py`. Mỗi script tự tìm đường dẫn theo vị trí của chính nó, nên **đừng chuyển script sang thư mục khác**. Schema và quy tắc biên soạn nằm trong [docs/CONTENT.md](../docs/CONTENT.md).

Sau khi sinh lại nội dung tiếng Anh: chạy `dotnet run --project EnglishUp.Api -- seed` trong `server/` để đưa vào cơ sở dữ liệu. Nội dung mới cho trợ giảng Tom cần `ingest` (xem README).

| Script                          | Ghi ra                                            | Nguồn                                                               |
| ------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------- |
| `create-reading-passages.py`    | `reading.json`                                    | trong script; bản dịch ở `content/reading-vi.jsonl`                 |
| `create-listening-lessons.py`   | `listening.json`                                  | trong script                                                        |
| `create-speaking-prompts.py`    | `speaking.json`                                   | trong script                                                        |
| `create-writing-prompts.py`     | `writing.json`                                    | `content/writing-questions.txt`, `content/writing-vstep.jsonl`      |
| `create-grammar-quiz.py`        | `grammar-quiz.json`                               | trong script                                                        |
| `create-tenses.py`              | `tenses.json`                                     | trong script                                                        |
| `create-roadmaps.py`            | `roadmaps.json`                                   | trong script                                                        |
| `create-guides.py`              | `guides.json` (hướng dẫn của Tom)                 | `guide_grammar.py`, `guide_words.py`, `guide_skills.py`             |
| `create-collocations.py`        | `vocabulary-collocations.json`                    | `content/ielts-collocations-*.txt`                                  |
| `create-phrasal-verbs.py`       | `vocabulary-phrasal.json`                         | trong script                                                        |
| `create-common-verbs.py`        | `vocabulary-verbs.json`                           | trong script                                                        |
| `create-synonyms.py`            | `vocabulary-synonyms.json`                        | `content/synonyms-*.txt`                                            |
| `create-vstep-vocabulary.py`    | `vocabulary-vstep.json`                           | `content/vstep-vocabulary.jsonl`                                    |
| `expand-vocabulary.mjs`         | `vocabulary.json`, `vocabulary-it.json` (mở rộng) | `content/*-vocabulary.txt`                                          |
| `build-language-vocabulary.mjs` | `language-vocabulary.json` (Nhật, Trung)          | `content/japanese-vocabulary.txt`, `content/chinese-vocabulary.txt` |
| `create-vocabulary.mjs`         | 160 từ gốc                                        | chỉ để lưu nguồn gốc, đừng chạy lại (xem `docs/CONTENT.md`)         |

`content/import-samples/` chứa tệp mẫu CSV và Word cho chức năng nhập hàng loạt trong trang quản trị.
