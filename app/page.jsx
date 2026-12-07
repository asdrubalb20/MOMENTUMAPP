'use client';
import Logo from '@/components/Logo';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import Link from 'next/link';

export default function Login() {
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function doLogin(e) {
    e.preventDefault(); setErr(''); setLoading(true);
    const { data, error } = await supabase.auth.signInWithPassword({ email, password: pass });
    if (error) { setErr(error.name === 'AuthRetryableFetchError' ? 'Sin conexión. Intenta de nuevo.' : 'Correo o contraseña incorrectos.'); setLoading(false); return; }
    const { data: profile } = await supabase.from('profiles').select('role').eq('id', data.user.id).maybeSingle();
    if (!profile) { setErr('No pudimos cargar tu cuenta. Revisa tu conexión e intenta de nuevo.'); setLoading(false); return; }
    router.push(['fisio', 'admin'].includes(profile.role) ? '/fisio' : '/paciente');
  }

  return (
    <main style={{maxWidth:420,margin:'0 auto',padding:'80px 24px'}}>
      <div className="logo" style={{textAlign:'center',marginBottom:6}}>
        <Logo height={40} />
      </div>
      <p className="mut" style={{textAlign:'center',margin:'10px 0 36px'}}>Centro de movimiento y fisioterapia</p>
      <form onSubmit={doLogin} style={{display:'flex',flexDirection:'column',gap:14}}>
        <input type="email" placeholder="correo@ejemplo.com" value={email} onChange={e=>setEmail(e.target.value)} required />
        <input type="password" placeholder="Contraseña" value={pass} onChange={e=>setPass(e.target.value)} required />
        {err && <p style={{color:'var(--danger)',fontSize:'.95rem'}}>{err}</p>}
        <button className="btn" disabled={loading}>{loading ? 'Entrando…' : 'Iniciar sesión'}</button>
      </form>
      <p style={{textAlign:'center',marginTop:16,fontSize:'.95rem'}}>
        <Link href="/recuperar" style={{color:'var(--grey)'}}>¿Olvidaste tu contraseña?</Link>
      </p>
      <p style={{textAlign:'center',marginTop:8,fontSize:'.95rem',color:'var(--grey)'}}>
        ¿No tienes cuenta? <Link href="/registro" style={{color:'var(--white)'}}>Regístrate</Link>
      </p>
    </main>
  );
}
