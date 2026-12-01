import { LessonBrowser, byLevel, useLessonParam } from '../../components/LessonBrowser';
import { LessonContinue } from '../../components/LessonContinue';
import { nextLesson } from '../../services/lessonNavigation';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { speakingPrompts } from '../../data/content';
import type { SpeakingPrompt } from '../../data/schema';
import { useApp } from '../../app/store';
import '../../styles/speaking.css';
import SkillIcon from '../../components/SkillIcon';
import { useT, useBi, topicVi } from '../../i18n';
import { PageTitle, Notice, useFiltered, useTimer } from '../../components/shared';
import { SpeakButton } from '../../components/SpeakButton';
import { WordDiff } from '../../components/WordDiff';
import { alignWords } from '../../services/diff';
import { logAttempt } from '../../services/storage';
import { useRecorder } from '../../services/useRecorder';
import { speakingMetrics } from '../../services/speaking';
import { stopSpeech } from '../../services/speech';
// The AI speaking test loads its camera, recording and face check code only when its tab is opened.
const ExamRoom = lazy(() => import('./exam/ExamRoom'));
function SpeakingSession({
  prompt,
  onBack,
  onContinue,
  hasNext,
}: {
  prompt: SpeakingPrompt;
  onBack: () => void;
  onContinue: () => void;
  hasNext: boolean;
}) {
  const t = useT();
  const bi = useBi();
  const settings = useApp((s) => s.settings);
  const rec = useRecorder(settings.accent);
  const [transcribe, setTranscribe] = useState(false);
  const [limit, setLimit] = useState(60);
  const [manual, setManual] = useState('');
  const [checks, setChecks] = useState<boolean[]>([false, false, false]);
  const [reviewed, setReviewed] = useState(false);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { start } = useTimer(!done);
  const root = useRef<HTMLDivElement>(null);
  // Opening a lesson replaces the list, so move keyboard focus to the new heading.
  useEffect(() => {
    const heading = root.current?.querySelector('h1');
    if (!heading) return;
    document.documentElement.scrollTop = 0;
    heading.tabIndex = -1;
    heading.focus();
  }, []);
  const result = useRef<HTMLDivElement>(null);
  // The finish button is replaced by the result, so focus follows it.
  useEffect(() => {
    if (done) result.current?.focus();
  }, [done]);
  const topic = bi(topicVi[prompt.topic] ?? prompt.topic, prompt.topic);
  const text = rec.transcript || manual;
  const metrics = speakingMetrics(text, rec.duration);
  const automatic = prompt.mode === 'read' && !!rec.transcript;
  const score = automatic
    ? alignWords(prompt.text, rec.transcript).score
    : Math.round((checks.filter(Boolean).length / 3) * 100);
  useEffect(() => {
    if (rec.recording && rec.duration >= limit) rec.stop();
  }, [rec, limit]);
  const criteria =
    prompt.mode === 'read'
      ? [
          bi('Tôi nói đủ các từ trong câu.', 'I said all the words.'),
          bi('Tôi ngắt câu rõ ràng.', 'I used clear pauses.'),
          bi(
            'Tôi đã nghe lại và tìm điểm cần cải thiện.',
            'I listened back and found something to improve.',
          ),
        ]
      : [
          bi('Tôi trả lời đúng chủ đề.', 'I addressed the topic.'),
          bi('Tôi đưa ra ví dụ cụ thể.', 'I gave a specific example.'),
          bi('Các ý của tôi có liên kết.', 'I connected my ideas.'),
        ];
  return (
    <div className="speaking-session" ref={root}>
      <PageTitle
        onBack={onBack}
        title={prompt.title}
        meta={`${prompt.level} · ${topic} · ${prompt.mode === 'read' ? bi('Đọc thành tiếng / nhại mẫu', 'Read aloud / shadowing') : bi('Nói theo chủ đề', 'Topic talk')}`}
      />
      <div className="split">
        <div className="session-stack">
          <section className="panel speaking-card" aria-labelledby="speaking-model">
            <div className="speaking-card-head">
              <span className="speaking-card-icon" aria-hidden="true">
                <SkillIcon skill="reading" size={20} />
              </span>
              <h2 id="speaking-model">
                {prompt.mode === 'read' ? bi('Câu mẫu', 'Model text') : bi('Đề nói', 'Your topic')}
              </h2>
            </div>
            <div className="speaking-target">
              <p lang="en">{prompt.text}</p>
              <SpeakButton text={prompt.text} compact />
            </div>
            <ul className="speaking-cues" lang="en">
              {prompt.cues.map((c) => (
                <li key={c}>
                  <SkillIcon skill="bulb" size={16} />
                  {c}
                </li>
              ))}
            </ul>
          </section>
          <section className="panel speaking-card" aria-labelledby="speaking-record">
            <div className="speaking-card-head">
              <span className="speaking-card-icon record" aria-hidden="true">
                <SkillIcon skill="speaking" size={20} />
              </span>
              <h2 id="speaking-record">{bi('Ghi âm', 'Record')}</h2>
              <div
                className="speaking-limit"
                role="group"
                aria-label={bi('Thời lượng tối đa', 'Time limit')}
              >
                {[60, 90, 120].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={limit === n}
                    disabled={rec.recording || done}
                    onClick={() => setLimit(n)}
                  >
                    {n} s
                  </button>
                ))}
              </div>
            </div>
            {/* The timer and one big round button: record, then stop while recording. */}
            <div className={`recorder-stage${rec.recording ? ' live' : ''}`}>
              <strong className="recorder-time" aria-live="off">
                {String(Math.floor(rec.duration / 60)).padStart(2, '0')}:
                {String(rec.duration % 60).padStart(2, '0')}
              </strong>
              {rec.recording ? (
                <button className="primary recorder-button" onClick={rec.stop}>
                  <SkillIcon skill="stop" size={22} />
                  {t('stop')}
                </button>
              ) : (
                <button
                  className="primary recorder-button"
                  disabled={done || rec.pending || !rec.recordSupported}
                  onClick={() => {
                    stopSpeech();
                    setReviewed(false);
                    void rec.start(transcribe);
                  }}
                >
                  <SkillIcon skill="speaking" size={22} />
                  {rec.pending
                    ? t('loading')
                    : rec.audio
                      ? bi('Ghi âm lại', 'Record again')
                      : t('record')}
                </button>
              )}
              <small className="muted" role="status">
                {rec.recording
                  ? bi('Đang ghi âm…', 'Recording…')
                  : bi(`Tối đa ${limit} giây`, `Up to ${limit} seconds`)}
              </small>
            </div>
            <label className="checkbox recorder-toggle">
              <input
                type="checkbox"
                disabled={!rec.recognitionSupported || rec.recording || done}
                checked={transcribe}
                onChange={(e) => setTranscribe(e.target.checked)}
              />
              {bi('Bật nhận dạng giọng nói của trình duyệt', 'Enable browser speech recognition')}
            </label>
            {!rec.recognitionSupported && (
              <Notice>
                {bi(
                  'Trình duyệt không hỗ trợ nhận dạng. Hãy ghi âm, nghe lại và tự đánh giá.',
                  'Recognition is unsupported. Record, listen back and use self-assessment.',
                )}
              </Notice>
            )}
            {!rec.recordSupported && (
              <Notice>
                {bi(
                  'Ghi âm không được hỗ trợ. Bạn vẫn có thể nói thành tiếng và tự đánh giá.',
                  'Recording is unavailable. You can still speak aloud and self-assess.',
                )}
              </Notice>
            )}
            {rec.error && (
              <Notice error>
                {rec.error === 'NotAllowedError'
                  ? bi(
                      'Bạn chưa cho phép dùng micro. Bật quyền micro trong trình duyệt, hoặc dùng phần Tự đánh giá.',
                      'Microphone access was denied. Enable browser permission or use self-assessment.',
                    )
                  : rec.error.startsWith('recognition')
                    ? bi(
                        'Nhận dạng chưa hoạt động. Bản ghi vẫn có thể dùng để tự đánh giá.',
                        'Recognition is unavailable. Your recording can still be used for self-assessment.',
                      )
                    : bi(
                        'Không mở được micro. Kiểm tra thiết bị và dùng HTTPS/localhost, hoặc tự đánh giá.',
                        'Could not open the microphone. Check the device and HTTPS/localhost, or self-assess.',
                      )}
              </Notice>
            )}
            {rec.audio && (
              <audio
                className="w-full mt-5"
                controls
                src={rec.audio}
                aria-label={bi('Bản ghi của bạn', 'Your recording')}
              />
            )}
          </section>
        </div>
        <section className="panel speaking-card speaking-review" aria-labelledby="speaking-reflect">
          <div className="speaking-card-head">
            <span className="speaking-card-icon review" aria-hidden="true">
              <SkillIcon skill="check" size={20} />
            </span>
            <h2 id="speaking-reflect">
              {bi('Nhìn lại phần nói của bạn', 'Reflect on your speaking')}
            </h2>
          </div>
          <div className="speaking-review-body">
            <label>
              {rec.transcript
                ? bi('Văn bản nhận dạng (tự động)', 'Recognized transcript (automatic)')
                : bi(
                    'Ghi chú / bản chép lời thủ công (không bắt buộc)',
                    'Notes / manual transcript (optional)',
                  )}
              <textarea
                maxLength={5000}
                disabled={rec.recording || done || !!rec.transcript}
                value={text}
                onChange={(e) => setManual(e.target.value)}
                placeholder={bi('Ghi lại những gì bạn đã nói…', 'Write down what you said…')}
              />
            </label>
            {prompt.mode === 'talk' && (
              <div className="metrics-grid">
                {[
                  [t('words'), metrics.words],
                  ['WPM', rec.duration ? metrics.wpm : '—'],
                  [bi('Từ đệm', 'Fillers'), metrics.fillers],
                  [bi('Độ đa dạng', 'Word variety'), `${metrics.variety}%`],
                ].map(([label, value]) => (
                  <div key={label}>
                    <strong>{value}</strong>
                    <span>{label}</span>
                  </div>
                ))}
              </div>
            )}
            {automatic && !rec.recording && (
              <WordDiff target={prompt.text} actual={rec.transcript} />
            )}
            <h3 className="speaking-subhead" id="speaking-selfassess">
              {t('selfAssess')}
            </h3>
            <div className="check-list" role="group" aria-labelledby="speaking-selfassess">
              {criteria.map((c, i) => (
                <label className="checkbox" key={c}>
                  <input
                    type="checkbox"
                    disabled={done}
                    checked={checks[i]}
                    onChange={(e) =>
                      setChecks(checks.map((v, n) => (n === i ? e.target.checked : v)))
                    }
                  />
                  {c}
                </label>
              ))}
            </div>
            {prompt.mode === 'talk' && rec.duration > 0 && rec.duration < 60 && (
              <p className="muted mt-3">
                {bi(
                  'Thử nói ít nhất 60 giây trong lần tiếp theo.',
                  'Try speaking for at least 60 seconds next time.',
                )}
              </p>
            )}
          </div>
          <div className="speaking-review-foot">
            <div className="check-list">
              <label className="checkbox check-confirm">
                <input
                  type="checkbox"
                  disabled={done || rec.recording}
                  checked={reviewed}
                  onChange={(e) => setReviewed(e.target.checked)}
                />
                {bi(
                  'Tôi đã thực hành nói và hoàn tất tự đánh giá.',
                  'I practiced aloud and completed my self-assessment.',
                )}
              </label>
            </div>
            {!done && !reviewed && (
              <p id="speaking-finish-hint" className="muted speaking-finish-hint">
                {bi(
                  'Tích ô xác nhận ở trên để mở nút hoàn thành.',
                  'Tick the confirmation above to enable finishing.',
                )}
              </p>
            )}
            {done ? (
              <div className="speaking-result" ref={result} tabIndex={-1}>
                <Notice>
                  {t('result')} · {score}% ·{' '}
                  {automatic ? bi('So khớp văn bản', 'Text alignment') : t('selfAssess')}
                </Notice>
              </div>
            ) : (
              <button
                className="primary speaking-finish"
                aria-describedby={reviewed ? undefined : 'speaking-finish-hint'}
                disabled={rec.recording || rec.pending || !reviewed || busy}
                onClick={() => {
                  setError('');
                  setBusy(true);
                  void logAttempt(
                    'speaking',
                    score,
                    start,
                    `${prompt.title} (${automatic ? 'alignment' : 'self-assessed'})`,
                  )
                    .then(() => setDone(true))
                    .catch(() => setError(t('error')))
                    .finally(() => setBusy(false));
                }}
              >
                {t('finish')}
              </button>
            )}
            {done && <LessonContinue onContinue={onContinue} hasNext={hasNext} />}
            {error && <Notice error>{error}</Notice>}
          </div>
        </section>
      </div>
    </div>
  );
}
export default function Speaking() {
  const t = useT();
  const bi = useBi();
  const refresh = useApp((s) => s.refresh);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const all = useMemo(() => byLevel(speakingPrompts), [refresh]);
  const prompts = useFiltered(all);
  const [mode, setMode] = useState('read');
  const [active, setActive] = useLessonParam(all);
  const filtered = useMemo(() => prompts.filter((p) => p.mode === mode), [prompts, mode]);
  const modeAll = useMemo(() => all.filter((p) => p.mode === mode), [all, mode]);
  const returnTo = useRef('');
  useEffect(() => {
    if (active || !returnTo.current) return;
    const card = [...document.querySelectorAll('.lesson-card')].find(
      (el) => el.querySelector('h2')?.textContent === returnTo.current,
    );
    returnTo.current = '';
    const target = card?.querySelector<HTMLElement>('.lesson-open');
    if (target) return target.focus();
    // The card is past the first page of the list: fall back to the page heading.
    const heading = document.querySelector('h1');
    if (!heading) return;
    heading.tabIndex = -1;
    heading.focus();
  }, [active]);
  if (active)
    return (
      <SpeakingSession
        key={active.id}
        prompt={active}
        onBack={() => {
          returnTo.current = active.title;
          setActive(undefined);
        }}
        onContinue={() => setActive(nextLesson(filtered, active))}
        hasNext={!!nextLesson(filtered, active)}
      />
    );
  return (
    <>
      <PageTitle title={t('speaking')} />
      <div className="tabs" role="group" aria-label={bi('Kiểu luyện nói', 'Practice type')}>
        <button aria-pressed={mode === 'read'} onClick={() => setMode('read')}>
          {bi('Đọc & nhại mẫu', 'Read & shadow')}
        </button>
        <button aria-pressed={mode === 'talk'} onClick={() => setMode('talk')}>
          {bi('Nói theo chủ đề', 'Topic talk')} · 60–120s
        </button>
        <button aria-pressed={mode === 'exam'} onClick={() => setMode('exam')}>
          {bi('Thi nói IELTS với AI', 'IELTS test with AI')}
        </button>
      </div>
      {mode === 'exam' ? (
        <Suspense fallback={<p className="muted">{t('loading')}</p>}>
          <ExamRoom />
        </Suspense>
      ) : (
        <LessonBrowser
          skill="speaking"
          all={modeAll}
          onOpen={setActive}
          describe={(p) => ({
            preview: p.text,
            meta:
              p.mode === 'read'
                ? `${p.text.split(/\s+/).length} ${bi('từ', 'words')}`
                : `${p.cues.length} ${bi('gợi ý', 'cues')}`,
          })}
        />
      )}
    </>
  );
}
