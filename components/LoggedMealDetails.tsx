import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Image, Text, View } from 'react-native';
import { client, usePhotos } from '../lib/dashboard';
import type { LoggedMeal } from '../lib/dashboard';
import { microLabels } from '../lib/meal-scan';
import { Action } from './ForestControls';
import { IreneAvatar } from './IreneAvatar';
import { Card, macroDisplay, SectionTitle } from './NutritionUI';
import { Screen } from './Screen';

export function LoggedMealDetails({ id }: { id: string }) {
  const router = useRouter();
  const query = useQuery({
    queryKey: ['logged-meal', id],
    queryFn: async (): Promise<LoggedMeal> => {
      const { data, error } = await client().from('meal_logs').select('*').eq('id', id).single();
      if (error) throw error;
      return data;
    },
  });
  const meal = query.data;
  const photos = usePhotos(meal ? [meal] : []);
  const photo = meal?.image_url ? photos.data?.[meal.image_url] : undefined;
  const back = () => router.canGoBack() ? router.back() : router.replace('/(tabs)');
  return <Screen title={meal?.meal_name ?? 'Meal details'}>
    <Action label="Back to Today" secondary onPress={back} />
    {query.isPending && <Text className="text-textSecondary">Loading meal…</Text>}
    {query.isError && <Action label="Retry meal details" secondary onPress={() => void query.refetch()} />}
    {!!meal && <>
      {photo ? <Image source={{ uri: photo }} className="h-64 w-full rounded-3xl" accessibilityLabel="Meal photo" /> :
        <View className="items-center rounded-3xl bg-surface py-8"><Text className="text-5xl">{meal.meal_emoji}</Text></View>}
      {(meal.irene_verdict || meal.irene_rating != null) && <Card>
        <View className="flex-row items-center gap-3">
          <IreneAvatar size={48} />
          <View className="flex-1 gap-1">
            <Text className="font-bold text-mint">{meal.irene_rating != null ? `Irene’s Score: ${Number(meal.irene_rating).toFixed(1)}/10` : 'Irene’s verdict'}</Text>
            {meal.irene_verdict && <Text className="text-textPrimary">{meal.irene_verdict}</Text>}
          </View>
        </View>
      </Card>}
      <Card>
        <SectionTitle>Nutrition</SectionTitle>
        <Text className="font-bold text-primary">{meal.calories} kcal</Text>
        <View className="flex-row flex-wrap gap-3">
          {macroDisplay.map(({ key, label, color }) => <Text key={key} style={{ color }}>{label} {meal[key] ?? 0} g</Text>)}
        </View>
        {Object.entries(microLabels).map(([key, [label, unit]]) => {
          const value = meal.micros?.[key as keyof typeof microLabels];
          return value != null ? <Text key={key} className="text-textSecondary">{label} · {Number(value.toFixed(1))} {unit}</Text> : null;
        })}
      </Card>
      {meal.ingredients?.length > 0 && <Card>
        <SectionTitle>Ingredients</SectionTitle>
        {meal.ingredients.map((item, index) => <Text key={index} className="text-textPrimary">{item.name} · {item.grams} g</Text>)}
      </Card>}
    </>}
  </Screen>;
}
