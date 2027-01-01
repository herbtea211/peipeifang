import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NavigationBar } from '@/components/ui/navigation-bar';
import { SocialLoginButton } from '@/components/ui/social-login-button';
import { LayoutSpacing, LightColors } from '@/constants/theme';
import { useAndroidRootBack } from '@/hooks/use-android-root-back';
import { useAuthAttempt } from '@/hooks/use-auth-attempt';
import { useAuth } from '@/hooks/use-auth';
import { mockSocialLogin, requestOtp } from '@/services/mock-auth';
import type { SocialProvider } from '@/types/auth';
import { showAlert } from '@/utils/alert';

export default function LoginScreen() {
  const router = useRouter();
  const { setVerificationEmail } = useAuth();
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState(false);
  const { busy, isPending, run, status } = useAuthAttempt();
  useAndroidRootBack(isPending);
  const normalizedEmail = email.trim().toLowerCase();

  useFocusEffect(useCallback(() => {
    setVerificationEmail(null);
  }, [setVerificationEmail]));

  function changeEmail(next: string) {
    if (isPending() || next === email) return;
    setEmail(next);
    setEmailError(false);
  }

  function sendOtp() {
    if (!normalizedEmail || isPending()) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setEmailError(true);
      return;
    }
    if (!requestOtp(normalizedEmail)) {
      showAlert('請稍候', '取得驗證碼後需等待 15 秒才能再次請求。');
      return;
    }
    setVerificationEmail(normalizedEmail);
    router.push('/verification');
  }

  function loginWith(provider: SocialProvider) {
    void run(async (save) => {
      const session = mockSocialLogin(provider);
      if (session) await save(session);
    }, () => showAlert('登入失敗', `暫時無法使用${provider === 'apple' ? 'Apple' : 'Google'}登入，請稍後再試。`));
  }

  return (
    <SafeAreaView style={styles.screen}>
      <NavigationBar title="登入" />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <Input
          accessibilityLabel="電子郵件"
          placeholder="xxxxxx@mail.com"
          value={email}
          disabled={busy}
          onChangeText={changeEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          rightIcon="x"
          rightIconAccessibilityLabel="清除電子郵件"
          onRightIconPress={() => changeEmail('')}
          error={emailError}
          helperText={emailError ? 'mail格式錯誤無法發送驗證碼' : undefined}
        />
        <View style={styles.submitRow}>
          <Button label="取得驗證碼" showLeftIcon={false} disabled={!normalizedEmail || busy} onPress={sendOtp} />
        </View>
        <View style={styles.divider} />
        <View style={styles.providers}>
          <SocialLoginButton provider="apple" disabled={busy} onPress={() => void loginWith('apple')} />
          <SocialLoginButton provider="google" disabled={busy} onPress={() => void loginWith('google')} />
        </View>
      </ScrollView>
      {status}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: LightColors.background },
  content: { width: '100%', maxWidth: 510, alignSelf: 'center', alignItems: 'center', paddingHorizontal: LayoutSpacing.xxl * 2, paddingTop: LayoutSpacing.xl * 4, paddingBottom: LayoutSpacing.xl, gap: LayoutSpacing.xxl },
  submitRow: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'center' },
  divider: { width: '100%', height: StyleSheet.hairlineWidth, backgroundColor: LightColors.buttonDisabled, marginVertical: LayoutSpacing.lg },
  providers: { flexDirection: 'row', gap: LayoutSpacing.xxl },
});
