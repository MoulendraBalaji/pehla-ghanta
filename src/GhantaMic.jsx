import React from 'react';

export default function GhantaMic({ label, listening, disabled, onClick, rippleKey = 0 }) {
  return (
    <button
      type="button"
      className={listening ? 'mic listening' : 'mic'}
      onClick={onClick}
      disabled={disabled}
    >
      <span className="ripples" key={rippleKey} aria-hidden="true">
        {[0, 1, 2].map((index) => (
          <span key={index} style={{ animationDelay: `${index * 90}ms` }} />
        ))}
      </span>
      <span className="mic-icon" aria-hidden="true">◉</span>
      <span>{label}</span>
    </button>
  );
}
