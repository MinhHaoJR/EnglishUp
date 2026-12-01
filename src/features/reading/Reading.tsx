import { LessonBrowser, byLevel, useLessonParam } from '../../components/LessonBrowser';
import { LessonContinue } from '../../components/LessonContinue';
import { nextLesson } from '../../services/lessonNavigation';
import { useMemo, useState } from 'react';
import { readings } from '../../data/content';
import type { ReadingLesson } from '../../data/schema';
import { useApp } from '../../app/store';
import { useT, useBi } from '../../i18n';
import { Notice, PageTitle, useFiltered, useTimer } from '../../components/shared';
import { DictionaryText } from '../../components/DictionaryText';
import { Questions, isCorrect } from '../../components/Questions';
import { logAttempt } from '../../services/storage';
import { evidenceSegments } from '../../services/evidence';
import '../../styles/reading.css';
function ReadingSession({
  lesson,
  onBack,
  onContinue,
  hasNext,
}: {
  lesson: ReadingLesson;
  onBack: () => void;
  onContinue: () => void;
  hasNext: boolean;
}) {
  const t = useT();
  const bi = useBi();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [readingSeconds, setReadingSeconds] = useState<number>();
  const { start, seconds } = useTimer(!submitted);
  const count = lesson.text.split(/\s+/).length;
  const score = Math.round(
    (lesson.questions.filter((q) => isCorrect(q, answers[q.id] ?? '')).length /
      lesson.questions.length) *
      100,
  );
  return (
    <>
      <PageTitle
        onBack={onBack}
        title={lesson.title}
        meta={`${lesson.level} · ${lesson.topic}`}
        description={`${count} ${t('words')} · ${seconds}s`}
      />
      <div className="split">
        <article className="panel">
          <div className="reading-toolbar">
            <p className="reading-hint">
              {bi('Bấm vào từ để tra nghĩa.', 'Tap a word to look it up.')}
            </p>
            <button
              type="button"
              className="reading-done"
              disabled={readingSeconds !== undefined}
              onClick={() => setReadingSeconds(Math.max(1, seconds))}
            >
              {bi('Đã đọc xong', 'Finished reading')}
            </button>
            {readingSeconds !== undefined && (
              <p className="reading-wpm" role="status">
                {readingSeconds}s · {Math.round(count / (readingSeconds / 60))} WPM
              </p>
            )}
          </div>
          <DictionaryText
            text={lesson.text}
            segments={
              submitted
                ? evidenceSegments(
                    lesson.text,
                    lesson.questions.map((q, n) => ({
                      text: q.evidence,
                      mark: { n: n + 1, right: isCorrect(q, answers[q.id] ?? '') },
                    })),
                  )
                : undefined
            }
          />
          {submitted && (
            <p className="evidence-legend muted">
              {bi(
                'Các câu tô màu là chỗ bài đọc nêu đáp án; số là câu hỏi tương ứng.',
                'Highlighted sentences hold the answers; the number is the question.',
              )}
            </p>
          )}
          {submitted && lesson.translation?.trim() && (
            <section className="reading-translation" aria-labelledby="reading-translation">
              <h3 id="reading-translation">
                {bi('Bản dịch tiếng Việt', 'Vietnamese translation')}
              </h3>
              {lesson.translation
                .split(/\n\s*\n/)
                .filter((part) => part.trim())
                .map((part, i) => (
                  <p key={i} lang="vi">
                    {part.trim()}
                  </p>
                ))}
            </section>
          )}
        </article>
        <section className="panel">
          <Questions
            questions={lesson.questions}
            answers={answers}
            submitted={submitted}
            onChange={(id, v) => setAnswers({ ...answers, [id]: v })}
            checking={busy}
            onCheck={() => {
              setBusy(true);
              void logAttempt('reading', score, start, lesson.title)
                .then(() => {
                  setSubmitted(true);
                  if (readingSeconds === undefined) setReadingSeconds(Math.max(1, seconds));
                })
                .catch(() => setError(t('error')))
                .finally(() => setBusy(false));
            }}
          />
          {submitted && (
            <Notice>
              {t('result')} · {score}%
            </Notice>
          )}
          {submitted && <LessonContinue onContinue={onContinue} hasNext={hasNext} />}
          {error && <Notice error>{error}</Notice>}
        </section>
      </div>
    </>
  );
}
export default function Reading() {
  const t = useT();
  const bi = useBi();
  const refresh = useApp((s) => s.refresh);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const all = useMemo(() => byLevel(readings), [refresh]);
  const filtered = useFiltered(all);
  const [active, setActive] = useLessonParam(all);
  if (active)
    return (
      <ReadingSession
        key={active.id}
        lesson={active}
        onBack={() => setActive(undefined)}
        onContinue={() => setActive(nextLesson(filtered, active))}
        hasNext={!!nextLesson(filtered, active)}
      />
    );
  return (
    <>
      <PageTitle title={t('reading')} />
      <LessonBrowser
        skill="reading"
        all={all}
        onOpen={setActive}
        describe={(r) => ({
          preview: `${r.text.slice(0, 125)}…`,
          meta: `${r.text.split(/\s+/).length} ${t('words')} · ${r.questions.length} ${bi('câu hỏi', 'questions')}`,
        })}
      />
    </>
  );
}
