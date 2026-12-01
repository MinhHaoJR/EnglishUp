import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import SkillIcon from '../../components/SkillIcon';
import { useBi } from '../../i18n';
import { fetchLeaderboard, type Leaderboard, type Period } from '../../services/community';
import { useSync } from '../../services/sync';

export type BoardLoad =
  { status: 'loading' } | { status: 'error' } | { status: 'ready'; board: Leaderboard };

/** Rows the rail shows before it skips to the learner's own row. */
const TOP = 5;

/**
 * One leaderboard for a signed-in learner, read again after each sync brings new points.
 * While it reloads the last board stays on screen instead of flashing back to placeholders.
 */
export function useBoard(enabled: boolean, period: Period) {
  const lastSynced = useSync((state) => state.lastSynced);
  const [tries, setTries] = useState(0);
  const [saved, setSaved] = useState<{ key: string; load: BoardLoad } | null>(null);
  const key = `${period}:${lastSynced ?? 0}:${tries}`;
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    fetchLeaderboard(period)
      .then((board) => current && setSaved({ key, load: { status: 'ready', board } }))
      // A failed refresh keeps the board already on screen; only a first load shows the error.
      .catch(
        () =>
          current &&
          setSaved((previous) =>
            previous?.load.status === 'ready' ? previous : { key, load: { status: 'error' } },
          ),
      );
    return () => {
      current = false;
    };
  }, [enabled, period, key]);
  const load: BoardLoad | null = !enabled
    ? null
    : saved && (saved.key === key || saved.load.status === 'ready')
      ? saved.load
      : { status: 'loading' };
  return { load, retry: () => setTries((n) => n + 1) };
}

/** A stable hue per name, so each learner keeps their colour from week to week. */
const hueOf = (name: string) => {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.codePointAt(0)!) % 360;
  return hash;
};

export function League({
  signedIn,
  period,
  onPeriod,
  load,
  retry,
}: {
  signedIn: boolean;
  period: Period;
  onPeriod: (period: Period) => void;
  load: BoardLoad | null;
  retry: () => void;
}) {
  const bi = useBi();
  const periods: { id: Period; label: string }[] = [
    { id: 'week', label: bi('Tuần này', 'This week') },
    { id: 'all', label: bi('Tất cả', 'All time') },
  ];

  let body: ReactNode;
  if (!signedIn || !load) {
    body = (
      <div className="dash-league-note">
        <p>
          {bi(
            'Mỗi bài luyện đều được cộng điểm. Đăng nhập để tích điểm và so tài với người học khác.',
            'Every lesson earns points. Sign in to collect them and compete with other learners.',
          )}
        </p>
        <Link className="dash-button" to="/login?next=/">
          <SkillIcon skill="user" size={16} />
          {bi('Đăng nhập', 'Sign in')}
        </Link>
      </div>
    );
  } else if (load.status === 'loading') {
    body = (
      <ol className="dash-league-rows" aria-busy="true" aria-label={bi('Đang tải', 'Loading')}>
        {Array.from({ length: TOP }, (_, i) => (
          <li key={i} className="dash-league-row is-skeleton" aria-hidden="true">
            <span className="dash-rank" />
            <span className="dash-avatar" />
            <span className="dash-league-name">
              <i />
            </span>
          </li>
        ))}
      </ol>
    );
  } else if (load.status === 'error') {
    body = (
      <div className="dash-league-note" role="alert">
        <p>
          {bi(
            'Không tải được bảng xếp hạng. Kiểm tra kết nối mạng rồi thử lại.',
            'The leaderboard did not load. Check your connection and try again.',
          )}
        </p>
        <button type="button" className="dash-button" onClick={retry}>
          <SkillIcon skill="sync" size={16} />
          {bi('Thử lại', 'Try again')}
        </button>
      </div>
    );
  } else {
    const { entries, myPoints, myRowShown } = load.board;
    const leader = Math.max(1, entries[0]?.points ?? 1);
    const me = entries.find((entry) => entry.isMe);
    const rows = entries.slice(0, TOP);
    const meBelow = me && me.rank > TOP ? me : null;
    const row = (entry: (typeof entries)[number]) => (
      <li
        key={entry.rank}
        className={entry.isMe ? 'dash-league-row is-me' : 'dash-league-row'}
        data-rank={entry.rank <= 3 ? entry.rank : undefined}
        style={
          {
            '--hue': hueOf(entry.displayName),
            '--share': entry.points / leader,
          } as CSSProperties
        }
      >
        <span className="dash-rank">{entry.rank}</span>
        <span className="dash-avatar" aria-hidden="true">
          {entry.displayName.trim().charAt(0).toUpperCase()}
        </span>
        <span className="dash-league-name">
          <strong>{entry.displayName}</strong>
          {entry.isMe && <small className="dash-me">{bi('Bạn', 'You')}</small>}
          <i aria-hidden="true" />
        </span>
        <span className="dash-league-points">
          {entry.points}
          <small>{bi(' điểm', ' pts')}</small>
        </span>
      </li>
    );
    body = entries.length ? (
      <>
        <ol className="dash-league-rows">
          {rows.map(row)}
          {meBelow && (
            <>
              <li className="dash-league-gap" aria-hidden="true">
                ···
              </li>
              {row(meBelow)}
            </>
          )}
        </ol>
        {!me && (
          <p className="dash-league-foot">
            {myRowShown
              ? bi(
                  `Bạn có ${myPoints} điểm${period === 'week' ? ' tuần này' : ''}, chưa vào top ${entries.length}.`,
                  `You have ${myPoints} points${period === 'week' ? ' this week' : ''}, outside the top ${entries.length}.`,
                )
              : bi(
                  `Bạn có ${myPoints} điểm nhưng đang ẩn khỏi bảng.`,
                  `You have ${myPoints} points but are hidden from the board.`,
                )}{' '}
            {!myRowShown && <Link to="/account">{bi('Bật hiển thị', 'Show me')}</Link>}
          </p>
        )}
      </>
    ) : (
      <p className="dash-league-note">
        {bi(
          'Chưa ai ghi điểm trong kỳ này. Hoàn thành một bài để mở màn.',
          'No one has scored in this period yet. Finish a lesson to open the board.',
        )}
      </p>
    );
  }

  return (
    <section className="dash-card dash-league" aria-labelledby="dash-league-title">
      <div className="dash-card-head">
        <h2 id="dash-league-title" className="dash-title">
          <SkillIcon skill="achievements" size={20} />
          {bi('Bảng xếp hạng', 'Leaderboard')}
        </h2>
        {signedIn && (
          <div
            className="dash-toggle"
            role="group"
            aria-label={bi('Kỳ xếp hạng', 'Ranking period')}
          >
            {periods.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={period === p.id}
                onClick={() => onPeriod(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>
        )}
      </div>
      {body}
      {signedIn && (
        <div className="dash-league-links">
          <Link to="/game">
            <SkillIcon skill="game" size={16} />
            {bi('Chơi game 60 giây để ghi thêm điểm', 'Play the 60-second game for more points')}
          </Link>
          <Link to="/achievements?tab=leaderboard">
            {bi('Xem cả bảng', 'See the full board')}
            <SkillIcon skill="chevron" size={16} />
          </Link>
        </div>
      )}
    </section>
  );
}
