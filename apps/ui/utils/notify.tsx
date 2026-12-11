import { ToastNotification, type ToastNotificationProps } from '@carbon/react';
import { toast } from 'react-toastify';

function notify(toastNotificationProps: ToastNotificationProps) {
  toast(({ closeToast }) => <ToastNotification {...toastNotificationProps} onClose={closeToast} />, {
    closeButton: false,
  });
}

export default notify;
