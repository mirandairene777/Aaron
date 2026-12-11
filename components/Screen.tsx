import type { ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import colors from '../lib/colors.json';

export function Screen({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }}>
        <View className="mx-auto w-full max-w-xl gap-5 p-6">
          <View className="flex-row items-start justify-between gap-3"><Text accessibilityRole="header" className="flex-1 text-4xl font-bold text-textPrimary">{title}</Text>{action}</View>
          {children}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
