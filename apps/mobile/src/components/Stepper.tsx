import { View } from 'react-native';
import type { TaskStatus } from '@/api';
import { Text } from '@/design/components';
import { color, space } from '@/design/tokens';

const STEPS = ['Posted', 'Worker', 'Started', 'Finished', 'Paid', 'Rated'];

function stepIndex(status: TaskStatus): number {
  switch (status) {
    case 'open':
    case 'offered':
      return 0;
    case 'assigned':
      return 1;
    case 'in_progress':
      return 2;
    case 'completed':
    case 'disputed':
      return 3;
    case 'paid':
      return 4;
    case 'closed':
      return 6;
    default:
      return 0;
  }
}

/** Where the job is, at a glance. */
export function Stepper({ status }: { status: TaskStatus }) {
  const current = stepIndex(status);
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'flex-start' }}
      accessibilityLabel={`Step ${Math.min(current + 1, 6)} of 6`}
    >
      {STEPS.map((label, i) => {
        const done = i < current || current === 6;
        const active = i === current;
        return (
          <View key={label} style={{ flex: 1, alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', width: '100%' }}>
              <View
                style={{
                  flex: 1,
                  height: 2,
                  backgroundColor:
                    i === 0 ? 'transparent' : done || active ? color.brand : color.line,
                }}
              />
              <View
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 11,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: done ? color.brand : active ? color.marigold : color.line,
                }}
              >
                <Text
                  variant="caption"
                  style={{ color: done || active ? color.white : color.inkMuted }}
                >
                  {done ? '✓' : i + 1}
                </Text>
              </View>
              <View
                style={{
                  flex: 1,
                  height: 2,
                  backgroundColor:
                    i === STEPS.length - 1 ? 'transparent' : done ? color.brand : color.line,
                }}
              />
            </View>
            <Text
              variant="caption"
              tone={active ? 'ink' : 'muted'}
              style={{ marginTop: space.xs, fontSize: 10 }}
            >
              {label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}
