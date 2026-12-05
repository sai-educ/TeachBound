// src/ui/Toast.js
//
// Short, non-blocking messages. They replace window.alert() and
// window.confirm(): nothing here ever stops the lesson to demand a click.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CircleCheck, CircleAlert, Info, X } from 'lucide-react';
import './ui.css';

const DEFAULT_DURATION_MS = 3600;
const ACTION_DURATION_MS = 7000;
const ERROR_DURATION_MS = 7000;
const MAX_VISIBLE = 3;

const ICONS = {
  success: <CircleCheck size={16} />,
  error: <CircleAlert size={16} />,
  info: <Info size={16} />
};

let toastSequence = 0;

/**
 * Toast state for a component: `showToast(message, { tone, action })` adds one,
 * and each removes itself after a few seconds.
 */
export const useToasts = () => {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());

  const dismissToast = useCallback((id) => {
    clearTimeout(timersRef.current.get(id));
    timersRef.current.delete(id);
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback((message, { tone = 'info', action = null, duration } = {}) => {
    toastSequence += 1;
    const id = toastSequence;
    const fallback = tone === 'error' ? ERROR_DURATION_MS : DEFAULT_DURATION_MS;
    const lifetime = duration ?? (action ? ACTION_DURATION_MS : fallback);

    setToasts((current) => [...current, { id, message, tone, action }].slice(-MAX_VISIBLE));
    timersRef.current.set(id, setTimeout(() => dismissToast(id), lifetime));
    return id;
  }, [dismissToast]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => timers.forEach((timer) => clearTimeout(timer));
  }, []);

  return { toasts, showToast, dismissToast };
};

export const ToastStack = ({ toasts, onDismiss }) => (
  <div className="toast-stack" aria-live="polite" aria-atomic="false">
    {toasts.map((toast) => (
      <div key={toast.id} className={`toast toast-${toast.tone}`} role={toast.tone === 'error' ? 'alert' : 'status'}>
        <span className="toast-icon" aria-hidden="true">{ICONS[toast.tone] || ICONS.info}</span>
        <span className="toast-message">{toast.message}</span>
        {toast.action && (
          <button
            type="button"
            className="toast-action"
            onClick={() => {
              toast.action.onAction();
              onDismiss(toast.id);
            }}
          >
            {toast.action.label}
          </button>
        )}
        <button type="button" className="toast-close" onClick={() => onDismiss(toast.id)} aria-label="Dismiss message">
          <X size={14} />
        </button>
      </div>
    ))}
  </div>
);
