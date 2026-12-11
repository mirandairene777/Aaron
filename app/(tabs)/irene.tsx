import { useMutation, useQueryClient } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Action } from '../../components/ForestControls';
import { IreneAvatar } from '../../components/IreneAvatar';
import { IreneLoading } from '../../components/IreneLoading';
import { useToast } from '../../components/Toast';
import { Card, macroDisplay, SectionTitle } from '../../components/NutritionUI';
import { Screen } from '../../components/Screen';
import { client, problem, useDailyAudit, useTodayKey } from '../../lib/dashboard';
import type { Audit } from '../../lib/dashboard';
import { dateLabel } from '../../lib/dates';
import { useProfile } from '../../lib/profile';
import { useUiStore } from '../../lib/ui-store';

export default function Irene() {
  const today = useTodayKey();
  const date = useUiStore((state) => state.selectedDate) ?? today;
  const audit = useDailyAudit(date, true);
  const cache = useQueryClient();
  const showToast = useToast();
  const profile = useProfile();
  const ids = useRef(new WeakMap<Audit['smart_meal_plan'][number], string>());
  const [logged, setLogged] = useState<string[]>([]);

  const log = useMutation({
    mutationFn: async (idea: Audit['smart_meal_plan'][number]) => {
      if (!profile.data?.id) throw new Error('Your profile is still loading.');
      const id = ids.current.get(idea) ?? randomUUID();
      ids.current.set(idea, id);
      const { reason, ...meal } = idea;
      const { error } = await client().from('meal_logs').upsert({
        ...meal, id, user_id: profile.data.id, calories: Math.round(meal.calories),
      }, { onConflict: 'id', ignoreDuplicates: true });
      if (error) throw error;
      return id;
    },
    onSuccess: (id) => {
      setLogged((previous) => [...previous, id]);
      showToast('Meal idea logged for today!');
      void cache.invalidateQueries({ queryKey: ['meals'] });
      void cache.invalidateQueries({ queryKey: ['progress'] });
      void cache.invalidateQueries({ queryKey: ['wrapped'] });
    },
  });

  return <Screen title="Irene">
    <Card>
      <View className="flex-row items-center gap-4">
        <IreneAvatar size={72} />
        <View className="flex-1">
          <Text className="font-bold text-mint">Daily Nutrition Audit</Text>
          <Text className="text-sm text-textSecondary">{dateLabel(date)}</Text>
        </View>
        <Text className="rounded-2xl bg-primary px-4 py-2 text-3xl font-bold text-background">{audit.data?.daily_grade ?? '—'}</Text>
      </View>
      {audit.isFetching ? <IreneLoading label="Irene is checking your daily totals" /> :
        <View className="rounded-2xl rounded-tl-none border border-border bg-surfaceElevated p-3">
          <Text className="text-textPrimary">{audit.data?.overall_verdict ?? 'Refresh to get a check-in and meal ideas.'}</Text>
        </View>}
      {audit.isError && <Text accessibilityRole="alert" className="text-textSecondary">{problem(audit.error, 'Could not load this audit.')}</Text>}
      <Action label="Refresh Audit" busy={audit.isFetching} onPress={() => void audit.refetch()} />
    </Card>

    {!!audit.data && <>
      <SectionTitle>Nutrient Gaps</SectionTitle>
      {audit.data.nutrient_gaps.map((gap, index) => <Card key={`${gap.nutrient}-${index}`}>
        <View className="flex-row items-center justify-between gap-2">
          <Text className="font-bold text-textPrimary">{gap.nutrient}</Text>
          <Text className={gap.status === 'low' ? 'rounded-full bg-surfaceElevated px-3 py-1 font-semibold text-carbs'
            : 'rounded-full bg-surfaceElevated px-3 py-1 font-semibold text-mint'}>{gap.status.toUpperCase()}</Text>
        </View>
        <Text className="text-textSecondary">{gap.message}</Text>
      </Card>)}
      <SectionTitle>Smart Next-Meal Ideas</SectionTitle>
      {date !== today && <Text className="text-sm text-textSecondary">Meal ideas are logged for today.</Text>}
      {audit.data.smart_meal_plan.map((idea, index) => {
        const id = ids.current.get(idea);
        const saved = id !== undefined && logged.includes(id);
        return <Card key={`${idea.canonical_name}-${index}`}>
          <Text className="text-lg font-bold text-textPrimary">{idea.meal_emoji} {idea.meal_name}</Text>
          <Text className="text-textSecondary">{idea.reason}</Text>
          <View className="flex-row flex-wrap gap-2">
            <Text className="rounded-lg bg-surfaceElevated px-2 py-1 font-semibold text-primary">{Math.round(idea.calories)} kcal</Text>
            {macroDisplay.map(({ key, label, color }) => <Text key={key} style={{ color }} className="rounded-lg bg-surfaceElevated px-2 py-1">
              {label} {Math.round(idea[key])} g
            </Text>)}
          </View>
          <Action label={saved ? 'Logged' : '+ Log'} disabled={saved || log.isPending} busy={log.isPending && log.variables === idea}
            onPress={() => log.mutate(idea)} />
        </Card>;
      })}
      {log.isError && <Text accessibilityRole="alert" className="text-textSecondary">{problem(log.error, 'Could not log this meal.')}</Text>}
    </>}
  </Screen>;
}
