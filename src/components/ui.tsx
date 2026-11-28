import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
  type ComponentProps,
} from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ColorValue,
  type TextProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ZodError } from 'zod';
import { useTheme, tokens } from '../theme/ThemeProvider';
export type IconName = ComponentProps<typeof Ionicons>['name'];
export function Icon({
  name,
  size = 22,
  color,
}: {
  name: IconName;
  size?: number;
  color?: ColorValue;
}) {
  const { colors } = useTheme();
  return (
    <Ionicons
      name={name}
      size={size}
      color={typeof color === 'number' ? colors.text : (color ?? colors.text)}
    />
  );
}
export function T({
  style,
  kind = 'body',
  ...props
}: TextProps & { kind?: 'body' | 'title' | 'heading' | 'label' | 'caption' }) {
  const { colors } = useTheme();
  return (
    <Text
      {...props}
      style={[
        {
          color: colors.text,
          fontFamily:
            kind === 'title' || kind === 'heading'
              ? 'Fraunces_600SemiBold'
              : kind === 'label'
                ? 'DMSans_600SemiBold'
                : 'DMSans_400Regular',
          fontSize: kind === 'title' ? 36 : kind === 'heading' ? 24 : kind === 'caption' ? 12 : 15,
          lineHeight: kind === 'title' ? 44 : kind === 'heading' ? 31 : 22,
        },
        style,
      ]}
    />
  );
}
export function Row({ children, style }: PropsWithChildren<{ style?: ViewStyle }>) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 12 }, style]}>{children}</View>
  );
}
export function Card({ children, style }: PropsWithChildren<{ style?: ViewStyle }>) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: colors.surface,
          borderRadius: tokens.radius,
          padding: 20,
          borderWidth: 1,
          borderColor: colors.border,
          gap: 12,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  busy = false,
  disabled = false,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: IconName;
  busy?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
}) {
  const { colors } = useTheme();
  const fg =
    variant === 'primary' ? colors.white : variant === 'danger' ? colors.danger : colors.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-disabled={disabled || busy}
      aria-busy={busy}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        {
          minHeight: 48,
          borderRadius: 16,
          paddingHorizontal: 18,
          paddingVertical: 12,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: 8,
          backgroundColor:
            variant === 'primary'
              ? colors.accent
              : variant === 'secondary'
                ? colors.accentSoft
                : 'transparent',
          opacity: disabled || busy ? 0.5 : pressed ? 0.75 : 1,
        },
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : icon ? (
        <Icon name={icon} size={18} color={fg} />
      ) : null}
      <T kind="label" style={{ color: fg }}>
        {label}
      </T>
    </Pressable>
  );
}
export function IconButton({
  name,
  label,
  onPress,
  color,
}: {
  name: IconName;
  label: string;
  onPress: () => void;
  color?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 48,
        height: 48,
        borderRadius: 24,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.surfaceAlt,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Icon name={name} color={color} />
    </Pressable>
  );
}
export function Field({
  label,
  error,
  style,
  ...props
}: ComponentProps<typeof TextInput> & { label: string; error?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6, flexGrow: 1 }}>
      <T kind="label">{label}</T>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        {...props}
        style={[
          {
            minHeight: 50,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: error ? colors.danger : colors.border,
            paddingHorizontal: 14,
            paddingVertical: 12,
            color: colors.text,
            backgroundColor: colors.surface,
            fontFamily: 'DMSans_400Regular',
            fontSize: 15,
            textAlignVertical: props.multiline ? 'top' : 'center',
          },
          style,
        ]}
      />
      {error ? (
        <T accessibilityRole="alert" style={{ color: colors.danger }}>
          {error}
        </T>
      ) : null}
    </View>
  );
}
export function NumberField({
  value,
  onChange,
  ...props
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  label: string;
  error?: string;
}) {
  const [raw, setRaw] = useState(value === null ? '' : String(value));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setRaw(value === null ? '' : String(value));
  }, [value]);
  return (
    <Field
      {...props}
      value={raw}
      keyboardType="decimal-pad"
      onFocus={() => {
        focused.current = true;
      }}
      onBlur={() => {
        focused.current = false;
      }}
      onChangeText={(text) => {
        setRaw(text);
        onChange(text.trim() === '' ? null : Number(text.replace(',', '.')));
      }}
    />
  );
}
export function Chips<TValue extends string>({
  options,
  value,
  onChange,
}: {
  options: { label: string; value: TValue }[];
  value: TValue;
  onChange: (value: TValue) => void;
}) {
  const { colors } = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8, paddingVertical: 4 }}
    >
      {options.map((o) => (
        <Pressable
          key={o.value}
          accessibilityRole="button"
          aria-selected={value === o.value}
          onPress={() => onChange(o.value)}
          style={{
            minHeight: 44,
            paddingHorizontal: 17,
            paddingVertical: 10,
            borderRadius: 22,
            backgroundColor: value === o.value ? colors.accent : colors.surface,
            borderWidth: 1,
            borderColor: value === o.value ? colors.accent : colors.border,
          }}
        >
          <T kind="label" style={{ color: value === o.value ? colors.white : colors.muted }}>
            {o.label}
          </T>
        </Pressable>
      ))}
    </ScrollView>
  );
}
export function Select({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { label: string; value: string }[];
  value: string;
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <T kind="label">{label}</T>
      <Pressable
        accessibilityLabel={label}
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        style={{
          minHeight: 50,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: colors.border,
          padding: 14,
          backgroundColor: colors.surface,
        }}
      >
        <Row style={{ justifyContent: 'space-between' }}>
          <T>{options.find((o) => o.value === value)?.label ?? 'Choose…'}</T>
          <Icon name="chevron-down" size={16} />
        </Row>
      </Pressable>
      <Sheet visible={open} title={label} onClose={() => setOpen(false)}>
        {options.length ? (
          options.map((o) => (
            <Button
              key={o.value}
              label={o.label}
              variant={o.value === value ? 'secondary' : 'ghost'}
              onPress={() => {
                onChange(o.value);
                setOpen(false);
              }}
            />
          ))
        ) : (
          <T>No options yet. Create one first.</T>
        )}
      </Sheet>
    </View>
  );
}
export function Screen({
  children,
  onRefresh,
  refreshing = false,
  style,
  keyboardAware = false,
  scrollRef,
  onContentSizeChange,
}: PropsWithChildren<{
  onRefresh?: () => void;
  refreshing?: boolean;
  style?: ViewStyle;
  keyboardAware?: boolean;
  scrollRef?: ComponentProps<typeof ScrollView>['ref'];
  onContentSizeChange?: ComponentProps<typeof ScrollView>['onContentSizeChange'];
}>) {
  const { colors } = useTheme();
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView
        behavior={
          Platform.OS === 'ios' || (keyboardAware && Platform.OS === 'android')
            ? 'padding'
            : undefined
        }
        style={{ flex: 1 }}
      >
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={
            keyboardAware ? (Platform.OS === 'ios' ? 'interactive' : 'on-drag') : 'none'
          }
          onContentSizeChange={onContentSizeChange}
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor={colors.accent}
              />
            ) : undefined
          }
          contentContainerStyle={[
            {
              padding: tokens.page,
              flexGrow: keyboardAware ? 1 : undefined,
              paddingBottom: 44,
              gap: 24,
              width: '100%',
              maxWidth: tokens.maxWidth,
              alignSelf: 'center',
            },
            style,
          ]}
        >
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
export function PageHeader({
  eyebrow,
  title,
  subtitle,
  action,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1, gap: 6 }}>
          {eyebrow ? (
            <T
              kind="caption"
              style={{ color: colors.accent, letterSpacing: 2, textTransform: 'uppercase' }}
            >
              {eyebrow}
            </T>
          ) : null}
          <T kind="title">{title}</T>
        </View>
        {action}
      </Row>
      {subtitle ? <T style={{ color: colors.muted }}>{subtitle}</T> : null}
    </View>
  );
}
export function Sheet({
  visible,
  onClose,
  title,
  toolbar,
  children,
}: PropsWithChildren<{
  visible: boolean;
  onClose: () => void;
  title: string;
  toolbar?: React.ReactNode;
}>) {
  const { colors } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#00000065' }}
      >
        <Pressable
          accessibilityLabel="Close dialog"
          onPress={onClose}
          style={{ flex: 1, minHeight: 20 }}
        />
        <SafeAreaView
          edges={['bottom']}
          style={{
            maxHeight: '90%',
            width: '100%',
            maxWidth: 640,
            alignSelf: 'center',
            backgroundColor: colors.bg,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
          }}
        >
          <Row style={{ padding: 20, justifyContent: 'space-between' }}>
            <T kind="heading" style={{ flex: 1 }}>
              {title}
            </T>
            <IconButton name="close" label="Close dialog" onPress={onClose} />
          </Row>
          {toolbar ? (
            <View style={{ paddingHorizontal: 24, paddingBottom: 18, gap: 12 }}>{toolbar}</View>
          ) : null}
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: 24, paddingTop: 0, gap: 18 }}
          >
            {children}
          </ScrollView>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
export function Empty({
  icon = 'leaf-outline',
  title,
  message,
  action,
}: {
  icon?: IconName;
  title: string;
  message: string;
  action?: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <Card style={{ paddingVertical: 40, alignItems: 'center' }}>
      <View style={{ backgroundColor: colors.accentSoft, padding: 20, borderRadius: 40 }}>
        <Icon name={icon} size={32} color={colors.accent} />
      </View>
      <T kind="heading" style={{ textAlign: 'center' }}>
        {title}
      </T>
      <T style={{ textAlign: 'center', color: colors.muted, maxWidth: 360 }}>{message}</T>
      {action}
    </Card>
  );
}
export function ErrorBox({ error, retry }: { error: unknown; retry?: () => void }) {
  const { colors } = useTheme();
  return (
    <Card>
      <T accessibilityRole="alert" style={{ color: colors.danger }}>
        {error instanceof Error ? error.message : 'Something went wrong. Try again.'}
      </T>
      {retry ? <Button label="Try again" variant="secondary" onPress={retry} /> : null}
    </Card>
  );
}
export function Loading() {
  const { colors } = useTheme();
  const [opacity] = useState(() => new Animated.Value(0.45));
  useEffect(() => {
    let active = true;
    let animation: Animated.CompositeAnimation | undefined;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!reduce && active) {
        animation = Animated.loop(
          Animated.sequence([
            Animated.timing(opacity, { toValue: 0.9, duration: 650, useNativeDriver: true }),
            Animated.timing(opacity, { toValue: 0.45, duration: 650, useNativeDriver: true }),
          ]),
        );
        animation.start();
      }
    });
    return () => {
      active = false;
      animation?.stop();
    };
  }, [opacity]);
  return (
    <View
      accessibilityLabel="Loading your household"
      accessibilityRole="progressbar"
      style={{ gap: 16 }}
    >
      {[1, 2, 3].map((i) => (
        <Animated.View
          key={i}
          style={{
            height: i === 1 ? 64 : 160,
            borderRadius: 24,
            backgroundColor: colors.border,
            opacity,
          }}
        />
      ))}
    </View>
  );
}
const ToastContext = createContext<(message: string) => void>(() => {});
export function ToastProvider({ children }: PropsWithChildren) {
  const [message, setMessage] = useState('');
  const { colors } = useTheme();
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(''), 6500);
    return () => clearTimeout(t);
  }, [message]);
  return (
    <ToastContext.Provider value={setMessage}>
      {children}
      {message ? (
        <Pressable
          onPress={() => setMessage('')}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={{
            position: 'absolute',
            bottom: 100,
            left: 24,
            right: 24,
            maxWidth: 640,
            alignSelf: 'center',
            padding: 18,
            backgroundColor: colors.text,
            borderRadius: 18,
            elevation: 10,
          }}
        >
          <T style={{ color: colors.bg }}>{message}</T>
        </Pressable>
      ) : null}
    </ToastContext.Provider>
  );
}
export function useTask() {
  const toast = useContext(ToastContext);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  async function run(action: () => Promise<unknown>, success?: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await action();
      if (success) toast(success);
    } catch (error) {
      toast(
        error instanceof ZodError
          ? [...new Set(error.issues.map((issue) => issue.message))].slice(0, 3).join('. ')
          : error instanceof Error
            ? error.message
            : 'Could not complete the action. Try again.',
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { run, busy, toast };
}
export function Confirm({
  visible,
  title,
  message,
  onCancel,
  onConfirm,
  busy = false,
}: {
  visible: boolean;
  title: string;
  message: string;
  onCancel: () => void;
  onConfirm: () => void;
  busy?: boolean;
}) {
  return (
    <Sheet visible={visible} title={title} onClose={onCancel}>
      <T>{message}</T>
      <Button label="Confirm" variant="danger" onPress={onConfirm} busy={busy} />
      <Button label="Cancel" variant="secondary" onPress={onCancel} />
    </Sheet>
  );
}
export const layout = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  divider: { height: 1 },
  grow: { flex: 1 },
  stack: { gap: 16 },
});
