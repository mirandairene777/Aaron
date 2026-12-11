import { useQuery } from '@tanstack/react-query';
import { supabase } from './supabase';

export const profileKey = ['profile'] as const;

export function useProfile() {
  return useQuery({
    queryKey: profileKey,
    queryFn: async () => {
      if (!supabase) throw new Error('Supabase is unavailable.');
      const { data, error } = await supabase.from('profiles').select('*').single();
      if (error) throw error;
      return data;
    },
    staleTime: 60_000,
  });
}
