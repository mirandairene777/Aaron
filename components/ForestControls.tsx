import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import type { TextInputProps } from 'react-native';
import colors from '../lib/colors.json';

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View className="gap-2">
      <Text className="font-semibold text-textPrimary">{label}</Text>
      <TextInput {...props} accessibilityLabel={label} placeholderTextColor={colors.textSecondary}
        className="rounded-xl border border-border bg-surfaceElevated px-4 py-3 text-base text-textPrimary" />
    </View>
  );
}

export function Action({ label, onPress, disabled, busy, secondary }: {
  label: string; onPress: () => void; disabled?: boolean; busy?: boolean; secondary?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled || !!busy, busy }}
      disabled={disabled || busy} onPress={onPress}
      className={secondary ? 'items-center rounded-xl border border-border bg-surfaceElevated p-4 disabled:opacity-50'
        : 'items-center rounded-xl bg-primary p-4 disabled:opacity-50'}>
      {busy ? <ActivityIndicator color={secondary ? colors.primary : colors.background} />
        : <Text className={secondary ? 'font-bold text-textPrimary' : 'font-bold text-background'}>{label}</Text>}
    </Pressable>
  );
}

export function Choice({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress}
      className={selected ? 'rounded-full border border-primary bg-primary px-4 py-2'
        : 'rounded-full border border-border bg-surfaceElevated px-4 py-2'}>
      <Text className={selected ? 'font-semibold text-background' : 'text-textPrimary'}>{label}</Text>
    </Pressable>
  );
}
