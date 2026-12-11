import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput } from 'react-native';
import { IreneBadge } from '../../components/IreneBadge';
import { Screen } from '../../components/Screen';
import { supabase } from '../../lib/supabase';
import { useUiStore } from '../../lib/ui-store';

const inputStyle = 'rounded-xl border border-border bg-surfaceElevated px-4 py-3 text-base text-textPrimary';
const labelStyle = 'font-semibold text-textPrimary';

export default function Login() {
  const mode = useUiStore((state) => state.authMode);
  const setMode = useUiStore((state) => state.setAuthMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const signingUp = mode === 'signup';
  const action = signingUp ? 'Create account' : 'Sign in';

  async function submit() {
    if (!supabase || busy || !email.trim() || !password) return;
    setBusy(true);
    setMessage('');
    try {
      const credentials = { email: email.trim(), password };
      if (signingUp) {
        const { data, error } = await supabase.auth.signUp(credentials);
        if (error) throw error;
        if (!data.session) {
          setMode('login');
          setPassword('');
          setMessage('Check your email to confirm your account, then sign in.');
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword(credentials);
        if (error) throw error;
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Authentication failed. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const disabled = busy || !supabase || !email.trim() || !password;

  return (
    <Screen title={action}>
      <IreneBadge label="Irene | Nutrition coach" />
      {!supabase && <Text accessibilityRole="alert" className="text-textSecondary">
        Add your Supabase URL and anon key to .env to enable accounts.
      </Text>}
      <Text className={labelStyle}>Email</Text>
      <TextInput accessibilityLabel="Email" className={inputStyle} value={email}
        onChangeText={setEmail} autoCapitalize="none" autoCorrect={false}
        autoComplete="email" keyboardType="email-address" editable={!busy} />
      <Text className={labelStyle}>Password</Text>
      <TextInput accessibilityLabel="Password" className={inputStyle} value={password}
        onChangeText={setPassword} secureTextEntry autoCapitalize="none"
        autoComplete={signingUp ? 'new-password' : 'current-password'}
        editable={!busy} onSubmitEditing={() => void submit()} />
      {message ? <Text accessibilityRole="alert" className="text-textSecondary">{message}</Text> : null}
      <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!disabled, busy }}
        accessibilityLabel={action} className="items-center rounded-xl bg-primary p-4 disabled:opacity-50"
        disabled={!!disabled} onPress={() => void submit()}>
        {busy ? <ActivityIndicator color="#0D130F" /> : <Text className="font-bold text-background">{action}</Text>}
      </Pressable>
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => {
        setMode(signingUp ? 'login' : 'signup');
        setMessage('');
      }}>
        <Text className="font-semibold text-primary">
          {signingUp ? 'Already have an account? Sign in' : 'New here? Create an account'}
        </Text>
      </Pressable>
    </Screen>
  );
}
