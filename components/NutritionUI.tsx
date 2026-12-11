import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import Animated, { ReduceMotion, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import { useEffect } from 'react';
import Svg, { Circle } from 'react-native-svg';
import colors from '../lib/colors.json';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
export const macroDisplay = [
  { key: 'protein_g', label: 'Protein', color: colors.protein },
  { key: 'carbs_g', label: 'Carbs', color: colors.carbs },
  { key: 'fat_g', label: 'Fat', color: colors.fat },
] as const;

export function Card({ children }: { children: ReactNode }) {
  return <View className="gap-3 rounded-3xl border border-border bg-surface p-4">{children}</View>;
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <Text accessibilityRole="header" className="text-xl font-bold text-textPrimary">{children}</Text>;
}

export function Track({ ratio, color }: { ratio: number; color: string }) {
  return <View className="h-2 overflow-hidden rounded-full bg-border">
    <View className="h-2 rounded-full" style={{ backgroundColor: color, width: `${Math.min(100, Math.max(0, ratio * 100))}%` }} />
  </View>;
}

export function Ring({ size, value, color = colors.primary, children }: {
  size: number; value: number; color?: string; children: ReactNode;
}) {
  const radius = size / 2 - 7;
  const circumference = 2 * Math.PI * radius;
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withTiming(Math.min(1, Math.max(0, value)), { duration: 450, reduceMotion: ReduceMotion.System });
  }, [progress, value]);
  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: circumference * (1 - progress.value) }));

  return <View style={{ width: size, height: size }} className="items-center justify-center">
    <Svg width={size} height={size} style={{ position: 'absolute' }}>
      <Circle cx={size / 2} cy={size / 2} r={radius} stroke={colors.border} strokeWidth={8} fill="none" />
      <AnimatedCircle cx={size / 2} cy={size / 2} r={radius} rotation={-90} origin={`${size / 2}, ${size / 2}`}
        stroke={color} strokeWidth={8} strokeLinecap="round" fill="none"
        strokeDasharray={[circumference, circumference]} animatedProps={animatedProps} />
    </Svg>
    {children}
  </View>;
}
