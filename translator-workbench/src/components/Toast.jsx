import React from 'react';

export default function Toast({ message, type = 'info', visible, onDismiss }) {
  if (!message) return null;

  const isError = type === 'error';

  return (
    <div
      className={`toast ${type} ${visible ? 'show' : ''}`}
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
    >
      {type === 'success' && (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
        </svg>
      )}
      {isError && (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
      )}
      {type === 'info' && (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 16v-4M12 8h.01" />
        </svg>
      )}
      <span>{message}</span>
      {isError && visible && onDismiss && (
        <button
          type="button"
          className="toast-close-btn"
          onClick={onDismiss}
          aria-label="关闭提示"
          title="关闭提示"
        >
          ✕
        </button>
      )}
    </div>
  );
}
