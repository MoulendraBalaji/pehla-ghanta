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

// "online" and "investment" take "an"; "UPI" is pronounced "you", so it takes "a".
function articleFor(label) {
  if (/^(?:upi|uk|one|once|user|university|euro)/i.test(label)) return 'a';
  return /^[aeiou]/i.test(label) ? 'an' : 'a';
}

const RELATIVE_LABEL_RE = /^(just now|today|yesterday|\d+ (minute|hour|day)s? ago)$/i;

export function localizeWhenLabel(label, lang = 'en') {
  const text = String(label ?? '');
  if (!text || lang !== 'hi') return text;
  if (/^just now$/i.test(text)) return 'अभी';
  if (/^today$/i.test(text)) return 'आज';
  if (/^yesterday$/i.test(text)) return 'कल';
  const match = /^(\d+)\s+(minute|hour|day)s?\s+ago$/i.exec(text);
  if (!match) return text;
  const unit = match[2].toLowerCase();
  const hiUnit = unit === 'day' ? 'दिन' : unit === 'hour' ? 'घंटे' : 'मिनट';
  return `${match[1]} ${hiUnit} पहले`;
}

export function formatWhenValue(value, lang = 'en') {
  if (value === null || value === undefined || value === '') return t(lang, 'pending');
  if (value === 'pending') return t(lang, 'skippedState');
  if (typeof value === 'object') {
    const raw = value.label || value.at;
    return raw ? localizeWhenLabel(raw, lang) : t(lang, 'pending');
  }
  return localizeWhenLabel(String(value), lang);
}

function istTime(at) {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  }).replace(/\s*(am|pm)$/i, (_match, meridiem) => ` ${meridiem.toUpperCase()}`);
}

function timeLabel(value, lang) {
  const raw = display(value, lang);
  if (raw === t(lang, 'pending')) return raw;
  const localized = localizeWhenLabel(raw, lang);
  if (RELATIVE_LABEL_RE.test(raw) && !/^yesterday$/i.test(raw)
      && value && typeof value === 'object' && value.at) {
    const time = istTime(value.at);
    if (time) {
      return lang === 'hi'
        ? `${localized} (लगभग ${time} IST)`
        : `${localized} (about ${time} IST)`;
    }
  }
  return localized;
}

function whenClause(value, lang) {
  const raw = display(value, lang);
  if (raw === t(lang, 'pending')) {
    return lang === 'hi' ? `(समय: ${raw})` : `(time: ${raw})`;
  }
  const localized = localizeWhenLabel(raw, lang);
  if (RELATIVE_LABEL_RE.test(raw)) return localized;
  return lang === 'hi' ? localized : `at ${localized}`;
}

function paymentLine(payments, lang, mainAmount) {
  const entries = Array.isArray(payments) ? payments : [];
  const amounts = entries.map((payment) => money(payment?.amount, lang))
    .filter((value) => value !== t(lang, 'pending'));
  if (!amounts.length) return null;
  const extrasTotal = entries.reduce((sum, payment) => {
    const value = Number(payment?.amount);
    return Number.isFinite(value) ? sum + value : sum;
  }, 0);
  const mainIsNumber = mainAmount !== null && mainAmount !== undefined
    && mainAmount !== '' && mainAmount !== 'pending' && Number.isFinite(Number(mainAmount));
  const total = (mainIsNumber ? Number(mainAmount) : 0) + extrasTotal;
  if (lang === 'hi') {
    return mainIsNumber
      ? `अतिरिक्त भुगतान: ${amounts.join(', ')}। कुल राशि: ${money(total, lang)}।`
      : `अतिरिक्त भुगतान: ${amounts.join(', ')}।`;
  }
  return mainIsNumber
    ? `Additional payments: ${amounts.join(', ')}. Total paid: ${money(total, lang)}.`
    : `Additional payments: ${amounts.join(', ')}.`;
}

export function composeSummary(fields, lang = 'en', payments = []) {
  const amount = money(fields.amount, lang);
  const when = timeLabel(fields.when, lang);
  const bank = display(fields.bank, lang);
  const ref = display(fields.ref, lang);
  const scammer = display(fields.scammer, lang);
  const scam = scamLabel(fields, lang);
  const article = articleFor(scam);
  const extra = paymentLine(payments, lang, fields.amount);
  if (lang === 'hi') {
    return [
      `आपने ${scam} के बारे में बताया। राशि: ${amount}। समय: ${when}। बैंक या ऐप: ${bank}। UPI संदर्भ: ${ref}। ठग का विवरण: ${scammer}।`,
      extra,
    ].filter(Boolean).join(' ');
  }
  return [
    `You reported ${article} ${scam}. Amount: ${amount}. Time: ${when}. Bank or app: ${bank}. UPI reference: ${ref}. Scammer detail: ${scammer}.`,
    extra,
  ].filter(Boolean).join(' ');
}

export function composeCall(fields, lang = 'en', payments = []) {
  const amount = money(fields.amount, lang);
  const when = timeLabel(fields.when, lang);
  const bank = display(fields.bank, lang);
  const ref = display(fields.ref, lang);
  const scammer = display(fields.scammer, lang);
  const scam = scamLabel(fields, lang);
  const extra = paymentLine(payments, lang, fields.amount);
  if (lang === 'hi') {
    return [
      'नमस्ते, मुझे ऑनलाइन ठगी की रिपोर्ट करनी है।',
      `घटना: ${scam}।`,
      `भुगतान की राशि: ${amount}।`,
      `समय: ${when}।`,
      `बैंक या ऐप: ${bank}।`,
      `UPI संदर्भ संख्या: ${ref}।`,
      `ठग का UPI ID या नंबर: ${scammer}।`,
      extra,
      'कृपया मेरी शिकायत दर्ज करें और स्वीकार संख्या दें।',
    ].filter(Boolean).join('\n');
  }
  return [
    'Hello, I am calling 1930 to report an online financial fraud.',
    `Scenario: ${scam}.`,
    `Amount paid: ${amount}.`,
    `Time of payment: ${when}.`,
    `Bank or app used: ${bank}.`,
    `UPI reference number: ${ref}.`,
    `Scammer UPI ID or number: ${scammer}.`,
    extra,
    'Please register my complaint and give me an acknowledgement number.',
  ].filter(Boolean).join('\n');
}

// This is a request to the bank or payment app, not a claim that this tool can
// freeze money. Only the bank, the app, or 1930 can act on a fraudulent transfer.
export function composeBankFreeze(fields, lang = 'en', payments = []) {
  const amount = money(fields.amount, lang);
  const when = whenClause(fields.when, lang);
  const bank = display(fields.bank, lang);
  const ref = display(fields.ref, lang);
  const scammer = display(fields.scammer, lang);
  const extra = paymentLine(payments, lang, fields.amount);
  if (lang === 'hi') {
    return [
      'विषय: धोखाधड़ी वाले UPI भुगतान को फ्लैग करने का अनुरोध',
      `मैं ऑनलाइन धोखाधड़ी का शिकार हूँ। ${bank} से ${when} ${amount} का भुगतान हुआ।`,
      `UPI संदर्भ: ${ref}। ठग का विवरण: ${scammer}।`,
      extra,
      'कृपया इस धोखाधड़ी वाले लेनदेन को फ्लैग करें और मामले की जानकारी दें।',
    ].filter(Boolean).join('\n');
  }
  return [
    'Subject: Flag this fraudulent UPI transfer',
    `I am reporting a fraudulent UPI payment. A payment of ${amount} was made ${when} using ${bank}.`,
    `UPI reference: ${ref}. Scammer detail: ${scammer}.`,
    extra,
    'Please flag this fraudulent transaction and share the case reference with me.',
  ].filter(Boolean).join('\n');
}

export function composePortalComplaint(fields, payments = []) {
  const amount = money(fields.amount, 'en');
  const when = timeLabel(fields.when, 'en');
  const bank = display(fields.bank, 'en');
  const ref = display(fields.ref, 'en');
  const scammer = display(fields.scammer, 'en');
  const extra = paymentLine(payments, 'en', fields.amount);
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
    extra,
    '',
    'Please register this complaint and share an acknowledgement number.',
  ].filter(Boolean).join('\n');
}

export function composeAll(fields, lang = 'en', payments = []) {
  return {
    summary: composeSummary(fields, lang, payments),
    call1930: composeCall(fields, lang, payments),
    bankFreeze: composeBankFreeze(fields, lang, payments),
    portalComplaint: composePortalComplaint(fields, payments),
  };
}

export default composeAll;
