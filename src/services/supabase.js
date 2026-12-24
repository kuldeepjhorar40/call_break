import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY; // public key only, never a secret key

export const supabase = url && key ? createClient(url, key) : null;

export async function rpc(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data;
}

export async function game(body) {
  const { data, error } = await supabase.functions.invoke('game', { body });
  if (error) throw new Error('Could not reach the game server');
  if (data.error) throw new Error(data.error);
  return data;
}
