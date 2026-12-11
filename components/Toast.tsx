import { useEffect } from 'react';
import { CheckCircle2 } from 'lucide-react-native';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import colors from '../lib/colors.json';
import { useUiStore } from '../lib/ui-store';

export function useToast() {
  return useUiStore((state) => state.showToast);
}

export function ToastViewport() {
  const { bottom } = useSafeAreaInsets();
  const toast = useUiStore((state) => state.toast);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => useUiStore.getState().clearToast(), 3800);
    return () => clearTimeout(timer);
  }, [toast]);

  if (!toast) return null;

  return <View pointerEvents="none" className="absolute left-4 right-4 items-center" style={{ bottom: bottom + 76, zIndex: 100 }}>
    <View className="max-w-sm flex-row items-center gap-3 rounded-2xl border border-mint bg-surfaceElevated px-4 py-3">
      <CheckCircle2 size={20} color={colors.mint} />
      <Text accessibilityRole="alert" accessibilityLiveRegion="polite" className="shrink font-semibold text-textPrimary">
        {toast.message}
      </Text>
    </View>
  </View>;
}
