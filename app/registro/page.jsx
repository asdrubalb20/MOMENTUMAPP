'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import Link from 'next/link';

export default function Registro() {
  const [f, setF] = useState({ name:'', cedula:'', dob:'', phone:'', email:'', pass:'', role:'paciente', code:'' });
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const set = k => e => setF({ ...f, [k]: e.target.value });

  async function doRegister(e) {
    e.preventDefault(); setErr('');
    if (f.name.trim().length < 3) return setErr('Ingresa tu nombre completo.');
    if (f.pass.length < 6) return setErr('La contraseña debe tener al menos 6 caracteres.');
    const equipo = f.role === 'equipo';
    setLoading(true);
    if (equipo) {
      const { data: ok, error: cErr } = await supabase.rpc('check_staff_invite', { p_code: f.code });
      if (cErr || !ok) { setErr(cErr ? 'No pudimos validar el código. Revisa tu conexión.' : 'Código inválido, vencido o ya usado. Pide uno nuevo a la clínica.'); setLoading(false); return; }
    }
    const { data, error } = await supabase.auth.signUp({
      email: f.email, password: f.pass,
      options: { data: { name: f.name, ...(equipo ? { invite_code: f.code.trim() } : {}), cedula: f.cedula, dob: f.dob || null, phone: f.phone } }
    });
    if (error) { setErr(error.message); setLoading(false); return; }
    // el perfil y el rol los crea la base de datos (handle_new_user), no el navegador
    // si es paciente, crear su ficha SIN fisio (el fisio lo reclamará luego)
    if (!equipo && data.user) {
      await supabase.from('patients').insert({
        user_id: data.user.id, fisio_id: null, name: f.name,
        age: f.dob ? Math.floor((Date.now()-new Date(f.dob))/31557600000) : null,
        phone: f.phone, email: f.email
      });
    }
    router.push(equipo ? '/fisio' : '/paciente');
  }

  return (
    <main style={{maxWidth:420,margin:'0 auto',padding:'60px 24px'}}>
      <h1 style={{marginBottom:24,fontWeight:700}}>Crear cuenta</h1>
      <form onSubmit={doRegister} style={{display:'flex',flexDirection:'column',gap:12}}>
        <select value={f.role} onChange={set('role')}>
          <option value="paciente">Soy paciente</option>
          <option value="equipo">Soy parte del equipo de la clínica</option>
        </select>
        {f.role==='equipo' && <input placeholder="Código de invitación" value={f.code} onChange={set('code')} autoCapitalize="characters" required />}
        <input placeholder="Nombre y apellido" value={f.name} onChange={set('name')} maxLength={80} required />
        <input placeholder="Cédula" value={f.cedula} onChange={set('cedula')} maxLength={15} />
        <input type="date" value={f.dob} onChange={set('dob')} />
        <input placeholder="Teléfono" value={f.phone} onChange={set('phone')} maxLength={20} />
        <input type="email" placeholder="correo@ejemplo.com" value={f.email} onChange={set('email')} required />
        <input type="password" placeholder="Contraseña (mín. 6)" value={f.pass} onChange={set('pass')} required />
        {err && <p style={{color:'var(--danger)',fontSize:'.95rem'}}>{err}</p>}
        <button className="btn" disabled={loading}>{loading?'Creando…':'Registrarme'}</button>
      </form>
      <p style={{textAlign:'center',marginTop:20,fontSize:'.95rem',color:'var(--grey)'}}>
        <Link href="/" style={{color:'var(--white)'}}>← Volver al inicio de sesión</Link>
      </p>
    </main>
  );
}
