import { useApp } from '../../app/store';
import type { IconName } from '../../components/SkillIcon';
import { ApiError, AuthError } from '../../services/auth';

type Bi = (vi: string, en: string) => string;

/** Each kind of passage in Tom's knowledge, as the admin knows it. */
export const sourceMeta: Record<string, { icon: IconName; vi: string; en: string }> = {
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
