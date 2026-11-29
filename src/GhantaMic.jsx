import React from 'react';

export default function GhantaMic({ label, listening, disabled, onClick, rippleKey = 0 }) {
  return (
    <div className="mic-wrap">
      <button
        type="button"
        className={listening ? 'mic listening' : 'mic'}
        aria-label={label}
        onClick={onClick}
        disabled={disabled}
      >
        <span className="ripples" key={rippleKey} aria-hidden="true">
          {[0, 1, 2].map((index) => (
            <span key={index} style={{ animationDelay: `${index * 90}ms` }} />
          ))}
        </span>
        <svg className="mic-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
          <path
            d="M12 15a3.5 3.5 0 0 0 3.5-3.5V6a3.5 3.5 0 1 0-7 0v5.5A3.5 3.5 0 0 0 12 15Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3m-3.5 0h7"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </button>
      <span className="mic-label" aria-hidden="true">{label}</span>
    </div>
  );
}
