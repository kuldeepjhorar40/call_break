// Copies the shared rules into the Edge Function folder. Run after changing src/game, src/ai or src/server.
import { cpSync, rmSync } from 'node:fs';

for (const dir of ['game', 'ai', 'server']) {
  rmSync(`supabase/functions/_shared/${dir}`, { recursive: true, force: true });
  cpSync(`src/${dir}`, `supabase/functions/_shared/${dir}`, { recursive: true });
}
console.log('Shared game code copied to supabase/functions/_shared');
