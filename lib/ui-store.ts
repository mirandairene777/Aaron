import { create } from 'zustand';

type AuthMode = 'login' | 'signup';

export const useUiStore = create<{
  authMode: AuthMode;
  selectedDate: string | null;
  toast: { message: string } | null;
  showToast: (message: string) => void;
  clearToast: () => void;
  setAuthMode: (mode: AuthMode) => void;
  setSelectedDate: (date: string | null) => void;
}>((set) => ({
  authMode: 'login',
  selectedDate: null,
  toast: null,
  showToast: (message) => set({ toast: { message } }),
  clearToast: () => set({ toast: null }),
  setAuthMode: (authMode) => set({ authMode }),
  setSelectedDate: (selectedDate) => set({ selectedDate }),
}));
