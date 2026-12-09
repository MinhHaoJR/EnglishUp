import {
  LessonBrowser,
  byLevel,
  countDone,
  useBestScores,
  useLessonParam,
} from '../../components/LessonBrowser';
import { SkillBanner } from '../../components/SkillBanner';
import { nextLesson } from '../../services/lessonNavigation';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { writingPrompts } from '../../data/content';
import type { WritingPrompt } from '../../data/schema';
import { useApp } from '../../app/store';
import { useAuth } from '../../services/auth';
import '../../styles/writing.css';
import SkillIcon from '../../components/SkillIcon';
import { useT, useBi } from '../../i18n';
import { PageTitle, Notice, useFiltered, useLive, useTimer } from '../../components/shared';
import {
  FocusFoot,
  FocusLayer,
  FocusTop,
  FocusVerdict,
  inField,
} from '../../components/StudyFocus';
import { WordDiff } from '../../components/WordDiff';
import { db, type Submission } from '../../services/storage';
import { gradeWriting, countWords, type Feedback } from '../../services/feedback';
import { WritingFeedback } from './WritingFeedback';
/**
 * A writing task on the full screen: the task, the marks and earlier submissions on the left, the
 * draft on the right filling its pane. The draft saves itself as it changes.
 */
function WritingSession({
  prompt,
  onBack,
  onContinue,
  hasNext,
}: {
  prompt: WritingPrompt;
  onBack: () => void;
  onContinue: () => void;
  hasNext: boolean;
}) {
  const t = useT();
  const bi = useBi();
  const language = useApp((s) => s.settings.language);
  const signedIn = useAuth((s) => s.email);
  const [text, setText] = useState('');
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState<Feedback>();
  const [submittedText, setSubmittedText] = useState<string>();
  const [compare, setCompare] = useState('');
  const latest = useRef('');
  const attemptStart = useRef(Date.now());
  const title = useRef<HTMLHeadingElement>(null);
  const marks = useRef<HTMLDivElement>(null);
  const { seconds } = useTimer(!feedback || text !== submittedText);
  const { value: history = [] } = useLive(
    () => db.submissions.where('promptId').equals(prompt.id).reverse().sortBy('timestamp'),
    [prompt.id],
  );
  useEffect(() => {
    let active = true;
    void db.drafts
      .get(prompt.id)
      .then((draft) => {
        if (active) {
          latest.current = draft?.text ?? '';
          setText(latest.current);
          setReady(true);
        }
      })
      .catch(() => {
        if (active) setError(t('error'));
      });
    return () => {
      active = false;
    }; // Reload only when the prompt changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prompt.id]);
  // The task is read first; new marks take the focus when they arrive.
  useLayoutEffect(() => title.current?.focus(), []);
  useLayoutEffect(() => {
    if (feedback) marks.current?.focus();
  }, [feedback]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // Esc in the editor stays there; the draft is saved either way.
      if (event.key !== 'Escape' || event.isComposing || inField(event.target)) return;
      event.preventDefault();
      onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function change(value: string) {
    setText(value);
    latest.current = value;
    setSaving(true);
    void db.drafts
      .put({ id: prompt.id, text: value, updated: Date.now() })
      .then(() => {
        if (latest.current === value) setSaving(false);
      })
      .catch(() => setError(t('error')));
  }
  async function submit() {
    setBusy(true);
    setError('');
    try {
      const report = await gradeWriting(text, prompt, language);
      const now = Date.now();
      const submission: Submission = {
        id: crypto.randomUUID(),
        promptId: prompt.id,
        text,
        timestamp: now,
        score: report.score,
        feedback: report.notes,
      };
      await db.transaction('rw', db.submissions, db.attempts, db.drafts, async () => {
        await db.submissions.add(submission);
        await db.drafts.put({ id: prompt.id, text, updated: now });
        await db.attempts.add({
          id: crypto.randomUUID(),
          skill: 'writing',
          score: report.score,
          duration: Math.max(1, Math.round((now - attemptStart.current) / 1000)),
          timestamp: now,
          label: prompt.title,
        });
      });
      setFeedback(report);
      setSubmittedText(text);
      attemptStart.current = now;
    } catch {
      setError(t('error'));
    } finally {
      setBusy(false);
    }
  }
  const previous = history.find((s) => s.id === compare);
  const words = countWords(text);
  const hints = (prompt.questions ?? []).map((q) => q.trim()).filter(Boolean);
  const vstep = prompt.exam === 'vstep1' ? 1 : prompt.exam === 'vstep2' ? 2 : undefined;
  const canSubmit = ready && !busy && !!text.trim() && text !== submittedText;
  // The marks on screen belong to the text on screen: editing it again opens a new round.
  const marked = !!feedback && text === submittedText && !busy && !saving;
  const goalText =
    words < prompt.minWords
      ? bi(
          `Cần thêm ${prompt.minWords - words} từ (yêu cầu ${prompt.minWords}–${prompt.maxWords} từ).`,
          `${prompt.minWords - words} more words to go (${prompt.minWords}–${prompt.maxWords} words).`,
        )
      : words > prompt.maxWords
        ? bi(
            `Dài hơn mức gợi ý ${words - prompt.maxWords} từ (${prompt.minWords}–${prompt.maxWords} từ).`,
            `${words - prompt.maxWords} words over the guide (${prompt.minWords}–${prompt.maxWords} words).`,
          )
        : bi(
            `Đủ độ dài (${prompt.minWords}–${prompt.maxWords} từ).`,
            `Long enough (${prompt.minWords}–${prompt.maxWords} words).`,
          );
  return (
    <FocusLayer
      label={bi(`Luyện viết: ${prompt.title}`, `Writing: ${prompt.title}`)}
      skill="writing"
    >
      <FocusTop
        onBack={onBack}
        label={bi('Số từ so với mức tối thiểu', 'Words against the minimum')}
        done={Math.min(words, prompt.minWords)}
        total={prompt.minWords}
        valueText={bi(
          `${words} từ, tối thiểu ${prompt.minWords}`,
          `${words} words, at least ${prompt.minWords}`,
        )}
        count={`${words} ${t('words')}`}
      />
      <div className="focus-body is-split">
        <div className="focus-split">
          <div className="focus-pane">
            {feedback && (
              <div ref={marks} tabIndex={-1} className="focus-reveal-group">
                <WritingFeedback feedback={feedback} />
              </div>
            )}
            <section
              className="focus-sheet writing-card writing-desk"
              aria-labelledby="writing-task"
            >
              <div className="writing-card-head">
                <span className="writing-card-icon" aria-hidden="true">
                  <SkillIcon skill="writing" size={20} />
                </span>
                <div>
                  <p className="focus-meta">
                    {bi('Đề bài', 'Task')} · {prompt.level} · {prompt.topic} ·{' '}
                    {bi(...genreNames[prompt.genre])}
                  </p>
                  <h2 id="writing-task" ref={title} tabIndex={-1} lang="en">
                    {prompt.title}
                  </h2>
                </div>
                {vstep ? (
                  <span className="writing-chip exam">VSTEP · Task {vstep}</span>
                ) : (
                  <span className="writing-chip">
                    {prompt.minWords}–{prompt.maxWords} {t('words')}
                  </span>
                )}
              </div>
              {vstep ? (
                <div className="writing-exam" lang="en">
                  <p>You should spend about {vstep === 1 ? 20 : 40} minutes on this task.</p>
                  <p>{prompt.context}</p>
                  <blockquote className={vstep === 1 ? 'writing-extract email' : 'writing-extract'}>
                    {(prompt.source ?? '')
                      .split(/\n\s*\n/)
                      .filter((part) => part.trim())
                      .map((part, i, parts) => (
                        <p key={i}>
                          {vstep === 2 && i === 0 && '“'}
                          {part.trim()}
                          {vstep === 2 && i === parts.length - 1 && '”'}
                        </p>
                      ))}
                  </blockquote>
                  <p className="writing-exam-task">{prompt.prompt}</p>
                  <p>
                    <strong>You should write at least {prompt.minWords} words.</strong>
                  </p>
                </div>
              ) : (
                <p className="writing-prompt" lang="en">
                  {prompt.prompt}
                </p>
              )}
              {!!hints.length && (
                <details className="writing-hints">
                  <summary>
                    <SkillIcon skill="bulb" size={18} />
                    <strong>{bi('Gợi ý', 'Ideas')}</strong>
                    <span className="writing-hints-count">{hints.length}</span>
                  </summary>
                  <ol lang="en">
                    {hints.map((q) => (
                      <li key={q}>{q}</li>
                    ))}
                  </ol>
                </details>
              )}
            </section>
            <section
              className="focus-sheet writing-card writing-history"
              aria-labelledby="writing-history"
            >
              <div className="writing-card-head">
                <span className="writing-card-icon history" aria-hidden="true">
                  <SkillIcon skill="history" size={20} />
                </span>
                <h2 id="writing-history">{t('history')}</h2>
                {!!history.length && <span className="writing-chip">{history.length}</span>}
              </div>
              {!history.length ? (
                <p className="muted writing-empty">
                  {bi(
                    'Chưa có bài nộp. Bản nháp được lưu tự động.',
                    'No submissions yet. Your draft saves automatically.',
                  )}
                </p>
              ) : (
                <>
                  <label>
                    {t('compare')}
                    <select value={compare} onChange={(e) => setCompare(e.target.value)}>
                      <option value="">
                        {bi(
                          'Chọn bài cũ để so với bản nháp hiện tại',
                          'Choose an earlier submission to compare with your draft',
                        )}
                      </option>
                      {history.map((s) => (
                        <option key={s.id} value={s.id}>
                          {new Date(s.timestamp).toLocaleString(language)} · {s.score}%
                        </option>
                      ))}
                    </select>
                  </label>
                  {previous && (
                    <div className="writing-compare">
                      <div className="form-grid">
                        <div>
                          <h3>{bi('Bài đã nộp', 'Earlier submission')}</h3>
                          <p className="prose">{previous.text}</p>
                        </div>
                        <div>
                          <h3>{t('draft')}</h3>
                          <p className="prose">{text}</p>
                        </div>
                      </div>
                      <WordDiff target={previous.text} actual={text} />
                    </div>
                  )}
                  <div className="writing-history-list">
                    {history.map((s) => (
                      <details key={s.id} className="history-item">
                        <summary>
                          <span className="writing-history-score">{s.score}</span>
                          <span>
                            {new Date(s.timestamp).toLocaleString(language)} · {countWords(s.text)}{' '}
                            {t('words')}
                          </span>
                        </summary>
                        <p className="prose">{s.text}</p>
                        <ul className="writing-notes">
                          {s.feedback.map((n, i) => (
                            <li key={i}>
                              <SkillIcon skill="bulb" size={16} />
                              <span>{n}</span>
                            </li>
                          ))}
                        </ul>
                      </details>
                    ))}
                  </div>
                </>
              )}
            </section>
          </div>
          <div className="focus-pane is-editor">
            <div className="focus-editor">
              <div className="focus-editor-head">
                <h2>{bi('Bài viết của bạn', 'Your writing')}</h2>
                <span className="writing-status">
                  <SkillIcon skill="clock" size={14} />
                  {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
                  <span aria-hidden="true">·</span>
                  {saving ? bi('Đang lưu…', 'Saving…') : ready ? t('saved') : t('loading')}
                </span>
              </div>
              <label className="sr-only" htmlFor="writing-editor">
                {t('draft')}
              </label>
              <textarea
                id="writing-editor"
                className="focus-textarea writing-editor"
                aria-describedby={marked ? undefined : 'writing-goal'}
                disabled={!ready || busy}
                maxLength={15000}
                spellCheck
                lang="en"
                value={text}
                onChange={(e) => change(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    if (canSubmit) void submit();
                  }
                }}
                placeholder={bi('Bắt đầu với một ý tưởng…', 'Start with one idea…')}
              />
              {(busy || error) && (
                <div>
                  {busy && (
                    <p className="writing-wait" role="status">
                      {signedIn
                        ? bi(
                            'Trợ giảng AI đang chấm bài, thường mất khoảng 20–40 giây…',
                            'The AI tutor is marking your text; this usually takes 20–40 seconds…',
                          )
                        : bi('Đang chấm bài…', 'Marking…')}
                    </p>
                  )}
                  {error && <Notice error>{error}</Notice>}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      <FocusFoot tone={marked ? 'neutral' : 'idle'}>
        {marked && feedback ? (
          <>
            <FocusVerdict
              tone="neutral"
              title={`${bi('Điểm', 'Score')}: ${feedback.score}/100`}
              detail={bi(
                'Sửa bài theo nhận xét rồi chấm lại, hoặc sang bài khác.',
                'Revise with the notes and mark it again, or move on.',
              )}
            />
            <button
              type="button"
              className="primary focus-go"
              onClick={hasNext ? onContinue : onBack}
            >
              {hasNext ? bi('Bài tiếp theo', 'Next task') : bi('Hoàn thành', 'Done')}
            </button>
          </>
        ) : (
          <>
            <p id="writing-goal" className="focus-status">
              {goalText}
            </p>
            <button
              type="button"
              className="primary focus-go"
              disabled={!canSubmit}
              aria-keyshortcuts="Control+Enter"
              onClick={() => void submit()}
            >
              {busy
                ? bi('Đang chấm bài…', 'Marking…')
                : bi('Nhận phản hồi & lưu bài', 'Get feedback & save')}
            </button>
          </>
        )}
      </FocusFoot>
    </FocusLayer>
  );
}
const genreNames: Record<WritingPrompt['genre'], [string, string]> = {
  email: ['Thư', 'Email'],
  opinion: ['Nghị luận', 'Opinion'],
  description: ['Miêu tả', 'Description'],
  story: ['Kể chuyện', 'Story'],
};
export default function Writing() {
  const t = useT();
  const bi = useBi();
  const refresh = useApp((s) => s.refresh);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const all = useMemo(() => byLevel(writingPrompts), [refresh]);
  const prompts = useFiltered(all);
  const [active, setActive] = useLessonParam(all);
  const best = useBestScores('writing');
  const doneCount = useMemo(() => countDone(all, best, (p) => p.title), [all, best]);
  if (active)
    return (
      <WritingSession
        key={active.id}
        prompt={active}
        onBack={() => setActive(undefined)}
        onContinue={() => setActive(nextLesson(prompts, active))}
        hasNext={!!nextLesson(prompts, active)}
      />
    );
  return (
    <>
      <PageTitle title={t('writing')} />
      <SkillBanner
        skill="writing"
        icon="writing"
        eyebrow={bi('Phòng luyện viết & phản hồi chi tiết', 'Writing & VSTEP Essay Studio')}
        title={bi(
          'Thực hành viết thư, bài luận theo cấu trúc chuẩn và tự động lưu bản nháp',
          'Practise structured emails and VSTEP essays with auto-saved drafts',
        )}
        description={bi(
          'Kiểm tra mục tiêu số từ, nhận phân tích tiêu chí rõ ràng và lưu lịch sử bài nộp để đối chiếu tiến bộ.',
          'Meet word targets, review instant rubric notes, and compare revisions over time.',
        )}
        totalLabel={bi('Đề viết', 'Tasks')}
        total={all.length}
        done={doneCount}
      />
      <LessonBrowser
        skill="writing"
        all={all}
        onOpen={setActive}
        describe={(p) => ({
          preview:
            p.exam === 'vstep2'
              ? (p.source ?? p.prompt)
              : p.exam
                ? (p.context ?? p.prompt)
                : p.prompt,
          meta: p.exam
            ? bi(`Ít nhất ${p.minWords} từ`, `At least ${p.minWords} words`)
            : `${p.minWords}–${p.maxWords} ${t('words')}`,
          extra: p.exam ? `VSTEP Task ${p.exam === 'vstep1' ? 1 : 2}` : bi(...genreNames[p.genre]),
        })}
      />
    </>
  );
}
