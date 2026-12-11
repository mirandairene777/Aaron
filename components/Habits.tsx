import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pedometer } from 'expo-sensors';
import { useEffect, useState } from 'react';
import { AppState, Platform, ScrollView, Text, View } from 'react-native';
import colors from '../lib/colors.json';
import { client, metricsKey, problem, useMetrics } from '../lib/dashboard';
import type { Fast, Metrics } from '../lib/dashboard';
import { formatElapsed, fromDateKey, shiftDate } from '../lib/dates';
import { Action } from './ForestControls';
import { Card, Ring, SectionTitle, Track } from './NutritionUI';
import { useToast } from './Toast';

type HabitsProps = { date: string; today: string; userId: string; protocol: string | null; weight: number | null; waterGoal: number };

export function Habits(props: HabitsProps) {
  return <View className="gap-3">
    <SectionTitle>Habits</SectionTitle>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
      <View className="w-52"><Fasting {...props} /></View>
      <View className="w-52"><Steps {...props} /></View>
      <View className="w-52"><Water key={props.date} {...props} /></View>
    </ScrollView>
  </View>;
}

function Fasting({ date, today, userId, protocol }: HabitsProps) {
  const cache = useQueryClient();
  const showToast = useToast();
  const isToday = date === today;
  const target = protocol === '18:6' ? 18 : protocol === '16:8' ? 16 : null;
  const query = useQuery({
    queryKey: ['fasting', date, isToday],
    queryFn: async (): Promise<Fast | null> => {
      const start = fromDateKey(date).toISOString();
      const end = fromDateKey(shiftDate(date, 1)).toISOString();
      const query = client().from('fasting_sessions').select('id, start_time, end_time, target_hours, status')
        .lt('start_time', end).or(`end_time.is.null,end_time.gte.${start}`);
      if (isToday) query.order('end_time', { ascending: true, nullsFirst: true });
      const { data, error } = await query.order('start_time', { ascending: false }).limit(1).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const fast = query.data;
  const active = fast?.status === 'active' && !fast.end_time;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!active || !isToday) return;
    const update = () => setNow(Date.now());
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [active, isToday]);
  const selectedEnd = fromDateKey(shiftDate(date, 1)).getTime();
  const elapsed = fast ? Math.max(0, Math.floor((fast.end_time ? new Date(fast.end_time).getTime()
    : isToday ? now : Math.min(now, selectedEnd)) / 1000 - new Date(fast.start_time).getTime() / 1000)) : 0;
  const hours = fast?.target_hours ?? target ?? 0;
  const mutation = useMutation({
    mutationFn: async () => {
      if (active && fast) {
        const { error } = await client().from('fasting_sessions').update({ end_time: new Date().toISOString(), status: 'completed' })
          .eq('id', fast.id).eq('status', 'active');
        if (error) throw error;
      } else if (target) {
        const { error } = await client().from('fasting_sessions').insert({ user_id: userId, target_hours: target });
        if (error && error.code !== '23505') throw error;
      }
    },
    onSuccess: () => showToast(active ? 'Fast ended and logged.' : 'Fast started. Timer is running.'),
    onSettled: () => cache.invalidateQueries({ queryKey: ['fasting'] }),
  });

  return <Card>
    <Text className="font-bold text-textPrimary">Intermittent fasting</Text>
    <View className="items-center">
      <Ring size={98} value={hours ? elapsed / (hours * 3600) : 0} color={colors.mint}>
        <Text className="font-bold text-textPrimary">{formatElapsed(elapsed)}</Text>
        <Text className="text-xs text-textSecondary">{hours ? `${hours} h goal` : 'Off'}</Text>
      </Ring>
    </View>
    {query.isError ? <Action label="Retry" secondary onPress={() => void query.refetch()} /> :
      isToday && (active || target) ? <Action label={active ? 'End Fast' : 'Start Fast'} secondary
        busy={mutation.isPending} disabled={query.isPending} onPress={() => mutation.mutate()} /> :
        <Text className="text-sm text-textSecondary">{fast ? 'Fasting history' : 'No fast recorded'}</Text>}
    {mutation.isError && <Text accessibilityRole="alert" className="text-textSecondary">{problem(mutation.error, 'Could not update your fast.')}</Text>}
  </Card>;
}

function Water({ date, waterGoal }: HabitsProps) {
  const cache = useQueryClient();
  const showToast = useToast();
  const metric = useMetrics(date);
  const mutation = useMutation({
    mutationFn: async (amount: number) => {
      const { data, error } = await client().rpc('add_water', { p_date: date, p_amount: amount });
      if (error) throw error;
      return data;
    },
    onMutate: async (amount) => {
      await cache.cancelQueries({ queryKey: metricsKey(date) });
      const previous = cache.getQueryData<Metrics | null>(metricsKey(date));
      cache.setQueryData<Metrics>(metricsKey(date), {
        log_date: date, steps: null, burned_calories: null, weight_kg: null, ...previous,
        water_ml: (previous?.water_ml ?? 0) + amount,
      });
      return { previous };
    },
    onError: (_error, _amount, context) => {
      cache.setQueryData<Metrics | null>(metricsKey(date), (current) => current
        ? { ...current, water_ml: context?.previous?.water_ml ?? 0 } : null);
    },
    onSuccess: (data: Metrics, amount) => {
      cache.setQueryData<Metrics>(metricsKey(date), (current) => ({ ...(current ?? data), water_ml: data.water_ml }));
      showToast(amount + ' ml of water logged.');
    },
    onSettled: () => cache.invalidateQueries({ queryKey: metricsKey(date) }),
  });
  const water = metric.data?.water_ml ?? 0;

  return <Card>
    <Text className="font-bold text-textPrimary">Water</Text>
    <Text className="text-xl font-bold text-primary">{water.toLocaleString()} ml</Text>
    <Text className="text-xs text-textSecondary">of {waterGoal.toLocaleString()} ml</Text>
    <Track ratio={waterGoal ? water / waterGoal : 0} color={colors.primary} />
    {metric.isError ? <Action label="Retry" secondary onPress={() => void metric.refetch()} /> :
      [250, 500].map((amount) => <Action key={amount} label={`+${amount} ml`} secondary
        disabled={mutation.isPending || metric.isPending} onPress={() => mutation.mutate(amount)} />)}
    {mutation.isError && <Text accessibilityRole="alert" className="text-textSecondary">{problem(mutation.error, 'Could not log water.')}</Text>}
  </Card>;
}

function Steps({ date, today, weight }: HabitsProps) {
  const metric = useMetrics(date);
  const cache = useQueryClient();
  const [status, setStatus] = useState<'checking' | 'available' | 'permission' | 'unavailable' | 'error'>('checking');
  useEffect(() => {
    if (Platform.OS === 'web') { setStatus('unavailable'); return; }
    let canceled = false;
    void Pedometer.isAvailableAsync().then(async (available) => {
      const permissions = available ? await Pedometer.getPermissionsAsync() : null;
      if (!canceled) setStatus(!available ? 'unavailable' : permissions?.granted ? 'available' : 'permission');
    }).catch(() => { if (!canceled) setStatus('unavailable'); });
    return () => { canceled = true; };
  }, []);

  useEffect(() => {
    if (status !== 'available') return;
    let subscription: ReturnType<typeof Pedometer.watchStepCount> | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let canceled = false;
    let baseline = 0;
    let count = 0;
    let sent = -1;

    async function sync() {
      timer = undefined;
      try {
        const steps = Platform.OS === 'ios'
          ? (await Pedometer.getStepCountAsync(fromDateKey(today), new Date())).steps
          : baseline + count;
        if (canceled || steps === sent) return;
        sent = steps;
        // Estimate activity-only energy using 100 steps/min and 3.5 gross MET.
        const burned = weight ? Math.round((3.5 - 1) * 3.5 * weight / 200 * (steps / 100)) : 0;
        const { data, error } = await client().rpc('sync_steps', { p_date: today, p_steps: steps, p_burned: burned });
        if (error) throw error;
        if (!canceled) cache.setQueryData<Metrics>(metricsKey(today), (current) => ({
          ...(current ?? data), steps: data.steps, burned_calories: data.burned_calories,
        }));
      } catch {
        if (!canceled) setStatus('error');
      }
    }

    async function watch() {
      try {
        if (Platform.OS === 'android') {
          const { data, error } = await client().from('daily_metrics').select('steps').eq('log_date', today).maybeSingle();
          if (error) throw error;
          baseline = data?.steps ?? 0;
        }
        if (canceled) return;
        subscription = Pedometer.watchStepCount(({ steps }) => {
          count = steps;
          timer ??= setTimeout(() => void sync(), 8_000);
        });
        if (Platform.OS === 'ios') await sync();
      } catch {
        if (!canceled) setStatus('error');
      }
    }

    void watch();
    const appState = AppState.addEventListener('change', (state) => {
      if (Platform.OS === 'ios' && state === 'active' && subscription) void sync();
    });
    return () => {
      canceled = true;
      subscription?.remove();
      appState.remove();
      if (timer) clearTimeout(timer);
    };
  }, [status, today, weight, cache]);

  return <Card>
    <Text className="font-bold text-textPrimary">Steps</Text>
    <Text className="text-xl font-bold text-primary">{(metric.data?.steps ?? 0).toLocaleString()}</Text>
    <Text className="text-xs text-textSecondary">~{metric.data?.burned_calories ?? 0} kcal burned</Text>
    {metric.isError ? <Action label="Retry" secondary onPress={() => void metric.refetch()} /> :
      date === today && status === 'permission' ? <><Text className="text-xs text-textSecondary">Irene uses activity access to show your daily steps.</Text><Action label="Enable steps" secondary onPress={() => {
        void Pedometer.requestPermissionsAsync().then(({ granted }) => setStatus(granted ? 'available' : 'permission'))
          .catch(() => setStatus('unavailable'));
      }} /></> : null}
    {date === today && status === 'unavailable' && <Text className="text-xs text-textSecondary">Step sensor unavailable on this device.</Text>}
    {date === today && status === 'error' && <Action label="Retry step sync" secondary onPress={() => setStatus('available')} />}
    {date === today && status === 'available' && Platform.OS === 'android' &&
      <Text className="text-xs text-textSecondary">Counts while Aaron is open.</Text>}
  </Card>;
}
