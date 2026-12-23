import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CodeField } from '@/components/ui/CodeField';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { useSession } from '@/contexts/AuthContext';
import { useSendSignInCode, useVerifySignInCode } from '@/hooks/useSignIn';
import { isEmail } from '@/lib/api/auth';
import { ApiError, errorKey } from '@/lib/api/errors';
import { SIGN_IN_CODE_LENGTH } from '@/lib/constants';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

const is = (error: unknown, code: ApiError['code']) =>
  error instanceof ApiError && error.code === code;

// An email address, then the code sent to it.
export function SignInScreen() {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const { signIn } = useSession();
  const send = useSendSignInCode();
  const verify = useVerifySignInCode();
  const [email, setEmail] = useState('');
  // The address the code went to. Until then the email field is shown.
  const [sentTo, setSentTo] = useState<string>();
  const [code, setCode] = useState('');
  const [emailError, setEmailError] = useState(false);

  const sendCode = (to: string) => {
    if (send.isPending) return;
    if (!isEmail(to)) {
      setEmailError(true);
      return;
    }
    send.mutate(to, {
      // Only now is the old code, and what was said about it, out of date.
      onSuccess: () => {
        verify.reset();
        setCode('');
        setSentTo(to.trim());
      },
    });
  };

  const expired = is(verify.error, 'code_expired');

  const submit = (typed: string) => {
    if (!sentTo || typed.length < SIGN_IN_CODE_LENGTH) return;
    verify.mutate({ email: sentTo, code: typed }, { onSuccess: signIn });
  };

  const changeCode = (typed: string) => {
    if (typed === code) return;
    // The message was about the code that was there. An expired one stays until a new code
    // has been sent.
    if (verify.error && !expired) verify.reset();
    setCode(typed);
    // Submits itself on the last digit.
    submit(typed);
  };

  const otherEmail = () => {
    send.reset();
    verify.reset();
    setSentTo(undefined);
  };

  const codeError =
    verify.error && (expired || is(verify.error, 'code_wrong'))
      ? t(errorKey(verify.error))
      : undefined;
  // What is not about the code itself, such as no network.
  const failure = send.error ?? (codeError ? null : verify.error);

  const form = sentTo ? (
    <Card padded>
      <Text style={[styles.text, { color: colors.ink }]}>
        {t('signIn.codeSentTo', { email: sentTo })}
      </Text>
      <CodeField
        label={t('signIn.codeLabel')}
        length={SIGN_IN_CODE_LENGTH}
        value={code}
        onChangeText={changeCode}
        error={codeError}
        // A code typed while a new one is on its way would be thrown away.
        editable={!verify.isPending && !send.isPending}
      />
      {failure && <Notice kind="error" text={t(errorKey(failure))} />}
      {expired ? (
        <Button
          label={send.isPending ? t('signIn.sending') : t('signIn.sendNew')}
          loading={send.isPending}
          onPress={() => sendCode(sentTo)}
        />
      ) : (
        <Button
          label={verify.isPending ? t('signIn.signingIn') : t('signIn.submit')}
          loading={verify.isPending}
          disabled={code.length < SIGN_IN_CODE_LENGTH}
          onPress={() => submit(code)}
        />
      )}
      <Button
        label={t('signIn.otherEmail')}
        variant="ghost"
        disabled={verify.isPending || send.isPending}
        onPress={otherEmail}
      />
    </Card>
  ) : (
    <Card padded>
      <TextField
        label={t('signIn.emailLabel')}
        value={email}
        onChangeText={(value) => {
          setEmail(value);
          setEmailError(false);
        }}
        error={emailError ? t('signIn.emailInvalid') : undefined}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        returnKeyType="send"
        onSubmitEditing={() => sendCode(email)}
      />
      {failure && <Notice kind="error" text={t(errorKey(failure))} />}
      <Button
        label={send.isPending ? t('signIn.sending') : t('signIn.send')}
        loading={send.isPending}
        onPress={() => sendCode(email)}
      />
    </Card>
  );

  return (
    <Screen>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={[styles.name, { color: colors.ink }]}>
          {t('app.name')}
        </Text>
        <Text style={[styles.slogan, { color: colors.ink }]}>{t('app.slogan')}</Text>
      </View>
      {form}
      {__DEV__ && (
        <Card padded>
          <Text style={[styles.text, { color: colors.inkMuted }]}>{t('developer.signInHint')}</Text>
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: spacing.space2, paddingVertical: spacing.space8 },
  name: { ...typography.display, textAlign: 'center' },
  slogan: { ...typography.body, textAlign: 'center' },
  text: typography.body,
});
