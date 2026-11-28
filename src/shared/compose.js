import { t } from './strings.js';

const SCAM_LABELS = {
  en: {
    kyc: 'KYC scam',
    digital_arrest: 'digital arrest scam',
    investment: 'investment scam',
    collect_request: 'UPI collect request scam',
    other: 'online scam',
  },
  hi: {
    kyc: 'KYC ठगी',
    digital_arrest: 'डिजिटल गिरफ्तारी ठगी',
    investment: 'निवेश ठगी',
    collect_request: 'UPI कलेक्ट रिक्वेस्ट ठगी',
    other: 'ऑनलाइन ठगी',
  },
};

function display(value, lang) {
  if (value === null || value === undefined || value === '' || value === 'pending') return t(lang, 'pending');
  if (typeof value === 'object' && typeof value.label === 'string') return value.label;
  return String(value);
}

function money(value, lang) {
  if (value === null || value === undefined || value === '' || value === 'pending') return t(lang, 'pending');
  const amount = Number(value);
  if (!Number.isFinite(amount)) return t(lang, 'pending');
  return `₹${amount.toLocaleString('en-IN')}`;
}

function scamLabel(fields, lang) {
  const table = SCAM_LABELS[lang] || SCAM_LABELS.en;
  return table[fields.scamType] || table.other;
}

export function composeSummary(fields, lang = 'en') {
  const amount = money(fields.amount, lang);
  const when = display(fields.when, lang);
  const bank = display(fields.bank, lang);
  const ref = display(fields.ref, lang);
  const scammer = display(fields.scammer, lang);
  const scam = scamLabel(fields, lang);
  if (lang === 'hi') {
    return `आपने ${scam} के बारे में बताया। राशि: ${amount}। समय: ${when}। बैंक या ऐप: ${bank}। UPI संदर्भ: ${ref}। ठग का विवरण: ${scammer}। ${t(lang, 'noRecovery')}`;
  }
  return `You reported a ${scam}. Amount: ${amount}. Time: ${when}. Bank or app: ${bank}. UPI reference: ${ref}. Scammer detail: ${scammer}. ${t(lang, 'noRecovery')}`;
}

export function composeCall(fields, lang = 'en') {
  const amount = money(fields.amount, lang);
  const when = display(fields.when, lang);
  const bank = display(fields.bank, lang);
  const ref = display(fields.ref, lang);
  const scammer = display(fields.scammer, lang);
  const scam = scamLabel(fields, lang);
  if (lang === 'hi') {
    return [
      'नमस्ते, मुझे ऑनलाइन ठगी की रिपोर्ट करनी है।',
      `घटना: ${scam}।`,
      `भुगतान की राशि: ${amount}।`,
      `समय: ${when}।`,
      `बैंक या ऐप: ${bank}।`,
      `UPI संदर्भ संख्या: ${ref}।`,
      `ठग का UPI ID या नंबर: ${scammer}।`,
      'कृपया मेरी शिकायत दर्ज करें और स्वीकार संख्या दें।',
      t(lang, 'noRecovery'),
    ].join('\n');
  }
  return [
    'Hello, I am calling 1930 to report an online financial fraud.',
    `Scenario: ${scam}.`,
    `Amount paid: ${amount}.`,
    `Time of payment: ${when}.`,
    `Bank or app used: ${bank}.`,
    `UPI reference number: ${ref}.`,
    `Scammer UPI ID or number: ${scammer}.`,
    'Please register my complaint and give me an acknowledgement number.',
    t(lang, 'noRecovery'),
  ].join('\n');
}

export function composeBankFreeze(fields, lang = 'en') {
  const amount = money(fields.amount, lang);
  const when = display(fields.when, lang);
  const bank = display(fields.bank, lang);
  const ref = display(fields.ref, lang);
  const scammer = display(fields.scammer, lang);
  if (lang === 'hi') {
    return [
      'विषय: विवादित UPI भुगतान रोकने का अनुरोध',
      `मैं ऑनलाइन ठगी का शिकार हूँ। मेरे ${bank} खाते से ${when} ${amount} का भुगतान हुआ।`,
      `UPI संदर्भ: ${ref}। ठग का विवरण: ${scammer}।`,
      'कृपया इस विवादित लेनदेन को फ्रीज या फ्लैग करें और मामले की जानकारी दें।',
      'मैं OTP, PIN या CVV साझा नहीं करता।',
      t(lang, 'cannotFreeze'),
    ].join('\n');
  }
  return [
    'Subject: Request to freeze disputed UPI transfer',
    `I am a victim of online fraud. A payment of ${amount} was made at ${when} using ${bank}.`,
    `UPI reference: ${ref}. Scammer detail: ${scammer}.`,
    'Please freeze or flag this disputed transaction and share the case reference with me.',
    'I will not share an OTP, PIN or CVV with anyone.',
    t(lang, 'cannotFreeze'),
  ].join('\n');
}

export function composePortalComplaint(fields) {
  const amount = money(fields.amount, 'en');
  const when = display(fields.when, 'en');
  const bank = display(fields.bank, 'en');
  const ref = display(fields.ref, 'en');
  const scammer = display(fields.scammer, 'en');
  return [
    'Complaint to be filed at cybercrime.gov.in',
    `Category: Online financial fraud - ${scamLabel(fields, 'en')}.`,
    '',
    'Facts as stated by me:',
    `1. Amount paid: ${amount}.`,
    `2. Time of incident: ${when}.`,
    `3. Bank or payment app: ${bank}.`,
    `4. UPI reference number: ${ref}.`,
    `5. Scammer UPI ID or number: ${scammer}.`,
    '',
    'I request the portal to register this complaint and share an acknowledgement number.',
    'I understand that filing a complaint does not guarantee recovery of money.',
  ].join('\n');
}

export function composeAll(fields, lang = 'en') {
  return {
    summary: composeSummary(fields, lang),
    call1930: composeCall(fields, lang),
    bankFreeze: composeBankFreeze(fields, lang),
    portalComplaint: composePortalComplaint(fields),
  };
}

export default composeAll;
