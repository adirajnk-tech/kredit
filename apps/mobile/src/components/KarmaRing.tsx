import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import type { KarmaBand } from '@/api/types';
import { Text } from '@/design/components';
import { bandColor, color } from '@/design/tokens';

/** The Karma score as a ring: full circle is 1,000. */
export function KarmaRing({
  score,
  band,
  size = 168,
}: {
  score: number;
  band: KarmaBand;
  size?: number;
}) {
  const stroke = Math.max(8, size * 0.08);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, score / 1000));
  return (
    <View
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      accessibilityRole="image"
      accessibilityLabel={`Karma ${score} of 1000, ${bandColor[band].label}`}
    >
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color.line}
          strokeWidth={stroke}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color.marigold}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${c * pct} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <Text variant="display" style={{ fontSize: size * 0.24, lineHeight: size * 0.28 }}>
        {score}
      </Text>
      <Text variant="caption" style={{ color: bandColor[band].fg }}>
        {bandColor[band].label.toUpperCase()}
      </Text>
    </View>
  );
}

export function BandBadge({ band }: { band: KarmaBand }) {
  const b = bandColor[band];
  return (
    <View
      style={{
        backgroundColor: b.bg,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 999,
        alignSelf: 'flex-start',
      }}
    >
      <Text variant="caption" style={{ color: b.fg }}>
        {b.label.toUpperCase()}
      </Text>
    </View>
  );
}
