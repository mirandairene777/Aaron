import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';
import { Action, Choice, Field } from '../../components/ForestControls';
import { IreneAvatar } from '../../components/IreneAvatar';
import { Screen } from '../../components/Screen';
import { activities, calculateTargets } from '../../lib/nutrition';
import type { Activity, Goal, Sex } from '../../lib/nutrition';
import { profileKey, useProfile } from '../../lib/profile';
import { supabase } from '../../lib/supabase';

const titles = ['About you', 'Your goal', 'Your routine', 'Food preferences'];
const restrictionOptions = ['Vegetarian', 'Halal', 'Lactose-free', 'Seafood allergy'];

function Options<T extends string>({ label, options, value, onChange }: {
  label: string; options: readonly T[]; value: T | undefined; onChange: (value: T) => void;
}) {
  return <View className="gap-2">
    <Text className="font-semibold text-textPrimary">{label}</Text>
    <View className="flex-row flex-wrap gap-2">
      {options.map((option) => <Choice key={option} label={option} selected={value === option} onPress={() => onChange(option)} />)}
    </View>
  </View>;
}

export default function Onboarding() {
  const profile = useProfile();
  const cache = useQueryClient();
  const [step, setStep] = useState(0);
  const [sex, setSex] = useState<Sex>();
  const [age, setAge] = useState('');
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [goal, setGoal] = useState<Goal>('Maintain');
  const [target, setTarget] = useState('');
  const [pace, setPace] = useState('0.25');
  const [activity, setActivity] = useState<Activity>('Sedentary');
  const [fasting, setFasting] = useState('None');
  const [preferences, setPreferences] = useState<string[]>([]);
  const [extra, setExtra] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const numericAge = Number(age);
  const cm = Number(height);
  const kg = Number(weight);
  const targetKg = goal === 'Maintain' ? kg : Number(target);
  const paceKg = goal === 'Maintain' ? 0 : Number(pace);
  const minWeight = 18.5 * (cm / 100) ** 2;
  const aboutValid = !!sex && Number.isInteger(numericAge) && numericAge >= 19 && numericAge <= 120
    && cm >= 100 && cm <= 250 && kg >= 25 && kg <= 500;
  const goalValid = goal === 'Maintain' || (targetKg >= Math.max(25, minWeight) && targetKg <= 500
    && (goal === 'Lose Weight' ? targetKg < kg : targetKg > kg));

  async function next() {
    if (step === 0 && !aboutValid) {
      setMessage('Choose a sex and enter a valid adult age (19+), height, and weight.');
      return;
    }
    if (step === 1 && !goalValid) {
      setMessage('Enter a target weight that fits your goal and is within the supported adult range.');
      return;
    }
    setMessage('');
    if (step < titles.length - 1) {
      setStep(step + 1);
      return;
    }
    if (!supabase || !sex || !profile.data || busy) return;
    setBusy(true);
    try {
      const { bmr, tdee, ...targets } = calculateTargets({ sex, age: numericAge, height: cm, weight: kg, goal, pace: paceKg, activity });
      const diet = [...preferences, extra.trim()].filter(Boolean);
      const { data, error } = await supabase.from('profiles').update({
        ...targets,
        current_weight_kg: kg,
        goal_weight_kg: targetKg,
        fasting_protocol: fasting,
        dietary_preferences: diet.join(', ') || 'No restrictions',
        onboarding_inputs: { sex, age: numericAge, height_cm: cm, goal, weekly_pace_kg: paceKg, activity, bmr, tdee },
        onboarding_completed: true,
        updated_at: new Date().toISOString(),
      }).eq('id', profile.data.id).select().single();
      if (error) throw error;
      cache.setQueryData(profileKey, data);
    } catch {
      setMessage('Could not save your targets. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title={titles[step]}>
      <View className="flex-row gap-2" accessibilityLabel={`Step ${step + 1} of 4`}>
        {titles.map((title, index) => <View key={title} className={index <= step ? 'h-1 flex-1 rounded-full bg-primary' : 'h-1 flex-1 rounded-full bg-border'} />)}
      </View>
      <View className="flex-row items-center gap-4 rounded-2xl border border-border bg-surface p-4">
        <IreneAvatar />
        <Text className="flex-1 text-mint">{[
          'A few details help me estimate your daily nutrition targets.',
          'Pick the goal you want us to work toward.',
          'Tell me what a typical week looks like.',
          'Choose the preferences that fit the food you eat.',
        ][step]}</Text>
      </View>
      <Animated.View key={step} entering={FadeInDown.duration(220).reduceMotion(ReduceMotion.System)} className="gap-4">
        {step === 0 && <>
          <Options label="Biological sex" options={['Female', 'Male'] as const} value={sex} onChange={setSex} />
          <Field label="Age" keyboardType="number-pad" value={age} onChangeText={setAge} />
          <Field label="Height (cm)" keyboardType="decimal-pad" value={height} onChangeText={setHeight} />
          <Field label="Current weight (kg)" keyboardType="decimal-pad" value={weight} onChangeText={setWeight} />
        </>}
        {step === 1 && <>
          <Options label="Goal" options={['Lose Weight', 'Maintain', 'Gain Muscle'] as const} value={goal} onChange={setGoal} />
          {goal !== 'Maintain' && <>
            <Field label="Target weight (kg)" keyboardType="decimal-pad" value={target} onChangeText={setTarget} />
            <Options label="Weekly pace (kg)" options={['0.25', '0.5']} value={pace} onChange={setPace} />
          </>}
        </>}
        {step === 2 && <>
          <Options label="Activity level" options={Object.keys(activities) as Activity[]} value={activity} onChange={setActivity} />
          <Options label="Intermittent fasting" options={['16:8', '18:6', 'None']} value={fasting} onChange={setFasting} />
        </>}
        {step === 3 && <>
          <View className="flex-row flex-wrap gap-2">
            <Choice label="No restrictions" selected={!preferences.length && !extra.trim()} onPress={() => { setPreferences([]); setExtra(''); }} />
            {restrictionOptions.map((option) => <Choice key={option} label={option} selected={preferences.includes(option)}
              onPress={() => setPreferences((items) => items.includes(option) ? items.filter((item) => item !== option) : [...items, option])} />)}
          </View>
          <Field label="Other preferences or allergies" value={extra} maxLength={300} onChangeText={setExtra} />
        </>}
      </Animated.View>
      {message ? <Text accessibilityRole="alert" className="text-textSecondary">{message}</Text> : null}
      <Action label={step === 3 ? 'Save my targets' : 'Continue'} busy={busy} onPress={() => void next()} />
      {step > 0 && <Action label="Back" secondary disabled={busy} onPress={() => { setMessage(''); setStep(step - 1); }} />}
      {step === 0 && <Action label="Sign out" secondary onPress={() => void supabase?.auth.signOut({ scope: 'local' })} />}
    </Screen>
  );
}
