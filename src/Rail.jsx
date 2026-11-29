import React from 'react';
import { FIELD_ORDER } from './shared/schema.js';
import { t } from './shared/strings.js';

const LABELS = {
  amount: 'fieldAmount',
  when: 'fieldWhen',
  bank: 'fieldBank',
  ref: 'fieldRef',
  scammer: 'fieldScammer',
};

const MARKS = Object.freeze(FIELD_ORDER.map((_, index) => String(index + 1).padStart(2, '0')));

function statusOf(field, value, current) {
  if (field === current) return 'current';
  if (value === 'pending') return 'skipped';
  if (value !== null && value !== undefined && value !== '') return 'filled';
  return 'pending';
}

export default function Rail({ fields = {}, current = null, lang = 'en' }) {
  return (
    <nav className="rail" aria-label={t(lang, 'caseSlip')}>
      <ol className="rail-list">
        {FIELD_ORDER.map((field) => {
          const status = statusOf(field, fields[field], current);
          return (
            <li key={field} className={`rail-notch ${status}`} data-status={status}>
              <span className="rail-mark" aria-hidden="true">{MARKS[FIELD_ORDER.indexOf(field)]}</span>
              <span className="rail-label">{t(lang, LABELS[field])}</span>
              <span className="rail-state">{t(lang, `${status}State`)}</span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
