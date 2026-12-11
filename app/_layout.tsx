import '../global.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Session } from '@supabase/supabase-js';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Platform, View } from 'react-native';
import { supabase } from '../lib/supabase';
import { useProfile } from '../lib/profile';
import { useMealDraft } from '../lib/meal-scan';
import { useUiStore } from '../lib/ui-store';
import { ToastViewport } from '../components/Toast';
import { clearMealReminders, configureReminders } from '../lib/reminders';
import colors from '../lib/colors.json';
import { Action } from '../components/ForestControls';
import { Screen } from '../components/Screen';

export default function RootLayout() {
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null);

  useEffect(() => {
    const client = supabase;
    if (!client) return;

    const { data: { subscription } } = client.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    const appState = Platform.OS === 'web' ? undefined : AppState.addEventListener('change', (state) => {
      if (state === 'active') void client.auth.startAutoRefresh();
      else void client.auth.stopAutoRefresh();
    });
    if (appState && AppState.currentState === 'active') void client.auth.startAutoRefresh();

    return () => {
      subscription.unsubscribe();
      appState?.remove();
      if (appState) void client.auth.stopAutoRefresh();
    };
  }, []);

  useEffect(() => {
    void configureReminders().catch(() => {});
  }, []);

  useEffect(() => {
    if (session === null) void clearMealReminders().catch(() => {});
  }, [session]);

  if (session === undefined) {
    return <View className="flex-1 items-center justify-center bg-background">
      <ActivityIndicator accessibilityLabel="Restoring your session" color={colors.primary} />
    </View>;
  }

  return <SessionNavigation key={session?.user.id ?? 'signed-out'} signedIn={!!session} />;
}

function SessionNavigation({ signedIn }: { signedIn: boolean }) {
  const [queryClient] = useState(() => new QueryClient());

  useEffect(() => () => {
    queryClient.clear();
    useMealDraft.getState().setDraft(null);
    useUiStore.getState().setSelectedDate(null);
    useUiStore.getState().clearToast();
  }, [queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <View className="relative flex-1 bg-background">
        <SessionRoutes signedIn={signedIn} />
        <ToastViewport />
      </View>
    </QueryClientProvider>
  );
}
function SignedInRoutes() {
  const profile = useProfile();
  if (profile.isPending) return <View className="flex-1 items-center justify-center bg-background">
    <ActivityIndicator accessibilityLabel="Loading your profile" color={colors.primary} />
  </View>;
  if (profile.isError) return <Screen title="Could not load your profile">
    <Action label="Try again" onPress={() => void profile.refetch()} />
    <Action label="Sign out" secondary onPress={() => void supabase?.auth.signOut({ scope: 'local' })} />
  </Screen>;
  return <SessionRoutes signedIn onboarding={profile.data.onboarding_completed !== true} />;
}

function SessionRoutes({ signedIn, onboarding }: { signedIn: boolean; onboarding?: boolean }) {
  if (signedIn && onboarding === undefined) return <SignedInRoutes />;
  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Protected guard={signedIn && !onboarding}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="meal-review" />
          <Stack.Screen name="settings" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && !!onboarding}>
          <Stack.Screen name="(onboarding)/index" />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="(auth)/login" />
        </Stack.Protected>
      </Stack>
    </>
  );
}
