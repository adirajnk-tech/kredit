import { type ReactNode, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  Text as RNText,
  ScrollView,
  type StyleProp,
  StyleSheet,
  TextInput,
  type TextInputProps,
  type TextProps,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { initials } from '@/lib/format';
import { color, font, maxContentWidth, radius, shadow, space, touchTarget } from './tokens';

type Variant = keyof typeof font;

export function Text({
  variant = 'body',
  tone = 'ink',
  center,
  style,
  ...props
}: TextProps & {
  variant?: Variant;
  tone?:
    | 'ink'
    | 'soft'
    | 'muted'
    | 'brand'
    | 'danger'
    | 'success'
    | 'warning'
    | 'white'
    | 'marigold';
  center?: boolean;
}) {
  const tones = {
    ink: color.ink,
    soft: color.inkSoft,
    muted: color.inkMuted,
    brand: color.brand,
    danger: color.danger,
    success: color.success,
    warning: color.warning,
    white: color.white,
    marigold: color.marigoldDark,
  };
  return (
    <RNText
      {...props}
      style={[font[variant], { color: tones[tone] }, center && { textAlign: 'center' }, style]}
    />
  );
}

/** Scrollable page with safe-area padding and a readable maximum width on large screens. */
export function Screen({
  children,
  refreshing,
  onRefresh,
  padded = true,
  footer,
}: {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  padded?: boolean;
  footer?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: color.paper }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: space.xxxl + insets.bottom, alignItems: 'center' }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={!!refreshing}
              onRefresh={onRefresh}
              tintColor={color.brand}
            />
          ) : undefined
        }
      >
        <View style={[styles.content, padded && { padding: space.lg }]}>{children}</View>
      </ScrollView>
      {footer ? (
        <View style={[styles.footer, { paddingBottom: space.md + insets.bottom }]}>
          <View style={styles.content}>{footer}</View>
        </View>
      ) : null}
    </View>
  );
}

export function Stack({
  gap = space.md,
  children,
  style,
}: {
  gap?: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[{ gap }, style]}>{children}</View>;
}

export function Row({
  gap = space.sm,
  children,
  style,
  wrap,
}: {
  gap?: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  wrap?: boolean;
}) {
  return (
    <View
      style={[
        { flexDirection: 'row', alignItems: 'center', gap },
        wrap && { flexWrap: 'wrap' },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Card({
  children,
  onPress,
  style,
  tone = 'card',
  accessibilityLabel,
}: {
  children: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  tone?: 'card' | 'brand' | 'marigold' | 'warning' | 'danger' | 'info';
  accessibilityLabel?: string;
}) {
  const bg = {
    card: color.card,
    brand: color.brandSoft,
    marigold: color.marigoldSoft,
    warning: color.warningSoft,
    danger: color.dangerSoft,
    info: color.infoSoft,
  }[tone];
  const body = (pressed: boolean) => [
    styles.card,
    { backgroundColor: bg },
    tone === 'card' && shadow.card,
    pressed && { opacity: 0.85, transform: [{ scale: 0.995 }] },
    style,
  ];
  if (!onPress) return <View style={body(false)}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => body(pressed)}
    >
      {children}
    </Pressable>
  );
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  loading,
  disabled,
  icon,
  size = 'lg',
  accessibilityHint,
}: {
  title: string;
  onPress: () => unknown;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'marigold';
  loading?: boolean;
  disabled?: boolean;
  icon?: string;
  size?: 'lg' | 'sm';
  accessibilityHint?: string;
}) {
  const [busy, setBusy] = useState(false);
  const isLoading = loading || busy;
  const palette = {
    primary: { bg: color.brand, fg: color.white, border: color.brand },
    secondary: { bg: color.card, fg: color.brand, border: color.brand },
    ghost: { bg: 'transparent', fg: color.brand, border: 'transparent' },
    danger: { bg: color.card, fg: color.danger, border: color.danger },
    marigold: { bg: color.marigold, fg: color.ink, border: color.marigold },
  }[variant];
  const press = async () => {
    const result = onPress();
    if (result instanceof Promise) {
      setBusy(true);
      try {
        await result;
      } finally {
        setBusy(false);
      }
    }
  };
  return (
    <Pressable
      onPress={press}
      disabled={disabled || isLoading}
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || isLoading, busy: isLoading }}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [
        styles.button,
        size === 'sm' && styles.buttonSm,
        { backgroundColor: palette.bg, borderColor: palette.border },
        (disabled || isLoading) && { opacity: 0.5 },
        pressed && { opacity: 0.8 },
      ]}
    >
      {isLoading ? (
        <ActivityIndicator color={palette.fg} />
      ) : (
        <Text
          variant={size === 'sm' ? 'small' : 'bodyStrong'}
          style={{ color: palette.fg, fontWeight: '700' }}
        >
          {icon ? `${icon}  ` : ''}
          {title}
        </Text>
      )}
    </Pressable>
  );
}

export function Field({
  label,
  hint,
  error,
  prefix,
  ...props
}: TextInputProps & { label: string; hint?: string; error?: string | null; prefix?: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: space.xs }}>
      <Text variant="caption" tone="soft">
        {label.toUpperCase()}
      </Text>
      <View
        style={[
          styles.input,
          focused && { borderColor: color.brand },
          !!error && { borderColor: color.danger },
          props.multiline && { minHeight: 96, alignItems: 'flex-start' },
        ]}
      >
        {prefix ? (
          <Text variant="bodyStrong" tone="soft" style={{ marginRight: space.xs }}>
            {prefix}
          </Text>
        ) : null}
        <TextInput
          placeholderTextColor={color.inkMuted}
          accessibilityLabel={label}
          {...props}
          onFocus={(e) => {
            setFocused(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            props.onBlur?.(e);
          }}
          style={[
            font.body,
            { flex: 1, color: color.ink, paddingVertical: space.sm },
            props.multiline && { textAlignVertical: 'top' },
            // Remove the web focus outline; the border shows focus instead.
            { outlineStyle: 'none' } as object,
          ]}
        />
      </View>
      {error ? (
        <Text variant="small" tone="danger">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="small" tone="muted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

export function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityState={{ selected: !!selected }}
      style={({ pressed }) => [
        styles.chip,
        selected && { backgroundColor: color.brand, borderColor: color.brand },
        pressed && { opacity: 0.8 },
      ]}
    >
      <Text
        variant="small"
        style={{ color: selected ? color.white : color.ink, fontWeight: '600' }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function Badge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info' | 'marigold';
}) {
  const p = {
    neutral: [color.line, color.inkSoft],
    brand: [color.brandSoft, color.brand],
    success: [color.successSoft, color.success],
    warning: [color.warningSoft, color.warning],
    danger: [color.dangerSoft, color.danger],
    info: [color.infoSoft, color.info],
    marigold: [color.marigoldSoft, color.marigoldDark],
  }[tone];
  return (
    <View style={[styles.badge, { backgroundColor: p[0] }]}>
      <Text variant="caption" style={{ color: p[1] }}>
        {label}
      </Text>
    </View>
  );
}

export function Avatar({
  name,
  size = 44,
  tone = 'brand',
}: {
  name: string | null;
  size?: number;
  tone?: 'brand' | 'marigold';
}) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: tone === 'brand' ? color.brandSoft : color.marigoldSoft,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text
        variant="bodyStrong"
        style={{
          color: tone === 'brand' ? color.brand : color.marigoldDark,
          fontSize: size * 0.36,
        }}
      >
        {initials(name)}
      </Text>
    </View>
  );
}

export function SectionTitle({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <Row style={{ justifyContent: 'space-between', marginTop: space.md }}>
      <Text variant="heading">{title}</Text>
      {action}
    </Row>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: string;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <Card style={{ alignItems: 'center', paddingVertical: space.xxl }}>
      <Text style={{ fontSize: 40, lineHeight: 48 }}>{icon}</Text>
      <Text variant="heading" center style={{ marginTop: space.sm }}>
        {title}
      </Text>
      <Text tone="soft" center style={{ marginTop: space.xs, maxWidth: 320 }}>
        {body}
      </Text>
      {action ? <View style={{ marginTop: space.lg, alignSelf: 'stretch' }}>{action}</View> : null}
    </Card>
  );
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  return (
    <View
      style={{ padding: space.xxl, alignItems: 'center', gap: space.sm }}
      accessibilityLabel={label}
    >
      <ActivityIndicator color={color.brand} size="large" />
      <Text tone="muted">{label}…</Text>
    </View>
  );
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Card tone="danger" accessibilityLabel={message}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text tone="danger" style={{ flex: 1 }}>
          {message}
        </Text>
        {onRetry ? <Button title="Retry" size="sm" variant="danger" onPress={onRetry} /> : null}
      </Row>
    </Card>
  );
}

export function Divider() {
  return <View style={{ height: 1, backgroundColor: color.line, marginVertical: space.sm }} />;
}

/** A label and value pair for detail screens. */
export function KeyValue({ label, value }: { label: string; value: string }) {
  return (
    <Row style={{ justifyContent: 'space-between', paddingVertical: space.xs }}>
      <Text tone="soft">{label}</Text>
      <Text variant="bodyStrong" style={{ flexShrink: 1, textAlign: 'right' }}>
        {value}
      </Text>
    </Row>
  );
}

/** Horizontal bar for score parts (0..1). */
export function Meter({ value, tone = 'brand' }: { value: number; tone?: 'brand' | 'marigold' }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <View
      style={styles.meterTrack}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }}
    >
      <View
        style={[
          styles.meterFill,
          { width: `${pct}%`, backgroundColor: tone === 'brand' ? color.brand : color.marigold },
        ]}
      />
    </View>
  );
}

export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <Text
      accessibilityLabel={`${value.toFixed(1)} out of 5 stars`}
      style={{ fontSize: size, color: color.marigold }}
    >
      {'★'.repeat(Math.round(value))}
      <Text style={{ fontSize: size, color: color.line }}>{'★'.repeat(5 - Math.round(value))}</Text>
    </Text>
  );
}

export const touch = touchTarget;

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: maxContentWidth, gap: space.md },
  footer: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    backgroundColor: color.card,
    borderTopWidth: 1,
    borderTopColor: color.line,
    alignItems: 'center',
  },
  card: { borderRadius: radius.lg, padding: space.lg },
  button: {
    minHeight: touchTarget,
    borderRadius: radius.md,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.lg,
  },
  buttonSm: { minHeight: 36, paddingHorizontal: space.md, borderRadius: radius.sm },
  input: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: touchTarget,
    borderWidth: 1.5,
    borderColor: color.line,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    backgroundColor: color.card,
  },
  chip: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    minHeight: 36,
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.card,
  },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  meterTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: color.line,
    overflow: 'hidden',
    flex: 1,
  },
  meterFill: { height: 8, borderRadius: 4 },
});
