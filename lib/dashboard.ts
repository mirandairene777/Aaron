import { useQuery } from '@tanstack/react-query';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { dateKey, fromDateKey, shiftDate } from './dates';
import type { Macros, Meal } from './meal-scan';
import { supabase } from './supabase';

export type LoggedMeal = Omit<Meal, 'irene_rating' | 'irene_verdict'> & {
  id: string; logged_at: string; image_url: string | null; irene_rating: number | null; irene_verdict: string | null;
};
export type Metrics = {
  log_date: string; water_ml: number | null; steps: number | null; burned_calories: number | null; weight_kg: number | null;
};
export type Fast = { id: string; start_time: string; end_time: string | null; target_hours: number; status: string };
export type Idea = Omit<Meal, 'ingredients' | 'irene_rating' | 'irene_verdict'> & { reason: string };
export type Audit = {
  daily_grade: string; overall_verdict: string;
  nutrient_gaps: { nutrient: string; status: 'low' | 'good' | 'high'; message: string }[];
  smart_meal_plan: Idea[];
};

export const macroKeys = ['calories', 'protein_g', 'carbs_g', 'fat_g'] as const;

export function totals(meals: LoggedMeal[]): Macros {
  return meals.reduce((sum, meal) => {
    for (const key of macroKeys) sum[key] += Number(meal[key]) || 0;
    return sum;
  }, { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 });
}

export function client() {
  if (!supabase) throw new Error('Supabase is unavailable.');
  return supabase;
}

export function problem(error: unknown, fallback: string) {
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') return error.message;
  return fallback;
}

export function useTodayKey() {
  const [today, setToday] = useState(() => dateKey());
  useEffect(() => {
    const update = () => setToday(dateKey());
    const interval = setInterval(update, 15_000);
    const subscription = AppState.addEventListener('change', update);
    return () => { clearInterval(interval); subscription.remove(); };
  }, []);
  return today;
}

export async function fetchMeals(start: string, end: string) {
  const rows: LoggedMeal[] = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client().from('meal_logs').select('*')
      .gte('logged_at', fromDateKey(start).toISOString()).lt('logged_at', fromDateKey(end).toISOString())
      .order('logged_at').order('id').range(offset, offset + pageSize - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}

export function useDayMeals(date: string) {
  return useQuery({
    queryKey: ['meals', date],
    queryFn: () => fetchMeals(date, shiftDate(date, 1)),
  });
}

export const metricsKey = (date: string) => ['metrics', date] as const;
export function useMetrics(date: string) {
  return useQuery({
    queryKey: metricsKey(date),
    queryFn: async (): Promise<Metrics | null> => {
      const { data, error } = await client().from('daily_metrics').select('log_date, water_ml, steps, burned_calories, weight_kg')
        .eq('log_date', date).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

export function usePhotos(meals: LoggedMeal[]) {
  const paths = meals.flatMap((meal) => meal.image_url?.includes('/') && !meal.image_url.includes('://') ? [meal.image_url] : []);
  return useQuery({
    queryKey: ['meal-photos', paths],
    enabled: paths.length > 0,
    staleTime: 30 * 60_000,
    queryFn: async () => {
      const { data, error } = await client().storage.from('meal-photos').createSignedUrls(paths, 3600);
      if (error) throw error;
      return Object.fromEntries(data.flatMap((entry) => entry.path && entry.signedUrl ? [[entry.path, entry.signedUrl]] : []));
    },
  });
}

export function useDailyAudit(date: string, enabled: boolean) {
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  return useQuery({
    queryKey: ['irene-audit', date, timezone],
    enabled,
    staleTime: 30 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { data, error } = await client().functions.invoke<Audit>('ask-irene-daily', {
        body: { date }, headers: { 'x-time-zone': timezone },
      });
      if (error instanceof FunctionsHttpError) {
        const detail = await error.context.json().catch(() => null);
        throw new Error(detail?.error ?? 'Could not reach Irene.');
      }
      if (error || !data) throw new Error('Could not reach Irene.');
      return data;
    },
  });
}
