export const activities = {
  Sedentary: 1.2, Light: 1.375, Moderate: 1.55, Active: 1.725, Athlete: 1.9,
} as const;
export type Sex = 'Female' | 'Male';
export type Goal = 'Lose Weight' | 'Maintain' | 'Gain Muscle';
export type Activity = keyof typeof activities;

export function calculateTargets({ sex, age, height, weight, goal, pace, activity }: {
  sex: Sex; age: number; height: number; weight: number; goal: Goal; pace: number; activity: Activity;
}) {
  const female = sex === 'Female';
  const bmr = Math.round(10 * weight + 6.25 * height - 5 * age + (female ? -161 : 5));
  const tdee = Math.round(bmr * activities[activity]);
  const adjustment = Math.min(500, pace * 7700 / 7);
  const daily_calories = Math.round(Math.max(female ? 1200 : 1500,
    tdee + (goal === 'Maintain' ? 0 : goal === 'Lose Weight' ? -adjustment : adjustment)));
  const protein_g = Math.round(Math.min(weight * (goal === 'Maintain' ? 1.2 : 1.6), daily_calories * 0.3 / 4));
  const fat_g = Math.round(daily_calories * 0.28 / 9);
  const carbs_g = Math.round((daily_calories - 4 * protein_g - 9 * fat_g) / 4);
  return {
    bmr, tdee, daily_calories, protein_g, carbs_g, fat_g,
    micro_targets: {
      fiber_g: female ? (age > 50 ? 21 : 25) : (age > 50 ? 30 : 38),
      vitamin_c_mg: female ? 75 : 90,
      vitamin_d_mcg: age > 70 ? 20 : 15,
      iron_mg: female && age <= 50 ? 18 : 8,
      calcium_mg: age > 70 || (female && age > 50) ? 1200 : 1000,
      potassium_mg: female ? 2600 : 3400,
    },
  };
}
