import { t } from './shared/strings.js';

const ADVICE_KEYS = Object.freeze({
  kyc: 'adviceKyc',
  collect_request: 'adviceCollect',
  digital_arrest: 'adviceArrest',
  investment: 'adviceInvestment',
  other: 'adviceOther',
});

export function getAdvice(scamType, lang = 'en') {
  const key = ADVICE_KEYS[scamType] || 'adviceOther';
  return {
    sentence: t(lang, key),
    firstAction: t(lang, 'firstAction'),
  };
}

export default getAdvice;
