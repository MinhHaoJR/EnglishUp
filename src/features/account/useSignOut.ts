import { useApp } from '../../app/store';
import { useBi } from '../../i18n';
import { signOut } from '../../services/sync';

/**
 * Signing out from the account or admin page: unsent practice goes up first, then the device is cleared for the next
 * learner. If the upload fails (offline, say), the learner chooses whether to sign out anyway.
 */
export function useSignOut() {
  const bi = useBi();
  return async () => {
    let result = await signOut();
    if (
      !result.ok &&
      window.confirm(
        bi(
          'Chưa đồng bộ được bài luyện mới nhất, có thể do mất mạng. Đăng xuất bây giờ sẽ xoá phần chưa đồng bộ khỏi máy này. Vẫn đăng xuất?',
          'Your latest practice could not be synced, perhaps because you are offline. Signing out now removes the unsynced part from this device. Sign out anyway?',
        ),
      )
    )
      result = await signOut(true);
    if (result.ok) useApp.setState({ settings: result.settings });
  };
}
