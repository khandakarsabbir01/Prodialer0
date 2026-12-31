export interface CountryDialCode {
  code: string;
  iso: string;
  name: string;
  flag: string;
}

// Comprehensive worldwide ITU-T E.164 country & territory calling codes
export const COUNTRY_CODES: CountryDialCode[] = [
  { code: '+880', iso: 'BD', name: 'Bangladesh', flag: '🇧🇩' },
  { code: '+91', iso: 'IN', name: 'India', flag: '🇮🇳' },
  { code: '+92', iso: 'PK', name: 'Pakistan', flag: '🇵🇰' },
  { code: '+977', iso: 'NP', name: 'Nepal', flag: '🇳🇵' },
  { code: '+94', iso: 'LK', name: 'Sri Lanka', flag: '🇱🇰' },
  { code: '+975', iso: 'BT', name: 'Bhutan', flag: '🇧🇹' },
  { code: '+960', iso: 'MV', name: 'Maldives', flag: '🇲🇻' },
  { code: '+93', iso: 'AF', name: 'Afghanistan', flag: '🇦🇫' },
  { code: '+1', iso: 'US', name: 'United States', flag: '🇺🇸' },
  { code: '+1', iso: 'CA', name: 'Canada', flag: '🇨🇦' },
  { code: '+44', iso: 'GB', name: 'United Kingdom', flag: '🇬🇧' },
  { code: '+966', iso: 'SA', name: 'Saudi Arabia', flag: '🇸🇦' },
  { code: '+971', iso: 'AE', name: 'United Arab Emirates', flag: '🇦🇪' },
  { code: '+974', iso: 'QA', name: 'Qatar', flag: '🇶🇦' },
  { code: '+965', iso: 'KW', name: 'Kuwait', flag: '🇰🇼' },
  { code: '+968', iso: 'OM', name: 'Oman', flag: '🇴🇲' },
  { code: '+973', iso: 'BH', name: 'Bahrain', flag: '🇧🇭' },
  { code: '+60', iso: 'MY', name: 'Malaysia', flag: '🇲🇾' },
  { code: '+65', iso: 'SG', name: 'Singapore', flag: '🇸🇬' },
  { code: '+66', iso: 'TH', name: 'Thailand', flag: '🇹🇭' },
  { code: '+62', iso: 'ID', name: 'Indonesia', flag: '🇮🇩' },
  { code: '+63', iso: 'PH', name: 'Philippines', flag: '🇵🇭' },
  { code: '+84', iso: 'VN', name: 'Vietnam', flag: '🇻🇳' },
  { code: '+95', iso: 'MM', name: 'Myanmar', flag: '🇲🇲' },
  { code: '+855', iso: 'KH', name: 'Cambodia', flag: '🇰🇭' },
  { code: '+856', iso: 'LA', name: 'Laos', flag: '🇱🇦' },
  { code: '+673', iso: 'BN', name: 'Brunei', flag: '🇧🇳' },
  { code: '+670', iso: 'TL', name: 'Timor-Leste', flag: '🇹🇱' },
  { code: '+86', iso: 'CN', name: 'China', flag: '🇨🇳' },
  { code: '+852', iso: 'HK', name: 'Hong Kong', flag: '🇭🇰' },
  { code: '+853', iso: 'MO', name: 'Macau', flag: '🇲🇴' },
  { code: '+886', iso: 'TW', name: 'Taiwan', flag: '🇹🇼' },
  { code: '+81', iso: 'JP', name: 'Japan', flag: '🇯🇵' },
  { code: '+82', iso: 'KR', name: 'South Korea', flag: '🇰🇷' },
  { code: '+850', iso: 'KP', name: 'North Korea', flag: '🇰🇵' },
  { code: '+976', iso: 'MN', name: 'Mongolia', flag: '🇲🇳' },
  { code: '+61', iso: 'AU', name: 'Australia', flag: '🇦🇺' },
  { code: '+64', iso: 'NZ', name: 'New Zealand', flag: '🇳🇿' },
  { code: '+90', iso: 'TR', name: 'Turkey', flag: '🇹🇷' },
  { code: '+98', iso: 'IR', name: 'Iran', flag: '🇮🇷' },
  { code: '+964', iso: 'IQ', name: 'Iraq', flag: '🇮🇶' },
  { code: '+962', iso: 'JO', name: 'Jordan', flag: '🇯🇴' },
  { code: '+961', iso: 'LB', name: 'Lebanon', flag: '🇱🇧' },
  { code: '+963', iso: 'SY', name: 'Syria', flag: '🇸🇾' },
  { code: '+967', iso: 'YE', name: 'Yemen', flag: '🇾🇪' },
  { code: '+970', iso: 'PS', name: 'Palestine', flag: '🇵🇸' },
  { code: '+972', iso: 'IL', name: 'Israel', flag: '🇮🇱' },
  { code: '+20', iso: 'EG', name: 'Egypt', flag: '🇪🇬' },
  { code: '+218', iso: 'LY', name: 'Libya', flag: '🇱🇾' },
  { code: '+216', iso: 'TN', name: 'Tunisia', flag: '🇹🇳' },
  { code: '+213', iso: 'DZ', name: 'Algeria', flag: '🇩🇿' },
  { code: '+212', iso: 'MA', name: 'Morocco', flag: '🇲🇦' },
  { code: '+249', iso: 'SD', name: 'Sudan', flag: '🇸🇩' },
  { code: '+211', iso: 'SS', name: 'South Sudan', flag: '🇸🇸' },
  { code: '+27', iso: 'ZA', name: 'South Africa', flag: '🇿🇦' },
  { code: '+234', iso: 'NG', name: 'Nigeria', flag: '🇳🇬' },
  { code: '+254', iso: 'KE', name: 'Kenya', flag: '🇰🇪' },
  { code: '+255', iso: 'TZ', name: 'Tanzania', flag: '🇹🇿' },
  { code: '+256', iso: 'UG', name: 'Uganda', flag: '🇺🇬' },
  { code: '+251', iso: 'ET', name: 'Ethiopia', flag: '🇪🇹' },
  { code: '+233', iso: 'GH', name: 'Ghana', flag: '🇬🇭' },
  { code: '+237', iso: 'CM', name: 'Cameroon', flag: '🇨🇲' },
  { code: '+225', iso: 'CI', name: "Côte d'Ivoire", flag: '🇨🇮' },
  { code: '+221', iso: 'SN', name: 'Senegal', flag: '🇸🇳' },
  { code: '+223', iso: 'ML', name: 'Mali', flag: '🇲🇱' },
  { code: '+224', iso: 'GN', name: 'Guinea', flag: '🇬🇳' },
  { code: '+226', iso: 'BF', name: 'Burkina Faso', flag: '🇧🇫' },
  { code: '+227', iso: 'NE', name: 'Niger', flag: '🇳🇪' },
  { code: '+228', iso: 'TG', name: 'Togo', flag: '🇹🇬' },
  { code: '+229', iso: 'BJ', name: 'Benin', flag: '🇧🇯' },
  { code: '+230', iso: 'MU', name: 'Mauritius', flag: '🇲🇺' },
  { code: '+231', iso: 'LR', name: 'Liberia', flag: '🇱🇷' },
  { code: '+232', iso: 'SL', name: 'Sierra Leone', flag: '🇸🇱' },
  { code: '+235', iso: 'TD', name: 'Chad', flag: '🇹🇩' },
  { code: '+236', iso: 'CF', name: 'Central African Republic', flag: '🇨🇫' },
  { code: '+238', iso: 'CV', name: 'Cabo Verde', flag: '🇨🇻' },
  { code: '+239', iso: 'ST', name: 'São Tomé and Príncipe', flag: '🇸🇹' },
  { code: '+240', iso: 'GQ', name: 'Equatorial Guinea', flag: '🇬🇶' },
  { code: '+241', iso: 'GA', name: 'Gabon', flag: '🇬🇦' },
  { code: '+242', iso: 'CG', name: 'Republic of the Congo', flag: '🇨🇬' },
  { code: '+243', iso: 'CD', name: 'DR Congo', flag: '🇨🇩' },
  { code: '+244', iso: 'AO', name: 'Angola', flag: '🇦🇴' },
  { code: '+245', iso: 'GW', name: 'Guinea-Bissau', flag: '🇬🇼' },
  { code: '+248', iso: 'SC', name: 'Seychelles', flag: '🇸🇨' },
  { code: '+250', iso: 'RW', name: 'Rwanda', flag: '🇷🇼' },
  { code: '+252', iso: 'SO', name: 'Somalia', flag: '🇸🇴' },
  { code: '+253', iso: 'DJ', name: 'Djibouti', flag: '🇩🇯' },
  { code: '+257', iso: 'BI', name: 'Burundi', flag: '🇧🇮' },
  { code: '+258', iso: 'MZ', name: 'Mozambique', flag: '🇲🇿' },
  { code: '+260', iso: 'ZM', name: 'Zambia', flag: '🇿🇲' },
  { code: '+261', iso: 'MG', name: 'Madagascar', flag: '🇲🇬' },
  { code: '+262', iso: 'RE', name: 'Réunion', flag: '🇷🇪' },
  { code: '+263', iso: 'ZW', name: 'Zimbabwe', flag: '🇿🇼' },
  { code: '+264', iso: 'NA', name: 'Namibia', flag: '🇳🇦' },
  { code: '+265', iso: 'MW', name: 'Malawi', flag: '🇲🇼' },
  { code: '+266', iso: 'LS', name: 'Lesotho', flag: '🇱🇸' },
  { code: '+267', iso: 'BW', name: 'Botswana', flag: '🇧🇼' },
  { code: '+268', iso: 'SZ', name: 'Eswatini', flag: '🇸🇿' },
  { code: '+269', iso: 'KM', name: 'Comoros', flag: '🇰🇲' },
  { code: '+220', iso: 'GM', name: 'Gambia', flag: '🇬🇲' },
  { code: '+222', iso: 'MR', name: 'Mauritania', flag: '🇲🇷' },
  { code: '+291', iso: 'ER', name: 'Eritrea', flag: '🇪🇷' },
  { code: '+49', iso: 'DE', name: 'Germany', flag: '🇩🇪' },
  { code: '+33', iso: 'FR', name: 'France', flag: '🇫🇷' },
  { code: '+39', iso: 'IT', name: 'Italy', flag: '🇮🇹' },
  { code: '+34', iso: 'ES', name: 'Spain', flag: '🇪🇸' },
  { code: '+351', iso: 'PT', name: 'Portugal', flag: '🇵🇹' },
  { code: '+31', iso: 'NL', name: 'Netherlands', flag: '🇳🇱' },
  { code: '+32', iso: 'BE', name: 'Belgium', flag: '🇧🇪' },
  { code: '+41', iso: 'CH', name: 'Switzerland', flag: '🇨🇭' },
  { code: '+43', iso: 'AT', name: 'Austria', flag: '🇦🇹' },
  { code: '+46', iso: 'SE', name: 'Sweden', flag: '🇸🇪' },
  { code: '+47', iso: 'NO', name: 'Norway', flag: '🇳🇴' },
  { code: '+45', iso: 'DK', name: 'Denmark', flag: '🇩🇰' },
  { code: '+358', iso: 'FI', name: 'Finland', flag: '🇫🇮' },
  { code: '+354', iso: 'IS', name: 'Iceland', flag: '🇮🇸' },
  { code: '+353', iso: 'IE', name: 'Ireland', flag: '🇮🇪' },
  { code: '+48', iso: 'PL', name: 'Poland', flag: '🇵🇱' },
  { code: '+420', iso: 'CZ', name: 'Czechia', flag: '🇨🇿' },
  { code: '+421', iso: 'SK', name: 'Slovakia', flag: '🇸🇰' },
  { code: '+36', iso: 'HU', name: 'Hungary', flag: '🇭🇺' },
  { code: '+40', iso: 'RO', name: 'Romania', flag: '🇷🇴' },
  { code: '+359', iso: 'BG', name: 'Bulgaria', flag: '🇧🇬' },
  { code: '+30', iso: 'GR', name: 'Greece', flag: '🇬🇷' },
  { code: '+357', iso: 'CY', name: 'Cyprus', flag: '🇨🇾' },
  { code: '+356', iso: 'MT', name: 'Malta', flag: '🇲🇹' },
  { code: '+352', iso: 'LU', name: 'Luxembourg', flag: '🇱🇺' },
  { code: '+377', iso: 'MC', name: 'Monaco', flag: '🇲🇨' },
  { code: '+376', iso: 'AD', name: 'Andorra', flag: '🇦🇩' },
  { code: '+378', iso: 'SM', name: 'San Marino', flag: '🇸🇲' },
  { code: '+379', iso: 'VA', name: 'Vatican City', flag: '🇻🇦' },
  { code: '+423', iso: 'LI', name: 'Liechtenstein', flag: '🇱🇮' },
  { code: '+350', iso: 'GI', name: 'Gibraltar', flag: '🇬🇮' },
  { code: '+380', iso: 'UA', name: 'Ukraine', flag: '🇺🇦' },
  { code: '+7', iso: 'RU', name: 'Russia', flag: '🇷🇺' },
  { code: '+7', iso: 'KZ', name: 'Kazakhstan', flag: '🇰🇿' },
  { code: '+375', iso: 'BY', name: 'Belarus', flag: '🇧🇾' },
  { code: '+373', iso: 'MD', name: 'Moldova', flag: '🇲🇩' },
  { code: '+372', iso: 'EE', name: 'Estonia', flag: '🇪🇪' },
  { code: '+371', iso: 'LV', name: 'Latvia', flag: '🇱🇻' },
  { code: '+370', iso: 'LT', name: 'Lithuania', flag: '🇱🇹' },
  { code: '+385', iso: 'HR', name: 'Croatia', flag: '🇭🇷' },
  { code: '+386', iso: 'SI', name: 'Slovenia', flag: '🇸🇮' },
  { code: '+381', iso: 'RS', name: 'Serbia', flag: '🇷🇸' },
  { code: '+382', iso: 'ME', name: 'Montenegro', flag: '🇲🇪' },
  { code: '+387', iso: 'BA', name: 'Bosnia & Herzegovina', flag: '🇧🇦' },
  { code: '+389', iso: 'MK', name: 'North Macedonia', flag: '🇲🇰' },
  { code: '+355', iso: 'AL', name: 'Albania', flag: '🇦🇱' },
  { code: '+383', iso: 'XK', name: 'Kosovo', flag: '🇽🇰' },
  { code: '+995', iso: 'GE', name: 'Georgia', flag: '🇬🇪' },
  { code: '+374', iso: 'AM', name: 'Armenia', flag: '🇦🇲' },
  { code: '+994', iso: 'AZ', name: 'Azerbaijan', flag: '🇦🇿' },
  { code: '+998', iso: 'UZ', name: 'Uzbekistan', flag: '🇺🇿' },
  { code: '+996', iso: 'KG', name: 'Kyrgyzstan', flag: '🇰🇬' },
  { code: '+992', iso: 'TJ', name: 'Tajikistan', flag: '🇹🇯' },
  { code: '+993', iso: 'TM', name: 'Turkmenistan', flag: '🇹🇲' },
  { code: '+52', iso: 'MX', name: 'Mexico', flag: '🇲🇽' },
  { code: '+55', iso: 'BR', name: 'Brazil', flag: '🇧🇷' },
  { code: '+54', iso: 'AR', name: 'Argentina', flag: '🇦🇷' },
  { code: '+56', iso: 'CL', name: 'Chile', flag: '🇨🇱' },
  { code: '+57', iso: 'CO', name: 'Colombia', flag: '🇨🇴' },
  { code: '+51', iso: 'PE', name: 'Peru', flag: '🇵🇪' },
  { code: '+58', iso: 'VE', name: 'Venezuela', flag: '🇻🇪' },
  { code: '+593', iso: 'EC', name: 'Ecuador', flag: '🇪🇨' },
  { code: '+591', iso: 'BO', name: 'Bolivia', flag: '🇧🇴' },
  { code: '+595', iso: 'PY', name: 'Paraguay', flag: '🇵🇾' },
  { code: '+598', iso: 'UY', name: 'Uruguay', flag: '🇺🇾' },
  { code: '+592', iso: 'GY', name: 'Guyana', flag: '🇬🇾' },
  { code: '+597', iso: 'SR', name: 'Suriname', flag: '🇸🇷' },
  { code: '+594', iso: 'GF', name: 'French Guiana', flag: '🇬🇫' },
  { code: '+500', iso: 'FK', name: 'Falkland Islands', flag: '🇫🇰' },
  { code: '+501', iso: 'BZ', name: 'Belize', flag: '🇧🇿' },
  { code: '+502', iso: 'GT', name: 'Guatemala', flag: '🇬🇹' },
  { code: '+503', iso: 'SV', name: 'El Salvador', flag: '🇸🇻' },
  { code: '+504', iso: 'HN', name: 'Honduras', flag: '🇭🇳' },
  { code: '+505', iso: 'NI', name: 'Nicaragua', flag: '🇳🇮' },
  { code: '+506', iso: 'CR', name: 'Costa Rica', flag: '🇨🇷' },
  { code: '+507', iso: 'PA', name: 'Panama', flag: '🇵🇦' },
  { code: '+53', iso: 'CU', name: 'Cuba', flag: '🇨🇺' },
  { code: '+509', iso: 'HT', name: 'Haiti', flag: '🇭🇹' },
  { code: '+1809', iso: 'DO', name: 'Dominican Republic', flag: '🇩🇴' },
  { code: '+1876', iso: 'JM', name: 'Jamaica', flag: '🇯🇲' },
  { code: '+1868', iso: 'TT', name: 'Trinidad and Tobago', flag: '🇹🇹' },
  { code: '+1787', iso: 'PR', name: 'Puerto Rico', flag: '🇵🇷' },
  { code: '+1242', iso: 'BS', name: 'Bahamas', flag: '🇧🇸' },
  { code: '+1246', iso: 'BB', name: 'Barbados', flag: '🇧🇧' },
  { code: '+1264', iso: 'AI', name: 'Anguilla', flag: '🇦🇮' },
  { code: '+1268', iso: 'AG', name: 'Antigua & Barbuda', flag: '🇦🇬' },
  { code: '+1284', iso: 'VG', name: 'British Virgin Islands', flag: '🇻🇬' },
  { code: '+1340', iso: 'VI', name: 'US Virgin Islands', flag: '🇻🇮' },
  { code: '+1345', iso: 'KY', name: 'Cayman Islands', flag: '🇰🇾' },
  { code: '+1441', iso: 'BM', name: 'Bermuda', flag: '🇧🇲' },
  { code: '+1473', iso: 'GD', name: 'Grenada', flag: '🇬🇩' },
  { code: '+1649', iso: 'TC', name: 'Turks & Caicos', flag: '🇹🇨' },
  { code: '+1664', iso: 'MS', name: 'Montserrat', flag: '🇲🇸' },
  { code: '+1670', iso: 'MP', name: 'Northern Mariana Islands', flag: '🇲🇵' },
  { code: '+1671', iso: 'GU', name: 'Guam', flag: '🇬🇺' },
  { code: '+1684', iso: 'AS', name: 'American Samoa', flag: '🇦🇸' },
  { code: '+1721', iso: 'SX', name: 'Sint Maarten', flag: '🇸🇽' },
  { code: '+1758', iso: 'LC', name: 'Saint Lucia', flag: '🇱🇨' },
  { code: '+1767', iso: 'DM', name: 'Dominica', flag: '🇩🇲' },
  { code: '+1784', iso: 'VC', name: 'Saint Vincent', flag: '🇻🇨' },
  { code: '+1869', iso: 'KN', name: 'Saint Kitts & Nevis', flag: '🇰🇳' },
  { code: '+297', iso: 'AW', name: 'Aruba', flag: '🇦🇼' },
  { code: '+298', iso: 'FO', name: 'Faroe Islands', flag: '🇫🇴' },
  { code: '+299', iso: 'GL', name: 'Greenland', flag: '🇬🇱' },
  { code: '+508', iso: 'PM', name: 'Saint Pierre & Miquelon', flag: '🇵🇲' },
  { code: '+590', iso: 'GP', name: 'Guadeloupe', flag: '🇬🇵' },
  { code: '+596', iso: 'MQ', name: 'Martinique', flag: '🇲🇶' },
  { code: '+599', iso: 'CW', name: 'Curaçao', flag: '🇨🇼' },
  { code: '+672', iso: 'NF', name: 'Norfolk Island', flag: '🇳🇫' },
  { code: '+674', iso: 'NR', name: 'Nauru', flag: '🇳🇷' },
  { code: '+675', iso: 'PG', name: 'Papua New Guinea', flag: '🇵🇬' },
  { code: '+676', iso: 'TO', name: 'Tonga', flag: '🇹🇴' },
  { code: '+677', iso: 'SB', name: 'Solomon Islands', flag: '🇸🇧' },
  { code: '+678', iso: 'VU', name: 'Vanuatu', flag: '🇻🇺' },
  { code: '+679', iso: 'FJ', name: 'Fiji', flag: '🇫🇯' },
  { code: '+680', iso: 'PW', name: 'Palau', flag: '🇵🇼' },
  { code: '+681', iso: 'WF', name: 'Wallis & Futuna', flag: '🇼🇫' },
  { code: '+682', iso: 'CK', name: 'Cook Islands', flag: '🇨🇰' },
  { code: '+683', iso: 'NU', name: 'Niue', flag: '🇳🇺' },
  { code: '+685', iso: 'WS', name: 'Samoa', flag: '🇼🇸' },
  { code: '+686', iso: 'KI', name: 'Kiribati', flag: '🇰🇮' },
  { code: '+687', iso: 'NC', name: 'New Caledonia', flag: '🇳🇨' },
  { code: '+688', iso: 'TV', name: 'Tuvalu', flag: '🇹🇻' },
  { code: '+689', iso: 'PF', name: 'French Polynesia', flag: '🇵🇫' },
  { code: '+690', iso: 'TK', name: 'Tokelau', flag: '🇹🇰' },
  { code: '+691', iso: 'FM', name: 'Micronesia', flag: '🇫🇲' },
  { code: '+692', iso: 'MH', name: 'Marshall Islands', flag: '🇲🇭' },
];

// Sorted longest-code-first for accurate prefix matching
const SORTED_COUNTRY_CODES = [...COUNTRY_CODES].sort(
  (a, b) => b.code.length - a.code.length
);

export function findCountryByIso(iso?: string | null): CountryDialCode | null {
  if (!iso) return null;
  const upper = iso.trim().toUpperCase();
  return COUNTRY_CODES.find((c) => c.iso === upper) ?? null;
}

export function detectCountryFromNumber(raw: string): CountryDialCode | null {
  const cleaned = raw.replace(/[\s\-()]/g, '');
  let international = '';
  if (cleaned.startsWith('+')) {
    international = cleaned;
  } else if (cleaned.startsWith('00') && cleaned.length >= 4) {
    international = '+' + cleaned.slice(2);
  }
  if (!international) return null;
  for (const country of SORTED_COUNTRY_CODES) {
    if (international.startsWith(country.code)) {
      return country;
    }
  }
  return null;
}

export function detectDefaultCountryFromLocale(): CountryDialCode {
  try {
    const lang = typeof navigator !== 'undefined' ? navigator.language || '' : '';
    const parts = lang.split(/[-_]/);
    if (parts.length >= 2) {
      const found = findCountryByIso(parts[1]);
      if (found) return found;
    }
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (tz.includes('Dhaka')) return COUNTRY_CODES[0];
    if (tz.includes('Kolkata') || tz.includes('Calcutta')) return findCountryByIso('IN') ?? COUNTRY_CODES[0];
    if (tz.includes('Karachi')) return findCountryByIso('PK') ?? COUNTRY_CODES[0];
    if (tz.includes('Dubai')) return findCountryByIso('AE') ?? COUNTRY_CODES[0];
    if (tz.includes('Riyadh')) return findCountryByIso('SA') ?? COUNTRY_CODES[0];
    if (tz.includes('Kuala_Lumpur')) return findCountryByIso('MY') ?? COUNTRY_CODES[0];
    if (tz.includes('Singapore')) return findCountryByIso('SG') ?? COUNTRY_CODES[0];
    if (tz.includes('London')) return findCountryByIso('GB') ?? COUNTRY_CODES[0];
    if (tz.startsWith('America/New_York') || tz.startsWith('America/Chicago') || tz.startsWith('America/Los_Angeles')) {
      return findCountryByIso('US') ?? COUNTRY_CODES[0];
    }
  } catch {
    // Fallback to Bangladesh
  }
  return COUNTRY_CODES[0];
}

export interface BdOperatorInfo {
  name: string;
  shortName: string;
  category: 'mobile' | 'ip' | 'landline' | 'special';
  colorClass: string;
}

/**
 * Detects Bangladesh Mobile SIM, IP Telephony (IPTSP / 096xx), PSTN Landline,
 * and Special/Emergency numbers while dialing (supports local 0xx and +880xx formats).
 */
export function detectBangladeshOperator(raw: string): BdOperatorInfo | null {
  const digits = raw.replace(/[^0-9+]/g, '');
  if (!digits) return null;

  // Normalize to local BD representation
  let local = digits;
  if (local.startsWith('+880')) local = '0' + local.slice(4);
  else if (local.startsWith('00880')) local = '0' + local.slice(5);
  else if (local.startsWith('880') && local.length >= 11) local = '0' + local.slice(3);
  else if (local.startsWith('+')) return null; // Non-BD international number

  // Emergency / Govt / National Hotlines
  if (local === '999') {
    return { name: 'National Emergency Service', shortName: 'Emergency', category: 'special', colorClass: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300' };
  }
  if (local === '333') {
    return { name: 'Govt Information Service', shortName: '333', category: 'special', colorClass: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' };
  }
  if (local === '109') {
    return { name: 'Women & Child Helpline', shortName: 'Helpline', category: 'special', colorClass: 'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300' };
  }
  if (local === '106') {
    return { name: 'Anti-Corruption Hotline', shortName: 'ACC 106', category: 'special', colorClass: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300' };
  }
  if (local === '16263') {
    return { name: 'Shastho Batayon (Health)', shortName: 'Health', category: 'special', colorClass: 'bg-teal-100 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300' };
  }
  if (local === '1090') {
    return { name: 'Disaster Early Warning', shortName: 'Disaster', category: 'special', colorClass: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300' };
  }
  if (/^0800\d*/.test(local)) {
    return { name: 'Bangladesh Toll-Free', shortName: 'Toll-Free', category: 'special', colorClass: 'bg-teal-100 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300' };
  }
  if (/^16\d{3}$/.test(local)) {
    return { name: 'Bangladesh Hotline', shortName: 'Hotline', category: 'special', colorClass: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300' };
  }

  // Mobile SIM Operators (works as soon as user types 013..019 or +88013..+88019)
  const mobileMap: Record<string, BdOperatorInfo> = {
    '017': { name: 'Grameenphone (GP)', shortName: 'GP', category: 'mobile', colorClass: 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300' },
    '013': { name: 'Grameenphone (GP)', shortName: 'GP', category: 'mobile', colorClass: 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300' },
    '019': { name: 'Banglalink', shortName: 'BL', category: 'mobile', colorClass: 'bg-orange-100 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300' },
    '014': { name: 'Banglalink', shortName: 'BL', category: 'mobile', colorClass: 'bg-orange-100 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300' },
    '018': { name: 'Robi', shortName: 'Robi', category: 'mobile', colorClass: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300' },
    '016': { name: 'Airtel (Robi)', shortName: 'Airtel', category: 'mobile', colorClass: 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300' },
    '015': { name: 'Teletalk', shortName: 'Teletalk', category: 'mobile', colorClass: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' },
    '011': { name: 'Citycell (Legacy)', shortName: 'Citycell', category: 'mobile', colorClass: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
  };
  if (local.length >= 3) {
    const p3 = local.slice(0, 3);
    if (mobileMap[p3]) return mobileMap[p3];
  }

  // IP Telephony / IPTSP (096xx prefixes used across Bangladesh)
  const ipMap: Record<string, string> = {
    '09601': 'BTCL IP',
    '09602': 'RanksTel IP',
    '09604': 'Agni IP',
    '09606': 'AmberIT IP',
    '09609': 'DhakaCom / IP',
    '09610': 'Link3 IP',
    '09611': 'RanksTel IP',
    '09612': 'MetroNet / IP',
    '09613': 'Aamra / IP',
    '09614': 'ICC IP',
    '09617': 'AmberIT IP',
    '09638': 'Brilliant IP',
    '09639': 'AmarIP / IPTSP',
    '09640': 'BTCL IP',
    '09642': 'BDCOM IP',
    '09643': 'FusionNet IP',
    '09644': 'Circle / IPTSP',
    '09646': 'Carnival / IPTSP',
    '09666': 'BD IP Telephony (09666)',
    '09677': 'Nextel / IPTSP',
    '09678': 'KS Network / IPTSP',
    '09696': 'Alap (BTCL IP)',
    '09697': 'BTCL IP',
  };
  if (local.length >= 5) {
    const p5 = local.slice(0, 5);
    if (ipMap[p5]) {
      return {
        name: `${ipMap[p5]} · ${p5}`,
        shortName: 'IP',
        category: 'ip',
        colorClass: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
      };
    }
  }
  if (local.startsWith('096')) {
    return {
      name: 'Bangladesh IP Telephony (IPTSP)',
      shortName: 'IP',
      category: 'ip',
      colorClass: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
    };
  }

  // PSTN / Landline Area Codes (BTCL & District Codes)
  const landline4: Record<string, string> = {
    '0821': 'BTCL Sylhet',
    '0721': 'BTCL Rajshahi',
    '0431': 'BTCL Barishal',
    '0521': 'BTCL Rangpur',
    '0341': "BTCL Cox's Bazar",
    '0321': 'BTCL Noakhali',
    '0331': 'BTCL Feni',
    '0421': 'BTCL Jashore',
    '0631': 'BTCL Tangail',
    '0921': 'BTCL Tangail',
    '0931': 'BTCL Kishoreganj',
    '0531': 'BTCL Dinajpur',
  };
  if (local.length >= 4 && landline4[local.slice(0, 4)]) {
    return {
      name: `${landline4[local.slice(0, 4)]} Landline`,
      shortName: 'PSTN',
      category: 'landline',
      colorClass: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300',
    };
  }
  const landline3: Record<string, string> = {
    '031': 'BTCL Chattogram',
    '041': 'BTCL Khulna',
    '051': 'BTCL Bogura',
    '061': 'BTCL Faridpur',
    '071': 'BTCL Pabna',
    '081': 'BTCL Cumilla',
    '091': 'BTCL Mymensingh',
  };
  if (local.length >= 3 && landline3[local.slice(0, 3)]) {
    return {
      name: `${landline3[local.slice(0, 3)]} Landline`,
      shortName: 'PSTN',
      category: 'landline',
      colorClass: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300',
    };
  }
  if (local.startsWith('02') && local.length >= 3) {
    return {
      name: 'BTCL Dhaka Landline (02)',
      shortName: 'PSTN',
      category: 'landline',
      colorClass: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300',
    };
  }

  return null;
}

/**
 * Normalizes a phone number into comparable local digits so +8801711223344,
 * 8801711223344, 01711-223344, and 1711223344 all match the saved contact.
 */
export function toComparableDigits(raw: string): string {
  let digits = raw.replace(/[^0-9]/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('880') && digits.length >= 11) {
    digits = '0' + digits.slice(3);
  }
  return digits;
}

export function phonesMatchExact(a: string, b: string): boolean {
  const da = toComparableDigits(a);
  const db = toComparableDigits(b);
  if (!da || !db) return false;
  if (da === db) return true;
  if (da.length >= 10 && db.length >= 10 && da.slice(-10) === db.slice(-10)) {
    return true;
  }
  return false;
}
