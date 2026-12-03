import { useApp } from '../../app/store';
import type { IconName } from '../../components/SkillIcon';
import { ApiError, AuthError } from '../../services/auth';
import type { DocumentIssue } from '../../services/admin';

type Bi = (vi: string, en: string) => string;

/** Each kind of passage in Tom's knowledge, as the admin knows it. */
export const sourceMeta: Record<string, { icon: IconName; vi: string; en: string }> = {
  document: { icon: 'file', vi: 'Tài liệu nạp thêm', en: 'Added documents' },
  reading: { icon: 'reading', vi: 'Bài đọc', en: 'Reading' },
  listening: { icon: 'listening', vi: 'Bài nghe', en: 'Listening' },
  writing: { icon: 'writing', vi: 'Đề viết', en: 'Writing' },
  grammar: { icon: 'grammar', vi: 'Cấu trúc câu', en: 'Sentence patterns' },
  speaking: { icon: 'speaking', vi: 'Bài nói', en: 'Speaking' },
  word: { icon: 'vocabulary', vi: 'Từ vựng', en: 'Vocabulary' },
  quiz: { icon: 'choice', vi: 'Câu hỏi ngữ pháp', en: 'Grammar questions' },
  relation: { icon: 'swap', vi: 'Đồng nghĩa, trái nghĩa', en: 'Word relations' },
  roadmap: { icon: 'roadmap', vi: 'Lộ trình học', en: 'Learning paths' },
  guide: { icon: 'assistant', vi: 'Hướng dẫn Tom', en: 'Tutor guides' },
};

export function sourceName(sourceType: string, bi: Bi) {
  const meta = sourceMeta[sourceType];
  return meta ? bi(meta.vi, meta.en) : sourceType;
}

/** Numbers and dates in the interface language (1.000 in Vietnamese, 1,000 in English). */
export function useFormat() {
  const language = useApp((s) => s.settings.language);
  const locale = language === 'vi' ? 'vi-VN' : 'en-GB';
  return {
    num: (n: number) => n.toLocaleString(locale),
    date: (iso: string) =>
      new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' }),
  };
}

/** What a checked file or document needs, in a sentence the admin can act on. */
export function issueText(issue: DocumentIssue, bi: Bi, num: (n: number) => string) {
  const count = issue.count ?? 0;
  const detail = issue.detail ?? '';
  const plural = count === 1 ? '' : 's';
  switch (issue.code) {
    case 'file-type':
      return bi(
        `Không nhận tệp ${detail || 'loại này'}; chỉ nhận .txt, .md, .csv và .json.`,
        `${detail ? `${detail} files are` : 'This file type is'} not accepted; use .txt, .md, .csv or .json.`,
      );
    case 'file-empty':
      return bi('Tệp trống.', 'The file is empty.');
    case 'file-too-large':
      return bi(
        `Tệp dài ${num(count)} ký tự, quá giới hạn 500.000; hãy tách thành nhiều tệp.`,
        `The file has ${num(count)} characters, over the 500,000 limit; split it into several files.`,
      );
    case 'file-binary':
      return bi(
        'Đây không phải tệp văn bản (có thể là ảnh, PDF hoặc tệp nén).',
        'This is not a text file (perhaps an image, PDF or archive).',
      );
    case 'file-encoding':
      return bi(
        `${num(count)} ký tự không đọc được; hãy lưu tệp ở dạng UTF-8.`,
        `${num(count)} character${plural} could not be read; save the file as UTF-8.`,
      );
    case 'file-no-documents':
      return bi('Không tìm thấy tài liệu nào trong tệp.', 'No documents found in the file.');
    case 'csv-quote':
      return bi(
        'Có dấu ngoặc kép chưa đóng; hãy kiểm tra lại tệp CSV.',
        'A quote is never closed; check the CSV file.',
      );
    case 'csv-header':
      return bi(
        `Không thấy cột tiêu đề và nội dung (các cột: ${detail}). Đặt tên cột là title và text, hoặc tiêu đề và nội dung.`,
        `No title and text columns (found: ${detail}). Name them title and text.`,
      );
    case 'json-invalid':
      return bi(
        `JSON không hợp lệ${count ? ` ở dòng ${count}` : ''}.`,
        `Invalid JSON${count ? ` at line ${count}` : ''}.`,
      );
    case 'json-shape':
      return bi(
        'JSON cần là danh sách {"title", "text"} hoặc một đối tượng có danh sách "documents".',
        'JSON must be a list of {"title", "text"} or an object with a "documents" list.',
      );
    case 'hidden-chars':
      return bi(
        `Đã bỏ ${num(count)} ký tự ẩn (khoảng trắng không độ rộng, dấu đảo chiều chữ…).`,
        `Removed ${num(count)} hidden character${plural} (zero-width spaces, direction marks…).`,
      );
    case 'title-cut':
      return bi(
        `Tiêu đề quá dài, đã cắt còn ${count} ký tự.`,
        `The title was cut to ${count} characters.`,
      );
    case 'title-missing':
      return bi('Thiếu tiêu đề.', 'No title.');
    case 'text-missing':
      return bi('Thiếu nội dung.', 'No text.');
    case 'too-long':
      return bi(
        `Dài ${num(count)} ký tự, quá giới hạn 100.000; hãy chia thành nhiều tài liệu.`,
        `${num(count)} characters, over the 100,000 limit; split it into several documents.`,
      );
    case 'duplicate-saved':
      return bi(
        `Trùng nội dung với tài liệu đã nạp “${detail}”.`,
        `Same text as the saved document “${detail}”.`,
      );
    case 'duplicate-batch':
      return bi(
        `Trùng nội dung với “${detail}” trong lần nạp này.`,
        `Same text as “${detail}” in this batch.`,
      );
    case 'too-short':
      return bi(
        `Chỉ có ${num(count)} từ; đoạn quá ngắn ít giúp Tom trả lời.`,
        `Only ${num(count)} word${plural}; very short passages rarely help Tom answer.`,
      );
    case 'title-saved':
      return bi(
        'Đã có tài liệu cùng tiêu đề; Tom sẽ thấy hai tài liệu trùng tên.',
        'A saved document has the same title; Tom will see two with one name.',
      );
    case 'injection':
      return bi(
        `Có câu giống lệnh điều khiển AI: “${detail}”. Chỉ nạp nếu bạn tin nguồn này.`,
        `Contains a line that reads like a command to the AI: “${detail}”. Add it only if you trust the source.`,
      );
    case 'personal-email':
      return bi(
        `Có ${num(count)} địa chỉ email (ví dụ ${detail}); Tom có thể nhắc lại cho người học.`,
        `${num(count)} email address${count === 1 ? '' : 'es'} (e.g. ${detail}); Tom could repeat them to learners.`,
      );
    case 'personal-phone':
      return bi(
        `Có ${num(count)} số điện thoại (ví dụ ${detail}).`,
        `${num(count)} phone number${plural} (e.g. ${detail}).`,
      );
    case 'personal-id':
      return bi(
        `Có ${num(count)} dãy số giống số CCCD hoặc số thẻ (ví dụ ${detail}).`,
        `${num(count)} number${plural} that look like an ID or card number (e.g. ${detail}).`,
      );
    case 'html':
      return bi(
        `Có thẻ HTML ${detail}; Tom sẽ đọc nguyên văn.`,
        `Contains the HTML tag ${detail}; Tom reads it as plain text.`,
      );
    case 'blob':
      return bi(
        'Có chuỗi ký tự rất dài không có khoảng trắng (mã hoặc dữ liệu mã hoá?).',
        'Contains a very long unbroken string (code or encoded data?).',
      );
    default:
      return bi(`Cần xem lại (${issue.code}).`, `Needs a look (${issue.code}).`);
  }
}

/** A failed request as one sentence: the account, the server, or what could not be done. */
export function requestError(e: unknown, bi: Bi, failed: [vi: string, en: string]) {
  if (e instanceof AuthError)
    return e.kind === 'network'
      ? bi(
          'Không kết nối được máy chủ. Thử lại sau.',
          'Could not reach the server. Try again later.',
        )
      : bi(
          'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.',
          'Your session has expired. Sign in again.',
        );
  if (e instanceof ApiError) {
    if (e.status === 403)
      return bi('Tài khoản này không có quyền quản trị.', 'This account is not an admin.');
    if (e.status === 404)
      return bi(
        'Máy chủ chưa có API này; hãy chạy bản EnglishUp.Api mới nhất.',
        'The server does not have this API yet; run the latest EnglishUp.Api.',
      );
    if (e.status === 503)
      return bi(
        'Gemini đã hết hạn mức nhúng miễn phí hôm nay (1.000 lượt) hoặc đang không phản hồi.',
        'Gemini has used today’s free embedding quota (1,000) or is not responding.',
      );
    return bi(`${failed[0]} (HTTP ${e.status}).`, `${failed[1]} (HTTP ${e.status}).`);
  }
  return bi(`${failed[0]}.`, `${failed[1]}.`);
}
