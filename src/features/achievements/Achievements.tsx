import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApp } from '../../app/store';
import { useBi } from '../../i18n';
import { Notice, PageTitle, useLive } from '../../components/shared';
import SkillIcon, { type IconName } from '../../components/SkillIcon';
import { useAuth } from '../../services/auth';
import { getProgress, openSkills } from '../../services/progress';
import { db } from '../../services/storage';
import { useSync } from '../../services/sync';
import {
  fetchAchievements,
  fetchLeaderboard,
  type Achievement,
  type Leaderboard,
  type Period,
} from '../../services/community';
import '../../styles/achievements.css';

/** Bilingual names for the server's badge codes: [vi title, en title, vi description, en description]. */
export const badgeText: Record<string, [string, string, string, string]> = {
  'first-practice': [
    'Bước đầu tiên',
    'First step',
    'Hoàn thành lượt luyện tập đầu tiên.',
    'Finish your first practice.',
  ],
  'streak-3': [
    'Ba ngày liền',
    'Three in a row',
    'Luyện tập 3 ngày liên tiếp.',
    'Practise 3 days in a row.',
  ],
  'streak-7': [
    'Một tuần bền bỉ',
    'Steady week',
    'Luyện tập 7 ngày liên tiếp.',
    'Practise 7 days in a row.',
  ],
  'all-skills': [
    'Đủ năm kỹ năng',
    'All five skills',
    'Luyện đủ từ vựng, nghe, nói, đọc và viết.',
    'Practise vocabulary, listening, speaking, reading and writing.',
  ],
  'perfect-10': [
    'Mười lần tuyệt đối',
    'Perfect ten',
    'Đạt 100% trong 10 lượt luyện tập.',
    'Score 100% in 10 practices.',
  ],
  'words-100': [
    'Trăm từ',
    'Hundred words',
    'Ôn tập 100 từ vựng khác nhau.',
    'Review 100 different words.',
  ],
};

/** A picture inside each badge's medal. */
const badgeIcon: Record<string, IconName> = {
  'first-practice': 'check',
  'streak-3': 'streak',
  'streak-7': 'streak',
  'all-skills': 'goal',
  'perfect-10': 'star',
  'words-100': 'vocabulary',
};

type Tab = 'badges' | 'leaderboard';

export default function Achievements() {
  const bi = useBi();
  const dailyGoal = useApp((state) => state.settings.dailyGoal);
  const email = useAuth((state) => state.email);
  const lastSynced = useSync((state) => state.lastSynced);
  const total = useSync((state) => state.points?.total);
  const { value: attempts = [] } = useLive(() => db.attempts.toArray());
  const { streak } = useMemo(
    () =>
      getProgress(
        attempts.filter((a) => (a.learningLanguage ?? 'en') === 'en'),
        Date.now(),
        { goalMinutes: dailyGoal, onlySkills: openSkills(Boolean(email)) },
      ),
    [attempts, dailyGoal, email],
  );
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: Tab = searchParams.get('tab') === 'leaderboard' ? 'leaderboard' : 'badges';
  const [period, setPeriod] = useState<Period>('week');
  const [badges, setBadges] = useState<Achievement[] | null>(null);
  const [board, setBoard] = useState<Leaderboard | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!email) return;
    let current = true;
    Promise.all([fetchAchievements(), fetchLeaderboard(period)])
      .then(([nextBadges, nextBoard]) => {
        if (!current) return;
        setBadges(nextBadges);
        setBoard(nextBoard);
        setFailed(false);
      })
      .catch(() => current && setFailed(true));
    return () => {
      current = false;
    };
  }, [email, period, lastSynced]);

  const title = <PageTitle title={bi('Thành tích', 'Achievements')} />;

  if (!email)
    return (
      <>
        {title}
        <Notice>
          {bi('Hãy', 'Please')}{' '}
          <Link to="/login?next=/achievements">
            {bi('đăng nhập hoặc tạo tài khoản', 'sign in or create an account')}
          </Link>{' '}
          {bi(
            'để nhận điểm, huy hiệu và xem bảng xếp hạng.',
            'to earn points and badges and see the leaderboard.',
          )}
        </Notice>
      </>
    );

  const tabs: { id: Tab; icon: IconName; label: string }[] = [
    { id: 'badges', icon: 'achievements', label: bi('Thành tích', 'Achievements') },
    { id: 'leaderboard', icon: 'chart', label: bi('Bảng xếp hạng', 'Leaderboard') },
  ];
  function choose(next: Tab) {
    setSearchParams((previous) => {
      const params = new URLSearchParams(previous);
      if (next === 'badges') params.delete('tab');
      else params.set('tab', next);
      return params;
    });
  }
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = tabs.findIndex((entry) => entry.id === tab);
    const next =
      event.key === 'ArrowRight'
        ? (index + 1) % tabs.length
        : event.key === 'ArrowLeft'
          ? (index - 1 + tabs.length) % tabs.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? tabs.length - 1
              : -1;
    if (next < 0) return;
    event.preventDefault();
    choose(tabs[next].id);
    document.getElementById(`ach-tab-${tabs[next].id}`)?.focus();
  }

  const earned = badges?.filter((badge) => badge.earnedAt).length ?? 0;
  const stats = [
    { icon: 'streak' as const, value: streak, label: bi('Chuỗi ngày', 'Day streak') },
    {
      icon: 'bolt' as const,
      value: total ?? board?.myPoints ?? '–',
      label: bi('Tổng điểm', 'Total points'),
    },
    {
      icon: 'achievements' as const,
      value: badges ? `${earned}/${badges.length}` : '–',
      label: bi('Huy hiệu đã đạt', 'Badges earned'),
    },
  ];

  return (
    <>
      {title}
      <div
        className="ach-tabs"
        role="tablist"
        aria-label={bi('Các mục của trang', 'Page sections')}
        onKeyDown={onKeyDown}
      >
        {tabs.map((entry) => (
          <button
            key={entry.id}
            id={`ach-tab-${entry.id}`}
            type="button"
            role="tab"
            aria-selected={tab === entry.id}
            aria-controls={`ach-panel-${entry.id}`}
            tabIndex={tab === entry.id ? 0 : -1}
            onClick={() => choose(entry.id)}
          >
            <SkillIcon skill={entry.icon} size={18} />
            {entry.label}
          </button>
        ))}
      </div>
      {failed && (
        <Notice error>
          {bi(
            'Không tải được thành tích. Hãy kiểm tra kết nối rồi thử lại.',
            'Could not load achievements. Check your connection and try again.',
          )}
        </Notice>
      )}
      {tab === 'badges' ? (
        <section
          id="ach-panel-badges"
          role="tabpanel"
          aria-labelledby="ach-tab-badges"
          className="ach-panel"
        >
          <dl className="ach-stats">
            {stats.map((stat) => (
              <div key={stat.label}>
                <span className="ach-stat-icon" aria-hidden="true">
                  <SkillIcon skill={stat.icon} size={20} />
                </span>
                <dd>{stat.value}</dd>
                <dt>{stat.label}</dt>
              </div>
            ))}
          </dl>
          <h2>{bi('Huy hiệu', 'Badges')}</h2>
          {!badges && !failed && <p role="status">{bi('Đang tải…', 'Loading…')}</p>}
          <ul className="ach-badges" aria-label={bi('Huy hiệu', 'Badges')}>
            {badges?.map((badge) => {
              const [viTitle, enTitle, viText, enText] = badgeText[badge.code] ?? [
                badge.code,
                badge.code,
                '',
                '',
              ];
              return (
                <li
                  key={badge.code}
                  className={`ach-badge${badge.earnedAt ? ' earned' : ' locked'}`}
                >
                  <span className="ach-medal" aria-hidden="true">
                    <SkillIcon
                      skill={badge.earnedAt ? (badgeIcon[badge.code] ?? 'achievements') : 'lock'}
                      size={26}
                    />
                  </span>
                  <div className="ach-badge-body">
                    <h3>{bi(viTitle, enTitle)}</h3>
                    <p>{bi(viText, enText)}</p>
                    <span className="ach-state">
                      {badge.earnedAt
                        ? `${bi('Đã đạt', 'Earned')} ${new Date(badge.earnedAt).toLocaleDateString(bi('vi-VN', 'en-US'))} · +${badge.points}`
                        : `${bi('Chưa đạt', 'Locked')} · +${badge.points} ${bi('điểm', 'points')}`}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : (
        <section
          id="ach-panel-leaderboard"
          role="tabpanel"
          aria-labelledby="ach-tab-leaderboard"
          className="ach-panel"
        >
          <div className="ach-board-head">
            <h2>{bi('Bảng xếp hạng', 'Leaderboard')}</h2>
            <div className="ach-periods">
              {(['week', 'all'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={period === value}
                  onClick={() => setPeriod(value)}
                >
                  {value === 'week' ? bi('Tuần này', 'This week') : bi('Mọi thời gian', 'All time')}
                </button>
              ))}
            </div>
          </div>
          {board && !board.myRowShown && (
            <Notice>
              {bi(
                `Bạn có ${board.myPoints} điểm nhưng đang ẩn khỏi bảng xếp hạng. Bật hiển thị trong`,
                `You have ${board.myPoints} points but are hidden from the leaderboard. Turn it on in`,
              )}{' '}
              <Link to="/account">{bi('Tài khoản', 'Account')}</Link>.
            </Notice>
          )}
          {!board && !failed && <p role="status">{bi('Đang tải…', 'Loading…')}</p>}
          {board &&
            (board.entries.length ? (
              <div className="ach-board" role="list">
                {board.entries.map((entry) => (
                  <div
                    key={entry.rank}
                    role="listitem"
                    className={`ach-row${entry.rank <= 3 ? ` top top-${entry.rank}` : ''}${entry.isMe ? ' me' : ''}`}
                    aria-current={entry.isMe || undefined}
                  >
                    <span className="ach-rank" aria-label={bi('Hạng', 'Rank')}>
                      {entry.rank}
                    </span>
                    <strong className="ach-name">
                      {entry.displayName}
                      {entry.isMe && ` (${bi('bạn', 'you')})`}
                    </strong>
                    <span className="ach-points">
                      {entry.points} {bi('điểm', 'points')}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted">
                {bi('Chưa có ai trên bảng xếp hạng.', 'Nobody is on the leaderboard yet.')}
              </p>
            ))}
        </section>
      )}
    </>
  );
}
