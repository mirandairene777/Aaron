import { Text, View } from 'react-native';
import { IreneAvatar } from './IreneAvatar';

export function IreneBadge({ label = 'Irene' }: { label?: string }) {
  return (
    <View className="flex-row items-center gap-2 self-start rounded-full bg-surfaceElevated border border-border py-1 pl-1 pr-3">
      <IreneAvatar size={24} />
      <Text className="text-sm font-semibold text-mint">{label}</Text>
    </View>
  );
}
