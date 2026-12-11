import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Action, Choice, Field } from '../components/ForestControls';
import { IreneAvatar } from '../components/IreneAvatar';
import { MealReminderSettings } from '../components/MealReminderSettings';
import { Card, SectionTitle } from '../components/NutritionUI';
import { Screen } from '../components/Screen';
import { useToast } from '../components/Toast';
import { client, problem } from '../lib/dashboard';
import { profileKey, useProfile } from '../lib/profile';

const targets = [
  { key: 'daily_calories', label: 'Calories (kcal)' },
  { key: 'protein_g', label: 'Protein (g)' },
  { key: 'carbs_g', label: 'Carbs (g)' },
  { key: 'fat_g', label: 'Fat (g)' },
] as const;
const protocols = ['16:8', '18:6', 'None'] as const;

type TextField = 'full_name' | 'dietary_preferences';
type Target = typeof targets[number]['key'];
type Form = Partial<Record<TextField | Target | 'fasting_protocol', string>>;

export default function Settings() {
  const router = useRouter();
  const profile = useProfile();
  const cache = useQueryClient();
  const showToast = useToast();
  const [form, setForm] = useState<Form>({});
  const back = () => router.canGoBack() ? router.back() : router.replace('/(tabs)');
  const change = (key: keyof Form, value: string) => setForm((previous) => ({ ...previous, [key]: value }));
  const value = (key: keyof Form, fallback = '') => form[key] ?? String(profile.data?.[key] ?? fallback);

  const save = useMutation({
    mutationFn: async () => {
      if (!profile.data?.id) throw new Error('Your profile is still loading.');
      const patch: Record<string, string | number | null> = { updated_at: new Date().toISOString() };
      for (const { key, label } of targets) {
        if (form[key] === undefined) continue;
        const input = form[key].trim();
        const amount = Number(input);
        const min = key === 'daily_calories' ? 1 : 0;
        if (!/^\d+$/.test(input) || !Number.isInteger(amount) || amount < min || amount > 2_147_483_647) {
          throw new Error(`${label} must be a whole number${min ? ' greater than zero' : ' of zero or more'}.`);
        }
        patch[key] = amount;
      }
      for (const key of ['full_name', 'dietary_preferences'] as const) {
        if (form[key] !== undefined) patch[key] = form[key].trim() || null;
      }
      if (form.fasting_protocol !== undefined) patch.fasting_protocol = form.fasting_protocol;

      const { data, error } = await client().from('profiles').update(patch).eq('id', profile.data.id).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      cache.setQueryData(profileKey, data);
      void cache.invalidateQueries({ queryKey: ['irene-audit'] });
      setForm({});
      showToast('Profile settings saved.');
    },
  });
  const signOut = useMutation({ mutationFn: async () => {
    const { error } = await client().auth.signOut({ scope: 'local' });
    if (error) throw error;
  } });

  return <Screen title="Profile & Settings">
    <Card>
      <View className="flex-row items-center gap-3">
        <IreneAvatar size={48} />
        <SectionTitle>Profile</SectionTitle>
      </View>
      <Field label="Full name" value={value('full_name')} maxLength={100}
        onChangeText={(text) => change('full_name', text)} editable={!save.isPending} />
      <Field label="Dietary preferences and allergies" multiline value={value('dietary_preferences')} maxLength={500}
        onChangeText={(text) => change('dietary_preferences', text)} editable={!save.isPending} />
    </Card>
    <Card>
      <SectionTitle>Daily targets</SectionTitle>
      {targets.map(({ key, label }) => <Field key={key} label={label} value={value(key)} keyboardType="number-pad"
        maxLength={10} onChangeText={(text) => change(key, text)} editable={!save.isPending} />)}
    </Card>
    <Card>
      <SectionTitle>Fasting protocol</SectionTitle>
      <View className="flex-row flex-wrap gap-2">
        {protocols.map((protocol) => <Choice key={protocol} label={protocol} selected={value('fasting_protocol', 'None') === protocol}
          onPress={() => { if (!save.isPending) change('fasting_protocol', protocol); }} />)}
      </View>
    </Card>
    {save.isError && <Text accessibilityRole="alert" className="text-textSecondary">{problem(save.error, 'Could not save your profile.')}</Text>}
    <Action label="Save profile" disabled={!Object.keys(form).length || !profile.data} busy={save.isPending} onPress={() => save.mutate()} />
    {profile.data?.id && <MealReminderSettings userId={profile.data.id} />}
    <Action label="Back to Today" secondary onPress={back} />
    <Action label="Sign out" secondary busy={signOut.isPending} disabled={save.isPending} onPress={() => signOut.mutate()} />
    {signOut.isError && <Text accessibilityRole="alert" className="text-textSecondary">{problem(signOut.error, 'Could not sign out.')}</Text>}
  </Screen>;
}
