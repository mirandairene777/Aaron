import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Modal, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';
import { Action, Choice, Field } from '../../components/ForestControls';
import { IreneAvatar } from '../../components/IreneAvatar';
import { Card, SectionTitle, Track } from '../../components/NutritionUI';
import { Screen } from '../../components/Screen';
import { useToast } from '../../components/Toast';
import colors from '../../lib/colors.json';
import { client, fetchMeals, metricsKey, problem, useTodayKey } from '../../lib/dashboard';
import { dateKey, dateLabel, dateRange, fromDateKey, shiftDate } from '../../lib/dates';
import { microLabels } from '../../lib/meal-scan';
import { profileKey, useProfile } from '../../lib/profile';

const views = ['Progress', 'Food Wrapped (Funsies)'] as const;
const periods = [
  { label: 'Week', days: 7, phrase: 'this week' },
  { label: 'Month', days: 30, phrase: 'this month' },
  { label: 'Year', days: 365, phrase: 'this year' },
  { label: 'All-Time', days: null, phrase: 'all time' },
] as const;

type Weight = { log_date: string; weight_kg: number };
type Leader = { canonical_name: string; emoji: string; times_eaten: number; avg_irene_rating: number | null;
  total_calories: number; last_eaten: string };

const format = (value: number) => Number(value.toFixed(1)).toLocaleString();

export default function Stats() {
  const [view, setView] = useState<typeof views[number]>('Progress');
  return <Screen title="Stats">
    <View className="flex-row flex-wrap gap-2">
      {views.map((item) => <Choice key={item} label={item} selected={item === view} onPress={() => setView(item)} />)}
    </View>
    {view === 'Progress' ? <Progress /> : <Wrapped />}
  </Screen>;
}

function WeightChart({ points, start, goal }: { points: Weight[]; start: string; goal: number | null }) {
  if (!points.length) return <Text className="text-textSecondary">Log a weight to start your chart.</Text>;
  const values = points.map((point) => Number(point.weight_kg));
  if (goal != null) values.push(goal);
  const low = Math.min(...values) - 0.5;
  const high = Math.max(...values) + 0.5;
  const x = (day: string) => 10 + Math.max(0, Math.min(30, Math.round(
    (fromDateKey(day).getTime() - fromDateKey(start).getTime()) / 86_400_000))) * 10;
  const y = (weight: number) => 12 + (high - weight) / (high - low) * 100;
  return <Svg width="100%" height={128} viewBox="0 0 320 124" accessibilityLabel="30-day weight chart">
    {goal != null && <Line x1={0} x2={320} y1={y(goal)} y2={y(goal)} stroke={colors.textSecondary} strokeDasharray="5 4" />}
    <Polyline points={points.map((point) => `${x(point.log_date)},${y(Number(point.weight_kg))}`).join(' ')}
      fill="none" stroke={colors.primary} strokeWidth={3} />
    {points.map((point) => <Circle key={point.log_date} cx={x(point.log_date)} cy={y(Number(point.weight_kg))} r={3.5} fill={colors.primary} />)}
  </Svg>;
}

function Progress() {
  const today = useTodayKey();
  const start = shiftDate(today, -6);
  const monthStart = shiftDate(today, -30);
  const profile = useProfile();
  const cache = useQueryClient();
  const showToast = useToast();
  const [showWeight, setShowWeight] = useState(false);
  const [weightText, setWeightText] = useState('');
  const weekly = useQuery({ queryKey: ['progress', 'meals', today], queryFn: () => fetchMeals(start, shiftDate(today, 1)) });
  const weights = useQuery({
    queryKey: ['progress', 'weight', today],
    queryFn: async () => {
      const { data, error } = await client().from('daily_metrics').select('log_date, weight_kg')
        .gte('log_date', monthStart).lte('log_date', today).not('weight_kg', 'is', null).order('log_date');
      if (error) throw error;
      return data as Weight[];
    },
  });
  const save = useMutation({
    mutationFn: async (weight: number) => {
      const { data, error } = await client().rpc('log_weight', { p_date: today, p_weight: weight });
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      cache.setQueryData(metricsKey(today), data);
      void cache.invalidateQueries({ queryKey: ['progress', 'weight'] });
      void cache.invalidateQueries({ queryKey: profileKey });
      setShowWeight(false);
      showToast('Weight logged for today.');
    },
  });
  const current = weights.data?.at(-1)?.weight_kg ?? profile.data?.current_weight_kg;
  const goal = profile.data?.goal_weight_kg == null ? null : Number(profile.data.goal_weight_kg);
  const delta = weights.data && weights.data.length > 1 && current != null
    ? Number(current) - Number(weights.data[0].weight_kg) : null;
  const calorieTarget = profile.data?.daily_calories ?? 0;
  const days = dateRange(start, 7).map((day) => ({
    day, calories: weekly.data?.filter((meal) => dateKey(new Date(meal.logged_at)) === day)
      .reduce((sum, meal) => sum + meal.calories, 0) ?? 0,
  }));
  const chartMax = Math.max(1, calorieTarget, ...days.map((item) => item.calories)) * 1.15;
  const weight = Number(weightText.trim().replace(',', '.'));

  return <>
    <Card>
      <SectionTitle>Weight Progress</SectionTitle>
      <View className="flex-row flex-wrap justify-between gap-2">
        <Text className="text-3xl font-bold text-primary">{current == null ? '—' : `${format(Number(current))} kg`}</Text>
        <Text className="text-textSecondary">{delta == null ? '30-day change · —' : `30-day change · ${delta > 0 ? '+' : ''}${format(delta)} kg`}</Text>
      </View>
      {weights.isError ? <Action label="Retry weight history" secondary onPress={() => void weights.refetch()} /> :
        weights.isSuccess ? <WeightChart points={weights.data} start={monthStart} goal={goal} /> : <Text className="text-textSecondary">Loading weight…</Text>}
      {goal != null && <Text className="text-sm text-textSecondary">Goal · {format(goal)} kg</Text>}
      <Action label="Log Today’s Weight" secondary onPress={() => {
        save.reset();
        setWeightText(current == null ? '' : String(current));
        setShowWeight(true);
      }} />
    </Card>

    <Card>
      <SectionTitle>Weekly Calorie Consistency</SectionTitle>
      <Text className="text-textSecondary">Daily target · {calorieTarget.toLocaleString()} kcal</Text>
      {weekly.isError ? <Action label="Retry weekly totals" secondary onPress={() => void weekly.refetch()} /> :
        weekly.isSuccess ? <>
          <View style={{ height: 140 }} className="relative flex-row items-end justify-around gap-1">
            {calorieTarget > 0 && <View className="absolute left-0 right-0 border-t border-dashed border-textSecondary"
              style={{ bottom: 140 * calorieTarget / chartMax }} />}
            {days.map(({ day, calories }) => <View key={day} accessible accessibilityLabel={`${dateLabel(day)}: ${calories} kcal`}
              className="max-w-10 flex-1 rounded-t-lg bg-primary" style={{ height: Math.max(2, 140 * calories / chartMax) }} />)}
          </View>
          <View className="flex-row justify-around">
            {days.map(({ day }) => <Text key={day} className="text-xs text-textSecondary">{fromDateKey(day).toLocaleDateString(undefined, { weekday: 'short' })}</Text>)}
          </View>
        </> : <Text className="text-textSecondary">Loading calories…</Text>}
    </Card>

    <Card>
      <SectionTitle>Micronutrient Scorecard</SectionTitle>
      <Text className="text-textSecondary">Average daily fulfillment across the last 7 days</Text>
      {weekly.isSuccess && Object.entries(microLabels).map(([key, [label]]) => {
        const nutrient = key as keyof typeof microLabels;
        const target = Number(profile.data?.micro_targets?.[key]) || 0;
        const average = weekly.data.reduce((sum, meal) => sum + (Number(meal.micros?.[nutrient]) || 0), 0) / 7;
        const ratio = target > 0 ? average / target : 0;
        return <View key={key} className="gap-1">
          <View className="flex-row justify-between">
            <Text className="font-semibold text-textPrimary">{label}</Text>
            <Text className="text-textSecondary">{target ? `${Math.round(ratio * 100)}%` : '—'}</Text>
          </View>
          <Track ratio={ratio} color={colors.mint} />
        </View>;
      })}
    </Card>

    <Modal visible={showWeight} transparent animationType="fade" onRequestClose={() => { if (!save.isPending) setShowWeight(false); }}>
      <View className="flex-1 justify-center bg-black/75 px-6">
        <View className="mx-auto w-full max-w-sm">
          <Card>
            <SectionTitle>Log Today’s Weight</SectionTitle>
            <Field label="Weight (kg)" value={weightText} onChangeText={setWeightText} keyboardType="decimal-pad" editable={!save.isPending} />
            <Action label="Save weight" busy={save.isPending} disabled={!Number.isFinite(weight) || weight < 25 || weight > 500}
              onPress={() => save.mutate(weight)} />
            <Action label="Cancel" secondary disabled={save.isPending} onPress={() => setShowWeight(false)} />
            {save.isError && <Text accessibilityRole="alert" className="text-textSecondary">{problem(save.error, 'Could not save your weight.')}</Text>}
          </Card>
        </View>
      </View>
    </Modal>
  </>;
}

function Wrapped() {
  const [period, setPeriod] = useState<(typeof periods)[number]>(periods[0]);
  const profile = useProfile();
  const today = useTodayKey();
  const leaderboard = useQuery({
    queryKey: ['wrapped', today, period.days],
    enabled: !!profile.data?.id,
    queryFn: async () => {
      const { data, error } = await client().rpc('get_meal_leaderboard', { p_user_id: profile.data?.id, p_days: period.days });
      if (error) throw error;
      return data as Leader[];
    },
  });
  const champions = leaderboard.data?.slice(0, 3) ?? [];
  const first = champions[0];
  const ranks = [2, 1, 3] as const;

  return <>
    <View className="flex-row flex-wrap gap-2">{periods.map((item) => <Choice key={item.label} label={item.label}
      selected={item.label === period.label} onPress={() => setPeriod(item)} />)}</View>
    {leaderboard.isPending && <Text className="text-textSecondary">Loading favorites…</Text>}
    {leaderboard.isError && <Action label="Retry Food Wrapped" secondary onPress={() => void leaderboard.refetch()} />}
    {leaderboard.isSuccess && !first && <Text className="text-textSecondary">Log meals to discover your favorites.</Text>}
    {!!first && <>
      <SectionTitle>Top Favorites</SectionTitle>
      <View className="flex-row items-end justify-center gap-2">
        {ranks.map((rank) => {
          const meal = champions[rank - 1];
          if (!meal) return null;
          return <View key={meal.canonical_name} className="flex-1 items-center gap-2 rounded-t-2xl border border-border bg-surface px-2 py-3"
            style={{ minHeight: rank === 1 ? 186 : rank === 2 ? 155 : 137 }}>
            <Text className="text-xl font-bold text-primary">#{rank}</Text>
            <Text className="text-2xl">{meal.emoji}</Text>
            <Text className="text-center font-bold capitalize text-textPrimary">{meal.canonical_name}</Text>
            <Text className="text-center text-xs text-textSecondary">Eaten {meal.times_eaten}x {period.phrase}</Text>
            {rank === 1 && <Text className="text-center text-xs font-semibold text-mint">Certified Loyal Eater</Text>}
          </View>;
        })}
      </View>
      {leaderboard.data?.slice(3).map((meal, index) => <Card key={meal.canonical_name}>
        <View className="flex-row items-center gap-3">
          <Text className="font-bold text-primary">#{index + 4}</Text>
          <Text className="text-xl">{meal.emoji}</Text>
          <Text className="flex-1 font-semibold capitalize text-textPrimary">{meal.canonical_name}</Text>
          <View className="items-end">
            <Text className="font-bold text-textPrimary">{meal.times_eaten}x</Text>
            <Text className="text-xs text-textSecondary">{Math.round(meal.total_calories / meal.times_eaten)} kcal avg</Text>
          </View>
        </View>
      </Card>)}
      <Card>
        <View className="flex-row items-center gap-3">
          <IreneAvatar size={52} />
          <View className="flex-1 gap-1">
            <Text className="font-bold text-mint">Irene’s Roast</Text>
            <Text className="text-textPrimary">
              {first.times_eaten >= 5 ? `${first.canonical_name} showed up ${first.times_eaten} times. At this point it deserves its own seat at the table.`
                : `${first.canonical_name} took the crown with ${first.times_eaten} ${first.times_eaten === 1 ? 'appearance' : 'appearances'}.`}
              {first.avg_irene_rating == null ? ' You kept the score a mystery.' :
                Number(first.avg_irene_rating) >= 8 ? ` A ${Number(first.avg_irene_rating).toFixed(1)}/10 average? I see the vision.` :
                  ` It averages ${Number(first.avg_irene_rating).toFixed(1)}/10. A favorite with room for a remix.`}
            </Text>
          </View>
        </View>
      </Card>
    </>}
  </>;
}
