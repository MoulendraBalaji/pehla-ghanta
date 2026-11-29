import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import Journey from '../src/Journey.jsx';
import { STRINGS } from '../src/shared/strings.js';

function render(ack, savedAck) {
  return renderToStaticMarkup(React.createElement(Journey, {
    lang: 'en',
    fields: { bank: 'SBI' },
    texts: { bankFreeze: 'Bank script', portalComplaint: 'Portal script' },
    ack,
    savedAck,
    onAck: () => {},
  }));
}

describe('journey acknowledgement', () => {
  it('warns on a wrong length but never disables the input or the portal step', () => {
    const html = render('123', '123');
    expect(html).toContain(STRINGS.en.ackLengthWarning);
    expect(html).not.toMatch(/<input[^>]*disabled/);
    expect(html).toContain(STRINGS.en.openPortal);
  });

  it('warns when the number differs from the saved one, still allowing progress', () => {
    const html = render('123', '12345678901234');
    expect(html).toContain(STRINGS.en.journeyAckDifferent);
    expect(html).not.toContain(STRINGS.en.ackSaved);
    expect(html).toContain(STRINGS.en.journeyPolice);
  });

  it('shows the saved confirmation without rejecting the acknowledgement', () => {
    const html = render('12345678901234', '12345678901234');
    expect(html).toContain(STRINGS.en.ackSaved);
    expect(html).not.toContain(STRINGS.en.ackLengthWarning);
    expect(html).not.toMatch(/<input[^>]*disabled/);
  });
});
