// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { ToastNotification, type ToastNotificationProps } from '@carbon/react';
import { toast } from 'react-toastify';

function notify(toastNotificationProps: ToastNotificationProps) {
  toast(({ closeToast }) => <ToastNotification {...toastNotificationProps} onClose={closeToast} />, {
    closeButton: false,
    hideProgressBar: true,
    position: 'bottom-right',
  });
}

export default notify;
