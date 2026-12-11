import { Platform } from 'react-native';

export const remindersSupported = Platform.OS === 'ios' || Platform.OS === 'android';
export const mealReminders = {
  lunch: { label: 'Lunch', time: '12:30 PM', hour: 12, minute: 30,
    body: 'Bear check-in: time to refuel. What’s for lunch? 🐻' },
  dinner: { label: 'Dinner', time: '7:30 PM', hour: 19, minute: 30,
    body: 'Dinner time! Tell me what you ate. I’ll bring the honest take. 🐻' },
} as const;
export type ReminderKey = keyof typeof mealReminders;
const keys = Object.keys(mealReminders) as ReminderKey[];
const channelId = 'irene-meal-reminders';
const id = (key: ReminderKey) => `aaron-meal-${key}`;

export async function configureReminders() {
  if (!remindersSupported) return;
  const notifications = await import('expo-notifications');
  notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false,
    }),
  });
}

export async function getMealReminders(userId: string) {
  if (!remindersSupported) return { lunch: false, dinner: false };
  const notifications = await import('expo-notifications');
  const scheduled = await notifications.getAllScheduledNotificationsAsync();
  const enabled = (key: ReminderKey) => scheduled.some((item) => item.identifier === id(key) && item.content.data?.owner === userId);
  return { lunch: enabled('lunch'), dinner: enabled('dinner') };
}

export async function clearMealReminders() {
  if (!remindersSupported) return;
  const notifications = await import('expo-notifications');
  await Promise.all(keys.map((key) => notifications.cancelScheduledNotificationAsync(id(key))));
}

export async function setMealReminder(key: ReminderKey, enabled: boolean, userId: string) {
  if (!remindersSupported) return;
  const notifications = await import('expo-notifications');
  if (!enabled) {
    await notifications.cancelScheduledNotificationAsync(id(key));
    return;
  }

  if (Platform.OS === 'android') {
    await notifications.setNotificationChannelAsync(channelId, {
      name: 'Irene’s meal reminders', importance: notifications.AndroidImportance.DEFAULT,
    });
  }
  const allowed = (permission: Awaited<ReturnType<typeof notifications.getPermissionsAsync>>) =>
    permission.granted || permission.ios?.status === notifications.IosAuthorizationStatus.PROVISIONAL;
  const permission = await notifications.getPermissionsAsync();
  if (!allowed(permission)) {
    const requested = permission.canAskAgain ? await notifications.requestPermissionsAsync() : permission;
    if (!allowed(requested)) throw new Error('Allow Aaron notifications in your device settings to hear from Irene.');
  }
  if (Platform.OS === 'android') {
    const channel = await notifications.getNotificationChannelAsync(channelId);
    if (channel?.importance === notifications.AndroidImportance.NONE) {
      throw new Error('Turn on Irene’s meal reminder channel in your device settings.');
    }
  }

  const meal = mealReminders[key];
  await notifications.cancelScheduledNotificationAsync(id(key));
  await notifications.scheduleNotificationAsync({
    identifier: id(key),
    content: { title: `${meal.label} with Irene`, body: meal.body, data: { owner: userId } },
    trigger: { type: notifications.SchedulableTriggerInputTypes.DAILY, hour: meal.hour, minute: meal.minute, channelId },
  });
}
