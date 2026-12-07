import { forwardRef, useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useApp } from '../../app/store';
import { useBi } from '../../i18n';
import { Notice } from '../../components/shared';
import SkillIcon, { type IconName } from '../../components/SkillIcon';
import { ApiError, useAuth } from '../../services/auth';
import {
  askStream,
  fetchConversation,
  MAX_QUESTION_LENGTH,
  sourcePath,
  type ChatMessage,
} from '../../services/assistant';
import {
  appendTranscript,
  extractTranscript,
  getSpeechRecognitionConstructor,
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  normalizeRecognitionError,
  readAutoRead,
  readTutorVoice,
  readVoiceLang,
  saveAutoRead,
  saveTutorVoice,
  saveVoiceLang,
  serverVoiceStatus,
  speakTutor,
  stopTutor,
  warmTutorVoices,
  type RecognitionErrorCode,
  type RecognitionInstance,
  type RecognitionLang,
  type ServerVoiceStatus,
  type TutorSpeechHandle,
} from '../../services/tutorVoice';
import '../../styles/tutor-voice.css';
import '../../styles/assistant.css';

const sourceLabel = {
  word: ['Từ vựng', 'Vocabulary'],
  reading: ['Bài đọc', 'Reading'],
  listening: ['Bài nghe', 'Listening'],
  writing: ['Đề viết', 'Writing task'],
  grammar: ['Cấu trúc câu', 'Sentence pattern'],
  guide: ['Hướng dẫn EnglishUp', 'EnglishUp guide'],
  roadmap: ['Lộ trình học', 'Learning path'],
  quiz: ['Câu hỏi ngữ pháp', 'Grammar question'],
  relation: ['Đồng nghĩa và trái nghĩa', 'Synonyms and antonyms'],
  speaking: ['Bài nói', 'Speaking lesson'],
  document: ['Tài liệu', 'Document'],
} as Record<string, [string, string]>;
/** Each source wears its skill line, like the lessons it links to. */
export const sourceSkill: Record<string, IconName> = {
  word: 'vocabulary',
  reading: 'reading',
  listening: 'listening',
  writing: 'writing',
  grammar: 'grammar',
  guide: 'assistant',
  roadmap: 'roadmap',
  quiz: 'grammar',
  relation: 'vocabulary',
  speaking: 'speaking',
  document: 'file',
};

const suggestions: [IconName, string, string][] = [
  [
    'vocabulary',
    '"routine" và "habit" khác nhau thế nào?',
    'How are "routine" and "habit" different?',
  ],
  ['speaking', 'Gọi món ở nhà hàng nói thế nào?', 'What do I say when ordering at a restaurant?'],
  [
    'writing',
    'Làm sao viết email mời bạn đi chơi?',
    'How do I write an email inviting a friend out?',
  ],
];

/** One conversation with the tutor; shared by the full page and the floating mini chat. */
export function useChat(onAsked?: () => void) {
  const email = useAuth((state) => state.email);
  const [current, setCurrent] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [streaming, setStreaming] = useState('');
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<number | null>(null);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const [autoRead, setAutoRead] = useState<boolean>(readAutoRead);
  const fail = (e: unknown) => {
    setError(e instanceof ApiError ? e.status : 0);
    setErrorDetail(e instanceof ApiError ? (e.detail ?? null) : null);
  };

  function toggleAutoRead() {
    setAutoRead((prev) => {
      const next = !prev;
      saveAutoRead(next);
      return next;
    });
  }

  function startNew() {
    stopTutor();
    setCurrent(null);
    setMessages([]);
    setStreaming('');
    setError(null);
    setErrorDetail(null);
  }

  // A different learner must not see the previous learner's chat.
  useEffect(() => {
    stopTutor();
    setCurrent(null);
    setMessages([]);
    setStreaming('');
    setError(null);
    setErrorDetail(null);
    setLeft(null);
  }, [email]);

  async function open(id: string) {
    stopTutor();
    setStreaming('');
    setError(null);
    setErrorDetail(null);
    try {
      setMessages(await fetchConversation(id));
      setCurrent(id);
    } catch (e) {
      fail(e);
    }
  }

  async function submit(text = question.trim()) {
    const clean = text.trim();
    if (!clean || busy) return;
    stopTutor();
    setQuestion('');
    setStreaming('');
    setBusy(true);
    setError(null);
    setErrorDetail(null);
    const now = new Date().toISOString();
    setMessages((list) => [
      ...list,
      { role: 'user', content: clean, createdAt: now, citations: [] },
    ]);
    try {
      const reply = await askStream(clean, current, {
        onDelta: (piece) => setStreaming((prev) => prev + piece),
      });
      setStreaming('');
      setMessages((list) => [
        ...list,
        { role: 'assistant', content: reply.answer, createdAt: now, citations: reply.citations },
      ]);
      setCurrent(reply.conversationId);
      setLeft(reply.questionsLeft);
      onAsked?.();
    } catch (e) {
      setStreaming('');
      // The question was not saved on the server, so remove it from the log and restore it unless the learner already typed something else.
      setMessages((list) => list.slice(0, -1));
      setQuestion((draft) => (draft.trim() ? draft : clean));
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  return {
    current,
    messages,
    streaming,
    question,
    setQuestion,
    busy,
    error,
    errorDetail,
    left,
    autoRead,
    toggleAutoRead,
    submit,
    open,
    startNew,
    fail,
  };
}

/** Tom, the tutor: an animated SVG cartoon kitten in a mortarboard with live internal motion. */
export function TutorAvatar({
  size = 28,
  busy = false,
  interactive = false,
}: {
  size?: number;
  busy?: boolean;
  interactive?: boolean;
}) {
  const uid = useId().replace(/:/g, '');
  const clipId = `tom-clip-${uid}`;
  const lensClipId = `tom-lens-${uid}`;
  const skyGradId = `tom-sky-${uid}`;
  const furGradId = `tom-fur-${uid}`;

  return (
    <svg
      className="tutor-avatar"
      width={size}
      height={size}
      viewBox="0 0 120 120"
      aria-hidden="true"
      focusable="false"
      data-busy={busy ? 'true' : undefined}
      data-interactive={interactive ? 'true' : undefined}
    >
      <defs>
        <clipPath id={clipId}>
          <circle cx="60" cy="60" r="57" />
        </clipPath>
        <clipPath id={lensClipId}>
          <circle cx="44" cy="66" r="14" />
          <circle cx="76" cy="66" r="14" />
        </clipPath>
        <linearGradient id={skyGradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" className="tom-av-sky-top" />
          <stop offset="100%" className="tom-av-sky-bottom" />
        </linearGradient>
        <linearGradient id={furGradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#9aa0ae" />
          <stop offset="100%" stopColor="#7f8594" />
        </linearGradient>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        {/* Sky backdrop inside the avatar */}
        <rect x="0" y="0" width="120" height="120" fill={`url(#${skyGradId})`} />
        <circle cx="24" cy="36" r="12" fill="rgb(255 255 255 / 35%)" />
        <circle cx="96" cy="40" r="10" fill="rgb(255 255 255 / 28%)" />

        {/* Twinkling backdrop sparkles */}
        <path
          className="tom-av-star one"
          d="M21 20l1.6 4.4L27 26l-4.4 1.6L21 32l-1.6-4.4L15 26l4.4-1.6z"
        />
        <path
          className="tom-av-star two"
          d="M99 22l1.3 3.7L104 27l-3.7 1.3L99 32l-1.3-3.7L94 27l3.7-1.3z"
        />

        {/* Collar and English book */}
        <g className="tom-av-body">
          <path d="M27 120c3-17 16-26 33-26s30 9 33 26z" fill="#2563eb" />
          <path d="M43 96c5 6 11 9 17 9s12-3 17-9l-6-4H49z" fill="#60a5fa" />
          <g className="tom-av-book">
            <rect x="33" y="102" width="54" height="22" rx="4" fill="#1d4ed8" />
            <path d="M37 104h22v16H37z" fill="#f8fafc" opacity="0.92" />
            <path d="M61 104h22v16H61z" fill="#3b82f6" />
            <path
              d="M41 109h13 M41 113h10"
              stroke="#94a3b8"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <path
              d="M66 109h12 M66 113h9"
              stroke="#dbeafe"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </g>
        </g>

        {/* Animated kitten head */}
        <g className="tom-av-head">
          {/* Left ear */}
          <g className="tom-av-ear-l">
            <path
              d="M26 52L21 24c-.5-3 2.5-5 5.2-3.4l21 12.6z"
              fill={`url(#${furGradId})`}
              stroke="#5c6270"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path d="M27.5 47L24.5 29l15 9z" fill="#fbb6a8" />
          </g>

          {/* Right ear */}
          <g className="tom-av-ear-r">
            <path
              d="M94 52l5-28c.5-3-2.5-5-5.2-3.4l-21 12.6z"
              fill={`url(#${furGradId})`}
              stroke="#5c6270"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path d="M92.5 47l3-18-15 9z" fill="#fbb6a8" />
          </g>

          {/* Head fur base */}
          <ellipse cx="60" cy="66" rx="38" ry="31" fill={`url(#${furGradId})`} />

          {/* White muzzle & cheek mask */}
          <path
            d="M23 68c0 17 16 29 37 29s37-12 37-29c-4-4-11-5-18-2-6 3-11-5-19-11-8 6-13 14-19 11-7-3-14-2-18 2z"
            fill="#ffffff"
          />

          {/* Forehead tabby stripes */}
          <path
            d="M52 38c0 4-.5 7-1 9 M60 36c0 5 0 8 0 11 M68 38c0 4 .5 7 1 9"
            stroke="#696f7d"
            strokeWidth="3.2"
            strokeLinecap="round"
          />

          {/* Rosy cheeks */}
          <ellipse cx="34" cy="76" rx="6" ry="3.4" fill="#fda4af" opacity="0.55" />
          <ellipse cx="86" cy="76" rx="6" ry="3.4" fill="#fda4af" opacity="0.55" />

          {/* Eyebrows */}
          <path
            className="tom-av-brows"
            d="M37 50c3-2.2 7-2.4 10-.5 M73 49.5c3-1.9 7-1.7 10 .5"
            fill="none"
            stroke="#334155"
            strokeWidth="2.4"
            strokeLinecap="round"
          />

          {/* Left eye (blinking) */}
          <g className="tom-av-eye-l">
            <circle cx="44" cy="66" r="8.6" fill="#0f172a" />
            <circle cx="44" cy="66.5" r="7.2" fill="#1e3a8a" opacity="0.55" />
            <circle cx="44" cy="66" r="5.2" fill="#0b1224" />
            <circle cx="41.2" cy="62.8" r="2.7" fill="#ffffff" />
            <circle cx="46.8" cy="69" r="1.2" fill="#ffffff" opacity="0.9" />
          </g>

          {/* Right eye: playful wink in idle, attentive open eye when busy/thinking */}
          <g className="tom-av-eye-r-wink">
            <path
              d="M68.5 67.5c2.2-5 5.6-7.2 8.8-6.4 2.4.6 4.4 2.4 5.7 5.2"
              fill="none"
              stroke="#0f172a"
              strokeWidth="3.3"
              strokeLinecap="round"
            />
            <path
              d="M68 67.5c2.5-1.4 5.4-1.8 8-1.4"
              fill="none"
              stroke="#0f172a"
              strokeWidth="2.2"
              strokeLinecap="round"
              opacity="0.7"
            />
          </g>
          <g className="tom-av-eye-r-open">
            <circle cx="76" cy="66" r="8.6" fill="#0f172a" />
            <circle cx="76" cy="66.5" r="7.2" fill="#1e3a8a" opacity="0.55" />
            <circle cx="76" cy="66" r="5.2" fill="#0b1224" />
            <circle cx="73.2" cy="62.8" r="2.7" fill="#ffffff" />
            <circle cx="78.8" cy="69" r="1.2" fill="#ffffff" opacity="0.9" />
          </g>

          {/* Cute nose & happy mouth */}
          <path d="M57 72.5c0-1.4 6-1.4 6 0 0 1.4-2 3.2-3 3.2s-3-1.8-3-3.2z" fill="#334155" />
          <g className="tom-av-mouth">
            <path
              d="M52.5 77c2.4 2.4 5.2 2 7.5-.8 2.3 2.8 5.1 3.2 7.5.8"
              fill="none"
              stroke="#334155"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path d="M55 78.6c1 5.2 9 5.2 10 0z" fill="#e11d48" />
            <ellipse cx="60" cy="81.3" rx="3" ry="1.5" fill="#fb7185" />
          </g>

          {/* Whiskers */}
          <path
            d="M20 71l9 1.5 M19 77l9-.5 M100 71l-9 1.5 M101 77l-9-.5"
            stroke="#64748b"
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.65"
          />

          {/* Round glasses + animated lens glint */}
          <g className="tom-av-glasses">
            <g clipPath={`url(#${lensClipId})`}>
              <rect
                className="tom-av-glint"
                x="18"
                y="46"
                width="14"
                height="44"
                rx="4"
                fill="#ffffff"
                opacity="0.34"
              />
            </g>
            <circle
              cx="44"
              cy="66"
              r="14.5"
              fill="rgb(255 255 255 / 12%)"
              stroke="#1e293b"
              strokeWidth="3.2"
            />
            <circle
              cx="76"
              cy="66"
              r="14.5"
              fill="rgb(255 255 255 / 12%)"
              stroke="#1e293b"
              strokeWidth="3.2"
            />
            <path
              d="M58.5 64.5c1-1.6 2-1.6 3 0 M23.5 63.5l6 1.2 M90.5 64.7l6-1.2"
              fill="none"
              stroke="#1e293b"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </g>

          {/* Mortarboard cap & swaying gold tassel */}
          <g className="tom-av-cap">
            <path
              d="M44 33c2-6 30-6 32 0l-1 8c-9 3-21 3-30 0z"
              fill="#1e293b"
              stroke="#0f172a"
              strokeWidth="1.2"
            />
            <path
              d="M60 14L31 24.5 60 35l29-10.5z"
              fill="#273654"
              stroke="#0f172a"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <circle cx="60" cy="24.5" r="2.2" fill="#fbbf24" />
            <g className="tom-av-tassel">
              <path
                d="M60 24.5c8 2 14 7 15.5 13.5"
                fill="none"
                stroke="#f59e0b"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
              <path d="M75.5 38l-2.6 7.5h5.2z" fill="#fbbf24" />
            </g>
          </g>
        </g>
      </g>

      {/* Subtle inner border ring */}
      <circle cx="60" cy="60" r="57.5" fill="none" className="tom-av-rim" strokeWidth="2.5" />
    </svg>
  );
}

const icons = {
  send: 'M4 12l16-8-6 16-2.5-6.5z M11.5 13.5L20 4',
  compose: 'M4 20h4L19 9l-4-4L4 16z M14 6l4 4',
  expand: 'M14 4h6v6 M20 4l-7 7 M10 20H4v-6 M4 20l7-7',
  minimize: 'M5 12h14',
  close: 'M6 6l12 12 M18 6L6 18',
} as const;

export const IconButton = forwardRef<
  HTMLButtonElement,
  { icon: keyof typeof icons; label: string } & React.ButtonHTMLAttributes<HTMLButtonElement>
>(function IconButton({ icon, label, onClick, className, ...rest }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      className={className ? `icon-button ${className}` : 'icon-button'}
      aria-label={label}
      title={label}
      onClick={onClick}
      {...rest}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={icons[icon]} />
      </svg>
    </button>
  );
});

function VoiceSpeakerIcon({ active = false, size = 16 }: { active?: boolean; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 9h4l5-4v14l-5-4H4z" />
      <path d="M16.5 9a4 4 0 0 1 0 6" />
      {active && <path d="M19 6.5a7.5 7.5 0 0 1 0 11" />}
    </svg>
  );
}

function MicIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0V5z M5 10v1a7 7 0 0 0 14 0v-1 M12 18v4 M8 22h8" />
    </svg>
  );
}

const voiceListeners = new Set<(voice: string) => void>();

function selectTutorVoice(voice: string) {
  saveTutorVoice(voice);
  for (const listener of voiceListeners) listener(voice);
}

/** Segmented picker for Tom's continuous bilingual server voice. */
export function TutorVoicePicker() {
  const bi = useBi();
  const [status, setStatus] = useState<ServerVoiceStatus | null>(null);
  const [voice, setVoice] = useState<string | null>(readTutorVoice);
  const [focusIndex, setFocusIndex] = useState<number | null>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    let active = true;
    void serverVoiceStatus().then((next) => {
      if (active) setStatus(next);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onVoiceChange = (nextVoice: string) => setVoice(nextVoice);
    voiceListeners.add(onVoiceChange);
    return () => {
      voiceListeners.delete(onVoiceChange);
    };
  }, []);

  const options = status?.mixed ? status.options : [];
  const activeIndex = Math.max(
    0,
    options.findIndex((item) => item.id === voice),
  );
  const selectedId = options[activeIndex]?.id ?? null;
  const rovingIndex = focusIndex !== null && focusIndex < options.length ? focusIndex : activeIndex;

  useEffect(() => {
    setFocusIndex(null);
  }, [activeIndex, options.length]);

  if (!status || !status.mixed || options.length < 2) return null;

  function pickVoice(id: string) {
    if (id === selectedId) return;
    selectTutorVoice(id);
  }

  function handleKeyDown(index: number, e: React.KeyboardEvent<HTMLButtonElement>) {
    let nextIndex: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      nextIndex = (index + 1) % options.length;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      nextIndex = (index - 1 + options.length) % options.length;
    } else if (e.key === 'Home') {
      nextIndex = 0;
    } else if (e.key === 'End') {
      nextIndex = options.length - 1;
    }
    if (nextIndex === null) return;
    e.preventDefault();
    setFocusIndex(nextIndex);
    optionRefs.current[nextIndex]?.focus();
  }

  return (
    <div
      className="tutor-voice-picker"
      role="radiogroup"
      aria-label={bi('Giọng đọc của Tom', "Tom's voice")}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          setFocusIndex(null);
        }
      }}
    >
      {options.map((item, index) => {
        const selected = item.id === selectedId;
        return (
          <button
            key={item.id}
            ref={(el) => {
              optionRefs.current[index] = el;
            }}
            type="button"
            role="radio"
            className="tutor-voice-option"
            aria-checked={selected}
            tabIndex={index === rovingIndex ? 0 : -1}
            onClick={() => pickVoice(item.id)}
            onKeyDown={(e) => handleKeyDown(index, e)}
          >
            {bi(item.vi, item.en)}
          </button>
        );
      })}
    </div>
  );
}

export function AutoReadToggle({ enabled, onToggle }: { enabled: boolean; onToggle: () => void }) {
  const bi = useBi();
  const label = bi('Tự đọc câu trả lời', 'Read answers aloud');
  return (
    <>
      <button
        type="button"
        className="chat-autoread-btn"
        aria-pressed={enabled}
        title={label}
        onClick={onToggle}
      >
        <span className="chat-autoread-label">
          <VoiceSpeakerIcon active={enabled} size={16} />
          <span>{label}</span>
        </span>
        <span className="chat-switch-track" aria-hidden="true">
          <span className="chat-switch-thumb" />
        </span>
      </button>
      <TutorVoicePicker />
    </>
  );
}

/** Messenger-style frame: avatar, name and status on top, the conversation below. */
export function ChatWindow({
  busy = false,
  actions,
  headerExtra,
  children,
}: {
  busy?: boolean;
  actions?: React.ReactNode;
  headerExtra?: React.ReactNode;
  children: React.ReactNode;
}) {
  const bi = useBi();
  return (
    <div className="chat-window">
      <header className="chat-header">
        <div className="chat-header-main">
          <span className="chat-header-avatar">
            <TutorAvatar size={40} busy={busy} />
          </span>
          <div className="chat-header-text">
            <strong>{bi('Trợ giảng Tom', 'Tutor Tom')}</strong>
            <small className="chat-status">
              <span className={busy ? 'chat-presence busy' : 'chat-presence'} aria-hidden="true" />
              <span>{busy ? bi('Đang trả lời…', 'Replying…') : bi('Sẵn sàng', 'Ready')}</span>
            </small>
          </div>
          <div className="chat-header-actions">{actions}</div>
        </div>
        {headerExtra && <div className="chat-header-voice">{headerExtra}</div>}
      </header>
      {children}
    </div>
  );
}

export function SignInNotice() {
  const bi = useBi();
  const { pathname } = useLocation();
  return (
    <Notice>
      {bi('Trợ giảng chạy trên máy chủ. Hãy', 'The tutor runs on the server. Please')}{' '}
      <Link to={`/login?next=${pathname}`}>
        {bi('đăng nhập hoặc tạo tài khoản', 'sign in or create an account')}
      </Link>{' '}
      {bi('để hỏi.', 'to ask.')}
    </Notice>
  );
}

/** Answers come as paragraphs; each becomes its own bubble, like a run of chat messages. */
const bubbles = (text: string) =>
  text
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean);

function recognitionErrorMessage(
  code: RecognitionErrorCode,
  bi: (vi: string, en: string) => string,
): string {
  switch (code) {
    case 'not-allowed':
      return bi(
        'Chưa có quyền dùng micro. Hãy bật quyền micro trong trình duyệt.',
        'Microphone permission denied. Please allow microphone access in your browser.',
      );
    case 'no-speech':
      return bi(
        'Không nghe thấy giọng nói. Hãy thử nói lại rõ hơn.',
        'No speech heard. Please try speaking again.',
      );
    case 'audio-capture':
      return bi(
        'Không tìm thấy micro. Hãy kiểm tra thiết bị âm thanh.',
        'No microphone found. Please check your audio device.',
      );
    case 'network':
      return bi(
        'Lỗi mạng khi nhận giọng nói. Hãy kiểm tra kết nối rồi thử lại.',
        'Network error during speech recognition. Check your connection and try again.',
      );
    case 'language-not-supported':
      return bi(
        'Trình duyệt chưa hỗ trợ nhận giọng nói cho ngôn ngữ này.',
        'Speech recognition is not supported for this language in your browser.',
      );
    case 'unsupported':
      return bi(
        'Trình duyệt chưa hỗ trợ nhận giọng nói (hãy dùng Chrome hoặc Edge)',
        'Speech recognition is not supported in this browser (try Chrome or Edge)',
      );
    default:
      return bi(
        'Không nhận dạng được giọng nói. Hãy thử lại.',
        'Could not recognize speech. Please try again.',
      );
  }
}

/** Scrolling conversation, typing indicator, errors and the message box. */
export function ChatPanel({
  chat,
  autoFocus = false,
  intro,
  footnote,
}: {
  chat: ReturnType<typeof useChat>;
  autoFocus?: boolean;
  /** Replaces the mini chat's greeting (the full page has its own empty state). */
  intro?: React.ReactNode;
  /** Replaces the line under the message box. */
  footnote?: React.ReactNode;
}) {
  const bi = useBi();
  const biRef = useRef(bi);
  biRef.current = bi;
  const accent = useApp((s) => s.settings.accent);

  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const sendRef = useRef<HTMLButtonElement>(null);
  const { messages, busy, streaming, error, errorDetail, left, question, autoRead, setQuestion } =
    chat;

  const [speakingIndex, setSpeakingIndex] = useState<number | null>(null);
  const [tutorVoice, setTutorVoice] = useState<string | null>(readTutorVoice);
  const [listening, setListening] = useState(false);
  const [recLang, setRecLang] = useState<RecognitionLang>(readVoiceLang);
  const [voiceStatus, setVoiceStatus] = useState<{
    kind: 'listening' | 'error' | 'preparing';
    text: string;
  } | null>(null);

  const speechSupported = isSpeechSynthesisSupported();
  const recognitionSupported = isSpeechRecognitionSupported();

  const mountedRef = useRef(true);
  const speakHandleRef = useRef<TutorSpeechHandle | null>(null);
  const speakingIndexRef = useRef<number | null>(null);
  const speakingMsgRef = useRef<ChatMessage | null>(null);
  const wasBusyRef = useRef(busy);
  const prevLastMsgRef = useRef<ChatMessage | undefined>(messages[messages.length - 1]);
  const prevAutoReadRef = useRef(autoRead);

  const recognitionRef = useRef<RecognitionInstance | null>(null);
  const baseQuestionRef = useRef('');
  const capturedTranscriptRef = useRef('');
  const abortedByCleanupRef = useRef(false);
  const pendingSendFocusRef = useRef(false);

  const stopSpeaking = useCallback(() => {
    speakHandleRef.current?.stop();
    speakHandleRef.current = null;
    stopTutor();
    speakingIndexRef.current = null;
    speakingMsgRef.current = null;
    if (mountedRef.current) setSpeakingIndex(null);
  }, []);

  useEffect(() => {
    const onVoiceChange = (nextVoice: string) => {
      setTutorVoice(nextVoice);
      if (speakingIndexRef.current !== null) {
        stopSpeaking();
      }
    };
    voiceListeners.add(onVoiceChange);
    return () => {
      voiceListeners.delete(onVoiceChange);
    };
  }, [stopSpeaking]);

  const startSpeaking = useCallback(
    (index: number, msg: ChatMessage) => {
      const translate = biRef.current;
      if (!isSpeechSynthesisSupported()) {
        setVoiceStatus({
          kind: 'error',
          text: translate(
            'Trình duyệt chưa hỗ trợ đọc văn bản.',
            'Text-to-speech is not supported in this browser.',
          ),
        });
        return;
      }

      setVoiceStatus((prev) => (prev?.kind === 'error' ? null : prev));
      speakHandleRef.current = null;
      speakingIndexRef.current = index;
      speakingMsgRef.current = msg;
      setSpeakingIndex(index);

      const handle = speakTutor(msg.content, {
        enAccent: accent,
        rate: 1,
        voice: tutorVoice ?? undefined,
        // Tom's voice can take a moment on a busy computer: say so, so the silence is not taken for a fault.
        onPreparing: (preparing) => {
          if (!mountedRef.current) return;
          if (preparing)
            setVoiceStatus({
              kind: 'preparing',
              text: biRef.current('Tom đang chuẩn bị giọng đọc…', "Tom's voice is getting ready…"),
            });
          else setVoiceStatus((prev) => (prev?.kind === 'preparing' ? null : prev));
        },
        // A missing voice or a busy server voice: say so instead of reading the answer half silently.
        onNotice: (notice) => {
          if (!mountedRef.current) return;
          const say = biRef.current;
          setVoiceStatus({
            kind: 'error',
            text:
              notice === 'no-vi-voice'
                ? say(
                    'Chưa đọc được tiếng Việt: máy chưa có giọng Việt và giọng đọc của máy chủ đang tắt, nên Tom chỉ đọc phần tiếng Anh.',
                    'Vietnamese cannot be read yet: this device has no Vietnamese voice and the server voice is off, so Tom reads only the English parts.',
                  )
                : notice === 'voice-fallback'
                  ? say(
                      'Giọng của Tom chưa đọc được câu này nên tạm dùng giọng dự phòng. Hãy bấm Nghe lại sau ít phút.',
                      "Tom's voice could not read this answer, so a backup voice reads it. Press Listen again in a few minutes.",
                    )
                  : notice === 'no-en-voice'
                    ? say(
                        'Máy chưa có giọng đọc tiếng Anh nên Tom chỉ đọc phần tiếng Việt.',
                        'This device has no English voice, so Tom reads only the Vietnamese parts.',
                      )
                    : say(
                        'Một vài câu tiếng Việt chưa đọc được vì máy chủ đang bận. Hãy bấm Nghe lại sau ít phút.',
                        'Some Vietnamese sentences could not be read because the server is busy. Press Listen again in a few minutes.',
                      ),
          });
        },
        onEnd: () => {
          if (!mountedRef.current) return;
          if (speakingIndexRef.current === index && speakingMsgRef.current === msg) {
            speakingIndexRef.current = null;
            speakingMsgRef.current = null;
            speakHandleRef.current = null;
            setSpeakingIndex(null);
          }
        },
        onError: () => {
          if (!mountedRef.current) return;
          if (speakingIndexRef.current === index && speakingMsgRef.current === msg) {
            speakingIndexRef.current = null;
            speakingMsgRef.current = null;
            speakHandleRef.current = null;
            setSpeakingIndex(null);
          }
          setVoiceStatus({
            kind: 'error',
            text: biRef.current(
              'Không thể đọc câu trả lời lúc này.',
              'Could not read the answer aloud right now.',
            ),
          });
        },
      });

      if (!handle.supported) {
        speakingIndexRef.current = null;
        speakingMsgRef.current = null;
        setSpeakingIndex(null);
        setVoiceStatus({
          kind: 'error',
          text: translate(
            'Trình duyệt chưa hỗ trợ đọc văn bản.',
            'Text-to-speech is not supported in this browser.',
          ),
        });
        return;
      }

      if (speakingIndexRef.current === index && speakingMsgRef.current === msg) {
        speakHandleRef.current = handle;
      }
    },
    [accent, tutorVoice],
  );

  // Stop speech and recognition on unmount (leaving page or closing widget).
  useEffect(() => {
    mountedRef.current = true;
    warmTutorVoices();
    return () => {
      mountedRef.current = false;
      abortedByCleanupRef.current = true;
      try {
        recognitionRef.current?.abort();
      } catch {
        /* Already ended. */
      }
      recognitionRef.current = null;
      speakHandleRef.current?.stop();
      speakHandleRef.current = null;
      stopTutor();
    };
  }, []);

  useEffect(() => {
    if (autoFocus) input.current?.focus();
  }, [autoFocus]);

  // Follow the newest message; an empty chat stays at the top, where Tom and the suggestions are.
  useEffect(() => {
    if (!messages.length && !busy && !streaming && error === null) return;
    scroller.current?.scrollTo?.({ top: scroller.current.scrollHeight });
  }, [messages.length, busy, streaming, error]);

  // Grow the box up to 112px with its text, back to one line with no scrollbar once empty.
  useEffect(() => {
    const MAX_COMPOSER_HEIGHT = 112;
    const box = input.current;
    if (!box) return;
    box.style.height = 'auto';
    if (!question) {
      box.style.overflowY = 'hidden';
      return;
    }
    box.style.overflowY = 'hidden';
    const contentHeight = box.scrollHeight;
    const nextHeight = Math.min(contentHeight, MAX_COMPOSER_HEIGHT);
    box.style.height = `${nextHeight}px`;
    box.style.overflowY = contentHeight > MAX_COMPOSER_HEIGHT ? 'auto' : 'hidden';
  }, [question]);

  // Report unsupported speechSynthesis if the learner enables auto-read on an unsupported browser.
  useEffect(() => {
    const turnedOn = autoRead && !prevAutoReadRef.current;
    prevAutoReadRef.current = autoRead;
    if (turnedOn && !isSpeechSynthesisSupported()) {
      setVoiceStatus({
        kind: 'error',
        text: biRef.current(
          'Trình duyệt chưa hỗ trợ đọc văn bản.',
          'Text-to-speech is not supported in this browser.',
        ),
      });
    }
  }, [autoRead]);

  // Stop speech if the conversation resets/switches or a new question starts, and auto-read new replies.
  useEffect(() => {
    if (
      speakingIndexRef.current !== null &&
      messages[speakingIndexRef.current] !== speakingMsgRef.current
    ) {
      stopSpeaking();
    }

    if (busy) {
      wasBusyRef.current = true;
      if (speakingIndexRef.current !== null) {
        stopSpeaking();
      }
      if (recognitionRef.current) {
        abortedByCleanupRef.current = true;
        try {
          recognitionRef.current.abort();
        } catch {
          /* Already ended. */
        }
        recognitionRef.current = null;
        setListening(false);
        setVoiceStatus((prev) => (prev?.kind === 'listening' ? null : prev));
      }
      return;
    }

    const lastIndex = messages.length - 1;
    const lastMsg = lastIndex >= 0 ? messages[lastIndex] : undefined;
    const isNewReply =
      wasBusyRef.current &&
      error === null &&
      lastMsg !== undefined &&
      lastMsg.role === 'assistant' &&
      lastMsg !== prevLastMsgRef.current;

    wasBusyRef.current = false;
    prevLastMsgRef.current = lastMsg;

    if (isNewReply && autoRead) {
      startSpeaking(lastIndex, lastMsg);
    }
  }, [busy, messages, error, autoRead, startSpeaking, stopSpeaking]);

  // Move focus to the Send button after voice recognition ends with text ready to review.
  useEffect(() => {
    if (!pendingSendFocusRef.current || listening) return;
    if (!busy && question.trim() && sendRef.current) {
      pendingSendFocusRef.current = false;
      sendRef.current.focus();
    } else if (!question.trim()) {
      pendingSendFocusRef.current = false;
    }
  }, [listening, busy, question]);

  function stopListening(abort = false) {
    const sr = recognitionRef.current;
    setListening(false);
    setVoiceStatus((prev) => (prev?.kind === 'listening' ? null : prev));
    if (!sr) return;

    if (abort) {
      abortedByCleanupRef.current = true;
      recognitionRef.current = null;
      try {
        sr.abort();
      } catch {
        /* Already ended. */
      }
      return;
    }

    if (capturedTranscriptRef.current.trim()) {
      pendingSendFocusRef.current = true;
    }
    try {
      sr.stop();
    } catch {
      recognitionRef.current = null;
    }
  }

  function startListening() {
    const Constructor = getSpeechRecognitionConstructor();
    if (!Constructor) {
      setVoiceStatus({
        kind: 'error',
        text: recognitionErrorMessage('unsupported', biRef.current),
      });
      return;
    }

    stopSpeaking();
    baseQuestionRef.current = question;
    capturedTranscriptRef.current = '';
    abortedByCleanupRef.current = false;
    pendingSendFocusRef.current = false;

    try {
      const sr = new Constructor();
      recognitionRef.current = sr;
      sr.lang = recLang;
      sr.continuous = true;
      sr.interimResults = true;

      let hadError = false;

      sr.onresult = (e) => {
        if (!mountedRef.current || abortedByCleanupRef.current || recognitionRef.current !== sr) {
          return;
        }
        const { text } = extractTranscript(e.results);
        capturedTranscriptRef.current = text;
        setQuestion(appendTranscript(baseQuestionRef.current, text));
      };

      sr.onerror = (e) => {
        if (!mountedRef.current || recognitionRef.current !== sr) return;
        const code = normalizeRecognitionError(e?.error);
        if (code === 'aborted') return;
        hadError = true;
        pendingSendFocusRef.current = false;
        recognitionRef.current = null;
        setListening(false);
        setVoiceStatus({
          kind: 'error',
          text: recognitionErrorMessage(code, biRef.current),
        });
      };

      sr.onend = () => {
        if (!mountedRef.current || abortedByCleanupRef.current) return;
        if (recognitionRef.current !== sr) return;
        recognitionRef.current = null;
        setListening(false);
        const finalTranscript = capturedTranscriptRef.current.trim();
        if (finalTranscript) {
          setQuestion(appendTranscript(baseQuestionRef.current, finalTranscript));
          pendingSendFocusRef.current = true;
        }
        if (!hadError) {
          setVoiceStatus((prev) => (prev?.kind === 'listening' ? null : prev));
        }
      };

      setListening(true);
      setVoiceStatus({
        kind: 'listening',
        text: biRef.current('Đang nghe…', 'Listening…'),
      });
      sr.start();
    } catch {
      recognitionRef.current = null;
      setListening(false);
      setVoiceStatus({
        kind: 'error',
        text: recognitionErrorMessage('unknown', biRef.current),
      });
    }
  }

  function handleMicClick() {
    if (listening) stopListening(false);
    else startListening();
  }

  function handleToggleRecLang() {
    const next: RecognitionLang = recLang === 'vi-VN' ? 'en-US' : 'vi-VN';
    setRecLang(next);
    saveVoiceLang(next);
    if (listening) stopListening(true);
  }

  function handleToggleSpeakMessage(index: number, msg: ChatMessage) {
    if (speakingIndex === index) {
      stopSpeaking();
    } else {
      startSpeaking(index, msg);
    }
  }

  const errorText =
    error === 429
      ? bi(
          'Bạn đã dùng hết số câu hỏi hôm nay. Trợ giảng mở lại lúc 0 giờ.',
          'You have used all of today’s questions. The tutor resets at midnight.',
        )
      : error === 503
        ? errorDetail && !errorDetail.toLowerCase().includes('quota')
          ? bi(
              'Dịch vụ AI tạm thời chưa kết nối được với Google AI. Hãy thử lại sau hoặc kiểm tra cấu hình proxy trên máy chủ.',
              'The AI service cannot reach Google AI right now. Try again later or check the server proxy configuration.',
            )
          : bi(
              'Trợ giảng tạm thời không trả lời được vì hết hạn mức AI miễn phí. Hãy thử lại sau.',
              'The tutor cannot answer right now because the free AI quota is used up. Try again later.',
            )
        : bi(
            'Không kết nối được trợ giảng. Hãy kiểm tra mạng rồi thử lại.',
            'Cannot reach the tutor. Check your connection and try again.',
          );

  const footnoteContent =
    footnote !== undefined
      ? footnote
      : left !== null
        ? bi(`Còn ${left} câu hỏi hôm nay`, `${left} questions left today`)
        : null;

  return (
    <>
      <div className="chat-scroll" ref={scroller}>
        {/* Once the learner asks, the welcome steps aside and only the conversation remains. */}
        {intro !== undefined ? (
          intro
        ) : messages.length === 0 && !busy ? (
          <div className="chat-intro">
            <div className="chat-intro-card">
              <TutorAvatar size={56} />
              <div className="chat-intro-copy">
                <strong>{bi('Trợ giảng Tom', 'Tutor Tom')}</strong>
                <p>
                  {bi(
                    'Hỏi mình về từ vựng, giao tiếp, bài học, trang web EnglishUp hoặc cả câu hỏi ngoài web.',
                    'Ask me about vocabulary, communication, lessons, the EnglishUp website, or broader questions.',
                  )}
                </p>
              </div>
            </div>
            <div className="chat-suggestions">
              {suggestions.map(([icon, vi, en]) => (
                <button
                  key={en}
                  type="button"
                  data-skill={icon}
                  onClick={() => void chat.submit(bi(vi, en))}
                >
                  <span className="suggestion-tile" aria-hidden="true">
                    <SkillIcon skill={icon} size={16} />
                  </span>
                  <span className="suggestion-text">{bi(vi, en)}</span>
                  <SkillIcon skill="chevron" size={16} />
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <ol className="chat-log" aria-live="polite">
          {messages.map((m, i) => (
            <li key={i} className={`chat-row ${m.role}`}>
              <span className="sr-only">
                {m.role === 'user' ? bi('Bạn:', 'You:') : bi('Trợ giảng:', 'Tutor:')}
              </span>
              {m.role === 'assistant' && <TutorAvatar size={28} />}
              <div className="chat-stack">
                {bubbles(m.content).map((part, j) => (
                  <p key={j} className="bubble">
                    {part}
                  </p>
                ))}
              </div>
              {/* Compact lesson citations directly below Tom's answer. */}
              {m.citations.length > 0 && (
                <ul className="citations" aria-label={bi('Nguồn', 'Sources')}>
                  {m.citations.map((c) => {
                    const skill = sourceSkill[c.sourceType] ?? 'reading';
                    const citationTitle = `${bi(...(sourceLabel[c.sourceType] ?? ['Bài học', 'Lesson']))}: ${c.title}`;
                    const chip = (
                      <>
                        <span className="citation-n" aria-hidden="true">
                          [{c.n}]
                        </span>
                        <span className="citation-tile" aria-hidden="true">
                          <SkillIcon skill={skill} size={13} />
                        </span>
                        <span className="citation-title">{citationTitle}</span>
                      </>
                    );
                    return (
                      <li key={c.n} data-skill={skill}>
                        {/* A document an admin added has no lesson page to open. */}
                        {c.sourceType === 'document' ? (
                          <span className="citation-static" title={citationTitle}>
                            {chip}
                          </span>
                        ) : (
                          <Link to={sourcePath(c.sourceType)} title={citationTitle}>
                            {chip}
                            <span className="citation-arrow" aria-hidden="true">
                              <SkillIcon skill="arrow" size={13} />
                            </span>
                          </Link>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
              {m.role === 'assistant' && (
                <div className="chat-message-actions">
                  <button
                    type="button"
                    className="chat-listen-btn"
                    aria-pressed={speakingIndex === i}
                    title={
                      !speechSupported
                        ? bi(
                            'Trình duyệt chưa hỗ trợ đọc văn bản.',
                            'Text-to-speech is not supported in this browser.',
                          )
                        : speakingIndex === i
                          ? bi('Dừng đọc', 'Stop reading')
                          : bi('Nghe câu trả lời', 'Listen to answer')
                    }
                    onClick={() => handleToggleSpeakMessage(i, m)}
                  >
                    <VoiceSpeakerIcon active={speakingIndex === i} size={15} />
                    <span>
                      {speakingIndex === i ? bi('Dừng đọc', 'Stop') : bi('Nghe', 'Listen')}
                    </span>
                  </button>
                </div>
              )}
            </li>
          ))}
          {busy && (
            <li className="chat-row assistant">
              <TutorAvatar size={28} busy />
              <div className="chat-stack">
                {streaming ? (
                  bubbles(streaming).map((part, j, arr) => (
                    <p key={j} className={j === arr.length - 1 ? 'bubble streaming' : 'bubble'}>
                      {part}
                    </p>
                  ))
                ) : (
                  <p className="bubble typing">
                    <span className="sr-only">
                      {bi('Đang tìm trong bài học…', 'Searching the lessons…')}
                    </span>
                    <i aria-hidden="true" />
                    <i aria-hidden="true" />
                    <i aria-hidden="true" />
                  </p>
                )}
              </div>
            </li>
          )}
        </ol>
        {error !== null && <Notice error>{errorText}</Notice>}
      </div>
      <div className="chat-dock">
        <div className="chat-voice-status-region" aria-live="polite" aria-atomic="true">
          {voiceStatus && (
            <p className="chat-voice-status" role="status" data-kind={voiceStatus.kind}>
              {voiceStatus.kind === 'listening' && (
                <span className="chat-voice-dot" aria-hidden="true" />
              )}
              <span>{voiceStatus.text}</span>
            </p>
          )}
        </div>
        <form
          className="chat-composer"
          onSubmit={(e) => {
            e.preventDefault();
            if (listening) stopListening(true);
            void chat.submit();
          }}
        >
          <div className="chat-input">
            <textarea
              ref={input}
              aria-label={bi('Câu hỏi của bạn', 'Your question')}
              value={question}
              maxLength={MAX_QUESTION_LENGTH}
              rows={1}
              onChange={(e) => chat.setQuestion(e.target.value)}
              onKeyDown={(e) => {
                // Enter sends, Shift+Enter starts a new line, as in most chat apps.
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              placeholder={
                busy
                  ? bi('Tom đang trả lời…', 'Tom is replying…')
                  : bi('Nhắn cho trợ giảng Tom…', 'Message Tutor Tom…')
              }
            />
          </div>
          <div className="chat-composer-actions">
            <div className="chat-composer-voice">
              <button
                type="button"
                className="chat-voice-lang"
                data-lang={recLang}
                aria-label={
                  recLang === 'vi-VN'
                    ? bi('Ngôn ngữ giọng nói: VI', 'Voice language: VI')
                    : bi('Ngôn ngữ giọng nói: EN', 'Voice language: EN')
                }
                title={bi(
                  'Chọn ngôn ngữ hỏi bằng giọng nói (VI / EN)',
                  'Choose voice input language (VI / EN)',
                )}
                disabled={!recognitionSupported || busy}
                onClick={handleToggleRecLang}
              >
                {recLang === 'vi-VN' ? 'VI' : 'EN'}
              </button>
              <button
                type="button"
                className="chat-mic-btn"
                aria-label={bi('Hỏi bằng giọng nói', 'Ask by voice')}
                aria-pressed={listening}
                title={
                  !recognitionSupported
                    ? bi(
                        'Trình duyệt chưa hỗ trợ nhận giọng nói (hãy dùng Chrome hoặc Edge)',
                        'Speech recognition is not supported in this browser (try Chrome or Edge)',
                      )
                    : listening
                      ? bi('Dừng nghe', 'Stop listening')
                      : bi('Hỏi bằng giọng nói', 'Ask by voice')
                }
                disabled={!recognitionSupported || busy}
                onClick={handleMicClick}
              >
                <MicIcon size={17} />
              </button>
            </div>
            <IconButton
              ref={sendRef}
              icon="send"
              label={bi('Gửi', 'Send')}
              type="submit"
              disabled={busy || !question.trim()}
            />
          </div>
        </form>
        {footnoteContent && <p className="chat-footnote">{footnoteContent}</p>}
      </div>
    </>
  );
}
