import { emptyFields, FIELD_ORDER } from './schema.js';

const DIGIT_STARTS = [
  0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66,
  0x0de6, 0x0e50, 0x0ed0, 0x0f20, 0x1040, 0x17e0, 0x1810, 0xff10,
];

export function normalize(input = '') {
  return String(input)
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\p{Nd}/gu, (char) => {
      const code = char.codePointAt(0);
      for (const start of DIGIT_STARTS) {
        if (code >= start && code <= start + 9) return String(code - start);
      }
      return char;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

const UNITS = Object.freeze({
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
  fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60,
  seventy: 70, eighty: 80, ninety: 90,
  ek: 1, do: 2, teen: 3, chaar: 4, char: 4, paanch: 5, panch: 5, chhe: 6,
  saat: 7, aath: 8, nau: 9, das: 10, gyarah: 11, barah: 12, terah: 13,
  chaudah: 14, pandrah: 15, solah: 16, satrah: 17, atharah: 18, unnis: 19,
  bis: 20, bees: 20, tees: 30, chalis: 40, pachaas: 50, pacas: 50,
  saath: 60, sattar: 70, assi: 80, nabbe: 90,
  शून्य: 0, एक: 1, दो: 2, तीन: 3, चार: 4, पाँच: 5, पांच: 5, छह: 6,
  सात: 7, आठ: 8, नौ: 9, दस: 10, बीस: 20, तीस: 30, चालीस: 40,
  पचास: 50, साठ: 60, सत्तर: 70, अस्सी: 80, नब्बे: 90,
});

const SCALES = Object.freeze({
  hundred: 100, sau: 100, सौ: 100,
  thousand: 1000, hazaar: 1000, hazar: 1000, हज़ार: 1000, हजार: 1000,
  lakh: 100000, lac: 100000, लाख: 100000,
  crore: 10000000, karod: 10000000, करोड़: 10000000,
});

// A bare number followed by one of these is a duration or a clock time, not money.
const TIME_UNIT_TOKENS = new Set([
  'minute', 'minutes', 'min', 'mins', 'hour', 'hours', 'hr', 'hrs', 'day', 'days',
  'ghanta', 'ghante', 'din', 'baje', 'am', 'pm',
  'मिनट', 'मिंट', 'घंटा', 'घंटे', 'दिन', 'बजे',
]);
const CURRENCY_TOKENS = new Set(['₹', 'rs', 'rs.', 'rupee', 'rupees', 'रुपये', 'रुपया', 'रुपय', 'रु', 'रु.']);
const JOINERS = new Set(['and', 'अंद', 'और']);
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Word boundaries based on \b fail for Devanagari and other scripts. Match on
// Unicode letters/marks instead, so "कल" does not match inside "कलेक्ट".
export function word(alts) {
  const values = (Array.isArray(alts) ? alts : [alts]).map((value) => escapeRegex(String(value)));
  return new RegExp(`(?<![\\p{L}\\p{M}])(?:${values.join('|')})(?![\\p{L}\\p{M}])`, 'iu');
}

export function aliasIndex(text, alias) {
  const match = word([alias]).exec(String(text));
  return match ? match.index : -1;
}

const JUST_NOW = 'just now';
const YESTERDAY = 'yesterday';
const TODAY = 'today';
const AGO = 'ago';

const scalePattern = Object.keys(SCALES).map(escapeRegex).join('|');
const wordTokenSet = new Set([...Object.keys(UNITS), ...Object.keys(SCALES), ...CURRENCY_TOKENS, ...JOINERS]);

function toNumber(value) {
  const parsed = Number(String(value).replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : null;
}

function cleanToken(token) {
  return token.replace(/^[^\p{L}\p{M}\p{N}₹]+|[^\p{L}\p{M}\p{N}₹]+$/gu, '').toLowerCase();
}

function wordsToValue(tokens) {
  let total = 0;
  let current = 0;
  let used = false;
  for (const token of tokens) {
    if (CURRENCY_TOKENS.has(token) || JOINERS.has(token)) continue;
    if (SCALES[token]) {
      total += (current || 1) * SCALES[token];
      current = 0;
      used = true;
    } else if (Object.prototype.hasOwnProperty.call(UNITS, token)) {
      current += UNITS[token];
      used = true;
    }
  }
  return used ? total + current : 0;
}

export function extractAmount(input) {
  const text = normalize(input).toLowerCase();
  if (!text) return null;
  const candidates = [];
  const currencyHint = /(₹|\brs\.?\b|\brupees?\b|रुपय|रु\.)/i.test(text);

  for (const match of text.matchAll(/(?:₹|\brs\.?\b|\brupees?\b|रुपये?|रु\.?)\s*([\d,]+(?:\.\d+)?)(?![\d,])(?!\s*(?:minutes?|mins?|hours?|days?|मिनट|घंटे|दिन))/gi)) {
    const value = toNumber(match[1]);
    if (value !== null) candidates.push({ score: 12, value });
  }
  for (const match of text.matchAll(/\b([\d,]+(?:\.\d+)?)\s*(?:rupees?|rs\.?|रुपये?|रु\.?)/gi)) {
    const value = toNumber(match[1]);
    if (value !== null) candidates.push({ score: 11, value });
  }
  const numberPattern = '[\\d,]+(?:\\.\\d+)?';
  const scaleWithBoundary = `(?:${scalePattern})(?![\\p{L}\\p{M}])`;
  const amountPair = `${numberPattern}\\s*${scaleWithBoundary}`;
  const compoundPattern = new RegExp(
    `(?<![\\p{L}\\p{M}])(${amountPair}(?:\\s*(?:and|अंद|और)?\\s*${amountPair})+)`,
    'giu',
  );
  const pairPattern = new RegExp(`(${numberPattern})\\s*(${scalePattern})(?![\\p{L}\\p{M}])`, 'giu');
  for (const match of text.matchAll(compoundPattern)) {
    let total = 0;
    for (const pair of match[1].matchAll(pairPattern)) {
      const value = toNumber(pair[1]);
      if (value !== null) total += value * SCALES[pair[2].toLowerCase()];
    }
    if (total > 0) candidates.push({ score: 11, value: total });
  }
  for (const match of text.matchAll(new RegExp(`\\b(${numberPattern})\\s*${scaleWithBoundary}`, 'giu'))) {
    const value = toNumber(match[1]);
    const scaleMatch = match[0].match(new RegExp(`(${scalePattern})(?![\\p{L}\\p{M}])`, 'iu'));
    if (value !== null && scaleMatch) candidates.push({ score: 10, value: value * SCALES[scaleMatch[1].toLowerCase()] });
  }

  const tokens = text.split(/\s+/).map(cleanToken).filter(Boolean);
  let run = [];
  const flushRun = () => {
    if (!run.length) return;
    const value = wordsToValue(run);
    const countable = run.filter((token) => !CURRENCY_TOKENS.has(token) && !JOINERS.has(token));
    // "one two three four" is a spoken digit string (an OTP or PIN), not 10 rupees.
    const isDigitString = countable.length >= 3
      && countable.every((token) => Object.prototype.hasOwnProperty.call(UNITS, token) && UNITS[token] < 10);
    if (value > 0 && !isDigitString) {
      const hasScale = run.some((token) => SCALES[token]);
      candidates.push({ score: hasScale ? 9 : currencyHint ? 7 : 3, value });
    }
    run = [];
  };

  tokens.forEach((token, index) => {
    const looksTemporal = TIME_UNIT_TOKENS.has(tokens[index + 1] || '');
    if (/^\d[\d,]*(?:\.\d+)?$/.test(token)) {
      flushRun();
      const value = toNumber(token);
      if (value !== null && !looksTemporal && String(value).length < 9) {
        candidates.push({ score: currencyHint ? 6 : 2, value });
      }
    } else if (wordTokenSet.has(token)) {
      run.push(token);
    } else {
      flushRun();
    }
  });
  flushRun();

  if (!candidates.length) return null;
  candidates.sort((a, b) => b.score - a.score);
  const chosen = candidates[0].value;
  return Number.isInteger(chosen) ? chosen : Math.round(chosen * 100) / 100;
}

function istTimestamp(now, hours, minutes, meridiem, text) {
  const shifted = new Date(now.getTime() + 5.5 * 3_600_000);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth();
  const day = shifted.getUTCDate();
  let hour = hours % 24;
  if (meridiem === 'pm' && hours < 12) hour += 12;
  if (meridiem === 'am' && hours === 12) hour = 0;
  if (!meridiem && /sham|evening|रात|night|शाम/.test(text) && hours < 12) hour += 12;
  const utc = Date.UTC(year, month, day, hour - 5, minutes - 30);
  let stamp = new Date(utc);
  // Someone reporting "11:30 pm" at 3 am means last night, never a time in the future.
  if (stamp.getTime() > now.getTime() + 5 * 60_000) stamp = new Date(stamp.getTime() - 86_400_000);
  const displayHour = hour % 12 || 12;
  const suffix = hour >= 12 ? 'PM' : 'AM';
  return {
    label: `${displayHour}:${String(minutes).padStart(2, '0')} ${suffix} IST`,
    at: Number.isNaN(stamp.getTime()) ? null : stamp.toISOString(),
  };
}

const JUST_NOW_RE = word([JUST_NOW, 'right now', 'abhi', 'अभी']);
const YESTERDAY_RE = word([YESTERDAY, 'kal', 'कल']);
const TODAY_RE = word([TODAY, 'aaj', 'आज']);
const RELATIVE_SUFFIX_RE = word([AGO, 'पहले', 'pehle']);

const RELATIVE_UNITS = new Map([
  ['minute', 'minute'], ['minutes', 'minute'], ['min', 'minute'], ['mins', 'minute'],
  ['मिनट', 'minute'], ['मिंट', 'minute'],
  ['hour', 'hour'], ['hours', 'hour'], ['hr', 'hour'], ['hrs', 'hour'],
  ['ghanta', 'hour'], ['ghante', 'hour'], ['घंटा', 'hour'], ['घंटे', 'hour'],
  ['day', 'day'], ['days', 'day'], ['din', 'day'], ['दिन', 'day'],
]);
const RELATIVE_UNIT_RE = word([...RELATIVE_UNITS.keys()]);
const RELATIVE_RE = new RegExp(
  `(?<![\\p{L}\\p{N}])(\\d{1,4})\\s*(${RELATIVE_UNIT_RE.source})(?:\\s+${RELATIVE_SUFFIX_RE.source})?`,
  'iu',
);

export function extractTime(input, now = new Date()) {
  const text = normalize(input).toLowerCase();
  if (!text) return null;

  if (JUST_NOW_RE.test(text)) {
    return { label: JUST_NOW, at: now.toISOString() };
  }
  if (YESTERDAY_RE.test(text)) {
    return { label: YESTERDAY, at: new Date(now.getTime() - 86_400_000).toISOString() };
  }
  if (TODAY_RE.test(text) && !RELATIVE_SUFFIX_RE.test(text)) {
    return { label: TODAY, at: now.toISOString() };
  }

  const relative = RELATIVE_RE.exec(text);
  if (relative && RELATIVE_SUFFIX_RE.test(text)) {
    const amount = Number(relative[1]);
    const unit = RELATIVE_UNITS.get(relative[2].toLowerCase()) || 'minute';
    const ms = amount * (unit === 'day' ? 86_400_000 : unit === 'hour' ? 3_600_000 : 60_000);
    const label = `${amount} ${unit}${amount === 1 ? '' : 's'} ${AGO}`;
    return { label, at: new Date(now.getTime() - ms).toISOString() };
  }

  const colon = /(?:^|\s)(\d{1,2}):(\d{2})\s*(am|pm)?(?:\s|$)/i.exec(text);
  if (colon) {
    const hours = Number(colon[1]);
    const minutes = Number(colon[2]);
    if (hours > 23 || minutes > 59) return null;
    return istTimestamp(now, hours, minutes, (colon[3] || '').toLowerCase() || null, text);
  }
  const baje = /(?:^|\s)(\d{1,2})\s*(?:baje|बजे)(?:\s*(am|pm|subah|sham|सुबह|शाम))?(?:\s|$)/i.exec(text);
  if (baje) {
    const hours = Number(baje[1]);
    if (hours > 23) return null;
    const word = (baje[2] || '').toLowerCase();
    const meridiem = word === 'am' || word === 'subah' || word === 'सुबह' ? 'am'
      : word === 'pm' || word === 'sham' || word === 'शाम' ? 'pm'
        : null;
    return istTimestamp(now, hours, 0, meridiem, text);
  }
  return null;
}

const AADHAAR_WORDS = /aadhaar|aadhar|adhaar|आधार|आधारकार्ड/i;
const REF_WORDS = /ref|reference|upi|txn|transaction|ट्रांजैक्शन|रिफरेंस|रिफ/i;
const PHONE_WORDS = /\bphone(?!pe)\b|\bmobile\b|\bnumber\b|(?<!\p{L})फोन(?!पे)(?!\p{L})|(?<!\p{L})नंबर(?!\p{L})|(?<!\p{L})मोबाइल(?!\p{L})|\bscammer\b|\bfraudster\b|\bcaller\b|(?<!\p{L})ठग(?!\p{L})/iu;
const EMAIL_DOMAINS = /gmail|yahoo|outlook|hotmail|icloud|proton/i;

export function collapseDigitGroups(input) {
  return String(input).replace(/(?<=\d)[\s-]+(?=\d)/g, '');
}

function lastMatchEnd(text, pattern) {
  const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;
  let end = -1;
  for (const match of text.matchAll(new RegExp(pattern.source, flags))) end = match.index + match[0].length;
  return end;
}

export function scrubAadhaar(input = '') {
  const text = normalize(input);
  let changed = false;
  const cleaned = text.replace(/(?<!\d)(\d(?:[\s-]*\d){11})(?!\d)/g, (all, digits, offset) => {
    const start = offset + all.indexOf(digits);
    const context = text.slice(Math.max(0, start - 45), Math.min(text.length, start + digits.length + 45));
    if (!AADHAAR_WORDS.test(context)) return all;
    const before = text.slice(0, start);
    const aadhaarEnd = lastMatchEnd(before, AADHAAR_WORDS);
    const refEnd = lastMatchEnd(before, REF_WORDS);
    const aadhaarLabels = aadhaarEnd >= 0 && start - aadhaarEnd <= 12;
    const refLabels = refEnd > aadhaarEnd && start - refEnd <= 20;
    if (!aadhaarLabels && refLabels) return all;
    changed = true;
    return '[REDACTED]';
  });
  return { text: cleaned.trim(), changed };
}

export function extractIds(input) {
  const text = collapseDigitGroups(normalize(input).toLowerCase());
  const result = { ref: null, phone: null, upiId: null, discardedAadhaar: false };
  if (!text) return result;

  const upiMatch = text.match(/(?:^|\s)([a-z0-9._-]{2,})@([a-z0-9.-]{2,})(?:\s|$)/i);
  if (upiMatch && !EMAIL_DOMAINS.test(upiMatch[2])) {
    result.upiId = `${upiMatch[1]}@${upiMatch[2].replace(/[.,]$/, '')}`;
  }

  const candidates = [];
  for (const match of text.matchAll(/(?:^|\D)(\d{6,18})(?=\D|$)/g)) {
    const digits = match[1];
    const start = (match.index || 0) + match[0].indexOf(digits);
    const context = text.slice(Math.max(0, start - 45), Math.min(text.length, start + digits.length + 45));
    if (AADHAAR_WORDS.test(context)) {
      const before = text.slice(0, start);
      const aadhaarEnd = lastMatchEnd(before, AADHAAR_WORDS);
      const refEnd = lastMatchEnd(before, REF_WORDS);
      const aadhaarLabels = aadhaarEnd >= 0 && start - aadhaarEnd <= 12;
      const refLabels = refEnd > aadhaarEnd && start - refEnd <= 20;
      if (aadhaarLabels || !refLabels) {
        result.discardedAadhaar = true;
        continue;
      }
    }
    const nearRef = REF_WORDS.test(context);
    const nearPhone = PHONE_WORDS.test(context);
    let phoneCandidate = null;
    if (digits.length === 10 && /^[6-9]/.test(digits)) phoneCandidate = digits;
    else if (digits.length === 12 && digits.startsWith('91') && /^[6-9]/.test(digits[2])) {
      phoneCandidate = digits.slice(2);
    }
    if (phoneCandidate && (nearPhone || !nearRef)) {
      if (!result.phone) result.phone = phoneCandidate;
      continue;
    }
    if (digits.length >= 9 && digits.length <= 18) {
      candidates.push({ digits, score: (nearRef ? 4 : 0) + (nearPhone ? -2 : 0) + digits.length / 100 });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  if (candidates.length) result.ref = candidates[0].digits;
  return result;
}

const BANK_ALIASES = Object.freeze([
  { name: 'HDFC Bank', aliases: ['hdfc bank', 'hdfc', 'एचडीएफसी'] },
  { name: 'ICICI Bank', aliases: ['icici bank', 'icici', 'आईसीआईसीआई'] },
  { name: 'State Bank of India', aliases: ['state bank of india', 'sbi', 'एसबीआई', 'स्टेट बैंक'] },
  { name: 'Axis Bank', aliases: ['axis bank', 'axis', 'एक्सिस'] },
  { name: 'Kotak Mahindra Bank', aliases: ['kotak mahindra bank', 'kotak', 'कोटक'] },
  { name: 'Yes Bank', aliases: ['yes bank', 'yesbank', 'येस बैंक'] },
  { name: 'IndusInd Bank', aliases: ['indusind bank', 'indusind', 'इंडसइंड'] },
  { name: 'Bank of Baroda', aliases: ['bank of baroda', 'bob', 'बैंक ऑफ बड़ौदा'] },
  { name: 'Bank of India', aliases: ['bank of india', 'boi'] },
  { name: 'Canara Bank', aliases: ['canara bank', 'canara', 'कैनरा'] },
  { name: 'Punjab National Bank', aliases: ['punjab national bank', 'pnb', 'पीएनबी'] },
  { name: 'Union Bank of India', aliases: ['union bank of india', 'union bank', 'यूनियन बैंक'] },
  { name: 'IDFC First Bank', aliases: ['idfc first bank', 'idfc', 'आईडीएफसी'] },
  { name: 'Federal Bank', aliases: ['federal bank', 'federal', 'फेडरल बैंक'] },
  { name: 'Central Bank of India', aliases: ['central bank of india', 'central bank'] },
  { name: 'Indian Bank', aliases: ['indian bank'] },
  { name: 'Indian Overseas Bank', aliases: ['indian overseas bank', 'iob'] },
  { name: 'UCO Bank', aliases: ['uco bank', 'uco'] },
  { name: 'Bank of Maharashtra', aliases: ['bank of maharashtra'] },
  { name: 'Punjab and Sind Bank', aliases: ['punjab and sind bank', 'punjab & sind bank', 'psb'] },
  { name: 'Jammu and Kashmir Bank', aliases: ['jammu and kashmir bank', 'j&k bank'] },
  { name: 'Karnataka Bank', aliases: ['karnataka bank'] },
  { name: 'Karur Vysya Bank', aliases: ['karur vysya bank'] },
  { name: 'RBL Bank', aliases: ['rbl bank', 'rbl'] },
  { name: 'DCB Bank', aliases: ['dcb bank', 'dcb'] },
  { name: 'City Union Bank', aliases: ['city union bank'] },
  { name: 'South Indian Bank', aliases: ['south indian bank'] },
  { name: 'AU Small Finance Bank', aliases: ['au small finance bank', 'au bank'] },
  { name: 'Equitas Small Finance Bank', aliases: ['equitas small finance bank', 'equitas'] },
  { name: 'ESAF Small Finance Bank', aliases: ['esaf small finance bank', 'esaf'] },
  { name: 'Ujjivan Small Finance Bank', aliases: ['ujjivan small finance bank', 'ujjivan'] },
  { name: 'PhonePe', aliases: ['phonepe', 'फोनपे', 'फोन पे'] },
  { name: 'Paytm', aliases: ['paytm', 'पेटीएम'] },
  { name: 'Google Pay', aliases: ['google pay', 'gpay', 'जीपे', 'गूगल पे'] },
  { name: 'BHIM', aliases: ['bhim', 'भीम'] },
  { name: 'Amazon Pay', aliases: ['amazon pay', 'अमेजन पे'] },
  { name: 'MobiKwik', aliases: ['mobikwik', 'mobiwik'] },
  { name: 'Freecharge', aliases: ['freecharge'] },
  { name: 'CRED', aliases: ['cred'] },
  { name: 'Razorpay', aliases: ['razorpay'] },
  { name: 'BharatPe', aliases: ['bharatpe'] },
  { name: 'Samsung Pay', aliases: ['samsung pay'] },
  { name: 'Airtel Payments Bank', aliases: ['airtel payments bank', 'airtel payment bank', 'airtel bank'] },
]);

const ALIAS_LOOKUP = BANK_ALIASES.flatMap((bank) =>
  bank.aliases.map((alias) => ({ name: bank.name, alias: alias.toLowerCase(), length: alias.length })),
).sort((a, b) => b.length - a.length);

const UPI_HANDLE_PATTERN = /[\p{L}\p{N}._-]+@[\p{L}\p{N}.-]+/giu;

function stripUpiHandles(text) {
  return text.replace(UPI_HANDLE_PATTERN, ' ');
}

export function detectBank(input) {
  const text = stripUpiHandles(normalize(input).toLowerCase());
  if (!text) return null;
  const matches = ALIAS_LOOKUP
    .map((entry) => {
      const index = aliasIndex(text, entry.alias);
      return index < 0 ? null : { ...entry, index, score: -index + entry.length / 1000 };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score);
  return matches.length ? matches[0].name : null;
}

export function detectScamType(input) {
  const text = normalize(input).toLowerCase();
  if (!text) return 'other';
  if (/digital arrest|डिजिटल गिरफ्तारी|arrest warrant|police ne call kiya|पुलिस ने फोन/.test(text)) return 'digital_arrest';
  if (/\bkyc\b|केवाईसी|kyc verification|account block|खाता बंद|account will be blocked/.test(text)) return 'kyc';
  if (/investment|निवेश|mutual fund|शेयर|stock trading|high returns|ज़्यादा रिटर्न/.test(text)) return 'investment';
  if (/collect request|collection request|कलेक्ट रिक्वेस्ट|approve request|request approve|upi collect/.test(text)) return 'collect_request';
  return 'other';
}

// A spoken OTP is often separated from its number by filler words. This pass
// runs before the card pattern, but skips currency-attached numbers so an
// amount like "5000 rupees" is not mistaken for a secret.
const looseOtp = /((?<![\p{L}\p{M}])(?:otp|one time password|ओटीपी)(?![\p{L}\p{M}])[^\d]{0,40}?)(?<![\p{L}\p{M}])(\d(?:[\s-]*\d){2,11})(?!\d)(?!\s*(?:₹|rs\.?|rupees?|रुपये?|रु\.?))/giu;

const DIGIT_WORD = '(?:zero|one|two|three|four|five|six|seven|eight|nine|shunya|ek|do|teen|chaar|char|paanch|panch|chhe|chheh|saat|aath|nau|शून्य|एक|दो|तीन|चार|पाँच|पांच|छह|सात|आठ|नौ)';
const spokenSecret = new RegExp(
  `((?<![\\p{L}\\p{M}])(?:otp|pin|cvv|passcode|password|(?<!\\bpin\\s)code|ओटीपी|पिन|सीवीवी|(?<!पिन\\s)कोड)(?![\\p{L}\\p{M}])[^\\d]{0,30}?)(?<![\\p{L}\\p{M}])(?:${DIGIT_WORD}(?:\\s+|$)){3,12}`,
  'giu',
);

export function redact(input = '') {
  let text = normalize(input);
  let changed = false;
  const warnings = [];
  const otpPattern = /(^|[\s,;:])(otp|one time password|verification code|passcode|password|(?<!\bpin\s)code|pin|cvv|ओटीपी|(?<!पिन\s)कोड|पासवर्ड|पिन|सीवीवी)([\s:=]*(?:is|है)?[\s:=]*)(\d(?:[\s-]*\d){2,11})(?!\d)(?!\s*(?:₹|rs\.?|rupees?|रुपये?|रु\.?))/gi;
  text = text.replace(otpPattern, (_all, prefix, keyword) => {
    changed = true;
    return `${prefix}${keyword} [REDACTED]`;
  });
  text = text.replace(looseOtp, (all, prefix) => {
    if (/[.!?]|\b(?:ref|reference|upi|txn|transaction|pin|cvv|card)\b/i.test(prefix)) return all;
    changed = true;
    return `${prefix}[REDACTED]`;
  });

  text = text.replace(spokenSecret, (all, prefix) => {
    if (/[.!?]/.test(prefix)) return all;
    changed = true;
    return `${prefix}[REDACTED]`;
  });

  const cardWords = /\b(card|credit|debit|atm|कार्ड)\b/i.test(text);
  const cardPattern = cardWords ? /\b\d(?:[ -]?\d){12,18}\b/g : /\b\d(?:[ -]?\d){15}\b/g;
  text = text.replace(cardPattern, () => {
    changed = true;
    return '[REDACTED]';
  });
  if (changed) warnings.push('sensitive_removed');
  return { text: text.trim(), changed, warnings };
}

export function extractFacts(input, { now = new Date() } = {}) {
  const safe = redact(input);
  const beforeScrub = extractIds(safe.text);
  const scrubbed = beforeScrub.discardedAadhaar ? scrubAadhaar(safe.text) : { text: safe.text, changed: false };
  const text = scrubbed.text;
  const ids = extractIds(text);
  const fields = {
    amount: extractAmount(text),
    when: extractTime(text, now),
    bank: detectBank(text),
    ref: ids.ref,
    scammer: ids.upiId || ids.phone || null,
    scamType: detectScamType(text),
  };
  const warnings = [...safe.warnings];
  if (beforeScrub.discardedAadhaar || scrubbed.changed) warnings.push('aadhaar_ignored');
  return {
    fields,
    warnings,
    redacted: safe.changed || scrubbed.changed,
    safeText: text,
    evidence: { upiId: ids.upiId, phone: ids.phone },
  };
}

export function mergeFields(current, incoming) {
  const next = { ...current };
  for (const key of FIELD_ORDER) {
    if (incoming[key] !== null && incoming[key] !== undefined && incoming[key] !== '') {
      next[key] = incoming[key];
    }
  }
  if (incoming.scamType && incoming.scamType !== 'other') next.scamType = incoming.scamType;
  return next;
}

export function firstMissing(fields) {
  return FIELD_ORDER.find((key) => fields[key] === null || fields[key] === undefined || fields[key] === '') || null;
}
