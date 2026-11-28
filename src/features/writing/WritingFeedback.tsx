import SkillIcon from '../../components/SkillIcon';
import { Notice } from '../../components/shared';
import { useT, useBi } from '../../i18n';
import { criterionNames, type Feedback } from '../../services/feedback';

const typeNames: Record<string, [string, string]> = {
  grammar: ['Ngữ pháp', 'Grammar'],
  vocabulary: ['Từ vựng', 'Vocabulary'],
  spelling: ['Chính tả', 'Spelling'],
  punctuation: ['Dấu câu', 'Punctuation'],
  style: ['Văn phong', 'Style'],
};

const tone = (score: number) => (score >= 80 ? 'good' : score >= 50 ? 'fair' : 'low');

/** The marked result: overall score, four criteria with comments, quoted errors, next steps and a model rewrite. */
export function WritingFeedback({ feedback }: { feedback: Feedback }) {
  const t = useT();
  const bi = useBi();
  const ai = feedback.source === 'ai';
  const fallback = {
    signin: bi(
      'Đăng nhập để được trợ giảng AI chấm chi tiết; đây là chấm theo quy tắc offline.',
      'Sign in for detailed AI marking; this is the offline rule-based check.',
    ),
    limit: bi(
      'Bạn đã dùng hết lượt chấm AI hôm nay; đây là chấm theo quy tắc offline.',
      'You have used today’s AI gradings; this is the offline rule-based check.',
    ),
    unavailable: bi(
      'Trợ giảng AI đang bận hoặc mất kết nối; đây là chấm theo quy tắc offline.',
      'The AI tutor is busy or offline; this is the offline rule-based check.',
    ),
  };
  return (
    <section className="panel writing-card writing-feedback" aria-label={t('feedback')}>
      <div className="writing-feedback-top">
        <div className={`writing-score ${tone(feedback.score)}`}>
          <strong>{feedback.score}</strong>
          <span>/100</span>
        </div>
        <div className="writing-feedback-title">
          <h2>{t('feedback')}</h2>
          <div className="writing-feedback-tags">
            <span className={`writing-source ${ai ? 'ai' : ''}`}>
              {ai
                ? bi('Chấm bởi trợ giảng AI', 'Marked by the AI tutor')
                : bi('Chấm theo quy tắc', 'Rule-based check')}
            </span>
            {feedback.cefr && (
              <span className="writing-cefr">
                {bi('Trình độ bài viết', 'Shown level')}: {feedback.cefr}
              </span>
            )}
            <span className="writing-cefr">
              {feedback.wordCount} {t('words')}
            </span>
          </div>
        </div>
      </div>
      {feedback.summary && <p className="writing-summary">{feedback.summary}</p>}
      {feedback.fallback && <p className="writing-fallback">{fallback[feedback.fallback]}</p>}

      <div className="writing-criteria">
        {feedback.criteria.map((c) => (
          <div key={c.key} className={`writing-criterion ${tone(c.score)}`}>
            <div className="writing-criterion-head">
              <h3>{bi(...criterionNames[c.key])}</h3>
              <strong>{c.score}</strong>
            </div>
            <span
              className="writing-bar"
              role="meter"
              aria-label={bi(...criterionNames[c.key])}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={c.score}
            >
              <span style={{ width: `${c.score}%` }} />
            </span>
            {c.comment && <p>{c.comment}</p>}
          </div>
        ))}
      </div>

      {feedback.errors.length > 0 && (
        <div className="writing-errors">
          <h3>
            {bi('Lỗi cần sửa', 'Mistakes to fix')}{' '}
            <span className="writing-chip">{feedback.errors.length}</span>
          </h3>
          <ol>
            {feedback.errors.map((e, i) => (
              <li key={`${e.original}-${i}`}>
                <span className="writing-error-type">
                  {bi(...(typeNames[e.type] ?? typeNames.grammar))}
                </span>
                <p className="writing-error-fix" lang="en">
                  <del>{e.original}</del>
                  {e.correction && (
                    <>
                      <span aria-hidden="true">→</span>
                      <ins>{e.correction}</ins>
                    </>
                  )}
                </p>
                <p className="writing-error-why">{e.explanation}</p>
              </li>
            ))}
          </ol>
        </div>
      )}

      {(feedback.strengths.length > 0 || feedback.improvements.length > 0) && (
        <div className="writing-advice">
          {feedback.strengths.length > 0 && (
            <div>
              <h3>{bi('Điểm tốt', 'Strengths')}</h3>
              <ul className="writing-notes good">
                {feedback.strengths.map((n) => (
                  <li key={n}>
                    <SkillIcon skill="check" size={16} />
                    <span>{n}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {feedback.improvements.length > 0 && (
            <div>
              <h3>{bi('Cần cải thiện', 'Next steps')}</h3>
              <ul className="writing-notes">
                {feedback.improvements.map((n) => (
                  <li key={n}>
                    <SkillIcon skill="bulb" size={16} />
                    <span>{n}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {feedback.rewrite && (
        <details className="writing-rewrite">
          <summary>{bi('Xem bài mẫu đã sửa', 'See an improved version')}</summary>
          <p className="prose" lang="en">
            {feedback.rewrite}
          </p>
        </details>
      )}
      <p className="writing-disclaimer muted">
        {ai
          ? bi(
              `AI có thể nhầm; hãy xem đây là gợi ý. Còn ${feedback.gradesLeft ?? 0} lượt chấm AI hôm nay.`,
              `The AI can be wrong; treat this as guidance. ${feedback.gradesLeft ?? 0} AI gradings left today.`,
            )
          : bi(
              'Chấm theo quy tắc offline: không kiểm chứng ý, không phát hiện mọi lỗi, không chấm trình độ CEFR.',
              'Offline rules do not verify ideas, catch every error, or assess a CEFR level.',
            )}
      </p>
      <Notice>{t('result')}</Notice>
    </section>
  );
}
