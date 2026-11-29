import React, { useEffect, useState } from 'react';
import { t } from './shared/strings.js';
import { buildFillSteps, stepIds } from './fillAlong.js';
import { loadFillProgress, saveFillProgress } from './storagePrefs.js';

export default function FillAlong({ fields = {}, payments = [], lang = 'en' }) {
  const steps = buildFillSteps(fields, payments, lang);
  const ids = stepIds(steps);
  const [done, setDone] = useState(loadFillProgress);

  useEffect(() => {
    saveFillProgress(done.filter((id) => ids.includes(id)));
    // ids are derived from stable field names; persistence is the only effect here.
  }, [done]);

  const toggle = (id) => {
    setDone((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  };

  const filled = ids.filter((id) => done.includes(id)).length;

  return (
    <section className="card fill-along" aria-labelledby="fill-title">
      <div className="fill-head">
        <h2 id="fill-title">{t(lang, 'fillTitle')}</h2>
        <p className="fineprint">{t(lang, 'fillProgressLabel')} {filled}/{ids.length}</p>
      </div>
      <ol className="fill-list">
        {steps.map((step, index) => (step.kind === 'note' ? (
          <li className="fill-note" key={step.id}>{step.label}</li>
        ) : (
          <li key={step.id} className={`fill-step${done.includes(step.id) ? ' done' : ''}`}>
            <button
              type="button"
              className="fill-row"
              aria-pressed={done.includes(step.id)}
              onClick={() => toggle(step.id)}
            >
              <span className="fill-index" aria-hidden="true">{index + 1}</span>
              <span className="fill-copy">
                <span className="fill-label">{step.label}</span>
                <span className="fill-value">{step.value}{step.detail ? ` ${step.detail}` : ''}</span>
              </span>
              <span className="fill-check" aria-hidden="true">{done.includes(step.id) ? '✓' : '○'}</span>
            </button>
          </li>
        )))}
      </ol>
      <button type="button" className="link" onClick={() => setDone([])}>{t(lang, 'fillReset')}</button>
    </section>
  );
}
