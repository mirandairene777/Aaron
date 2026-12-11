import { useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, { cancelAnimation, ReduceMotion, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { IreneAvatar } from './IreneAvatar';

export function IreneLoading({ label, compact = false }: { label: string; compact?: boolean }) {
  const opacity = useSharedValue(0.75);
  useEffect(() => {
    opacity.value = withRepeat(withTiming(0.32, { duration: 720 }), -1, true, undefined, ReduceMotion.System);
    return () => cancelAnimation(opacity);
  }, [opacity]);
  const pulse = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return <View accessibilityLiveRegion="polite" className={compact ? 'gap-2' : 'gap-3 rounded-2xl border border-border bg-surface p-4'}>
    <View className="flex-row items-center gap-2">
      {!compact && <IreneAvatar size={36} />}
      <Text className="flex-shrink font-semibold text-textPrimary">{label}</Text>
    </View>
    <Animated.View style={pulse} accessible={false} importantForAccessibility="no-hide-descendants" className="gap-2">
      <View className="h-3 w-full rounded-full bg-border" />
      <View className="h-3 w-3/4 rounded-full bg-border" />
      {!compact && <View className="h-3 w-1/2 rounded-full bg-border" />}
    </Animated.View>
  </View>;
}
