import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../app/store';
import { SpeakButton } from '../../components/SpeakButton';
import SkillIcon from '../../components/SkillIcon';
import {
  FocusChoices,
  FocusFoot,
  FocusLayer,
  FocusResultHead,
  FocusStats,
  FocusTop,
  FocusVerdict,
  inField,
  onControl,
  withModifier,
} from '../../components/StudyFocus';
import { levelLabels, levelSchema, type Level } from '../../data/schema';
import { wordRelations, type WordRelation } from '../../data/wordRelations';
import { useBi } from '../../i18n';
import {
  createRelationSession,
  filterRelations,
  saveRelationAnswer,
  type RelationMode,
  type RelationQuestion,
} from '../../services/wordRelations';
import '../../styles/word-relations.css';

const partsOfSpeech: Record<WordRelation['pos'], [string, string]> = {
  adjective: ['Tính từ', 'Adjective'],
  verb: ['Động từ', 'Verb'],
  noun: ['Danh từ', 'Noun'],
  adverb: ['Trạng từ', 'Adverb'],
};

export default function WordRelations({
  onActiveChange,
}: {
  onActiveChange?: (active: boolean) => void;
}) {
  const bi = useBi();
  const refresh = useApp((s) => s.refresh);
  const [level, setLevel] = useState<Level | 'all'>('all');
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState<RelationMode>('mixed');
  const [page, setPage] = useState(0);
  const [session, setSession] = useState<RelationQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState('');
  const [checked, setChecked] = useState(false);
  const [correct, setCorrect] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const saving = useRef(false);
  const started = useRef(0);
  const questionHeading = useRef<HTMLHeadingElement>(null);
  const completeHeading = useRef<HTMLHeadingElement>(null);
  const revealBox = useRef<HTMLDivElement>(null);
  const libraryHeading = useRef<HTMLHeadingElement>(null);
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const filtered = useMemo(
    () => filterRelations(wordRelations, level, search),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [level, search, refresh],
  );
  const pages = Math.ceil(filtered.length / 12);
  const visible = filtered.slice(page * 12, page * 12 + 12);
  const question = session[index];
  const matched = question?.answer === answer;
  const inSession = session.length > 0 && (completed || !!question);

  useLayoutEffect(() => {
    onActiveChange?.(inSession);
  }, [inSession, onActiveChange]);

  useEffect(
    () => () => {
      onActiveChange?.(false);
    },
    [onActiveChange],
  );

  useLayoutEffect(() => {
    if (!session.length) return;
    if (completed) completeHeading.current?.focus();
    else if (checked) revealBox.current?.scrollIntoView?.({ block: 'nearest' });
    else questionHeading.current?.focus();
  }, [index, session.length, completed, checked]);

  const start = useCallback(() => {
    const next = createRelationSession(filtered, mode, 10);
    if (!next.length) return;
    setSession(next);
    setIndex(0);
    setAnswer('');
    setChecked(false);
    setCorrect(0);
    setCompleted(false);
    setSaveError(false);
    started.current = Date.now();
  }, [filtered, mode]);

  const check = useCallback(async () => {
    if (!question || !answer || checked || saving.current) return;
    saving.current = true;
    setBusy(true);
    setSaveError(false);
    try {
      await saveRelationAnswer(question, answer, started.current);
      setChecked(true);
      setCorrect((value) => value + Number(answer === question.answer));
    } catch {
      setSaveError(true);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }, [question, answer, checked]);

  const nextQuestion = useCallback(() => {
    if (!checked || saving.current) return;
    if (index + 1 === session.length) {
      setCompleted(true);
      return;
    }
    setIndex((value) => value + 1);
    setAnswer('');
    setChecked(false);
    setSaveError(false);
    started.current = Date.now();
  }, [checked, index, session.length]);

  const backToLibrary = useCallback(() => {
    if (saving.current) return;
    setSession([]);
    setCompleted(false);
    requestAnimationFrame(() => libraryHeading.current?.focus());
  }, []);

  useEffect(() => {
    if (!inSession) return;
    const onKey = (event: KeyboardEvent) => {
      if (busy || withModifier(event)) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        backToLibrary();
        return;
      }
      if (completed || !question || inField(event.target)) return;
      if (!checked && /^[1-9]$/.test(event.key)) {
        const option = question.options[Number(event.key) - 1];
        if (option) setAnswer(option);
      } else if (event.key === 'Enter' && !onControl(event.target)) {
        if (!checked && answer) {
          event.preventDefault();
          void check();
        } else if (checked) {
          event.preventDefault();
          nextQuestion();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inSession, busy, completed, question, checked, answer, backToLibrary, check, nextQuestion]);

  function changePage(next: number) {
    setPage(next);
    requestAnimationFrame(() => {
      resultsHeading.current?.focus();
    });
  }

  if (session.length && completed) {
    const score = Math.round((correct / session.length) * 100);
    const missed = session.length - correct;
    return (
      <FocusLayer label={bi('Hoàn thành luyện tập', 'Practice complete')} skill="vocabulary">
        <FocusTop
          onBack={backToLibrary}
          backLabel={bi('Về thư viện từ', 'Back to word library')}
          label={bi('Tiến độ lượt luyện', 'Session progress')}
          done={session.length}
          total={session.length}
          valueText={bi(
            `${session.length}/${session.length} câu`,
            `${session.length} of ${session.length} questions`,
          )}
          count={`${session.length}/${session.length}`}
        />
        <div className="focus-body">
          <section className="focus-col study-result" aria-labelledby="relations-result-title">
            <FocusResultHead
              id="relations-result-title"
              headingRef={completeHeading}
              title={bi('Đã hoàn thành lượt luyện!', 'Practice complete!')}
              meta={bi(
                'Đồng nghĩa & trái nghĩa · Đã lưu vào nhật ký luyện tập.',
                'Synonyms & antonyms · Saved to your learning history.',
              )}
            />
            <FocusStats
              items={[
                { label: bi('Điểm', 'Score'), value: `${score}%`, tone: 'primary' },
                {
                  label: bi('Đúng', 'Correct'),
                  value: `${correct}/${session.length}`,
                  tone: 'success',
                },
                {
                  label: bi('Cần ôn lại', 'Needs review'),
                  value: missed,
                  tone: missed ? 'weak' : undefined,
                },
              ]}
            />
          </section>
        </div>
        <FocusFoot>
          <button type="button" className="focus-alt" onClick={start}>
            {bi('Luyện thêm một lượt', 'Practice again')}
          </button>
          <button type="button" className="primary focus-go" onClick={backToLibrary}>
            {bi('Về thư viện từ', 'Back to word library')}
          </button>
        </FocusFoot>
      </FocusLayer>
    );
  }

  if (session.length && question) {
    const tone = !checked ? 'idle' : matched ? 'right' : 'wrong';
    return (
      <FocusLayer label={bi('Đồng nghĩa & trái nghĩa', 'Synonyms & antonyms')} skill="vocabulary">
        <FocusTop
          onBack={backToLibrary}
          backLabel={bi('Về thư viện từ', 'Back to word library')}
          disabled={busy}
          label={bi('Tiến độ lượt luyện', 'Session progress')}
          done={index + Number(checked)}
          total={session.length}
          valueText={bi(
            `${index + Number(checked)}/${session.length} câu`,
            `${index + Number(checked)} of ${session.length} questions`,
          )}
          count={`${index + 1}/${session.length}`}
        />
        <div className="focus-body">
          <div className="focus-col" key={`${index}-${question.entry.word}`}>
            <p className="focus-eyebrow">
              <span className="focus-mode">
                <SkillIcon skill="swap" size={18} />
                {question.kind === 'synonym'
                  ? bi('Từ đồng nghĩa', 'Synonym')
                  : bi('Từ trái nghĩa', 'Antonym')}
              </span>
              <span className="focus-meta">
                {question.entry.level} · {bi(...partsOfSpeech[question.entry.pos])}
              </span>
            </p>
            <h2
              id="relations-prompt"
              ref={questionHeading}
              tabIndex={-1}
              className="focus-sub-heading"
            >
              {question.kind === 'synonym'
                ? bi('Từ nào có nghĩa gần nhất?', 'Which word is closest in meaning?')
                : bi('Từ nào có nghĩa trái ngược?', 'Which word has the opposite meaning?')}
            </h2>
            <p className="focus-prompt relations-target" lang="en">
              {question.entry.word}
            </p>
            <div className="focus-sound">
              <span className="focus-ipa">
                {bi(question.entry.meaning, question.entry.definition)}
              </span>
              <SpeakButton text={question.entry.word} />
            </div>
            <p className="focus-context" lang="en">
              {question.entry.example}
            </p>
            <FocusChoices
              legend={bi(
                'Chọn một đáp án theo nghĩa và ngữ cảnh trên',
                'Choose one answer for the meaning and context above',
              )}
              options={question.options.map((option) => ({
                id: option,
                label: option,
                lang: 'en',
              }))}
              picked={answer}
              answer={question.answer}
              checked={checked}
              disabled={busy}
              onPick={setAnswer}
            />
            {saveError && (
              <p className="notice error" role="alert">
                {bi(
                  'Chưa lưu được câu trả lời. Hãy thử lại; câu hỏi vẫn được giữ nguyên.',
                  'Your answer could not be saved. Please retry; this question has been kept.',
                )}
              </p>
            )}
            {checked && (
              <div ref={revealBox} className={`focus-reveal is-${tone}`}>
                <h3>
                  <span lang="en">{question.answer}</span>
                </h3>
                <p>{bi(question.entry.usageNote.vi, question.entry.usageNote.en)}</p>
              </div>
            )}
          </div>
        </div>
        <FocusFoot tone={tone}>
          {!checked ? (
            <>
              <p className="focus-status">
                {bi('Đã lưu', 'Saved')}: {index} / {session.length}
              </p>
              <button
                type="button"
                className="primary focus-go"
                disabled={!answer || busy}
                aria-keyshortcuts="Enter"
                onClick={() => void check()}
              >
                {busy
                  ? bi('Đang lưu…', 'Saving…')
                  : saveError
                    ? bi('Thử lưu lại', 'Retry saving')
                    : bi('Kiểm tra & lưu', 'Check & save')}
              </button>
            </>
          ) : (
            <>
              <FocusVerdict
                tone={tone}
                title={
                  matched
                    ? bi('Chính xác! Đã lưu kết quả.', 'Correct! Result saved.')
                    : bi('Đã lưu kết quả. Cùng xem lại nhé.', 'Result saved. Let’s review it.')
                }
                detail={
                  matched ? undefined : (
                    <>
                      {bi('Đáp án:', 'Answer:')} <span lang="en">{question.answer}</span>
                    </>
                  )
                }
              />
              <button
                type="button"
                className="primary focus-go"
                aria-keyshortcuts="Enter"
                onClick={nextQuestion}
              >
                {index + 1 === session.length
                  ? bi('Xem kết quả', 'See results')
                  : bi('Tiếp tục', 'Continue')}
              </button>
            </>
          )}
        </FocusFoot>
      </FocusLayer>
    );
  }

  return (
    <section className="word-relations">
      {/* The tab already names the page; the heading stays for screen readers and focus. */}
      <h2 className="sr-only" ref={libraryHeading} tabIndex={-1}>
        {bi('Đồng nghĩa & trái nghĩa', 'Synonyms & antonyms')}
      </h2>

      {/* Level picker and search share one panel: choose a level, narrow it, then practise. */}
      <div className="panel relations-controls">
        <section
          className="relations-levels-section"
          aria-label={bi('Chọn mức độ CEFR', 'Choose a CEFR level')}
        >
          <div className="relations-section-title">
            <h3>{bi('Bắt đầu ở mức phù hợp', 'Start at your level')}</h3>
            <button
              type="button"
              className="relations-all-levels"
              aria-pressed={level === 'all'}
              onClick={() => {
                setLevel('all');
                setPage(0);
              }}
            >
              {bi('Tất cả mức độ', 'All levels')}
            </button>
          </div>
          <div className="relations-levels">
            {levelSchema.options.map((item) => (
              <button
                className="relations-level"
                type="button"
                key={item}
                data-level={item}
                aria-pressed={level === item}
                onClick={() => {
                  setLevel(item);
                  setPage(0);
                }}
              >
                <strong>{item}</strong>
                <span>{bi(...levelLabels[item])}</span>
                <small>
                  {wordRelations.filter((entry) => entry.level === item).length}{' '}
                  {bi('mục từ', 'entries')}
                </small>
              </button>
            ))}
          </div>
        </section>

        <div className="relations-toolbar">
          <label className="relations-search">
            <span>{bi('Tìm từ hoặc nghĩa', 'Search words or meanings')}</span>
            <input
              type="search"
              value={search}
              placeholder={bi('Ví dụ: happy, sad, vui…', 'Try happy, sad, vui…')}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(0);
              }}
            />
          </label>
          <label>
            <span>{bi('Loại quan hệ từ', 'Word relationship')}</span>
            <select value={mode} onChange={(event) => setMode(event.target.value as RelationMode)}>
              <option value="mixed">{bi('Cả hai loại', 'Both types')}</option>
              <option value="synonym">{bi('Đồng nghĩa', 'Synonyms')}</option>
              <option value="antonym">{bi('Trái nghĩa', 'Antonyms')}</option>
            </select>
          </label>
          <button className="primary" type="button" onClick={start} disabled={!filtered.length}>
            {bi('Luyện', 'Practice')} {Math.min(10, filtered.length)} {bi('câu →', 'questions →')}
          </button>
        </div>
      </div>
      <div className="relations-library-heading">
        <h3 ref={resultsHeading} tabIndex={-1}>
          {bi('Thư viện kết nối từ', 'Word connection library')}
        </h3>
        <span role="status">
          {filtered.length} {bi('mục từ', 'entries')} · {level === 'all' ? 'A1–C2' : level}
        </span>
      </div>
      {filtered.length ? (
        <div className="relations-grid">
          {visible.map((entry) => (
            <article className="relations-card" key={entry.id}>
              <div className="relations-card-head">
                <h4 lang="en">{entry.word}</h4>
                <SpeakButton text={entry.word} compact />
              </div>
              <p className="relations-card-tags">
                <span className="level-chip" data-level={entry.level}>
                  {entry.level}
                </span>
                <span className="relations-pos">{bi(...partsOfSpeech[entry.pos])}</span>
              </p>
              {bi(entry.meaning, '') && (
                <p className="relations-word-meaning">{bi(entry.meaning, '')}</p>
              )}
              <p className="relations-word-definition" lang="en">
                {entry.definition}
              </p>
              <p className="relations-example" lang="en">
                {entry.example}
              </p>
              <div className="relations-pair-grid" data-mode={mode}>
                {(['synonym', 'antonym'] as const)
                  .filter((kind) => mode === 'mixed' || mode === kind)
                  .map((kind) => (
                    <div className={`relations-pair relations-pair-${kind}`} key={kind}>
                      <p className="relations-pair-label">
                        <span aria-hidden="true">{kind === 'synonym' ? '≈' : '↔'}</span>
                        {kind === 'synonym'
                          ? bi('Đồng nghĩa', 'Synonym')
                          : bi('Trái nghĩa', 'Antonym')}
                      </p>
                      {(kind === 'synonym' ? entry.synonyms : entry.antonyms).map((related) => (
                        <div key={related.word}>
                          <strong lang="en">{related.word}</strong>
                          {bi(related.meaning, '') && <p>{bi(related.meaning, '')}</p>}
                          <p className="relations-related-example" lang="en">
                            {related.example}
                          </p>
                        </div>
                      ))}
                    </div>
                  ))}
              </div>
              <div className="relations-usage">
                <SkillIcon skill="info" size={18} />
                <p>
                  <b>{bi('Dùng đúng:', 'Usage:')}</b> {bi(entry.usageNote.vi, entry.usageNote.en)}
                </p>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="relations-empty panel">
          <span aria-hidden="true">⌕</span>
          <h3>{bi('Chưa tìm thấy từ phù hợp', 'No matching words')}</h3>
          <p>
            {bi(
              'Thử một từ khác hoặc chọn tất cả mức độ.',
              'Try a different word or choose all levels.',
            )}
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setLevel('all');
              setPage(0);
            }}
          >
            {bi('Xóa bộ lọc', 'Clear filters')}
          </button>
        </div>
      )}
      {pages > 1 && (
        <nav
          className="relations-pagination"
          aria-label={bi('Phân trang quan hệ từ', 'Word relationship pagination')}
        >
          <button type="button" disabled={page === 0} onClick={() => changePage(page - 1)}>
            {bi('← Trang trước', '← Previous')}
          </button>
          <span>
            {bi('Trang', 'Page')} {page + 1} / {pages}
          </span>
          <button type="button" disabled={page + 1 === pages} onClick={() => changePage(page + 1)}>
            {bi('Trang sau →', 'Next →')}
          </button>
        </nav>
      )}
    </section>
  );
}
