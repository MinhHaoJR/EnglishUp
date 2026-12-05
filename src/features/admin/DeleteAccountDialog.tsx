import { useEffect, useRef, useState } from 'react';
import { useBi } from '../../i18n';
import SkillIcon from '../../components/SkillIcon';
import { ApiError, AuthError } from '../../services/auth';
import { deleteUser, type AdminUser, type DeleteResult } from '../../services/admin';

type Bi = (vi: string, en: string) => string;

/** Why a delete failed, in one sentence that also says what to do next. */
export function deleteErrorText(error: unknown, bi: Bi) {
  if (error instanceof AuthError)
    return error.kind === 'network'
      ? bi(
          'Mất kết nối tới máy chủ, tài khoản chưa được xoá. Kiểm tra mạng hoặc API rồi bấm xoá lại.',
          'Lost the connection to the server; the account was not deleted. Check the network or the API, then try again.',
        )
      : bi(
          'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại rồi thử xoá lần nữa.',
          'Your session has expired. Sign in again, then retry the delete.',
        );
  if (error instanceof ApiError) {
    if (error.status === 400)
      return bi(
        'Không thể xoá chính tài khoản quản trị đang đăng nhập.',
        'You cannot delete the admin account you are signed in with.',
      );
    if (error.status === 403)
      return bi(
        'Tài khoản của bạn không còn quyền quản trị nên không xoá được. Hãy đăng nhập bằng tài khoản quản trị.',
        'Your account is no longer an admin, so it cannot delete accounts. Sign in with an admin account.',
      );
    if (error.status === 404)
      return bi(
        'Máy chủ API đang chạy bản cũ, chưa có chức năng xoá tài khoản. Hãy khởi động lại EnglishUp.Api bản mới nhất rồi thử lại.',
        'The API server is an older build without account deletion. Restart the latest EnglishUp.Api, then try again.',
      );
    return bi(
      `Máy chủ báo lỗi khi xoá (HTTP ${error.status}). Hãy thử lại; nếu lỗi lặp lại, xem nhật ký của EnglishUp.Api.`,
      `The server failed to delete the account (HTTP ${error.status}). Try again; if it keeps failing, check the EnglishUp.Api log.`,
    );
  }
  return bi(
    'Không xoá được tài khoản. Hãy thử lại.',
    'Could not delete the account. Please try again.',
  );
}

const FOCUSABLE = 'button:not(:disabled), [href], input:not(:disabled), select, textarea';

/**
 * Confirms a permanent account delete. Focus starts on Cancel and stays inside; Escape or a click on the
 * backdrop closes it unless the delete is running. A failed delete is explained inside the dialog itself,
 * never behind the backdrop.
 */
export default function DeleteAccountDialog({
  user,
  onClose,
  onDeleted,
}: {
  user: AdminUser;
  onClose: () => void;
  onDeleted: (user: AdminUser, result: DeleteResult) => void;
}) {
  const bi = useBi();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const alert = useRef<HTMLDivElement>(null);
  const pressedBackdrop = useRef(false);

  // Focus starts on Cancel and the page behind stops scrolling until the dialog closes.
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    cancel.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
      // Back to the row's Delete button; after a delete the row is gone and the page places focus.
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  useEffect(() => {
    if (busy) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  // A failed request moves focus to its explanation, which the alert role also reads out.
  useEffect(() => {
    if (error !== null) alert.current?.focus();
  }, [error]);

  function trapTab(event: React.KeyboardEvent) {
    if (event.key !== 'Tab') return;
    const items = [...(dialog.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const inside = dialog.current?.contains(document.activeElement);
    if (event.shiftKey && (document.activeElement === first || !inside)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !inside)) {
      event.preventDefault();
      first.focus();
    }
  }

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      onDeleted(user, await deleteUser(user.id));
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  }

  const name = user.displayName?.trim();
  const initial = (name || user.email).charAt(0).toUpperCase();

  return (
    <div
      className="ac-dialog-backdrop"
      onMouseDown={(e) => {
        pressedBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (pressedBackdrop.current && e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={dialog}
        className="ac-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-user-title"
        aria-describedby="delete-user-warning"
        aria-busy={busy}
        onKeyDown={trapTab}
      >
        <div className="ac-dialog-head">
          <span className="ac-dialog-icon" aria-hidden="true">
            <SkillIcon skill="trash" size={20} />
          </span>
          <div>
            <h2 id="delete-user-title">
              {bi('Xoá tài khoản vĩnh viễn?', 'Delete this account permanently?')}
            </h2>
            <p className="ac-dialog-sub">
              {bi('Thao tác này không thể hoàn tác.', 'This cannot be undone.')}
            </p>
          </div>
        </div>

        <div className="ac-dialog-card">
          <span
            className="ac-avatar ac-avatar-lg"
            data-state={user.locked ? 'locked' : user.isAdmin ? 'admin' : 'idle'}
            aria-hidden="true"
          >
            {initial}
          </span>
          <dl className="ac-dialog-facts">
            <div className="is-wide">
              <dt>Email</dt>
              <dd className="ac-dialog-email">{user.email}</dd>
            </div>
            <div className="is-wide">
              <dt>{bi('Tên hiển thị', 'Display name')}</dt>
              <dd>{name || bi('Chưa đặt', 'Not set')}</dd>
            </div>
            <div>
              <dt>{bi('Vai trò', 'Role')}</dt>
              <dd className="ac-tags">
                <em className="ac-tag" data-tone={user.isAdmin ? 'cobalt' : undefined}>
                  {user.isAdmin ? bi('Quản trị', 'Admin') : bi('Học viên', 'Learner')}
                </em>
                {user.locked && (
                  <em className="ac-tag" data-tone="crimson">
                    {bi('Bị khoá', 'Locked')}
                  </em>
                )}
              </dd>
            </div>
            <div>
              <dt>{bi('Học tập', 'Learning')}</dt>
              <dd>
                <span className="ac-num">{user.points}</span> {bi('điểm', 'points')} ·{' '}
                <span className="ac-num">{user.attempts}</span> {bi('lượt', 'practices')}
              </dd>
            </div>
          </dl>
        </div>

        <p id="delete-user-warning" className="ac-dialog-warn">
          <SkillIcon skill="alert" size={16} />
          <span>
            {bi(
              'Mọi dữ liệu của tài khoản sẽ bị xoá vĩnh viễn: tiến độ đồng bộ, điểm, lịch sử luyện tập, huy hiệu, ván đua và hội thoại với Tom.',
              'Everything the account owns is removed for good: synced progress, points, practice history, badges, races and Tom conversations.',
            )}
          </span>
        </p>

        {error !== null && (
          <div ref={alert} className="ac-dialog-error" role="alert" tabIndex={-1}>
            <SkillIcon skill="alert" size={16} />
            <span>{deleteErrorText(error, bi)}</span>
          </div>
        )}

        <div className="ac-dialog-actions">
          <button ref={cancel} type="button" disabled={busy} onClick={onClose}>
            {bi('Huỷ', 'Cancel')}
          </button>
          <button type="button" className="danger" disabled={busy} onClick={() => void confirm()}>
            <SkillIcon skill="trash" size={15} />
            {busy ? bi('Đang xoá…', 'Deleting…') : bi('Xác nhận xoá', 'Confirm delete')}
          </button>
        </div>
      </div>
    </div>
  );
}
