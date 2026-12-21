// Escolhe backend: Supabase se as 2 variaveis existirem, senao IndexedDB local.
const env = import.meta.env;
const useSb = !!(env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY);
const mod = useSb ? await import('./supabase.js') : await import('./local.js');
export const store = { ...mod.default, mode: useSb ? 'supabase' : 'local' };
