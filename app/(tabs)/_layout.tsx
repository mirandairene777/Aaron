import { Tabs } from 'expo-router';
import { ChartNoAxesColumnIncreasing, ScanLine, Sparkles, Utensils } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import colors from '../../lib/colors.json';

const items = [
  { name: 'index', title: 'Today', Icon: Utensils, left: '14%' },
  { name: 'scan', title: 'Scan', Icon: ScanLine, left: '50%' },
  { name: 'irene', title: 'Irene', Icon: Sparkles, left: '72%' },
  { name: 'stats', title: 'Stats', Icon: ChartNoAxesColumnIncreasing, left: '91%' },
] as const;

export default function TabLayout() {
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background } }}
      tabBar={({ state, emitter, navigateToTab }) => (
        <View className="border-t border-border bg-tabBar" style={{ height: 68 + bottom }}>
          {items.map(({ name, title, Icon, left }) => {
            const route = state.routes.find((item) => item.name === name);
            if (!route) return null;
            const selected = state.routes[state.index].key === route.key;
            const scan = name === 'scan';
            const color = selected || scan ? colors.primary : colors.textSecondary;
            return (
              <Pressable key={name} accessibilityRole="tab" accessibilityLabel={title}
                accessibilityState={{ selected }} style={{ position: 'absolute', left, marginLeft: -28, width: 56, top: scan ? -12 : 8 }}
                className="items-center gap-1 py-1" onPress={() => {
                  const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                  if (!selected && !event.defaultPrevented) navigateToTab(route.key);
                }}>
                <View className={scan ? 'h-12 w-12 items-center justify-center rounded-2xl bg-primary' : 'h-7 justify-center'}>
                  <Icon size={21} color={scan ? colors.background : color} />
                </View>
                <Text style={{ color }} className="text-xs font-semibold">{title}</Text>
              </Pressable>
            );
          })}
        </View>
      )}>
      {items.map(({ name, title }) => <Tabs.Screen key={name} name={name} options={{ title }} />)}
    </Tabs>
  );
}
