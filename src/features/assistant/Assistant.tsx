import { useEffect, useRef, useState } from 'react';
import { useBi } from '../../i18n';
import { PageTitle } from '../../components/shared';
import SkillIcon, { type IconName } from '../../components/SkillIcon';
import { useApp } from '../../app/store';
import { useAuth } from '../../services/auth';
import {
  deleteConversation,
  fetchConversations,
  type ConversationSummary,
} from '../../services/assistant';
import { AutoReadToggle, ChatPanel, IconButton, SignInNotice, TutorAvatar, useChat } from './Chat';

const starters: { skill: IconName; label: [string, string]; question: [string, string] }[] = [
  {
    skill: 'vocabulary',
    label: ['Từ vựng', 'Vocabulary'],
    question: [
      '"routine" và "habit" khác nhau thế nào?',
      'How are "routine" and "habit" different?',
    ],
  },
  {
    skill: 'speaking',
    label: ['Giao tiếp', 'Communication'],
    question: ['Gọi món ở nhà hàng nói thế nào?', 'What do I say when ordering at a restaurant?'],
  },
  {
    skill: 'writing',
    label: ['Viết', 'Writing'],
    question: [
      'Làm sao viết email mời bạn đi chơi?',
      'How do I write an email inviting a friend out?',
    ],
  },
  {
    skill: 'grammar',
    label: ['Cấu trúc câu', 'Sentence patterns'],
    question: ['Khi nào dùng "so ... that"?', 'When do I use "so ... that"?'],
  },
];

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

/** Full tutor page: 272px history sidebar (drawer on <= 860px) beside the centered conversation. */
export default function Assistant() {
  const bi = useBi();
  const locale = useApp((state) => (state.settings.language === 'vi' ? 'vi-VN' : 'en-US'));
  const email = useAuth((state) => state.email);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerToggleRef = useRef<HTMLButtonElement>(null);

  const reload = () =>
    fetchConversations()
      .then(setConversations)
      .catch(() => setConversations([]));
  const chat = useChat(() => void reload());

  useEffect(() => {
    if (email) void reload();
  }, [email]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerOpen(false);
        drawerToggleRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  async function remove(id: string) {
    try {
      await deleteConversation(id);
      if (chat.current === id) chat.startNew();
      await reload();
    } catch (e) {
      chat.fail(e);
    }
  }

  if (!email)
    return (
      <>
        <PageTitle title={bi('Trợ giảng Tom', 'Tutor Tom')} />
        <SignInNotice />
      </>
    );

  const now = new Date();
  const groups = [
    {
      icon: 'clock' as const,
      name: bi('Hôm nay', 'Today'),
      items: conversations.filter((c) => sameDay(new Date(c.updatedAt), now)),
    },
    {
      icon: 'history' as const,
      name: bi('Trước đó', 'Earlier'),
      items: conversations.filter((c) => !sameDay(new Date(c.updatedAt), now)),
    },
  ].filter((group) => group.items.length);

  const status = chat.busy ? bi('Đang trả lời…', 'Replying…') : bi('Sẵn sàng', 'Ready');

  const when = (iso: string) => {
    const date = new Date(iso);
    return sameDay(date, now)
      ? date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
      : date.toLocaleDateString(locale, { day: 'numeric', month: 'numeric' });
  };
  const empty = chat.messages.length === 0 && !chat.busy;

  return (
    <div className="tutor">
      {drawerOpen && (
        <button
          type="button"
          className="tutor-drawer-backdrop"
          aria-label={bi('Đóng lịch sử trò chuyện', 'Close chat history')}
          onClick={() => setDrawerOpen(false)}
        />
      )}
      <nav
        id="tutor-history-drawer"
        className={drawerOpen ? 'tutor-rail open' : 'tutor-rail'}
        aria-label={bi('Lịch sử trò chuyện', 'Chat history')}
      >
        <div className="tutor-rail-head">
          <span>{bi('Lịch sử trò chuyện', 'Chat history')}</span>
          <IconButton
            icon="close"
            label={bi('Đóng lịch sử', 'Close history')}
            onClick={() => {
              setDrawerOpen(false);
              drawerToggleRef.current?.focus();
            }}
          />
        </div>
        <button
          type="button"
          className="tutor-new"
          onClick={() => {
            chat.startNew();
            setDrawerOpen(false);
          }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 5v14 M5 12h14" />
          </svg>
          <span>{bi('Cuộc trò chuyện mới', 'New conversation')}</span>
        </button>
        <div className="tutor-history">
          {groups.length ? (
            groups.map((group) => (
              <section key={group.name} className="tutor-group">
                <h2>
                  <SkillIcon skill={group.icon} size={15} />
                  <span>{group.name}</span>
                </h2>
                <ul>
                  {group.items.map((c) => (
                    <li
                      key={c.id}
                      className={c.id === chat.current ? 'tutor-frame active' : 'tutor-frame'}
                    >
                      <span className="tutor-frame-icon" aria-hidden="true">
                        <SkillIcon skill="assistant" size={15} />
                      </span>
                      <button
                        type="button"
                        aria-current={c.id === chat.current ? 'true' : undefined}
                        onClick={() => {
                          setDrawerOpen(false);
                          void chat.open(c.id);
                        }}
                      >
                        {c.title || bi('(không có tiêu đề)', '(untitled)')}
                      </button>
                      <time dateTime={c.updatedAt}>{when(c.updatedAt)}</time>
                      <IconButton
                        icon="close"
                        label={`${bi('Xoá', 'Delete')}: ${c.title}`}
                        onClick={() => void remove(c.id)}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            ))
          ) : (
            <p className="tutor-rail-empty">
              {bi('Chưa có cuộc trò chuyện nào.', 'No conversations yet.')}
            </p>
          )}
        </div>
      </nav>

      <section className="tutor-main" aria-labelledby="tutor-title">
        <header className="tutor-main-head">
          <div className="tutor-head-identity">
            <button
              ref={drawerToggleRef}
              type="button"
              className="tutor-drawer-btn"
              aria-expanded={drawerOpen}
              aria-controls="tutor-history-drawer"
              aria-label={bi('Lịch sử trò chuyện', 'Chat history')}
              title={bi('Lịch sử trò chuyện', 'Chat history')}
              onClick={() => setDrawerOpen((prev) => !prev)}
            >
              <SkillIcon skill="history" size={18} />
            </button>
            <span className="chat-header-avatar">
              <TutorAvatar size={38} busy={chat.busy} />
            </span>
            <div className="tutor-head-text">
              <h1 id="tutor-title">{bi('Trợ giảng Tom', 'Tutor Tom')}</h1>
              <small className="chat-status">
                <span
                  className={chat.busy ? 'chat-presence busy' : 'chat-presence'}
                  aria-hidden="true"
                />
                <span>{status}</span>
              </small>
            </div>
          </div>
          <div className="tutor-head-controls">
            <AutoReadToggle enabled={chat.autoRead} onToggle={chat.toggleAutoRead} />
            {chat.left !== null && (
              <span className="tutor-quota">
                {bi(`Còn ${chat.left} câu hỏi hôm nay`, `${chat.left} questions left today`)}
              </span>
            )}
          </div>
        </header>
        <div className="tutor-thread">
          <ChatPanel
            chat={chat}
            footnote={null}
            intro={
              empty ? (
                <div className="tutor-empty">
                  <h2>{bi('Hôm nay bạn muốn hỏi gì?', 'What would you like to ask today?')}</h2>
                  <ul className="tutor-starters">
                    {starters.map((s) => (
                      <li key={s.skill} data-skill={s.skill}>
                        <button type="button" onClick={() => void chat.submit(bi(...s.question))}>
                          <span className="line-tile" aria-hidden="true">
                            <SkillIcon skill={s.skill} size={20} />
                          </span>
                          <strong>{bi(...s.label)}</strong>
                          <span>{bi(...s.question)}</span>
                          <SkillIcon skill="chevron" size={18} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null
            }
          />
        </div>
      </section>
    </div>
  );
}
