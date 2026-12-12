import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router';
import { inboxChanged, markRead } from '../features/notifications/inboxSlice';
import { toast } from '../features/notifications/notificationSlice';
import { isInAppPath } from '../utils/notifications';

/** Click on a notification: mark it read, then go where the *server* says it leads now. */
export function useOpenNotification() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  return async (notification) => {
    const result = await dispatch(markRead(notification.id));
    if (markRead.fulfilled.match(result)) {
      const url = result.payload.action?.url;
      if (isInAppPath(url)) navigate(url);
      return;
    }
    if (result.payload?.status === 404) {
      dispatch(inboxChanged());
      dispatch(toast.info('You no longer have access to this.'));
    } else {
      dispatch(toast.error(result.payload?.message ?? 'Something went wrong.'));
    }
  };
}
