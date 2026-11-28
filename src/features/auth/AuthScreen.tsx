import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Keyboard, Platform, ScrollView, View } from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Button,
  Card,
  Chips,
  Field,
  Icon,
  IconButton,
  Row,
  Screen,
  T,
  useTask,
} from '../../components/ui';
import { authSchema, loginSchema } from '../../lib/validation';
import { client, check } from '../../lib/supabase';
import { useTheme } from '../../theme/ThemeProvider';
export function AuthScreen() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [confirmation, setConfirmation] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(
    () => Platform.OS !== 'web' && Keyboard.isVisible(),
  );
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const focusedField = useRef<'display_name' | 'email' | 'password' | null>(null);
  const revealSubmit = useCallback(() => {
    if (focusedField.current === 'password') scrollRef.current?.scrollToEnd({ animated: true });
  }, []);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const show = Keyboard.addListener('keyboardDidShow', () => {
      setKeyboardVisible(true);
      revealSubmit();
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [revealSubmit]);
  function focusField(name: 'display_name' | 'email' | 'password') {
    focusedField.current = name;
    if (Platform.OS !== 'web') setKeyboardVisible(true);
    if (name === 'password') requestAnimationFrame(revealSubmit);
  }
  const { run, busy } = useTask();
  const { colors } = useTheme();
  const {
    control,
    handleSubmit,
    setFocus,
    clearErrors,
    formState: { errors },
  } = useForm<z.infer<typeof authSchema>>({
    resolver: zodResolver(mode === 'login' ? loginSchema : authSchema),
    defaultValues: { email: '', password: '', display_name: '' },
  });
  const submit = handleSubmit((values) =>
    run(async () => {
      Keyboard.dismiss();
      setKeyboardVisible(false);
      if (mode === 'login')
        check(
          await client().auth.signInWithPassword({
            email: values.email,
            password: values.password,
          }),
        );
      else {
        const result = await client().auth.signUp({
          email: values.email,
          password: values.password,
          options: { data: { display_name: values.display_name } },
        });
        check(result);
        if (!result.data.session) setConfirmation(true);
      }
    }),
  );
  return (
    <Screen
      keyboardAware
      scrollRef={scrollRef}
      onContentSizeChange={revealSubmit}
      style={{
        maxWidth: 560,
        paddingTop: keyboardVisible ? 12 : 32,
        gap: keyboardVisible ? 16 : 24,
      }}
    >
      <Row>
        <View
          style={{
            padding: keyboardVisible ? 10 : 14,
            borderRadius: 22,
            backgroundColor: colors.accent,
          }}
        >
          <Icon name="restaurant-outline" color={colors.white} size={keyboardVisible ? 20 : 26} />
        </View>
        <T kind="heading">
          home menu<T style={{ color: colors.warm }}>.</T>
        </T>
        {keyboardVisible ? (
          <>
            <View style={{ flex: 1 }} />
            <IconButton
              name="chevron-down"
              label="Hide keyboard"
              onPress={() => {
                Keyboard.dismiss();
                setKeyboardVisible(false);
              }}
            />
          </>
        ) : null}
      </Row>
      {!keyboardVisible ? (
        <View style={{ paddingVertical: 20, gap: 16 }}>
          <T kind="caption" style={{ letterSpacing: 3, color: colors.accent }}>
            GOOD FOOD. MORE TOGETHER.
          </T>
          <T kind="title" style={{ fontSize: 48, lineHeight: 55 }}>
            A little planning.{`\n`}A lot to savor.
          </T>
          <T style={{ color: colors.muted, fontSize: 17, lineHeight: 26 }}>
            A home for your favorite recipes, everyday meals, and everything you need to make them.
          </T>
        </View>
      ) : null}
      <Card>
        <Chips
          options={[
            { label: 'Welcome back', value: 'login' },
            { label: 'Create an account', value: 'register' },
          ]}
          value={mode}
          onChange={(next) => {
            Keyboard.dismiss();
            focusedField.current = null;
            setKeyboardVisible(false);
            setConfirmation(false);
            clearErrors();
            setMode(next);
          }}
        />
        <T kind="heading">{mode === 'login' ? 'Sign in' : 'Create your account'}</T>
        {confirmation ? (
          <T accessibilityRole="alert" style={{ color: colors.accent }}>
            Check your email to confirm your account, then return here to sign in.
          </T>
        ) : null}
        {mode === 'register' ? (
          <Controller
            control={control}
            name="display_name"
            render={({ field: { onChange, value, onBlur, ref } }) => (
              <Field
                ref={ref}
                label="Your name"
                autoComplete="name"
                value={value}
                onChangeText={onChange}
                onFocus={() => focusField('display_name')}
                onBlur={() => {
                  onBlur();
                  focusedField.current = null;
                }}
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => setFocus('email')}
                disableFullscreenUI
                error={errors.display_name?.message}
              />
            )}
          />
        ) : null}
        <Controller
          control={control}
          name="email"
          render={({ field: { onChange, value, onBlur, ref } }) => (
            <Field
              ref={ref}
              label="Email address"
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              autoCorrect={false}
              value={value}
              onChangeText={onChange}
              onFocus={() => focusField('email')}
              onBlur={() => {
                onBlur();
                focusedField.current = null;
              }}
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => setFocus('password')}
              disableFullscreenUI
              error={errors.email?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="password"
          render={({ field: { onChange, value, onBlur, ref } }) => (
            <Field
              ref={ref}
              label="Password"
              autoCapitalize="none"
              secureTextEntry
              autoCorrect={false}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={value}
              onChangeText={onChange}
              onFocus={() => focusField('password')}
              onBlur={() => {
                onBlur();
                focusedField.current = null;
              }}
              returnKeyType="done"
              submitBehavior="submit"
              onSubmitEditing={() => {
                if (!busy) void submit();
              }}
              disableFullscreenUI
              error={errors.password?.message}
            />
          )}
        />
        <Button
          label={mode === 'login' ? 'Sign in' : 'Create account'}
          icon="arrow-forward"
          onPress={() => void submit()}
          busy={busy}
        />
      </Card>
      {!keyboardVisible ? (
        <Row style={{ justifyContent: 'center' }}>
          <Icon name="leaf-outline" size={16} color={colors.muted} />
          <T kind="caption" style={{ color: colors.muted }}>
            Made for the way you eat at home.
          </T>
        </Row>
      ) : null}
    </Screen>
  );
}
