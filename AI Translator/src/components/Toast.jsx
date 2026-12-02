import React from 'react';

export default function Toast({ message, type = 'info', visible }) {
  if (!message) return null;

  return (
    <div className={`toast ${type} ${visible ? 'show' : ''}`} role="alert">
      {type === 'success' && (
        <svg viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
        </svg>
      )}
      {type === 'error' && (
        <svg viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
      )}
      {type === 'info' && (
        <span style={{ fontSize: '1rem' }}>ℹ️</span>
      )}
      <span>{message}</span>
    </div>
  );
}
