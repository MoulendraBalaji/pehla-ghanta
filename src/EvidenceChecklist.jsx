import React, { useState } from 'react';
import { t } from './shared/strings.js';

const ITEMS = Object.freeze(['evidenceSms', 'evidenceUpi', 'evidenceCall', 'evidenceChat', 'evidenceBank']);

export default function EvidenceChecklist({ lang = 'en' }) {
  const [kept, setKept] = useState([]);
  const toggle = (key) => {
    setKept((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]));
  };

  return (
    <section className="card evidence" aria-labelledby="evidence-title">
      <h2 id="evidence-title">{t(lang, 'evidenceTitle')}</h2>
      <ul className="evidence-list">
        {ITEMS.map((key) => {
          const checked = kept.includes(key);
          return (
            <li key={key}>
              <button type="button" aria-pressed={checked} onClick={() => toggle(key)}>
                <span className="evidence-mark" aria-hidden="true">{checked ? '✓' : '□'}</span>
                <span>{t(lang, key)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="evidence-rule">{t(lang, 'evidenceRule')}</p>
    </section>
  );
}
