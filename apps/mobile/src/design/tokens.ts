/**
 * KREDIT design tokens. One place for colour, type, spacing and shape, so every screen looks like
 * the same product. Colours meet WCAG AA contrast for text on their intended backgrounds.
 *
 * Palette: deep green for trust and money, marigold for Karma and celebration, warm paper
 * background so long lists feel calm, ink for text.
 */
export const color = {
  brand: '#0B6E4F',
  brandDark: '#08533B',
  brandSoft: '#E3F1EB',
  marigold: '#F2A541',
  marigoldDark: '#B86E0B',
  marigoldSoft: '#FDF1DE',

  ink: '#102A43',
  inkSoft: '#486581',
  inkMuted: '#7B8794',
  line: '#E4E0D8',
  paper: '#FAF7F2',
  card: '#FFFFFF',

  success: '#1E7F4F',
  successSoft: '#E2F4EA',
  warning: '#9A5B00',
  warningSoft: '#FFF3D6',
  danger: '#B42318',
  dangerSoft: '#FDE8E7',
  info: '#1D5FA8',
  infoSoft: '#E4EEFA',

  white: '#FFFFFF',
} as const;

/** Karma bands, from first job to top of the area. */
export const bandColor = {
  new: { fg: '#52606D', bg: '#EEF0F2', label: 'New' },
  rising: { fg: '#1D5FA8', bg: '#E4EEFA', label: 'Rising' },
  trusted: { fg: '#0B6E4F', bg: '#E3F1EB', label: 'Trusted' },
  top: { fg: '#9A5B00', bg: '#FDF1DE', label: 'Top' },
} as const;

export const space = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

export const radius = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 } as const;

export const font = {
  display: { fontSize: 32, lineHeight: 38, fontWeight: '800' as const, letterSpacing: -0.5 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700' as const, letterSpacing: -0.2 },
  heading: { fontSize: 17, lineHeight: 22, fontWeight: '700' as const },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400' as const },
  bodyStrong: { fontSize: 15, lineHeight: 22, fontWeight: '600' as const },
  small: { fontSize: 13, lineHeight: 18, fontWeight: '400' as const },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '600' as const, letterSpacing: 0.3 },
  number: { fontSize: 28, lineHeight: 32, fontWeight: '800' as const, letterSpacing: -0.5 },
} as const;

export const shadow = {
  card: {
    shadowColor: '#102A43',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
} as const;

/** Content never stretches wider than this on tablets and desktop browsers. */
export const maxContentWidth = 640;

/** Minimum touch target (Android and WCAG guidance). */
export const touchTarget = 48;
