import {
  LessonBrowser,
  byLevel,
  countDone,
  useBestScores,
  useLessonParam,
} from '../../components/LessonBrowser';
import { SkillBanner } from '../../components/SkillBanner';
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
 * A speaking lesson on the full screen, its three panels side by side as one screen: the model
 * (or the topic), the recorder, and the reflection. Finishing waits for the learner to confirm the
 * self-assessment; the result then takes the reflection's place.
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
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [start, setStart] = useState(Date.now);
  const model = useRef<HTMLHeadingElement>(null);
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

  // The lesson opens on the model, the result on its title, and a new try on the model again.
  useLayoutEffect(() => {
    (done ? resultHeading : model).current?.focus();
  }, [done]);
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
  // The rail follows the three things a lesson asks for: speak, assess, finish.
  const recorded = !!rec.audio || !!text.trim();
  const stage = done ? 3 : Number(recorded) + Number(reviewed);
  const stageText = done
    ? bi('Đã hoàn thành', 'Finished')
    : reviewed
      ? bi('Đã tự đánh giá', 'Self-assessed')
      : recorded
        ? bi('Đã ghi âm', 'Recorded')
        : bi('Chưa ghi âm', 'Not recorded yet');
  const ready = reviewed && !rec.recording && !rec.pending && !busy;

  const modelCard = (
    <section className="focus-sheet speaking-card" aria-labelledby="speaking-model">
      <div className="speaking-card-head">
        <span className="speaking-card-icon" aria-hidden="true">
          <SkillIcon skill="reading" size={20} />
        </span>
        <div>
          <p className="focus-meta">
            {prompt.mode === 'read' ? bi('Câu mẫu', 'Model text') : bi('Đề nói', 'Your topic')} ·{' '}
            {prompt.level} · {topic}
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
  );

  const recordCard = (
    <section className="focus-sheet speaking-card" aria-labelledby="speaking-record">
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
        <small className="muted">
          {rec.recording
            ? bi('Đang ghi âm…', 'Recording…')
            : prompt.mode === 'read'
              ? bi(
                  `Nghe mẫu rồi đọc to theo · tối đa ${limit} giây`,
                  `Hear the model, then read it aloud · up to ${limit} s`,
                )
              : bi(
                  `Nói về đề bài · tối đa ${limit} giây`,
                  `Talk about the topic · up to ${limit} s`,
                )}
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
        <audio controls src={rec.audio} aria-label={bi('Bản ghi của bạn', 'Your recording')} />
      )}
    </section>
  );

  // The reflection keeps the confirmation at its foot, so it stays in view while the rest scrolls.
  const reviewCard = (
    <section
      className="focus-sheet speaking-card speaking-review"
      aria-labelledby="speaking-reflect"
    >
      <div className="speaking-card-head">
        <span className="speaking-card-icon review" aria-hidden="true">
          <SkillIcon skill="check" size={20} />
        </span>
        <h2 id="speaking-reflect">{bi('Nhìn lại phần nói của bạn', 'Reflect on your speaking')}</h2>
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
            disabled={rec.recording || !!rec.transcript}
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
        <h3 className="speaking-subhead" id="speaking-selfassess">
          {t('selfAssess')}
        </h3>
        <div className="check-list" role="group" aria-labelledby="speaking-selfassess">
          {criteria.map((c, i) => (
            <label className="checkbox" key={c}>
              <input
                type="checkbox"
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
      </div>
      <div className="speaking-review-foot">
        <label className="checkbox check-confirm">
          <input
            type="checkbox"
            disabled={rec.recording}
            checked={reviewed}
            onChange={(e) => setReviewed(e.target.checked)}
          />
          {bi(
            'Tôi đã thực hành nói và hoàn tất tự đánh giá.',
            'I practiced aloud and completed my self-assessment.',
          )}
        </label>
        {error && <Notice error>{error}</Notice>}
      </div>
    </section>
  );

  const resultCard = (
    <section className="focus-sheet speaking-card study-result" aria-labelledby="speaking-result">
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
      {automatic && <WordDiff target={prompt.text} actual={rec.transcript} />}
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
        done={stage}
        total={3}
        valueText={stageText}
        count={`${stage}/3`}
      />
      <div className="focus-body speaking-body">
        <div className="speaking-board">
          <div className="speaking-stack">
            {modelCard}
            {recordCard}
          </div>
          {done ? resultCard : reviewCard}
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
      ) : (
        <FocusFoot>
          <p className="focus-status" id="speaking-status" role="status">
            {rec.recording
              ? bi('Đang ghi âm. Bấm Dừng khi nói xong.', 'Recording. Press Stop when you finish.')
              : reviewed
                ? bi(
                    'Sẵn sàng. Bấm Hoàn thành để lưu kết quả.',
                    'Ready: finish to save your result.',
                  )
                : rec.audio
                  ? bi(
                      'Nghe lại bản ghi, tự đánh giá rồi tích ô xác nhận.',
                      'Listen back, assess yourself, then tick the confirmation.',
                    )
                  : bi(
                      'Nghe mẫu, ghi âm (hoặc nói thành tiếng), rồi tự đánh giá.',
                      'Hear the model, record (or just speak aloud), then assess yourself.',
                    )}
          </p>
          <button
            type="button"
            className="primary focus-go"
            aria-describedby={ready ? undefined : 'speaking-status'}
            disabled={!ready}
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
  const best = useBestScores('speaking');
  const modeDone = useMemo(() => countDone(modeAll, best, (p) => p.title), [modeAll, best]);
  const totalDone = useMemo(() => countDone(all, best, (p) => p.title), [all, best]);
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
      <SkillBanner
        skill="speaking"
        icon="speaking"
        eyebrow={bi('Phòng luyện phát âm & giao tiếp', 'Speaking & IELTS Voice Studio')}
        title={bi(
          'Nhại giọng bản ngữ, nói theo chủ đề và thi nói IELTS với giám khảo AI',
          'Practise shadowing, timed topic responses, and AI-guided speaking interviews',
        )}
        description={bi(
          'Nghe câu mẫu, ghi âm trực tiếp không lưu file âm thanh và nhận đánh giá phát âm – từ vựng tức thì.',
          'Listen to native models, record locally with zero saved audio, and evaluate pacing and clarity.',
        )}
        totalLabel={
          mode === 'exam' ? bi('Tổng bài nói', 'All prompts') : bi('Bài luyện', 'Prompts')
        }
        total={mode === 'exam' ? all.length : modeAll.length}
        done={mode === 'exam' ? totalDone : modeDone}
        extraLabel={mode === 'exam' ? bi('Chế độ', 'Mode') : undefined}
        extraValue={mode === 'exam' ? 'IELTS AI' : undefined}
      />
      <div className="tabs" role="group" aria-label={bi('Kiểu luyện nói', 'Practice type')}>
        <button aria-pressed={mode === 'read'} onClick={() => setMode('read')}>
          <SkillIcon skill="speaking" size={18} />
          {bi('Đọc & nhại mẫu', 'Read & shadow')}
        </button>
        <button aria-pressed={mode === 'talk'} onClick={() => setMode('talk')}>
          <SkillIcon skill="megaphone" size={18} />
          {bi('Nói theo chủ đề', 'Topic talk')} · 60–120s
        </button>
        <button aria-pressed={mode === 'exam'} onClick={() => setMode('exam')}>
          <SkillIcon skill="cap" size={18} />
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
