import { supabase } from '@/lib/supabase';

// Usuario actual. Si solo falló la conexión, usa la sesión guardada en vez de sacar a la persona al login.
export async function usuarioActual() {
  const { data, error } = await supabase.auth.getUser();
  if (data?.user) return data.user;
  if (error?.name === 'AuthRetryableFetchError') {
    const { data: s } = await supabase.auth.getSession();
    return s?.session?.user || null;
  }
  return null;
}
