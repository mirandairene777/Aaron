import { FunctionsHttpError } from '@supabase/supabase-js';
import { randomUUID } from 'expo-crypto';
import { create } from 'zustand';
import { supabase } from './supabase';

export const microLabels = {
  fiber_g: ['Fiber', 'g'], vitamin_c_mg: ['Vitamin C', 'mg'], vitamin_d_mcg: ['Vitamin D', 'mcg'],
  iron_mg: ['Iron', 'mg'], calcium_mg: ['Calcium', 'mg'], potassium_mg: ['Potassium', 'mg'],
} as const;

export type Macros = { calories: number; protein_g: number; carbs_g: number; fat_g: number };
export type Ingredient = Macros & { name: string; grams: number };
export type Meal = Macros & {
  meal_name: string; canonical_name: string; meal_emoji: string;
  micros: Record<keyof typeof microLabels, number>;
  ingredients: Ingredient[]; irene_rating: number; irene_verdict: string;
};
export type ScanInput = { imageBase64?: string; textDescription?: string; correctionHint?: string };
type Draft = { id: string; userId: string; photoUri?: string; input: ScanInput; meal: Meal };

export const useMealDraft = create<{
  draft: Draft | null; setDraft: (draft: Draft | null) => void;
}>((set) => ({ draft: null, setDraft: (draft) => set({ draft }) }));

export async function analyzeMeal(body: ScanInput) {
  if (!supabase) throw new Error('Meal analysis is unavailable.');
  const { data, error } = await supabase.functions.invoke<Meal>('analyze-meal', { body });
  if (error instanceof FunctionsHttpError) {
    const detail = await error.context.json().catch(() => null);
    throw new Error(detail?.error ?? detail?.message ?? 'Irene couldn’t analyze this meal.');
  }
  if (error || !data || typeof data.meal_name !== 'string' || !Array.isArray(data.ingredients)) {
    throw new Error('Irene couldn’t analyze this meal. Try again.');
  }
  return data;
}

export function createDraft(userId: string, meal: Meal, input: ScanInput, photoUri?: string): Draft {
  return { id: randomUUID(), userId, photoUri, input, meal };
}

export async function logMeal(draft: Draft, meal: Meal) {
  if (!supabase) throw new Error('Meal logging is unavailable.');
  const imagePath = draft.input.imageBase64 ? `${draft.userId}/${draft.id}.jpg` : null;
  if (imagePath && draft.input.imageBase64) {
    const image = Uint8Array.from(atob(draft.input.imageBase64), (byte) => byte.charCodeAt(0));
    const { error } = await supabase.storage.from('meal-photos').upload(imagePath, image.buffer, {
      contentType: 'image/jpeg',
    });
    if (error && !('statusCode' in error && String(error.statusCode) === '409')
      && !('code' in error && error.code === 'Duplicate')) throw error;
  }
  const { error } = await supabase.from('meal_logs').upsert({
    ...meal, id: draft.id, user_id: draft.userId, calories: Math.round(meal.calories), image_url: imagePath,
  }, { onConflict: 'id', ignoreDuplicates: true });
  if (error) throw error;
}

type Product = { product_name?: string; serving_size?: string; nutriments?: Record<string, number> };

export async function lookupBarcode(code: string) {
  if (!/^\d{8,14}$/.test(code)) throw new Error('This barcode format is unsupported.');
  const endpoint = `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,serving_size,nutriments`;
  const response = await fetch(endpoint, { signal: AbortSignal.timeout(12_000) });
  if (response.status !== 404 && !response.ok) throw new Error('Product lookup is unavailable. Describe the meal to continue.');
  const result: { product?: Product } = await response.json();
  const product = result.product;
  if (!product?.product_name) return null;
  const nutrition = Object.fromEntries(Object.entries(product.nutriments ?? {})
    .filter(([name]) => /^(energy-kcal|proteins|carbohydrates|fat|fiber)_(100g|serving)$/.test(name)));
  return `${product.product_name.slice(0, 250)}. Serving: ${product.serving_size?.slice(0, 100) || 'specify the amount eaten'}. Label nutrition: ${JSON.stringify(nutrition)}.`;
}
