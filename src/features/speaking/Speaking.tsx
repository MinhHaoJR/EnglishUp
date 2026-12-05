import { LessonBrowser, byLevel, useLessonParam } from '../../components/LessonBrowser';
import { nextLesson } from '../../services/lessonNavigation';
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { speakingPrompts } from '../../data/content';
import type { SpeakingPrompt } from '../../data/schema';
import { useApp } from '../../app/store';
import '../../styles/speaking.css';
import SkillIcon from '../../components/SkillIcon';
import { useT, useBi, topicVi } from '../../i18n';
import { PageTitle, Notice, useFiltered } from '../../components/shared';
import {
  FocusFoot,
  FocusLayer,
  FocusResultHead,
  FocusStats,
  FocusTop,
  inField,
} from '../../components/StudyFocus';
import { SpeakButton } from '../../components/SpeakButton';
import { WordDiff } from '../../components/WordDiff';
import { alignWords } from '../../services/diff';
import { logAttempt } from '../../services/storage';
import { useRecorder } from '../../services/useRecorder';
import { speakingMetrics } from '../../services/speaking';
import { stopSpeech } from '../../services/speech';
// The AI speaking test loads its camera, recording and face check code only when its tab is opened.
const ExamRoom = lazy(() => import('./exam/ExamRoom'));
/**
 * A speaking lesson on the full screen, in two steps: speak (listen to the model, record), then
 * reflect (listen back, compare, tick the criteria). The model stays on the left all the way.
 */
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
  const [step, setStep] = useState<'speak' | 'review'>('speak');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [start, setStart] = useState(Date.now);
  const model = useRef<HTMLHeadingElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const topic = bi(topicVi[prompt.topic] ?? prompt.topic, prompt.topic);
  const modeLabel =
    prompt.mode === 'read'
      ? bi('Đọc thành tiếng / nhại mẫu', 'Read aloud / shadowing')
      : bi('Nói theo chủ đề', 'Topic talk');
  const text = rec.transcript || manual;
  const metrics = speakingMetrics(text, rec.duration);
  const automatic = prompt.mode === 'read' && !!rec.transcript;
  const score = automatic
    ? alignWords(prompt.text, rec.transcript).score
    : Math.round((checks.filter(Boolean).length / 3) * 100);
  useEffect(() => {
    if (rec.recording && rec.duration >= limit) rec.stop();
  }, [rec, limit]);

  // Each step is read out from its heading, the result from its title; the lesson opens on the model.
  useLayoutEffect(() => {
    if (done) resultHeading.current?.focus();
    else heading.current?.focus();
  }, [step, done]);
  useLayoutEffect(() => model.current?.focus(), []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // Notes typed into the box stay there; Esc stops a recording before it leaves the lesson.
      if (event.key !== 'Escape' || event.isComposing || inField(event.target)) return;
      event.preventDefault();
      if (rec.recording) rec.stop();
      else onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function finish() {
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
  }
  function restart() {
    setManual('');
    setChecks([false, false, false]);
    setReviewed(false);
    setError('');
    setDone(false);
    setStep('speak');
    setStart(Date.now());
  }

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
  const clock = `${String(Math.floor(rec.duration / 60)).padStart(2, '0')}:${String(rec.duration % 60).padStart(2, '0')}`;
  const stepNo = done ? 2 : step === 'speak' ? 1 : 2;

  const eyebrow = (label: string) => (
    <p className="focus-eyebrow">
      <span className="focus-mode">
        <SkillIcon skill="speaking" size={18} />
        {bi(`Bước ${stepNo}/2`, `Step ${stepNo} of 2`)} · {label}
      </span>
      <span className="focus-meta">{modeLabel}</span>
    </p>
  );

  const speak = (
    <div className="focus-col" key="speak">
      {eyebrow(bi('Nói', 'Speak'))}
      <h2 ref={heading} tabIndex={-1} className="focus-question">
        {prompt.mode === 'read'
          ? bi('Nghe câu mẫu rồi đọc to theo', 'Listen to the model, then read it aloud')
          : bi(
              `Nói về đề bài trong tối đa ${limit} giây`,
              `Talk about the topic for up to ${limit} seconds`,
            )}
      </h2>
      <section className="focus-sheet speaking-card" aria-labelledby="speaking-record">
        <div className="speaking-card-head">
          <span className="speaking-card-icon record" aria-hidden="true">
            <SkillIcon skill="speaking" size={20} />
          </span>
          <h3 id="speaking-record">{bi('Ghi âm', 'Record')}</h3>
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
                disabled={rec.recording}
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
            {clock}
          </strong>
          {rec.recording ? (
            <button type="button" className="primary recorder-button" onClick={rec.stop}>
              <SkillIcon skill="stop" size={22} />
              {t('stop')}
            </button>
          ) : (
            <button
              type="button"
              className="primary recorder-button"
              disabled={rec.pending || !rec.recordSupported}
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
            disabled={!rec.recognitionSupported || rec.recording}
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
          <audio controls src={rec.audio} aria-label={bi('Bản ghi của bạn', 'Your recording')} />
        )}
      </section>
    </div>
  );

  const review = (
    <div className="focus-col" key="review">
      {eyebrow(bi('Tự đánh giá', 'Reflect'))}
      <h2 ref={heading} tabIndex={-1} className="focus-question">
        {bi('Nghe lại và tự đánh giá phần nói', 'Listen back and assess your speaking')}
      </h2>
      <section
        className="focus-sheet speaking-card speaking-review"
        aria-labelledby="speaking-reflect"
      >
        <div className="speaking-card-head">
          <span className="speaking-card-icon review" aria-hidden="true">
            <SkillIcon skill="check" size={20} />
          </span>
          <h3 id="speaking-reflect">
            {bi('Nhìn lại phần nói của bạn', 'Reflect on your speaking')}
          </h3>
        </div>
        {rec.audio && (
          <audio controls src={rec.audio} aria-label={bi('Bản ghi của bạn', 'Your recording')} />
        )}
        <label>
          {rec.transcript
            ? bi('Văn bản nhận dạng (tự động)', 'Recognized transcript (automatic)')
            : bi(
                'Ghi chú / bản chép lời thủ công (không bắt buộc)',
                'Notes / manual transcript (optional)',
              )}
          <textarea
            maxLength={5000}
            disabled={done || !!rec.transcript}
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
        {automatic && <WordDiff target={prompt.text} actual={rec.transcript} />}
        <h4 className="speaking-subhead" id="speaking-selfassess">
          {t('selfAssess')}
        </h4>
        <div className="check-list" role="group" aria-labelledby="speaking-selfassess">
          {criteria.map((c, i) => (
            <label className="checkbox" key={c}>
              <input
                type="checkbox"
                disabled={done}
                checked={checks[i]}
                onChange={(e) => setChecks(checks.map((v, n) => (n === i ? e.target.checked : v)))}
              />
              {c}
            </label>
          ))}
        </div>
        {prompt.mode === 'talk' && rec.duration > 0 && rec.duration < 60 && (
          <p className="muted">
            {bi(
              'Thử nói ít nhất 60 giây trong lần tiếp theo.',
              'Try speaking for at least 60 seconds next time.',
            )}
          </p>
        )}
        <div className="check-list">
          <label className="checkbox check-confirm">
            <input
              type="checkbox"
              disabled={done}
              checked={reviewed}
              onChange={(e) => setReviewed(e.target.checked)}
            />
            {bi(
              'Tôi đã thực hành nói và hoàn tất tự đánh giá.',
              'I practiced aloud and completed my self-assessment.',
            )}
          </label>
        </div>
      </section>
      {error && <Notice error>{error}</Notice>}
    </div>
  );

  const result = (
    <section className="focus-col study-result" aria-labelledby="speaking-result">
      <FocusResultHead
        id="speaking-result"
        headingRef={resultHeading}
        title={`${bi('Kết quả', 'Result')}: ${score}%`}
        meta={`${modeLabel} · ${automatic ? bi('So khớp văn bản', 'Text alignment') : t('selfAssess')}`}
      />
      <FocusStats
        items={[
          { label: bi('Điểm', 'Score'), value: `${score}%`, tone: 'primary' },
          { label: bi('Thời lượng ghi âm', 'Recording time'), value: rec.duration ? clock : '—' },
          ...(text.trim() ? [{ label: t('words'), value: metrics.words }] : []),
          ...(prompt.mode === 'talk' && rec.duration && text.trim()
            ? [{ label: 'WPM', value: metrics.wpm }]
            : []),
        ]}
      />
      <p className="muted">
        {automatic
          ? bi(
              'Điểm so khớp văn bản nhận dạng với câu mẫu.',
              'The score compares the recognized text with the model.',
            )
          : bi(
              `Điểm theo số tiêu chí bạn đã tích: ${checks.filter(Boolean).length}/3.`,
              `The score counts the criteria you ticked: ${checks.filter(Boolean).length} of 3.`,
            )}
      </p>
    </section>
  );

  return (
    <FocusLayer
      label={bi(`Luyện nói: ${prompt.title}`, `Speaking: ${prompt.title}`)}
      skill="speaking"
    >
      <FocusTop
        onBack={onBack}
        label={bi('Tiến độ bài nói', 'Speaking progress')}
        done={done ? 2 : step === 'speak' ? 0 : 1}
        total={2}
        valueText={
          done ? bi('Đã hoàn thành', 'Finished') : bi(`Bước ${stepNo}/2`, `Step ${stepNo} of 2`)
        }
        count={`${stepNo}/2`}
      />
      <div className="focus-body is-split">
        <div className="focus-split">
          <div className="focus-pane">
            <section className="focus-sheet speaking-card" aria-labelledby="speaking-model">
              <div className="speaking-card-head">
                <span className="speaking-card-icon" aria-hidden="true">
                  <SkillIcon skill="reading" size={20} />
                </span>
                <div>
                  <p className="focus-meta">
                    {prompt.mode === 'read'
                      ? bi('Câu mẫu', 'Model text')
                      : bi('Đề nói', 'Your topic')}{' '}
                    · {prompt.level} · {topic}
                  </p>
                  <h2 id="speaking-model" ref={model} tabIndex={-1} lang="en">
                    {prompt.title}
                  </h2>
                </div>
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
          </div>
          <div className="focus-pane">{done ? result : step === 'speak' ? speak : review}</div>
        </div>
      </div>
      {done ? (
        <FocusFoot>
          <button type="button" className="focus-alt" onClick={restart}>
            {bi('Làm lại', 'Try again')}
          </button>
          <button
            type="button"
            className="primary focus-go"
            onClick={hasNext ? onContinue : onBack}
          >
            {hasNext ? bi('Bài tiếp theo', 'Next lesson') : bi('Hoàn thành', 'Done')}
          </button>
        </FocusFoot>
      ) : step === 'speak' ? (
        <FocusFoot>
          <p className="focus-status" role="status">
            {rec.recording
              ? bi('Đang ghi âm. Bấm Dừng khi nói xong.', 'Recording. Press Stop when you finish.')
              : rec.audio
                ? bi('Đã ghi xong. Sang bước tự đánh giá.', 'Recorded. Go on to reflect.')
                : bi(
                    'Không có micro vẫn có thể nói thành tiếng rồi tự đánh giá.',
                    'No microphone? Speak aloud anyway, then assess yourself.',
                  )}
          </p>
          <button
            type="button"
            className="primary focus-go"
            disabled={rec.recording || rec.pending}
            onClick={() => setStep('review')}
          >
            {bi('Tự đánh giá', 'Assess myself')}
          </button>
        </FocusFoot>
      ) : (
        <FocusFoot>
          <button
            type="button"
            className="focus-alt"
            disabled={busy}
            onClick={() => setStep('speak')}
          >
            {bi('Quay lại ghi âm', 'Back to recording')}
          </button>
          {!reviewed && (
            <p id="speaking-finish-hint" className="focus-status">
              {bi('Tích ô xác nhận để hoàn thành.', 'Tick the confirmation to finish.')}
            </p>
          )}
          <button
            type="button"
            className="primary focus-go"
            aria-describedby={reviewed ? undefined : 'speaking-finish-hint'}
            disabled={!reviewed || busy}
            onClick={finish}
          >
            {t('finish')}
          </button>
        </FocusFoot>
      )}
    </FocusLayer>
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
