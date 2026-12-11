import { useQueryClient } from '@tanstack/react-query';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Image, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Action, Field } from '../components/ForestControls';
import { IreneAvatar } from '../components/IreneAvatar';
import { IreneLoading } from '../components/IreneLoading';
import { useToast } from '../components/Toast';
import { LoggedMealDetails } from '../components/LoggedMealDetails';
import { Screen } from '../components/Screen';
import colors from '../lib/colors.json';
import { analyzeMeal, logMeal, microLabels, useMealDraft } from '../lib/meal-scan';
import type { Ingredient, Meal } from '../lib/meal-scan';
import { useProfile } from '../lib/profile';

const macroFields = [
  { key: 'calories', goal: 'daily_calories', label: 'kcal', unit: '', color: colors.calories },
  { key: 'protein_g', goal: 'protein_g', label: 'Protein', unit: 'g', color: colors.protein },
  { key: 'carbs_g', goal: 'carbs_g', label: 'Carbs', unit: 'g', color: colors.carbs },
  { key: 'fat_g', goal: 'fat_g', label: 'Fat', unit: 'g', color: colors.fat },
] as const;
const ingredientNumbers = [
  { key: 'grams', label: 'Portion (g)' },
  ...macroFields.map(({ key, label, unit }) => ({ key, label: unit ? `${label} (${unit})` : 'Calories' })),
] as const;

function MacroRing({ value, goal, unit, label, color }: {
  value: number; goal: number; unit: string; label: string; color: string;
}) {
  const length = 2 * Math.PI * 29;
  const ratio = goal > 0 ? Math.min(1, value / goal) : 0;
  return (
    <View className="items-center gap-2" accessible accessibilityLabel={`${label}: ${value} ${unit}`}>
      <View className="h-[68px] w-[68px] items-center justify-center">
        <Svg width={68} height={68} style={{ position: 'absolute' }}>
          <Circle cx={34} cy={34} r={29} stroke={colors.border} strokeWidth={5} fill="none" />
          {ratio > 0 && <Circle cx={34} cy={34} r={29} rotation={-90} origin="34, 34"
            stroke={color} strokeWidth={5} strokeLinecap="round" fill="none"
            strokeDasharray={[length, length]} strokeDashoffset={length * (1 - ratio)} />}
        </Svg>
        <Text className="font-bold text-textPrimary">{Math.round(value)}{unit}</Text>
      </View>
      <Text className="text-xs text-textSecondary">{label}</Text>
    </View>
  );
}

function updateIngredient(meal: Meal, index: number, ingredient: Ingredient): Meal {
  const previous = meal.ingredients[index];
  const next = { ...meal, ingredients: meal.ingredients.map((item, position) => position === index ? ingredient : item) };
  for (const { key } of macroFields) next[key] = Math.max(0, Math.round((meal[key] - previous[key] + ingredient[key]) * 10) / 10);
  return next;
}

export default function MealReviewRoute() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  if (id) return <LoggedMealDetails id={id} />;
  return <DraftReviewRoute />;
}

function DraftReviewRoute() {
  const draft = useMealDraft((state) => state.draft);
  const profile = useProfile();
  if (!draft || draft.userId !== profile.data?.id) return <Redirect href="/scan" />;
  return <MealReview key={draft.id} draft={draft} goals={profile.data} />;
}

function MealReview({ draft, goals }: {
  draft: NonNullable<ReturnType<typeof useMealDraft.getState>['draft']>;
  goals: Record<string, unknown>;
}) {
  const router = useRouter();
  const cache = useQueryClient();
  const showToast = useToast();
  const setDraft = useMealDraft((state) => state.setDraft);
  const inFlight = useRef(false);
  const [meal, setMeal] = useState(draft.meal);
  const [enteredNumbers, setEnteredNumbers] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<number | null>(null);
  const [fixing, setFixing] = useState(false);
  const [hint, setHint] = useState('');
  const [busy, setBusy] = useState<'fix' | 'log' | null>(null);
  const [message, setMessage] = useState('');
  const invalidIngredients = meal.ingredients.some((item) => !item.name.trim())
    || Object.values(enteredNumbers).some((value) =>
      !/^\d+(\.\d*)?$/.test(value) || !Number.isFinite(Number(value)) || Number(value) > 1_000_000);

  async function perform(action: 'fix' | 'log') {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(action);
    setMessage('');
    try {
      if (action === 'fix') {
        const correctionHint = hint.trim();
        if (!correctionHint) return;
        const textDescription = draft.input.textDescription
          ?? `${meal.meal_name}. Current estimates: ${meal.ingredients.map((item) => `${item.name} ${item.grams}g`).join(', ').slice(0, 1300)}`;
        const input = { ...draft.input, textDescription, correctionHint };
        const updated = await analyzeMeal(input);
        setDraft({ ...draft, input, meal: updated });
        setMeal(updated);
        setEnteredNumbers({});
        setEditing(null);
        setHint('');
        setFixing(false);
      } else {
        if (invalidIngredients) return;
        await logMeal(draft, { ...meal, ingredients: meal.ingredients.map((item) => ({ ...item, name: item.name.trim() })) });
        void cache.invalidateQueries({ queryKey: ['meals'] });
        void cache.invalidateQueries({ queryKey: ['irene-audit'] });
        void cache.invalidateQueries({ queryKey: ['progress'] });
        void cache.invalidateQueries({ queryKey: ['wrapped'] });
        showToast('Meal logged. Nice work checking in!');
        router.dismissTo('/(tabs)');
        setDraft(null);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Something went wrong. Try again.');
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  }

  return (
    <Screen title="Meal scanned">
      <View className="mb-2">
        {draft.photoUri ? <Image source={{ uri: draft.photoUri }} accessibilityLabel={meal.meal_name}
          resizeMode="cover" className="h-64 w-full rounded-3xl" /> :
          <View className="h-40 items-center justify-center rounded-3xl border border-border bg-surface">
            <Text className="text-5xl">{meal.meal_emoji}</Text>
          </View>}
        <View className="-mt-5 self-center rounded-full bg-primary px-5 py-2">
          <Text className="font-bold text-background">Irene's Score: {meal.irene_rating.toFixed(1)}/10</Text>
        </View>
      </View>
      <Text className="text-3xl font-bold text-textPrimary">{meal.meal_name}</Text>
      <View className="flex-row items-start gap-3">
        <IreneAvatar size={44} />
        <View className="flex-1 rounded-2xl rounded-tl-none border border-border bg-surface px-4 py-3">
          <Text className="mb-1 text-sm font-bold text-mint">Irene</Text>
          <Text className="text-base text-textPrimary">{meal.irene_verdict}</Text>
        </View>
      </View>
      <View className="flex-row flex-wrap justify-between gap-y-3 rounded-2xl border border-border bg-surface p-3">
        {macroFields.map(({ key, goal, ...item }) => <MacroRing key={key} value={meal[key]} goal={Number(goals[goal] ?? 0)} {...item} />)}
      </View>
      <View className="gap-3 rounded-2xl border border-border bg-surface p-4">
        <Text className="text-lg font-bold text-textPrimary">Micronutrients</Text>
        <Text className="text-sm text-textSecondary">Estimated contribution to your daily targets</Text>
        {Object.entries(microLabels).map(([field, [label, unit]]) => {
          const key = field as keyof typeof microLabels;
          const value = meal.micros[key];
          const targets = goals.micro_targets as Record<string, number> | undefined;
          const ratio = targets?.[key] ? value / targets[key] : 0;
          const status = ratio >= 0.3 ? 'High' : ratio >= 0.1 ? 'Good' : 'Low';
          return <View key={key} className="flex-row items-center justify-between gap-2">
            <Text className="flex-1 text-textPrimary">{label}</Text>
            <Text className="text-textSecondary">{Number(value.toFixed(1))} {unit}</Text>
            <Text className={status === 'Low' ? 'w-12 text-right text-textSecondary' : 'w-12 text-right text-mint'}>{status}</Text>
          </View>;
        })}
      </View>
      <Text className="text-lg font-bold text-textPrimary">Ingredients</Text>
      {meal.ingredients.map((ingredient, index) => <View key={index} className="gap-3 rounded-2xl border border-border bg-surface p-4">
        <Text className="font-semibold text-textPrimary">{ingredient.name} / {ingredient.grams} g</Text>
        {editing === index ? <>
          <Field label="Ingredient name" value={ingredient.name} maxLength={100} editable={!busy} onChangeText={(name) =>
            setMeal((current) => updateIngredient(current, index, { ...current.ingredients[index], name }))} />
          {ingredientNumbers.map(({ key, label }) => {
            const field = `${index}:${key}`;
            return <Field key={key} label={label} value={enteredNumbers[field] ?? String(ingredient[key])}
              editable={!busy} keyboardType="decimal-pad" onChangeText={(value) => {
                setEnteredNumbers((current) => ({ ...current, [field]: value }));
                if (!/^\d+(\.\d*)?$/.test(value) || Number(value) > 1_000_000) return;
                setMeal((current) => updateIngredient(current, index, { ...current.ingredients[index], [key]: Number(value) }));
              }} />;
          })}
        </> : null}
        <Action label={editing === index ? 'Done editing' : 'Edit ingredient'} secondary disabled={!!busy}
          onPress={() => setEditing(editing === index ? null : index)} />
      </View>)}
      {invalidIngredients && <Text accessibilityRole="alert" className="text-textSecondary">Give each ingredient a name and valid amounts before logging.</Text>}
      {busy === 'fix' && <IreneLoading label="Irene is adjusting your meal estimate" />}
      {fixing && <>
        <Field label="What should Irene fix?" multiline maxLength={600} value={hint} editable={!busy} onChangeText={setHint} />
        <Action label="Send correction" busy={busy === 'fix'} disabled={!hint.trim() || busy === 'log'} onPress={() => void perform('fix')} />
      </>}
      {message ? <Text accessibilityRole="alert" className="text-textSecondary">{message}</Text> : null}
      <Action label="Log Meal" busy={busy === 'log'} disabled={invalidIngredients || busy === 'fix'} onPress={() => void perform('log')} />
      <Action label={fixing ? 'Cancel correction' : 'Fix with Irene'} secondary disabled={!!busy} onPress={() => {
        setFixing(!fixing); setHint('');
      }} />
    </Screen>
  );
}
