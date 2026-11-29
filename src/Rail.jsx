import React from 'react';
import { FIELD_ORDER } from './shared/schema.js';
import { t } from './shared/strings.js';

const LABELS = {
  amount: 'stepAmount',
  when: 'stepTime',
  bank: 'stepBank',
  ref: 'stepUtr',
  scammer: 'stepScammer',
};

function statusOf(field, value, current) {
  if (field === current) return 'current';
  if (value === 'skipped' || value === 'pending') return 'skipped';
  if (value !== null && value !== undefined && value !== '') return 'filled';
  return 'pending';
}

export default function Rail({ fields = {}, current = null, lang = 'en' }) {
  return (
    <nav className="rail" aria-label={t(lang, 'caseSlip')}>
      <ol className="rail-list">
        {FIELD_ORDER.map((field, index) => {
          const status = statusOf(field, fields[field], current);
          return (
            <li key={field} className={`rail-notch ${status}`} data-status={status}>
              <span className="rail-mark" aria-hidden="true">
                {status === 'filled' ? '✓' : index + 1}
              </span>
              <span className="rail-label">{t(lang, LABELS[field])}</span>
              <span className="rail-state sr-only">{t(lang, `${status}State`)}</span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
