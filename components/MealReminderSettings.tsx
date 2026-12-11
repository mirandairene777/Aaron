import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Switch, Text, View } from 'react-native';
import colors from '../lib/colors.json';
import { problem } from '../lib/dashboard';
import { getMealReminders, mealReminders, remindersSupported, setMealReminder } from '../lib/reminders';
import type { ReminderKey } from '../lib/reminders';
import { Action } from './ForestControls';
import { Card, SectionTitle } from './NutritionUI';
import { useToast } from './Toast';

const keys = Object.keys(mealReminders) as ReminderKey[];

export function MealReminderSettings({ userId }: { userId: string }) {
  const cache = useQueryClient();
  const showToast = useToast();
  const queryKey = ['meal-reminders', userId];
  const reminders = useQuery({
    queryKey, enabled: remindersSupported, queryFn: () => getMealReminders(userId),
  });
  const toggle = useMutation({
    mutationFn: ({ key, enabled }: { key: ReminderKey; enabled: boolean }) => setMealReminder(key, enabled, userId),
    onSuccess: (_result, { key, enabled }) => {
      cache.setQueryData(queryKey, (previous: Record<ReminderKey, boolean> | undefined) => ({
        lunch: false, dinner: false, ...previous, [key]: enabled,
      }));
      showToast(`${mealReminders[key].label} reminder turned ${enabled ? 'on' : 'off'}.`);
    },
    onSettled: () => cache.invalidateQueries({ queryKey }),
  });

  return <Card>
    <SectionTitle>Irene’s meal reminders</SectionTitle>
    {!remindersSupported ? <Text className="text-textSecondary">Meal reminders are available in the Android and iOS app.</Text> : <>
      {keys.map((key) => <View key={key} className="flex-row items-center justify-between gap-3">
        <View className="flex-1 gap-1">
          <Text className="font-semibold text-textPrimary">{mealReminders[key].label}</Text>
          <Text className="text-sm text-textSecondary">{mealReminders[key].time} · device time</Text>
        </View>
        <Switch accessibilityLabel={`${mealReminders[key].label} reminder`}
          disabled={reminders.isPending || reminders.isError || toggle.isPending}
          value={reminders.data?.[key] ?? false} onValueChange={(enabled) => toggle.mutate({ key, enabled })}
          trackColor={{ false: colors.border, true: colors.mint }} thumbColor={colors.textPrimary} />
      </View>)}
      {reminders.isError && <Action label="Retry loading reminders" secondary onPress={() => void reminders.refetch()} />}
      {toggle.isError && <Text accessibilityRole="alert" className="text-textSecondary">
        {problem(toggle.error, 'Could not update this reminder.')}
      </Text>}
    </>}
  </Card>;
}
