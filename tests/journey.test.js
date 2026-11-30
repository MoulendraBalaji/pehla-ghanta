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

  it('does not repeat step 4/5 text on buttons or print a stray bank line', () => {
    const html = render('12345678901234', '12345678901234');
    expect(html).toContain(STRINGS.en.markPortalDone);
    expect(html).toContain(STRINGS.en.markPoliceDone);
    expect(html.split(STRINGS.en.journeyPortal)).toHaveLength(2);
    expect(html.split(STRINGS.en.journeyPolice)).toHaveLength(2);
    expect(html).not.toContain(STRINGS.en.bankQuestion);
  });
});
