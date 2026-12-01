import { LessonBrowser, byLevel, useLessonParam } from '../../components/LessonBrowser';
import { LessonContinue } from '../../components/LessonContinue';
import { nextLesson } from '../../services/lessonNavigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { writingPrompts } from '../../data/content';
import type { WritingPrompt } from '../../data/schema';
import { useApp } from '../../app/store';
import { useAuth } from '../../services/auth';
import '../../styles/writing.css';
import SkillIcon from '../../components/SkillIcon';
import { useT, useBi } from '../../i18n';
import { PageTitle, Notice, useFiltered, useLive, useTimer } from '../../components/shared';
import { WordDiff } from '../../components/WordDiff';
import { db, type Submission } from '../../services/storage';
import { gradeWriting, countWords, type Feedback } from '../../services/feedback';
import { WritingFeedback } from './WritingFeedback';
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
  const goal = words < prompt.minWords ? '' : words > prompt.maxWords ? 'over' : 'ok';
  return (
    <>
      <PageTitle
        onBack={onBack}
        meta={`${prompt.level} · ${prompt.topic} · ${prompt.genre}`}
        title={prompt.title}
      />
      <div className="writing-layout">
        <section className="panel writing-card writing-desk" aria-labelledby="writing-task">
          <div className="writing-card-head">
            <span className="writing-card-icon" aria-hidden="true">
              <SkillIcon skill="writing" size={20} />
            </span>
            <h2 id="writing-task">{bi('Đề bài', 'Task')}</h2>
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
          <div className="writing-sheet">
            <div className="writing-sheet-head">
              <h3>{bi('Bài viết của bạn', 'Your writing')}</h3>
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
              className="writing-editor"
              disabled={!ready || busy}
              maxLength={15000}
              spellCheck
              lang="en"
              value={text}
              onChange={(e) => change(e.target.value)}
              placeholder={bi('Bắt đầu với một ý tưởng…', 'Start with one idea…')}
            />
          </div>
          <div className="writing-desk-foot">
            <div className={`word-goal ${goal}`}>
              <span>
                <strong>{words}</strong> / {prompt.minWords}–{prompt.maxWords} {t('words')}
              </span>
              <span className="word-meter" aria-hidden="true">
                <span style={{ width: `${Math.min(100, (words / prompt.maxWords) * 100)}%` }} />
              </span>
            </div>
            <button
              className="primary writing-submit"
              disabled={!ready || busy || !text.trim() || text === submittedText}
              onClick={() => void submit()}
            >
              {busy
                ? bi('Đang chấm bài…', 'Marking…')
                : bi('Nhận phản hồi & lưu bài', 'Get feedback & save')}
            </button>
          </div>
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
          {!!feedback && text === submittedText && !busy && !saving && (
            <LessonContinue onContinue={onContinue} hasNext={hasNext} />
          )}
          {error && <Notice error>{error}</Notice>}
        </section>
      </div>
      {feedback && <WritingFeedback feedback={feedback} />}
      <section className="panel writing-card writing-history" aria-labelledby="writing-history">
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
    </>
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
