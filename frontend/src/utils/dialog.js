import React, { useState, useEffect, useCallback } from 'react';
import ConfirmDialog from '~/components/ConfirmDialog';

const dialogQueue = [];
let activeListener = null;

function notifyListener() {
  if (typeof activeListener === 'function') {
    activeListener(dialogQueue[0] || null);
  }
}

function enqueueDialog(entry) {
  dialogQueue.push(entry);
  notifyListener();
}

function dequeueDialog() {
  dialogQueue.shift();
  notifyListener();
}

/**
 * Show a cross-platform single-button alert modal.
 * @param {string|object} titleOrOptions
 * @param {string} [message]
 * @param {string} [okText='OK']
 * @param {Function} [onOk]
 * @returns {Promise<void>}
 */
export function showAlert(titleOrOptions, message = '', okText = 'OK', onOk) {
  const opts =
    titleOrOptions && typeof titleOrOptions === 'object'
      ? titleOrOptions
      : { title: titleOrOptions, message, okText, onOk };

  return new Promise((resolve) => {
    enqueueDialog({
      id: `${Date.now()}-${Math.random()}`,
      title: opts.title || '',
      message: opts.message || '',
      confirmText: opts.okText || opts.confirmText || 'OK',
      cancelText: null,
      showCancel: false,
      destructive: false,
      onConfirm: () => {
        try {
          opts.onOk?.();
        } finally {
          resolve();
        }
      },
      onCancel: () => {
        try {
          opts.onOk?.();
        } finally {
          resolve();
        }
      },
    });
  });
}

/**
 * Show a cross-platform two-button confirmation modal.
 * @param {object} options
 * @param {string} options.title
 * @param {string} [options.message]
 * @param {string} [options.confirmText='Confirm']
 * @param {string} [options.cancelText='Cancel']
 * @param {boolean} [options.destructive=false]
 * @param {Function} [options.onConfirm]
 * @param {Function} [options.onCancel]
 * @returns {Promise<boolean>}
 */
export function showConfirm({
  title = '',
  message = '',
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
} = {}) {
  return new Promise((resolve) => {
    enqueueDialog({
      id: `${Date.now()}-${Math.random()}`,
      title,
      message,
      confirmText,
      cancelText,
      showCancel: true,
      destructive: Boolean(destructive),
      onConfirm: () => {
        try {
          onConfirm?.();
        } finally {
          resolve(true);
        }
      },
      onCancel: () => {
        try {
          onCancel?.();
        } finally {
          resolve(false);
        }
      },
    });
  });
}

/**
 * DialogHost — Mount once at app root to display queued alerts & confirmations.
 */
export function DialogHost() {
  const [current, setCurrent] = useState(() => dialogQueue[0] || null);

  useEffect(() => {
    activeListener = (nextItem) => {
      setCurrent(nextItem ? { ...nextItem } : null);
    };
    setCurrent(dialogQueue[0] || null);

    return () => {
      activeListener = null;
    };
  }, []);

  const handleConfirm = useCallback(() => {
    const active = dialogQueue[0] || current;
    dequeueDialog();
    active?.onConfirm?.();
  }, [current]);

  const handleCancel = useCallback(() => {
    const active = dialogQueue[0] || current;
    dequeueDialog();
    active?.onCancel?.();
  }, [current]);

  return (
    <ConfirmDialog
      visible={Boolean(current)}
      title={current?.title}
      message={current?.message}
      confirmText={current?.confirmText}
      cancelText={current?.cancelText}
      showCancel={current?.showCancel}
      destructive={current?.destructive}
      onConfirm={handleConfirm}
      onCancel={handleCancel}
      onClose={handleCancel}
    />
  );
}

export default {
  DialogHost,
  showAlert,
  showConfirm,
};
