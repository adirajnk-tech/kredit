import { View } from 'react-native';
import { isDemo } from '@/api';
import { Text } from '@/design/components';
import { color, space } from '@/design/tokens';

/** Always visible in demo mode so nobody mistakes sample data for real people. */
export function DemoBanner() {
  if (!isDemo) return null;
  return (
    <View
      accessibilityRole="text"
      style={{
        backgroundColor: color.marigold,
        paddingVertical: space.xs,
        paddingHorizontal: space.md,
        alignItems: 'center',
      }}
    >
      <Text variant="caption" style={{ color: color.ink }}>
        DEMO · sample data, nothing is real
      </Text>
    </View>
  );
}
