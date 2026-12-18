/**
 * Active ISO 4217 currency catalogue shared by the server (validation) and the
 * client (searchable currency picker and formatting).
 *
 * Each entry carries the country/region name, currency name, ISO code, symbol
 * and a decorative flag emoji. Currency code, name and country remain the
 * primary identifiers and all of them are searchable in the picker.
 */

export interface CurrencyInfo {
  /** Three-letter ISO 4217 code, always upper-case. */
  code: string;
  /** Country or region the currency belongs to (display/search label). */
  country: string;
  /** Human-readable currency name. */
  name: string;
  /** Symbol shown next to amounts and in the picker. */
  symbol: string;
  /** Decorative regional-indicator flag (never the sole identifier). */
  flag: string;
  /** Number of minor-unit decimal places (0, 2 or 3 for active currencies). */
  decimals: number;
}

export const DEFAULT_CURRENCY = 'USD';

type CurrencySeed = readonly [
  code: string,
  country: string,
  symbol: string,
  flag: string,
];

/**
 * Active circulating currencies plus the active ISO 4217 fund/unit codes.
 * Withdrawn codes (CUC, HRK, SLL, ZWL) are intentionally omitted.
 */
const CURRENCY_SEEDS: readonly CurrencySeed[] = [
  ['AED', 'United Arab Emirates', 'د.إ', '🇦🇪'],
  ['AFN', 'Afghanistan', '؋', '🇦🇫'],
  ['ALL', 'Albania', 'L', '🇦🇱'],
  ['AMD', 'Armenia', '֏', '🇦🇲'],
  ['ANG', 'Curaçao & Sint Maarten', 'ƒ', '🇨🇼'],
  ['AOA', 'Angola', 'Kz', '🇦🇴'],
  ['ARS', 'Argentina', '$', '🇦🇷'],
  ['AUD', 'Australia', 'A$', '🇦🇺'],
  ['AWG', 'Aruba', 'ƒ', '🇦🇼'],
  ['AZN', 'Azerbaijan', '₼', '🇦🇿'],
  ['BAM', 'Bosnia and Herzegovina', 'KM', '🇧🇦'],
  ['BBD', 'Barbados', '$', '🇧🇧'],
  ['BDT', 'Bangladesh', '৳', '🇧🇩'],
  ['BGN', 'Bulgaria', 'лв', '🇧🇬'],
  ['BHD', 'Bahrain', '.د.ب', '🇧🇭'],
  ['BIF', 'Burundi', 'FBu', '🇧🇮'],
  ['BMD', 'Bermuda', '$', '🇧🇲'],
  ['BND', 'Brunei', '$', '🇧🇳'],
  ['BOB', 'Bolivia', 'Bs', '🇧🇴'],
  ['BRL', 'Brazil', 'R$', '🇧🇷'],
  ['BSD', 'Bahamas', '$', '🇧🇸'],
  ['BTN', 'Bhutan', 'Nu.', '🇧🇹'],
  ['BWP', 'Botswana', 'P', '🇧🇼'],
  ['BYN', 'Belarus', 'Br', '🇧🇾'],
  ['BZD', 'Belize', '$', '🇧🇿'],
  ['CAD', 'Canada', '$', '🇨🇦'],
  ['CDF', 'DR Congo', 'FC', '🇨🇩'],
  ['CHF', 'Switzerland', 'CHF', '🇨🇭'],
  ['CLP', 'Chile', '$', '🇨🇱'],
  ['CNY', 'China', '¥', '🇨🇳'],
  ['COP', 'Colombia', '$', '🇨🇴'],
  ['CRC', 'Costa Rica', '₡', '🇨🇷'],
  ['CUP', 'Cuba', '$', '🇨🇺'],
  ['CVE', 'Cape Verde', '$', '🇨🇻'],
  ['CZK', 'Czechia', 'Kč', '🇨🇿'],
  ['DJF', 'Djibouti', 'Fdj', '🇩🇯'],
  ['DKK', 'Denmark', 'kr', '🇩🇰'],
  ['DOP', 'Dominican Republic', '$', '🇩🇴'],
  ['DZD', 'Algeria', 'دج', '🇩🇿'],
  ['EGP', 'Egypt', 'E£', '🇪🇬'],
  ['ERN', 'Eritrea', 'Nfk', '🇪🇷'],
  ['ETB', 'Ethiopia', 'Br', '🇪🇹'],
  ['EUR', 'Eurozone', '€', '🇪🇺'],
  ['FJD', 'Fiji', '$', '🇫🇯'],
  ['FKP', 'Falkland Islands', '£', '🇫🇰'],
  ['GBP', 'United Kingdom', '£', '🇬🇧'],
  ['GEL', 'Georgia', '₾', '🇬🇪'],
  ['GHS', 'Ghana', '₵', '🇬🇭'],
  ['GIP', 'Gibraltar', '£', '🇬🇮'],
  ['GMD', 'Gambia', 'D', '🇬🇲'],
  ['GNF', 'Guinea', 'FG', '🇬🇳'],
  ['GTQ', 'Guatemala', 'Q', '🇬🇹'],
  ['GYD', 'Guyana', '$', '🇬🇾'],
  ['HKD', 'Hong Kong', 'HK$', '🇭🇰'],
  ['HNL', 'Honduras', 'L', '🇭🇳'],
  ['HTG', 'Haiti', 'G', '🇭🇹'],
  ['HUF', 'Hungary', 'Ft', '🇭🇺'],
  ['IDR', 'Indonesia', 'Rp', '🇮🇩'],
  ['ILS', 'Israel', '₪', '🇮🇱'],
  ['INR', 'India', '₹', '🇮🇳'],
  ['IQD', 'Iraq', 'ع.د', '🇮🇶'],
  ['IRR', 'Iran', '﷼', '🇮🇷'],
  ['ISK', 'Iceland', 'kr', '🇮🇸'],
  ['JMD', 'Jamaica', '$', '🇯🇲'],
  ['JOD', 'Jordan', 'د.ا', '🇯🇴'],
  ['JPY', 'Japan', '¥', '🇯🇵'],
  ['KES', 'Kenya', 'KSh', '🇰🇪'],
  ['KGS', 'Kyrgyzstan', 'сом', '🇰🇬'],
  ['KHR', 'Cambodia', '៛', '🇰🇭'],
  ['KMF', 'Comoros', 'CF', '🇰🇲'],
  ['KPW', 'North Korea', '₩', '🇰🇵'],
  ['KRW', 'South Korea', '₩', '🇰🇷'],
  ['KWD', 'Kuwait', 'د.ك', '🇰🇼'],
  ['KYD', 'Cayman Islands', '$', '🇰🇾'],
  ['KZT', 'Kazakhstan', '₸', '🇰🇿'],
  ['LAK', 'Laos', '₭', '🇱🇦'],
  ['LBP', 'Lebanon', 'ل.ل', '🇱🇧'],
  ['LKR', 'Sri Lanka', 'Rs', '🇱🇰'],
  ['LRD', 'Liberia', '$', '🇱🇷'],
  ['LSL', 'Lesotho', 'L', '🇱🇸'],
  ['LYD', 'Libya', 'ل.د', '🇱🇾'],
  ['MAD', 'Morocco', 'د.م.', '🇲🇦'],
  ['MDL', 'Moldova', 'L', '🇲🇩'],
  ['MGA', 'Madagascar', 'Ar', '🇲🇬'],
  ['MKD', 'North Macedonia', 'ден', '🇲🇰'],
  ['MMK', 'Myanmar', 'K', '🇲🇲'],
  ['MNT', 'Mongolia', '₮', '🇲🇳'],
  ['MOP', 'Macao', 'MOP$', '🇲🇴'],
  ['MRU', 'Mauritania', 'UM', '🇲🇷'],
  ['MUR', 'Mauritius', '₨', '🇲🇺'],
  ['MVR', 'Maldives', 'Rf', '🇲🇻'],
  ['MWK', 'Malawi', 'MK', '🇲🇼'],
  ['MXN', 'Mexico', '$', '🇲🇽'],
  ['MYR', 'Malaysia', 'RM', '🇲🇾'],
  ['MZN', 'Mozambique', 'MT', '🇲🇿'],
  ['NAD', 'Namibia', '$', '🇳🇦'],
  ['NGN', 'Nigeria', '₦', '🇳🇬'],
  ['NIO', 'Nicaragua', 'C$', '🇳🇮'],
  ['NOK', 'Norway', 'kr', '🇳🇴'],
  ['NPR', 'Nepal', 'Rs', '🇳🇵'],
  ['NZD', 'New Zealand', '$', '🇳🇿'],
  ['OMR', 'Oman', '﷼', '🇴🇲'],
  ['PAB', 'Panama', 'B/.', '🇵🇦'],
  ['PEN', 'Peru', 'S/', '🇵🇪'],
  ['PGK', 'Papua New Guinea', 'K', '🇵🇬'],
  ['PHP', 'Philippines', '₱', '🇵🇭'],
  ['PKR', 'Pakistan', '₨', '🇵🇰'],
  ['PLN', 'Poland', 'zł', '🇵🇱'],
  ['PYG', 'Paraguay', '₲', '🇵🇾'],
  ['QAR', 'Qatar', '﷼', '🇶🇦'],
  ['RON', 'Romania', 'lei', '🇷🇴'],
  ['RSD', 'Serbia', 'дин', '🇷🇸'],
  ['RUB', 'Russia', '₽', '🇷🇺'],
  ['RWF', 'Rwanda', 'FRw', '🇷🇼'],
  ['SAR', 'Saudi Arabia', '﷼', '🇸🇦'],
  ['SBD', 'Solomon Islands', '$', '🇸🇧'],
  ['SCR', 'Seychelles', '₨', '🇸🇨'],
  ['SDG', 'Sudan', 'ج.س.', '🇸🇩'],
  ['SEK', 'Sweden', 'kr', '🇸🇪'],
  ['SGD', 'Singapore', '$', '🇸🇬'],
  ['SHP', 'Saint Helena', '£', '🇸🇭'],
  ['SLE', 'Sierra Leone', 'Le', '🇸🇱'],
  ['SOS', 'Somalia', 'Sh', '🇸🇴'],
  ['SRD', 'Suriname', '$', '🇸🇷'],
  ['SSP', 'South Sudan', '£', '🇸🇸'],
  ['STN', 'São Tomé & Príncipe', 'Db', '🇸🇹'],
  ['SVC', 'El Salvador', '₡', '🇸🇻'],
  ['SYP', 'Syria', '£S', '🇸🇾'],
  ['SZL', 'Eswatini', 'E', '🇸🇿'],
  ['THB', 'Thailand', '฿', '🇹🇭'],
  ['TJS', 'Tajikistan', 'ЅМ', '🇹🇯'],
  ['TMT', 'Turkmenistan', 'm', '🇹🇲'],
  ['TND', 'Tunisia', 'د.ت', '🇹🇳'],
  ['TOP', 'Tonga', 'T$', '🇹🇴'],
  ['TRY', 'Türkiye', '₺', '🇹🇷'],
  ['TTD', 'Trinidad & Tobago', '$', '🇹🇹'],
  ['TWD', 'Taiwan', 'NT$', '🇹🇼'],
  ['TZS', 'Tanzania', 'TSh', '🇹🇿'],
  ['UAH', 'Ukraine', '₴', '🇺🇦'],
  ['UGX', 'Uganda', 'USh', '🇺🇬'],
  ['USD', 'United States', '$', '🇺🇸'],
  ['UYU', 'Uruguay', '$U', '🇺🇾'],
  ['UZS', 'Uzbekistan', "so'm", '🇺🇿'],
  ['VES', 'Venezuela', 'Bs.S', '🇻🇪'],
  ['VND', 'Vietnam', '₫', '🇻🇳'],
  ['VUV', 'Vanuatu', 'VT', '🇻🇺'],
  ['WST', 'Samoa', 'T', '🇼🇸'],
  ['XAF', 'Central African Economic Community', 'FCFA', '🌍'],
  ['XCD', 'Eastern Caribbean States', 'EC$', '🌍'],
  ['XCG', 'Caribbean Guilder', 'ƒ', '🇨🇼'],
  ['XDR', 'IMF Special Drawing Rights', 'SDR', '🌍'],
  ['XOF', 'West African Economic Union', 'CFA', '🌍'],
  ['XPF', 'French Pacific Territories', '₣', '🇵🇫'],
  ['XSU', 'ALBA (Sucre)', 'Sucre', '🌎'],
  ['YER', 'Yemen', '﷼', '🇾🇪'],
  ['ZAR', 'South Africa', 'R', '🇿🇦'],
  ['ZMW', 'Zambia', 'ZK', '🇿🇲'],
  ['ZWG', 'Zimbabwe', 'ZiG', '🇿🇼'],
];

const currencyNames = (() => {
  try {
    return new Intl.DisplayNames(['en'], { type: 'currency' });
  } catch {
    return null;
  }
})();

function resolveDecimals(code: string): number {
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions()
      .maximumFractionDigits ?? 2;
  } catch {
    return 2;
  }
}

export const CURRENCIES: readonly CurrencyInfo[] = CURRENCY_SEEDS.map(
  ([code, country, symbol, flag]) => ({
    code,
    country,
    name: currencyNames?.of(code) ?? code,
    symbol,
    flag,
    decimals: resolveDecimals(code),
  }),
).sort((a, b) => a.country.localeCompare(b.country) || a.code.localeCompare(b.code));

const CURRENCY_BY_CODE = new Map(CURRENCIES.map((currency) => [currency.code, currency]));

/** True when the code is an active currency in the supported catalogue. */
export function isSupportedCurrency(code: string | null | undefined): boolean {
  return typeof code === 'string' && CURRENCY_BY_CODE.has(code.trim().toUpperCase());
}

/** Look up a currency by its ISO code, or `undefined` when unknown. */
export function getCurrencyInfo(code: string | null | undefined): CurrencyInfo | undefined {
  if (typeof code !== 'string') return undefined;
  return CURRENCY_BY_CODE.get(code.trim().toUpperCase());
}

/** Normalise a supported code to upper-case, falling back to `DEFAULT_CURRENCY`. */
export function resolveCurrencyCode(code: string | null | undefined): string {
  const normalized = typeof code === 'string' ? code.trim().toUpperCase() : '';
  return CURRENCY_BY_CODE.has(normalized) ? normalized : DEFAULT_CURRENCY;
}
