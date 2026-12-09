import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useApp } from '../../app/store';
import SkillIcon, { type IconName } from '../../components/SkillIcon';

/** A sign for each group of topics in the directory. */
const sectionIcons: Record<string, IconName> = {
  everyday: 'streak',
  work: 'briefcase',
  specialist: 'cap',
  exam: 'achievements',
  writing: 'grammar',
  ielts: 'star',
  phrasal: 'bolt',
  synonyms: 'swap',
  vstep: 'placement',
};
import { vocabulary } from '../../data/content';
import { topicSectionFor, topicSections, type TopicSectionId } from '../../data/topicSections';
import { levelSchema, type Level, type Word } from '../../data/schema';
import { useT, useBi, topicVi } from '../../i18n';
import { PageTitle, Empty, Notice, useLive, useFiltered } from '../../components/shared';
import { WordEditor } from '../../components/WordEditor';
import { SpeakButton } from '../../components/SpeakButton';
import { db, download } from '../../services/storage';
import { studyScope } from '../../services/vocabularyStudy';
import VocabularyPractice from './VocabularyPractice';
import { exportCSV } from '../../services/csv';
import TranslationPractice from './TranslationPractice';
import WordRelations from './WordRelations';
import { groupWords, searchWords, paginateWords } from '../../services/vocabulary';
import { SakuraPetals } from '../dashboard/PathArt';
import '../../styles/worlds.css';
import '../../styles/vocabulary-topics.css';

const knownTopics = new Set<string>(topicSections.flatMap((entry) => [...entry.topics]));
const topicRank = new Map<string, number>(
  topicSections.flatMap((entry) => [...entry.topics]).map((name, index) => [name, index]),
);
const normalizeTopic = (value: string) =>
  value.normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase();

export default function Vocabulary() {
  const t = useT();
  const bi = useBi();
  const level = useApp((s) => s.level);
  const topic = useApp((s) => s.topic);
  const filter = useApp((s) => s.filter);
  const refresh = useApp((s) => s.refresh);
  const language = useApp((s) => s.settings.language);
  const { value: customWords, error } = useLive(() => db.words.toArray());
  const custom = useMemo(() => customWords ?? [], [customWords]);
  const [practicing, setPracticing] = useState(false);
  const [picking, setPicking] = useState(false);
  // The learner closed the practice tab's own directory; "Change topic" opens it again.
  const [directoryClosed, setDirectoryClosed] = useState(false);
  const [section, setSection] = useState<TopicSectionId>(
    topic === 'all' ? 'everyday' : topicSectionFor(topic),
  );
  const [topicSearch, setTopicSearch] = useState('');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const all = useMemo(() => [...vocabulary, ...custom], [custom, refresh]);
  const filtered = useFiltered(all);
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const tab =
    requestedTab === 'library' || requestedTab === 'translation' || requestedTab === 'relations'
      ? requestedTab
      : 'practice';
  function setTab(next: 'practice' | 'library' | 'translation' | 'relations') {
    // A topic list opened on one tab closes when the learner moves to another.
    setPicking(false);
    setSearchParams((previous) => {
      const params = new URLSearchParams(previous);
      if (next === 'practice') params.delete('tab');
      else params.set('tab', next);
      return params;
    });
  }
  const [editing, setEditing] = useState<Partial<Word> | null>(null);
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState('');
  const [pagination, setPagination] = useState({ key: '', page: 0 });
  const topicLabel = (name: string) => bi(topicVi[name] ?? name, name);
  const directoryIsHome = topic === 'all' && tab === 'practice' && !directoryClosed;
  const showDirectory =
    tab !== 'relations' && !(tab === 'practice' && practicing) && (directoryIsHome || picking);

  const topicGroups = useMemo(() => groupWords(all), [all]);
  const customTopics = useMemo(
    () => topicGroups.map((group) => group.topic).filter((name) => !knownTopics.has(name)),
    [topicGroups],
  );
  const levelSummary = useMemo(() => {
    const allCounts: Record<string, number> = { all: all.length };
    const topicCounts = new Map<string, Record<string, number>>();
    if (!showDirectory) return { allCounts, topicCounts };
    for (const group of topicGroups) {
      const counts: Record<string, number> = { all: group.words.length };
      for (const word of group.words) {
        counts[word.level] = (counts[word.level] ?? 0) + 1;
        allCounts[word.level] = (allCounts[word.level] ?? 0) + 1;
      }
      topicCounts.set(group.topic, counts);
    }
    return { allCounts, topicCounts };
  }, [all, topicGroups, showDirectory]);
  const activeTopics = useMemo(() => {
    if (!showDirectory) return [];
    const needle = normalizeTopic(topicSearch.trim());
    const labelOf = (name: string) => (language === 'vi' ? (topicVi[name] ?? name) : name);
    return topicGroups
      .filter((group) =>
        needle
          ? normalizeTopic(labelOf(group.topic)).includes(needle) ||
            normalizeTopic(group.topic).includes(needle)
          : section === 'custom'
            ? customTopics.includes(group.topic)
            : topicSectionFor(group.topic) === section,
      )
      .sort(
        (a, b) =>
          (topicRank.get(a.topic) ?? Number.MAX_SAFE_INTEGER) -
            (topicRank.get(b.topic) ?? Number.MAX_SAFE_INTEGER) ||
          labelOf(a.topic).localeCompare(labelOf(b.topic)),
      );
  }, [showDirectory, topicSearch, language, topicGroups, section, customTopics]);
  useEffect(() => {
    if (topic !== 'all') {
      setSection(topicSectionFor(topic));
      setTopicSearch('');
    }
  }, [topic]);
  const pageKey = JSON.stringify([level, topic, search]);
  // Reset the stored cursor only after leaving a non-zero page, avoiding render-phase double passes.
  useEffect(() => {
    setPagination((prev) =>
      prev.key === pageKey || prev.page === 0 ? prev : { key: pageKey, page: 0 },
    );
  }, [pageKey]);
  const currentPage = pagination.key === pageKey ? pagination.page : 0;
  const libraryView = useMemo(() => {
    if (tab !== 'library') return null;
    const searchResults = searchWords(filtered, search);
    const pageData = paginateWords(searchResults, currentPage);
    const libraryGroups = groupWords(pageData.words);
    const groupCounts = new Map<string, number>();
    for (const word of searchResults) {
      groupCounts.set(word.topic, (groupCounts.get(word.topic) ?? 0) + 1);
    }
    return { searchResults, pageData, libraryGroups, groupCounts };
  }, [tab, filtered, search, currentPage]);
  const changePage = (page: number) => {
    setPagination({ key: pageKey, page });
    // The pager sits under the list, so a new page starts reading from the search row.
    document.getElementById('library-tools')?.scrollIntoView?.({ block: 'start' });
  };
  const levelSelect = (
    <label className="topic-bar-level">
      {t('level')}
      <select
        value={level}
        onChange={(event) => filter(event.target.value as Level | 'all', topic)}
      >
        <option value="all">{t('allLevels')}</option>
        {levelSchema.options.map((value) => (
          <option key={value}>{value}</option>
        ))}
      </select>
    </label>
  );
  // Practice opens on the directory itself; elsewhere it opens from the topic bar's "Change topic".
  const topicDirectory = (
    <section
      className="vocabulary-topics panel"
      aria-label={bi('Chọn chủ đề từ vựng', 'Choose a vocabulary topic')}
    >
      <div className="vocabulary-topic-heading">
        <h2>
          <SkillIcon skill="bookmark" size={22} />
          {bi('Chọn chủ đề', 'Choose a topic')}
        </h2>
        <div className="topic-heading-tools">
          <label className="topic-search">
            <span className="sr-only">{bi('Tìm chủ đề', 'Find a topic')}</span>
            <SkillIcon skill="search" size={18} />
            <input
              type="search"
              value={topicSearch}
              onChange={(event) => setTopicSearch(event.target.value)}
              placeholder={bi('Ví dụ: marketing', 'e.g. marketing')}
            />
          </label>
          <button
            className="topic-all"
            aria-pressed={topic === 'all'}
            onClick={() => {
              filter(level, 'all');
              setPicking(false);
            }}
          >
            <SkillIcon skill="dashboard" size={18} />
            {t('allTopics')} · {levelSummary.allCounts[level] ?? 0}
          </button>
          {levelSelect}
          <button
            className="topic-close"
            aria-expanded
            onClick={() => {
              setPicking(false);
              setDirectoryClosed(true);
            }}
          >
            <SkillIcon skill="close" size={16} />
            {bi('Đóng danh sách', 'Close list')}
          </button>
        </div>
      </div>
      <div className="topic-toolbar">
        <nav className="topic-sections" aria-label={bi('Nhóm chủ đề', 'Topic groups')}>
          {topicSections.map((entry) => (
            <button
              key={entry.id}
              aria-pressed={section === entry.id && !topicSearch}
              onClick={() => {
                setSection(entry.id);
                setTopicSearch('');
                filter(level, 'all');
              }}
            >
              <SkillIcon skill={sectionIcons[entry.id] ?? 'vocabulary'} size={18} />
              {bi(entry.vi, entry.en)}
            </button>
          ))}
          {customTopics.length > 0 && (
            <button
              aria-pressed={section === 'custom' && !topicSearch}
              onClick={() => {
                setSection('custom');
                setTopicSearch('');
                filter(level, 'all');
              }}
            >
              {bi('Tự thêm', 'Custom')}
            </button>
          )}
        </nav>
      </div>
      <div className="topic-grid">
        {activeTopics.map((group, index) => {
          const count = levelSummary.topicCounts.get(group.topic)?.[level] ?? 0;
          return (
            <button
              key={group.topic}
              className="topic-tile"
              data-leg={index % 5}
              aria-pressed={topic === group.topic}
              disabled={count === 0}
              onClick={() => {
                filter(level, group.topic);
                setPicking(false);
              }}
            >
              <span>{topicLabel(group.topic)}</span>
              <small>
                {count} {t('words')}
              </small>
              <span className="topic-tile-go" aria-hidden="true">
                <SkillIcon skill="chevron" size={16} />
              </span>
            </button>
          );
        })}
      </div>
      {activeTopics.length === 0 && (
        <p className="muted">{bi('Không tìm thấy chủ đề phù hợp.', 'No matching topics.')}</p>
      )}
    </section>
  );
  const locale = language === 'vi' ? 'vi-VN' : 'en-US';
  return (
    <div className={practicing ? 'vocab-root is-practicing' : 'vocab-root'}>
      {/* While any study session owns the viewport, hide chrome so the screen stays quiet. */}
      {practicing ? (
        <h1 className="sr-only">{t('vocabulary')}</h1>
      ) : (
        <PageTitle title={t('vocabulary')} />
      )}
      {!practicing && (
        <section
          className="vocab-banner"
          aria-label={bi('Tổng quan kho từ vựng', 'Vocabulary overview')}
        >
          <img
            src="/art/overview-sky.jpg"
            alt=""
            className="vocab-banner-backdrop"
            aria-hidden="true"
            draggable={false}
          />
          <SakuraPetals />
          <div className="vocab-banner-main">
            <span className="vocab-banner-emblem" aria-hidden="true">
              <SkillIcon skill="vocabulary" size={30} />
            </span>
            <div className="vocab-banner-text">
              <p className="vocab-banner-eyebrow">
                <span className="vocab-banner-dot" aria-hidden="true" />
                <span>
                  {topic === 'all'
                    ? bi('Kho từ vựng song ngữ Việt · Anh', 'Bilingual Vocabulary Studio')
                    : bi('Chủ đề đang chọn', 'Selected topic')}
                </span>
                <span className="vocab-banner-level">{level === 'all' ? 'A1 → C2' : level}</span>
              </p>
              <p className="vocab-banner-title">
                {topic === 'all'
                  ? bi(
                      'Mở rộng vốn từ theo chủ đề và ôn tập SRS mỗi ngày',
                      'Build topic vocabulary with smart spaced repetition',
                    )
                  : topicLabel(topic)}
              </p>
              <p className="vocab-banner-sub">
                {bi(
                  'Chọn chủ đề yêu thích, học theo cụm 20 từ với 4 chế độ hoặc luyện dịch và tra cứu từ điển.',
                  'Pick a topic, study 20-word groups across 4 interactive modes, practise translation, or browse the word bank.',
                )}
              </p>
            </div>
          </div>
          <dl className="vocab-banner-stats">
            <div>
              <dt>{bi('Kho từ vựng', 'Word bank')}</dt>
              <dd>{all.length.toLocaleString(locale)}</dd>
            </div>
            <div>
              <dt>{bi('Đang lọc', 'In view')}</dt>
              <dd>{filtered.length.toLocaleString(locale)}</dd>
            </div>
            <div>
              <dt>{bi('Chủ đề', 'Topics')}</dt>
              <dd>{topicGroups.length}</dd>
            </div>
          </dl>
        </section>
      )}
      {editing && tab !== 'relations' && (
        <WordEditor word={editing} onClose={() => setEditing(null)} />
      )}
      {/* A practice session has the page to itself: no tabs, topic bar or directory until it ends. */}
      {!practicing && (
        <div className="tabs">
          <button
            aria-pressed={tab === 'practice'}
            onClick={() => {
              setPracticing(false);
              setTab('practice');
            }}
          >
            <SkillIcon skill="bolt" size={18} />
            {t('practiceTab')}
          </button>
          <button
            aria-pressed={tab === 'library'}
            onClick={() => {
              setPracticing(false);
              setTab('library');
            }}
          >
            <SkillIcon skill="reading" size={18} />
            {t('library')} · {all.length}
          </button>
          <button
            aria-pressed={tab === 'translation'}
            onClick={() => {
              setPracticing(false);
              setTab('translation');
            }}
          >
            <SkillIcon skill="writing" size={18} />
            {bi('Luyện viết và dịch', 'Translation practice')}
          </button>
          <button
            aria-pressed={tab === 'relations'}
            onClick={() => {
              setPracticing(false);
              setTab('relations');
            }}
          >
            <SkillIcon skill="swap" size={18} />
            {bi('Đồng nghĩa & trái nghĩa', 'Synonyms & antonyms')}
          </button>
        </div>
      )}
      {/* One topic bar for every tab that lists words; the directory opens only when needed. */}
      {tab !== 'relations' && !practicing && (
        <>
          {/* The directory carries the level filter itself, so the topic bar shows only while it is closed. */}
          {directoryIsHome || picking ? (
            topicDirectory
          ) : (
            <section
              className="panel topic-bar"
              aria-label={bi('Chủ đề đang học', 'Current topic')}
            >
              <div className="topic-bar-name">
                <h2>
                  <SkillIcon skill="star" size={22} />
                  {topic === 'all' ? t('allTopics') : topicLabel(topic)}
                </h2>
                <small>
                  {filtered.length} {t('words')}
                </small>
              </div>
              {levelSelect}
              <button aria-expanded={false} onClick={() => setPicking(true)}>
                {bi('Đổi chủ đề', 'Change topic')}
              </button>
            </section>
          )}
        </>
      )}
      {error && <Notice error>{error}</Notice>}
      {message && <Notice>{message}</Notice>}
      {tab === 'relations' ? (
        <WordRelations onActiveChange={setPracticing} />
      ) : tab === 'translation' ? (
        <TranslationPractice words={filtered} onActiveChange={setPracticing} />
      ) : tab === 'library' && libraryView ? (
        <>
          {/* Search and export share one row; the pager sits under the word list. */}
          <div className="panel library-tools" id="library-tools">
            <label className="library-search">
              {t('search')}
              <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
            </label>
            <button
              className="library-export"
              onClick={() =>
                download('englishup-words.csv', exportCSV(filtered), 'text/csv;charset=utf-8')
              }
            >
              <SkillIcon skill="download" size={18} />
              {bi('Xuất CSV', 'Export CSV')}
            </button>
          </div>
          {libraryView.libraryGroups.map((group) => (
            <section
              key={group.topic}
              aria-label={topicLabel(group.topic)}
              className="space-y-4 word-group"
            >
              <h2 className="word-group-title">
                <span className="word-group-icon" aria-hidden="true">
                  <SkillIcon skill="bookmark" size={18} />
                </span>
                <span>{topicLabel(group.topic)}</span>{' '}
                <span className="word-group-count">
                  {libraryView.groupCounts.get(group.topic) ?? group.words.length} {t('words')}
                </span>
              </h2>
              <div className="lesson-grid">
                {group.words.map((w) => (
                  <article className="panel word-card" key={w.id}>
                    <div className="word-card-head">
                      <h3 lang="en">
                        {w.word}
                        {w.ipa && <span className="word-card-ipa">{w.ipa}</span>}
                      </h3>
                      <SpeakButton text={w.word} compact />
                    </div>
                    <p className="word-card-tags">
                      <span className="level-chip" data-level={w.level}>
                        {w.level}
                      </span>
                      <span className="word-card-pos">{w.pos}</span>
                      {w.custom && <span className="badge">{t('custom')}</span>}
                    </p>
                    <p className="word-card-meaning">{w.meaning}</p>
                    <p className="word-card-definition" lang="en">
                      {w.definition}
                    </p>
                    {w.examples[0] && (
                      <p className="word-card-example" lang="en">
                        {w.examples[0]}
                      </p>
                    )}
                    {w.custom && (
                      <div className="actions word-card-actions">
                        <button onClick={() => setEditing(w)}>{t('edit')}</button>
                        <button
                          className="danger"
                          onClick={() => {
                            if (window.confirm(bi(`Xóa từ “${w.word}”?`, `Delete “${w.word}”?`)))
                              void db
                                .transaction('rw', db.words, db.reviews, async () => {
                                  await db.words.delete(w.id);
                                  await db.reviews.delete(w.id);
                                })
                                .catch(() => setMessage(t('error')));
                          }}
                        >
                          {t('delete')}
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </section>
          ))}
          {!libraryView.libraryGroups.length && (
            <>
              <Empty />
              {search && (
                <button onClick={() => setSearch('')}>{bi('Xóa tìm kiếm', 'Clear search')}</button>
              )}
            </>
          )}
          {libraryView.searchResults.length > 0 && (
            <nav
              className="library-pager"
              aria-label={bi('Phân trang từ vựng', 'Vocabulary pages')}
            >
              {/* Same pager as the word relations tab: previous, page count, next. */}
              <button
                disabled={libraryView.pageData.page === 0}
                onClick={() => changePage(libraryView.pageData.page - 1)}
              >
                <span aria-hidden="true">←</span> {bi('Trang trước', 'Previous page')}
              </button>
              <span className="library-pager-count" aria-hidden="true">
                {bi('Trang', 'Page')} {libraryView.pageData.page + 1} /{' '}
                {libraryView.pageData.pageCount}
              </span>
              <span className="sr-only" role="status">
                {bi(
                  `Trang ${libraryView.pageData.page + 1}/${libraryView.pageData.pageCount} · ${libraryView.searchResults.length} từ phù hợp`,
                  `Page ${libraryView.pageData.page + 1}/${libraryView.pageData.pageCount} · ${libraryView.searchResults.length} matching words`,
                )}
              </span>
              <button
                disabled={libraryView.pageData.page + 1 === libraryView.pageData.pageCount}
                onClick={() => changePage(libraryView.pageData.page + 1)}
              >
                {bi('Trang sau', 'Next page')} <span aria-hidden="true">→</span>
              </button>
            </nav>
          )}
        </>
      ) : (
        <VocabularyPractice
          key={studyScope(level, topic)}
          scope={studyScope(level, topic)}
          words={filtered}
          all={all}
          ready={customWords !== undefined}
          onActiveChange={setPracticing}
        />
      )}
    </div>
  );
}
