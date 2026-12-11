import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { Settings2 } from 'lucide-react-native';
import { Image, Pressable, Text, View } from 'react-native';
import { CalendarStrip } from '../../components/CalendarStrip';
import { Action } from '../../components/ForestControls';
import { Habits } from '../../components/Habits';
import { IreneAvatar } from '../../components/IreneAvatar';
import { IreneLoading } from '../../components/IreneLoading';
import { Card, macroDisplay, Ring, SectionTitle, Track } from '../../components/NutritionUI';
import { Screen } from '../../components/Screen';
import colors from '../../lib/colors.json';
import { totals, useDailyAudit, useDayMeals, useMetrics, usePhotos, useTodayKey } from '../../lib/dashboard';
import { useProfile } from '../../lib/profile';
import { useUiStore } from '../../lib/ui-store';

const number = (value: number) => Math.round(value).toLocaleString();

export default function Today() {
  const router = useRouter();
  const today = useTodayKey();
  const date = useUiStore((state) => state.selectedDate) ?? today;
  const selectDate = useUiStore((state) => state.setSelectedDate);
  const profile = useProfile();
  const meals = useDayMeals(date);
  const metrics = useMetrics(date);
  const photos = usePhotos(meals.data ?? []);
  const audit = useDailyAudit(date, !!meals.data?.length);
  const user = profile.data;
  const eaten = totals(meals.data ?? []);
  const target = user?.daily_calories ?? 0;
  const burned = metrics.data?.burned_calories ?? 0;
  const budget = target + burned;
  const left = budget - eaten.calories;
  const topGap = audit.data?.nutrient_gaps.find((gap) => gap.status === 'low');
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const name = user?.full_name?.trim().split(/\s+/)[0];
  const loaded = meals.isSuccess && metrics.isSuccess && !!user;

  return (
    <Screen title={name ? `${greeting}, ${name}!` : `${greeting}!`} action={
      <Pressable accessibilityRole="button" accessibilityLabel="Profile settings"
        className="rounded-full border border-border bg-surfaceElevated p-3" onPress={() => router.push('/settings')}>
        <Settings2 size={22} color={colors.primary} />
      </Pressable>}>
      <CalendarStrip selected={date} today={today} onSelect={(key) => selectDate(key === today ? null : key)} />
      <Card>
        <View className="items-center">
          <Ring size={178} value={loaded && budget > 0 ? Math.max(0, left) / budget : 0}>
            <Text className="text-4xl font-bold text-primary">{loaded ? number(left) : '—'}</Text>
            <Text className="text-sm font-semibold text-textSecondary">kcal left</Text>
          </Ring>
        </View>
        <View className="flex-row justify-around gap-2">
          {[['Target', target, !!user], ['Burned', burned, metrics.isSuccess], ['Eaten', eaten.calories, meals.isSuccess]].map(([label, amount, known]) =>
            <View key={String(label)} className="items-center">
              <Text className="font-bold text-textPrimary">{known ? number(Number(amount)) : '—'}</Text>
              <Text className="text-xs text-textSecondary">{String(label)}</Text>
            </View>)}
        </View>
        {macroDisplay.map(({ key, label, color }) => {
          const goal = user?.[key] ?? 0;
          return <View key={key} className="gap-1">
            <View className="flex-row justify-between">
              <Text style={{ color }} className="font-semibold">{label}</Text>
              <Text className="text-textSecondary">{meals.isSuccess ? number(eaten[key]) : '—'} / {goal} g</Text>
            </View>
            <Track ratio={goal ? eaten[key] / goal : 0} color={color} />
          </View>;
        })}
        {(meals.isError || metrics.isError) && <Action label="Retry nutrition totals" secondary onPress={() => {
          void meals.refetch(); void metrics.refetch();
        }} />}
      </Card>

      <LinearGradient colors={['#194A34', colors.surface]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 24, padding: 16, gap: 12 }}>
        <View className="flex-row items-center gap-3">
          <IreneAvatar size={56} />
          <View className="flex-1 gap-1">
            <Text className="font-bold text-mint">Irene’s Daily Check-In</Text>
            {audit.isFetching ? <IreneLoading compact label="Irene is reviewing your meals" /> :
              <Text className="text-sm text-textPrimary">{topGap ? `${topGap.nutrient} · ${topGap.message}`
                : audit.data ? 'Your check-in is ready.' : 'Open Irene to see your check-in and meal ideas.'}</Text>}
          </View>
          <Text accessibilityLabel={`Daily grade ${audit.data?.daily_grade ?? 'unavailable'}`}
            className="rounded-xl bg-surfaceElevated px-3 py-2 text-xl font-bold text-primary">{audit.data?.daily_grade ?? '—'}</Text>
        </View>
        <Action label="Smart Meal Ideas →" onPress={() => router.navigate('/irene')} />
      </LinearGradient>

      {user && <Habits date={date} today={today} userId={user.id} protocol={user.fasting_protocol}
        weight={user.current_weight_kg == null ? null : Number(user.current_weight_kg)} waterGoal={user.water_goal_ml ?? 2500} />}

      <View className="gap-3">
        <SectionTitle>{date === today ? 'Today’s meals' : 'Meals'}</SectionTitle>
        {meals.isPending && <Text className="text-textSecondary">Loading meals…</Text>}
        {meals.isError && <Action label="Retry loading meals" secondary onPress={() => void meals.refetch()} />}
        {meals.isSuccess && !meals.data.length && <Text className="text-textSecondary">No meals logged for this day.</Text>}
        {meals.data?.map((meal) => {
          const url = meal.image_url ? photos.data?.[meal.image_url] : undefined;
          return <Pressable key={meal.id} accessibilityRole="button" accessibilityLabel={`View ${meal.meal_name}`}
            onPress={() => router.push({ pathname: '/meal-review', params: { id: meal.id } })}
            className="flex-row items-center gap-3 rounded-2xl border border-border bg-surface p-3">
            {url ? <Image source={{ uri: url }} className="h-12 w-12 rounded-xl" accessibilityLabel="Meal photo" /> :
              <View className="h-12 w-12 items-center justify-center rounded-xl bg-surfaceElevated"><Text className="text-2xl">{meal.meal_emoji}</Text></View>}
            <View className="flex-1 gap-1">
              <Text className="font-bold text-textPrimary">{meal.meal_name}</Text>
              <Text className="text-xs text-textSecondary">{number(meal.calories)} kcal · {number(meal.protein_g)} P · {number(meal.carbs_g)} C · {number(meal.fat_g)} F</Text>
            </View>
            {meal.irene_rating != null && <Text className="rounded-full bg-surfaceElevated px-2 py-1 text-xs font-bold text-mint">
              {Number(meal.irene_rating).toFixed(1)}/10
            </Text>}
          </Pressable>;
        })}
      </View>
    </Screen>
  );
}
