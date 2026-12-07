'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { exercises, weekPrograms } from '@/lib/data';
import Toast from '@/components/Toast';
import Notifications from '@/components/Notifications';
import Timer from '@/components/Timer';
import Logo from '@/components/Logo';
import Icon from '@/components/Icon';
import Tema from '@/components/Tema';
import PainChart from '@/components/PainChart';
import { diaTexto, hora12, masDias, waLink } from '@/lib/agenda';
import PainPicker from '@/components/PainPicker';
import { hoy as today } from '@/lib/fecha';
import { usuarioActual } from '@/lib/sesion';

// detecta dosis por tiempo (ej. "3 × 45 seg", "2 × 2 min") → { rounds, seconds }
function parseTimer(sets) {
  const s = String(sets || '');
  const m = s.match(/(\d+)\s*[×x]\s*(\d+)\s*(seg|min|s)\b/i);
  if (m) {
    const unit = m[3].toLowerCase();
    return { rounds: Number(m[1]), seconds: unit === 'min' ? Number(m[2]) * 60 : Number(m[2]) };
  }
  const m2 = s.match(/(\d+)\s*(seg|min)\b/i);
  if (m2) {
    const unit = m2[2].toLowerCase();
    return { rounds: 1, seconds: unit === 'min' ? Number(m2[1]) * 60 : Number(m2[1]) };
  }
  return null;
}

export default function Paciente() {
  const [pt, setPt] = useState(null);
  const [assigned, setAssigned] = useState(null);
  const [logs, setLogs] = useState([]);
  const [openEx, setOpenEx] = useState(null);
  const [pain, setPain] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loadErr, setLoadErr] = useState(false);
  const [note, setNote] = useState('');
  const [anam, setAnam] = useState(null);
  const [tab, setTab] = useState('hoy');
  const [toast, setToast] = useState('');
  const [weekProg, setWeekProg] = useState(null);
  const [weekLogs, setWeekLogs] = useState([]);
  const [openWeek, setOpenWeek] = useState(0);
  const [sessions, setSessions] = useState([]);
  const [cita, setCita] = useState(null);
  const router = useRouter();
  const showToast = m => { setToast(m); setTimeout(() => setToast(''), m.startsWith('⚠️') ? 6000 : 2800); };
  const NO_GUARDO = '⚠️ No se guardó. Revisa tu conexión e intenta de nuevo.';

  useEffect(() => { init(); }, []);

  async function init() {
    const user = await usuarioActual();
    if (!user) return router.push('/');
    let { data: p, error: pErr } = await supabase.from('patients').select('*').eq('user_id', user.id).maybeSingle();
    setLoadErr(!!pErr);
    if (pErr) return;
    if (!p) {
      // auto-crear ficha SIN fisio (un fisioterapeuta la reclamará después)
      const { data: prof } = await supabase.from('profiles').select('name,phone,dob').eq('id', user.id).maybeSingle();
      const { data: created } = await supabase.from('patients').insert({
        user_id: user.id, fisio_id: null, name: prof?.name || user.email,
        phone: prof?.phone || '', email: user.email,
        age: prof?.dob ? Math.floor((Date.now()-new Date(prof.dob))/31557600000) : null
      }).select().single();
      p = created;
    }
    if (!p) return setLoadErr(true);
    setPt(p);
    const { data: a } = await supabase.from('assignments').select('*').eq('patient_id', p.id).maybeSingle();
    setAssigned(a);
    const { data: l } = await supabase.from('completion_logs').select('*').eq('patient_id', p.id);
    setLogs(l || []);
    const { data: wa } = await supabase.from('week_assignments').select('*').eq('patient_id', p.id).maybeSingle();
    setWeekProg(wa || null);
    if (wa) {
      const { data: wl } = await supabase.from('week_logs').select('*').eq('patient_id', p.id).eq('program_id', wa.program_id);
      setWeekLogs(wl || []);
    } else setWeekLogs([]);
    const { data: ss } = await supabase.from('sessions').select('date,pain').eq('patient_id', p.id).order('date').order('created_at');
    setSessions(ss || []);
    const { data: ap } = await supabase.from('appointments').select('date,time').eq('patient_id', p.id)
      .in('status', ['agendada', 'confirmada']).gte('date', today()).order('date').order('time').limit(1);
    setCita(ap?.[0] || null);
  }

  const workoutDone = (w, wo) => weekLogs.some(l => l.week===w && l.workout_idx===wo);

  async function toggleWorkout(w, wo) {
    if (workoutDone(w, wo)) {
      const { error } = await supabase.from('week_logs').delete()
        .eq('patient_id', pt.id).eq('program_id', weekProg.program_id).eq('week', w).eq('workout_idx', wo);
      if (error) return showToast(NO_GUARDO);
    } else {
      const { error } = await supabase.from('week_logs').insert({
        patient_id: pt.id, program_id: weekProg.program_id, week: w, workout_idx: wo, date: today()
      });
      if (error) return showToast(NO_GUARDO);
      if (weekProg?.assigned_by) await supabase.from('notifications').insert({
        user_id: weekProg.assigned_by, title: 'Entrenamiento completado',
        sub: `${pt.name} completó un entrenamiento de "${weekPrograms[weekProg.program_id]?.name}"`, kind: 'completion'
      });
    }
    const { data: wl } = await supabase.from('week_logs').select('*').eq('patient_id', pt.id).eq('program_id', weekProg.program_id);
    setWeekLogs(wl || []);
  }

  async function markDone(ex) {
    if (busy) return;
    setBusy(true);
    const { error } = await supabase.from('completion_logs').insert({
      patient_id: pt.id, ex_id: String(ex.id), section_id: ex.sectionId,
      date: today(), pain, note, feeling: ''
    });
    setBusy(false);
    if (error) return showToast(NO_GUARDO);
    if (assigned?.assigned_by) await supabase.from('notifications').insert({
      user_id: assigned.assigned_by, title: 'Ejercicio completado',
      sub: `${pt.name} completó: ${ex.name}${pain!=null?` · Dolor ${pain}/10`:''}`, kind: 'completion'
    });
    const nuevos = [...logs, { ex_id: ex.id, section_id: ex.sectionId, date: today(), pain }];
    setLogs(nuevos); setPain(null); setNote('');
    const sig = exs.find(e => !nuevos.some(l => String(l.ex_id) === String(e.id) && l.section_id === e.sectionId && l.date === today()));
    if (sig) abrirEx(sig); else { setOpenEx(null); showToast('✓ Completaste tu plan de hoy'); }
  }

  async function saveAnam() {
    const { error } = await supabase.from('patients').update({ anamnesis: anam }).eq('id', pt.id);
    if (error) return showToast(NO_GUARDO);
    if (assigned?.assigned_by) await supabase.from('notifications').insert({ user_id: assigned.assigned_by,
      title: 'Anamnesis completada', sub: `${pt.name} completó su anamnesis`, kind: 'general' });
    setPt({ ...pt, anamnesis: anam }); setAnam(null);
    showToast('✓ Anamnesis enviada a tu fisioterapeuta');
  }

  const AN_FIELDS = [
    ['reason','¿Qué te trae a consulta? (motivo principal)'],
    ['since','¿Desde cuándo tienes las molestias?'],
    ['origin','¿Cómo comenzó? (golpe, gradual, cirugía…)'],
    ['painMov','Del 0 al 10, ¿cuánto duele al moverte?'],
    ['aggrav','¿Qué lo empeora?'],
    ['relief','¿Qué lo alivia?'],
    ['history','Enfermedades, cirugías o medicamentos relevantes'],
    ['activity','¿Qué actividad física o trabajo realizas?'],
  ];

  const doneToday = ex => logs.some(l => String(l.ex_id)===String(ex.id) && l.section_id===ex.sectionId && l.date===today());
  const exs = assigned?.exercises || [];
  const doneCount = exs.filter(doneToday).length;

  if (!pt && loadErr) return (
    <div style={{padding:40}}>
      <p style={{marginBottom:12}}>No pudimos cargar tu información. Revisa tu conexión.</p>
      <button className="btn" onClick={init}>Reintentar</button>
    </div>
  );
  if (!pt) return <p style={{padding:40}}>Cargando…</p>;

  const completo = ex => ({ ...((exercises[ex.sectionId] || []).find(e => e.id === ex.id) || ex), sectionId: ex.sectionId, fisioNote: ex.fisioNote });
  function abrirEx(ex) { setPain(null); setNote(''); setOpenEx(completo(ex)); window.scrollTo(0, 0); }
  const pend = exs.find(e => !doneToday(e));
  const listo = exs.length > 0 && !pend;
  const plan = pt.plan_sessions || 0;
  const conDolor = sessions.filter(x => x.pain != null).map(x => x.pain);
  const dolor = conDolor.length ? conDolor : logs.filter(l => typeof l.pain === 'number').sort((a, b) => String(a.date).localeCompare(String(b.date))).map(l => l.pain);
  const nombre = pt.name.trim().split(' ')[0];

  if (openEx) {
    const t = parseTimer(openEx.sets);
    return (
      <main className="shell">
        <Toast msg={toast} />
        <div style={{display:'flex',alignItems:'center',gap:8,padding:'10px 0',marginLeft:-10}}>
          <button className="ib" aria-label="Salir del ejercicio" onClick={()=>setOpenEx(null)}><Icon n="x" /></button>
          <div style={{flex:1,display:'flex',gap:6}}>{exs.map((e,i)=><div key={i} style={{flex:1,height:6,background:doneToday(e)?'var(--ac)':String(e.id)===String(openEx.id)&&e.sectionId===openEx.sectionId?'var(--ls)':'var(--s3)'}} />)}</div>
        </div>
        <div className="stack entra" key={`${openEx.sectionId}_${openEx.id}`}>
          <div><h1 style={{fontSize:30}}>{openEx.name}</h1><p style={{fontSize:34,fontWeight:300,lineHeight:1.2,marginTop:6}}>{openEx.sets}</p></div>
          {openEx.fisioNote && <p className="card">{openEx.fisioNote}</p>}
          {t && <Timer seconds={t.seconds} rounds={t.rounds} />}
          {openEx.steps?.length>0 && <ol style={{paddingLeft:20,fontSize:17}}>{openEx.steps.map((x,j)=><li key={j} style={{marginBottom:8}}>{x}</li>)}</ol>}
          <section><b style={{fontSize:18}}>¿Cuánto te dolió?</b><PainPicker value={pain} onChange={setPain} />
            <input aria-label="Nota para tu fisio" placeholder="Nota para tu fisio (opcional)" value={note} onChange={e=>setNote(e.target.value)} maxLength={200} /></section>
        </div>
        <div className="foot"><div style={{padding:'12px 20px 16px'}}><button className="cta" disabled={busy} onClick={()=>markDone(openEx)}>{busy?'Guardando…':exs.filter(e=>!doneToday(e)).length>1?'Hecho, siguiente':'Terminar'}</button></div></div>
      </main>
    );
  }

  return (
    <main className="shell">
      <Toast msg={toast} />
      <header className="top">
        <span style={{marginRight:'auto'}}><Logo /></span>
        <Tema />
        <Notifications userId={pt.user_id} />
        <button className="ib" aria-label="Cerrar sesión" onClick={async()=>{await supabase.auth.signOut();router.push('/')}}><Icon n="out" /></button>
      </header>

      {tab==='hoy' && <div className="stack entra">
        <h1 style={{fontSize:36}}>{listo?`Listo por hoy, ${nombre}.`:`Hola, ${nombre}.`}</h1>
        {!pt.anamnesis && <section className="card"><b style={{fontSize:18}}>Cuéntanos qué te pasa</b><p className="mut" style={{margin:'4px 0 12px'}}>Responde unas preguntas antes de tu sesión para que tu fisio llegue preparado.</p><button className="btn" onClick={()=>{setAnam({});setTab('historia');}}>Empezar</button></section>}
        {exs.length>0 ? <>
          <section className="panel">
            <div><p className="xs" style={{fontWeight:700,letterSpacing:'.04em'}}>TU PLAN DE HOY</p><p style={{fontSize:26,fontWeight:700,lineHeight:1.15}}>{doneCount} de {exs.length} ejercicios</p>{assigned?.frequency && <p>{assigned.frequency.replace('x/',' veces por ')}</p>}</div>
            <div style={{height:8,background:'rgba(38,39,39,.2)'}}><div style={{height:8,width:`${doneCount/exs.length*100}%`,background:'var(--negro)',transition:'width .52s var(--ease)'}} /></div>
            <button onClick={()=>pend?abrirEx(pend):setTab('progreso')} style={{background:'var(--negro)',color:'#fff',border:0,fontSize:18,fontWeight:700,minHeight:54}}>{listo?'Ver mi progreso':doneCount?'Continuar':'Empezar'}</button>
          </section>
          <section><h2 className="st">/ tus <b>ejercicios.</b></h2>
            {exs.map((e,i)=>{ const f=completo(e), ok=doneToday(e); return <button key={i} className="row" onClick={()=>ok?showToast('Ya lo hiciste hoy'):abrirEx(e)}><span style={{flex:1,minWidth:0}}><b>{f.name}</b><span className="mut sm">{f.sets}</span></span><span className="sm" style={{fontWeight:700,color:ok?'var(--ok)':'var(--mut)'}}>{ok?'Hecho':'Pendiente'}</span></button>; })}
          </section>
        </> : <p className="mut">Tu fisioterapeuta aún no te ha asignado ejercicios.</p>}
        {cita && <section className="card" style={{display:'flex',alignItems:'center',gap:14}}><Icon n="cal" size={28} /><div><b style={{display:'block',fontSize:17}}>{cita.date===today()?'Hoy':diaTexto(cita.date).replace(/^./,c=>c.toUpperCase())}, {hora12(cita.time)}</b><span className="mut">Tu próxima cita en Momentum</span></div></section>}
        <a className="btn-ol" href={waLink('584228954004',`Hola, soy ${pt.name.trim()}, paciente de Momentum.`)} target="_blank" rel="noreferrer"><Icon n="msg" size={18} />Escribir por WhatsApp</a>
      </div>}

      {tab==='progreso' && <div className="stack entra">
        <h1 style={{fontSize:32}}>Cada paso cuenta.</h1>
        <section className="card">
          <span className="mut">Tu dolor</span>
          {dolor.length ? <>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-end',marginBottom:10}}><p style={{fontSize:52,fontWeight:300,lineHeight:1}}>{dolor[dolor.length-1]}<span style={{fontSize:20}}>/10</span></p>{dolor.length>1 && <span style={{textAlign:'right'}}>Empezaste<br /><b>en {dolor[0]}</b></span>}</div>
            <PainChart values={dolor} />
          </> : <p style={{marginTop:4}}>Aparecerá cuando registres tus ejercicios o tengas tu primera sesión.</p>}
        </section>
        <section className="card"><div style={{display:'flex',justifyContent:'space-between',marginBottom:plan?10:0}}><b>Tu tratamiento</b><span>{sessions.length}{plan?` de ${plan}`:''} sesiones</span></div>{plan>0 && <div className="bar"><div style={{width:`${Math.min(100,sessions.length/plan*100)}%`}} /></div>}</section>
        <section><h2 className="st" style={{marginBottom:12}}>/ últimos <b>7 días.</b></h2>
          <div style={{display:'grid',gridTemplateColumns:'repeat(7,minmax(0,1fr))',gap:6}}>{[-6,-5,-4,-3,-2,-1,0].map(n=>{ const d=masDias(today(),n), ok=logs.some(l=>l.date===d)||weekLogs.some(l=>l.date===d); return <div key={n} className="mut xs" style={{textAlign:'center'}}><div aria-label={ok?'Hecho':'Sin registro'} style={{height:44,marginBottom:4,background:ok?'var(--azul)':'var(--s2)',color:'var(--negro)',display:'flex',alignItems:'center',justifyContent:'center'}}>{ok && <Icon n="check" size={18} />}</div>{n?diaTexto(d,{weekday:'short'}).replace('.',''):'hoy'}</div>; })}</div>
        </section>
      </div>}

      {tab==='historia' && <>

      {!pt.anamnesis && !anam && (
        <div className="card" style={{margin:'14px 0',}}>
          <strong>Completa tu anamnesis</strong>
          <p style={{fontSize:'.95rem',color:'var(--grey)',margin:'6px 0 12px'}}>
            Cuéntanos sobre tu lesión antes de tu primera sesión — tu fisioterapeuta llegará preparado.</p>
          <button className="btn" onClick={()=>setAnam({})}>Comenzar</button>
        </div>
      )}
      {pt.anamnesis && !anam && (
        <p style={{fontSize:'.85rem',color:'var(--ok)',margin:'10px 0'}}>✓ Anamnesis enviada
          <a style={{color:'var(--grey)',marginLeft:10,cursor:'pointer',textDecoration:'underline'}}
            onClick={()=>setAnam(pt.anamnesis)}>Editar</a></p>
      )}
      {anam && (
        <div className="card" style={{margin:'14px 0',display:'flex',flexDirection:'column',gap:10}}>
          <strong>Mi anamnesis</strong>
          {AN_FIELDS.map(([k,label]) => (
            <div key={k}>
              <label style={{fontSize:'.85rem',color:'var(--grey)'}}>{label}</label>
              <textarea rows={2} value={anam[k]||''} maxLength={300}
                onChange={e=>setAnam({...anam,[k]:e.target.value})} />
            </div>
          ))}
          <div style={{display:'flex',gap:8}}>
            <button className="btn" onClick={saveAnam}>Enviar a mi fisioterapeuta</button>
            <button className="btn-ol" onClick={()=>setAnam(null)}>Cancelar</button>
          </div>
        </div>
      )}
      </>}

      {tab==='programa' && <>
      {!weekProg ? (
        <p style={{color:'var(--grey)'}}>Tu fisioterapeuta aún no te asignó un programa semanal.</p>
      ) : (() => {
        const prog = weekPrograms[weekProg.program_id];
        if (!prog) return <p style={{color:'var(--grey)'}}>Programa no encontrado.</p>;
        const totalWo = prog.weeks.reduce((n,wk)=>n+wk.length,0);
        const doneWo = weekLogs.length;
        const week = prog.weeks[openWeek] || [];
        return (
          <>
            <div className="card" style={{margin:'16px 0'}}>
              <strong style={{fontSize:'1.05rem'}}>{prog.name}</strong>
              <p style={{fontSize:'.95rem',color:'var(--grey)',margin:'6px 0 12px'}}>{prog.desc}</p>
              <div style={{display:'flex',justifyContent:'space-between',marginBottom:8,fontSize:'.95rem'}}>
                <span>Progreso total</span><span>{doneWo}/{totalWo}</span>
              </div>
              <div style={{height:6,background:'var(--s3)',borderRadius:3}}>
                <div style={{width:`${totalWo?Math.round(doneWo/totalWo*100):0}%`,height:'100%',background:'var(--ok)',borderRadius:3}} />
              </div>
            </div>

            <div style={{display:'flex',gap:6,flexWrap:'wrap',marginBottom:14}}>
              {prog.weeks.map((_,wi)=>(
                <button key={wi} onClick={()=>setOpenWeek(wi)}
                  style={{padding:'7px 12px',borderRadius:8,fontSize:'.85rem',fontWeight:600,
                    background:openWeek===wi?'var(--accent)':'none',color:openWeek===wi?'#1a1a1a':'var(--grey)',
                    border:openWeek===wi?'none':'1px solid var(--dim)'}}>Sem {wi+1}</button>
              ))}
            </div>

            {week.map((wo,woi)=>{
              const done = workoutDone(openWeek, woi);
              return (
                <div key={woi} className="card" style={{marginBottom:10,opacity:done?.7:1}}>
                  <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:8}}>
                    <strong>{wo.t}</strong>
                    <button className="btn-ol" style={{fontSize:'.85rem',
                      ...(done?{color:'var(--ok)',borderColor:'var(--ok)'}:{})}}
                      onClick={()=>toggleWorkout(openWeek, woi)}>{done?'✓ Hecho':'Marcar'}</button>
                  </div>
                  {wo.w?.length>0 && <>
                    <p style={{fontSize:'.85rem',letterSpacing:'.1em',textTransform:'uppercase',color:'var(--grey)',margin:'6px 0 4px'}}>Calentamiento</p>
                    <ul style={{paddingLeft:16,fontSize:'.95rem',color:'var(--grey)'}}>
                      {wo.w.map((s,j)=><li key={j} style={{marginBottom:3}}>{s}</li>)}
                    </ul>
                  </>}
                  <p style={{fontSize:'.85rem',letterSpacing:'.1em',textTransform:'uppercase',color:'var(--grey)',margin:'8px 0 4px'}}>Principal</p>
                  <ul style={{paddingLeft:16,fontSize:'.95rem'}}>
                    {wo.m.map((s,j)=><li key={j} style={{marginBottom:3}}>{s}</li>)}
                  </ul>
                </div>
              );
            })}
          </>
        );
      })()}
      </>}

      <div className="foot"><div><nav className="nav" aria-label="Principal">
        {[['hoy','home','Hoy'],['programa','cal','Programa'],['progreso','bars','Progreso'],['historia','clip','Historia']].map(([k,i,l])=><button key={k} aria-current={tab===k?'page':undefined} onClick={()=>{setTab(k);window.scrollTo(0,0);}}><Icon n={i} />{l}</button>)}
      </nav></div></div>
    </main>
  );
}
