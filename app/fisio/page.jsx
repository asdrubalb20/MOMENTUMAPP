'use client';
import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { sections, exercises, weekPrograms } from '@/lib/data';
import Toast from '@/components/Toast';
import Notifications from '@/components/Notifications';
import VoiceInput from '@/components/VoiceInput';
import PainPicker from '@/components/PainPicker';
import { hoy, diaLocal, fechaCorta, TZ } from '@/lib/fecha';
import { usuarioActual } from '@/lib/sesion';

// Anamnesis (la completa el paciente) — mismas claves que app/paciente
const AN_FIELDS = [
  ['reason','Motivo de consulta'], ['since','¿Desde cuándo?'], ['origin','¿Cómo comenzó?'],
  ['painMov','Dolor al moverse (0-10)'], ['aggrav','¿Qué lo empeora?'], ['relief','¿Qué lo alivia?'],
  ['history','Antecedentes (enfermedades, cirugías, medicamentos)'], ['activity','Actividad física / trabajo'],
];
// Evaluación fisioterapéutica por SELECCIÓN (la completa el fisio) — rápida y objetiva
const EVAL_SECTIONS = [
  { title: 'Dolor y físico', fields: [
    { k: 'pain', label: 'Dolor (EVA)', type: 'range' },
    { k: 'strength', label: 'Fuerza muscular (Daniels)', type: 'select', opts: ['0 - Sin contracción','1 - Contracción visible','2 - Movimiento sin gravedad','3 - Vence gravedad','4 - Vence resistencia leve','5 - Normal'] },
    { k: 'rom', label: 'Rango de movimiento', type: 'select', opts: ['Completo','Leve limitación (~75%)','Moderada (~50%)','Severa (~25%)','Mínima (<25%)'] },
    { k: 'tone', label: 'Tono muscular', type: 'select', opts: ['Normal','Hipotónico','Hipertónico','Espasticidad'] },
  ]},
  { title: 'Inspección y palpación', fields: [
    { k: 'inspection', label: 'Inspección', type: 'multi', opts: ['Normal','Edema','Hematoma','Deformidad','Atrofia','Postura antiálgica','Enrojecimiento'] },
    { k: 'palpation', label: 'Palpación', type: 'multi', opts: ['Sin dolor','Dolor localizado','Espasmo muscular','Aumento de temperatura','Crepitación'] },
  ]},
  { title: 'Análisis postural', fields: [
    { k: 'post_head', label: 'Cabeza', type: 'select', opts: ['Alineada','Inclinada','Rotada','Adelantada'] },
    { k: 'post_shoulders', label: 'Hombros', type: 'select', opts: ['Nivelados','Elevado derecho','Elevado izquierdo','Enrollados (protracción)'] },
    { k: 'post_spine', label: 'Columna', type: 'select', opts: ['Normal','Escoliosis','Hipercifosis dorsal','Hiperlordosis lumbar','Rectificación'] },
    { k: 'post_pelvis', label: 'Pelvis', type: 'select', opts: ['Nivelada','Báscula anterior','Báscula posterior','Oblicuidad lateral'] },
    { k: 'post_knees', label: 'Rodillas', type: 'select', opts: ['Neutras','Genu valgo','Genu varo','Genu recurvatum'] },
    { k: 'post_feet', label: 'Pies', type: 'select', opts: ['Neutros','Pie plano (pronado)','Pie cavo (supinado)','Hallux valgus'] },
  ]},
  { title: 'Análisis de marcha', fields: [
    { k: 'gait_pattern', label: 'Patrón de marcha', type: 'select', opts: ['Normal','Antiálgica','Claudicante','Atáxica','Espástica','Estepaje (pie caído)','Trendelenburg','Parkinsoniana (festinante)'] },
    { k: 'gait_step', label: 'Longitud / simetría del paso', type: 'select', opts: ['Simétrica','Asimétrica','Acortada bilateral'] },
    { k: 'gait_cadence', label: 'Cadencia / velocidad', type: 'select', opts: ['Normal','Reducida','Aumentada'] },
    { k: 'gait_base', label: 'Base de sustentación', type: 'select', opts: ['Normal','Ampliada','Reducida'] },
    { k: 'gait_phase', label: 'Fases (apoyo/balanceo)', type: 'select', opts: ['Normales','Apoyo alterado','Balanceo alterado','Ambas alteradas'] },
    { k: 'gait_aid', label: 'Ayuda técnica', type: 'select', opts: ['Ninguna','Bastón','Muletas','Andador','Silla de ruedas'] },
  ]},
];
// Diagnóstico, pronóstico y plan (la completa el fisio)
const DX_FIELDS = [
  ['diagnosis','Diagnóstico fisioterapéutico'], ['prognosis','Pronóstico'],
  ['goals','Objetivos del tratamiento'], ['plan','Plan de tratamiento'],
];
// Mapa ROM -> porcentaje para el gráfico del informe
const ROM_PCT = { 'Completo':100, 'Leve limitación (~75%)':75, 'Moderada (~50%)':50, 'Severa (~25%)':25, 'Mínima (<25%)':10 };

// Evaluación en texto: la usan el informe y el historial
function evalLines(evalData, dxData) {
  const lines = [];
  EVAL_SECTIONS.forEach(sec => sec.fields.forEach(f => {
    const v = evalData[f.k];
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return;
    lines.push(`${f.label}: ${Array.isArray(v) ? v.join(', ') : v}${f.type === 'range' ? '/10' : ''}`);
  }));
  const sts = evalData.special_tests || [];
  if (sts.length) lines.push('Pruebas especiales: ' + sts.map(t => `${t.name}: ${t.result || 'sin resultado'}`).join('; '));
  if (evalData.notes) lines.push(`Notas: ${evalData.notes}`);
  DX_FIELDS.forEach(([k, l]) => { if (dxData[k]) lines.push(`${l}: ${dxData[k]}`); });
  return lines;
}

// Barra de métrica para el informe (fondo claro, se ve bien en PDF)
function StatBar({ label, display, pct, color }) {
  return (
    <div style={{ flex: '1 1 130px', minWidth: 130 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '.72rem', marginBottom: 5 }}>
        <span style={{ color: '#666' }}>{label}</span><strong style={{ color: '#1a1a1a' }}>{display}</strong>
      </div>
      <div style={{ height: 10, background: '#ececec', borderRadius: 6, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: Math.max(0, Math.min(100, pct)) + '%', background: color, borderRadius: 6 }} />
      </div>
    </div>
  );
}
function RepSection({ title, children }) {
  if (!children) return null;
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ fontSize: '.66rem', textTransform: 'uppercase', letterSpacing: '.08em', color: '#888', marginBottom: 4 }}>{title}</div>
      <p style={{ fontSize: '.85rem', lineHeight: 1.5, color: '#1a1a1a', margin: 0 }}>{children}</p>
    </div>
  );
}
function RepList({ title, items, color }) {
  if (!items || !items.length) return null;
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ fontSize: '.66rem', textTransform: 'uppercase', letterSpacing: '.08em', color: '#888', marginBottom: 6 }}>{title}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {items.map((it, i) => (
          <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: '.85rem', lineHeight: 1.4 }}>
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: color, marginTop: 6, flexShrink: 0 }} />
            <span style={{ color: '#1a1a1a' }}>{it}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Fisio() {
  const [user, setUser] = useState(null);
  const [patients, setPatients] = useState([]);
  const [search, setSearch] = useState('');
  const [selPt, setSelPt] = useState(null);
  const [assigned, setAssigned] = useState([]);
  const [freq, setFreq] = useState('3x/semana');
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState(null);
  const [metrics, setMetrics] = useState({pts:0,today:0,month:0});
  const [customs, setCustoms] = useState([]);
  const [newEx, setNewEx] = useState(null);
  const [toast, setToast] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [weekAssign, setWeekAssign] = useState(null);
  const [selProgram, setSelProgram] = useState('');
  const [attToday, setAttToday] = useState([]);
  const [evalData, setEvalData] = useState({});
  const [dxData, setDxData] = useState({});
  const [savingEval, setSavingEval] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [report, setReport] = useState(null);
  const [reportVer, setReportVer] = useState('patient');
  const [genReport, setGenReport] = useState(false);
  const [pdfing, setPdfing] = useState(false);
  const reportRef = useRef(null);
  const [newPt, setNewPt] = useState(null);
  const [savingPt, setSavingPt] = useState(false);
  const [voiceText, setVoiceText] = useState('');
  const [recording, setRecording] = useState(false);
  const [parsing, setParsing] = useState(false);
  const recRef = useRef(null);
  const [sessions, setSessions] = useState([]);
  const [newSession, setNewSession] = useState(null);
  const [savingSession, setSavingSession] = useState(false);
  const [dashTab, setDashTab] = useState('hoy');
  const [gcal, setGcal] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [gq, setGq] = useState('');
  const [daySel, setDaySel] = useState(null);
  const [dayInfo, setDayInfo] = useState({});
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const avatarInputRef = useRef(null);
  const router = useRouter();
  const [loadErr, setLoadErr] = useState(false);
  const [ficha, setFicha] = useState('ok'); // cargando | ok | error
  const [history, setHistory] = useState([]);
  const [team, setTeam] = useState({});
  const [leaving, setLeaving] = useState(null);
  const [parsedVoice, setParsedVoice] = useState('');
  const savedRef = useRef({ ev: '', ex: '' });
  const selRef = useRef(null); // id de la ficha abierta: descarta respuestas que llegan tarde
  const openSeq = useRef(0);
  const toastTimer = useRef(null);
  const showToast = (m, ms = 2800) => { clearTimeout(toastTimer.current); setToast(m); toastTimer.current = setTimeout(() => setToast(''), ms); };
  const failed = (error, what) => {
    if (!error) return false;
    showToast(`⚠️ NO se guardó ${what}. Revisa tu conexión e intenta de nuevo.`, 7000);
    return true;
  };

  // trabajo sin guardar en la ficha abierta
  const exKey = (a, f) => JSON.stringify([a, f]);
  const pending = !selPt || ficha !== 'ok' ? [] : [
    JSON.stringify([evalData, dxData]) !== savedRef.current.ev && 'la evaluación',
    voiceText.trim() && voiceText !== parsedVoice && 'el dictado',
    (newSession?.title || newSession?.notes || newSession?.progress) && 'la sesión',
    exKey(assigned, freq) !== savedRef.current.ex && 'los ejercicios',
  ].filter(Boolean);
  const hasPending = pending.length > 0;
  useEffect(() => {
    if (!hasPending) return;
    const h = e => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [hasPending]);
  const guard = go => { if (hasPending) setLeaving({ go }); else go(); };

  const evalRef = useRef({}); evalRef.current = evalData;

  useEffect(() => { init(); }, []);

  async function init() {
    const user = await usuarioActual();
    if (!user) return router.push('/');
    setUser(user);
    const { data: prof } = await supabase.from('profiles').select('*').eq('id', user.id).single();
    if (prof && !['fisio','admin'].includes(prof.role)) return router.push('/paciente');
    setProfile(prof);
    const today = hoy();
    // clínica compartida: todos los fisios ven a TODOS los pacientes
    const { data, error: ptErr } = await supabase.from('patients').select('*').order('created_at');
    setLoadErr(!!ptErr);
    if (ptErr) return;
    setPatients(data || []);
    const { data: tm } = await supabase.rpc('list_fisios');
    setTeam(Object.fromEntries((tm || []).map(t => [t.id, t.name])));
    // asistencias que YO marqué hoy
    const { data: att } = await supabase.from('attendance').select('patient_id').eq('fisio_id', user.id).eq('date', today);
    const ids = (att || []).map(a => a.patient_id);
    setAttToday(ids);
    const monthStart = today.slice(0,8) + '01';
    const { count: monthCount } = await supabase.from('sessions').select('id',{count:'exact',head:true}).eq('fisio_id', user.id).gte('date', monthStart);
    setMetrics({ pts: (data||[]).length, today: ids.length, month: monthCount || 0 });
    const { data: ce } = await supabase.from('custom_exercises').select('*');
    setCustoms(ce || []);
    loadGcal();
    if (typeof window !== 'undefined' && window.location.search.includes('gcal=ok')) {
      showToast('✓ Google Calendar conectado');
      window.history.replaceState({}, '', '/fisio');
    }
  }

  async function toggleAttendance(pt) {
    const today = hoy();
    if (attToday.includes(pt.id)) {
      const { error } = await supabase.from('attendance').delete().eq('patient_id', pt.id).eq('fisio_id', user.id).eq('date', today);
      if (failed(error, 'el cambio')) return;
      setAttToday(a => a.filter(id => id !== pt.id));
      setMetrics(m => ({ ...m, today: m.today - 1 }));
    } else {
      const { error } = await supabase.from('attendance').insert({ patient_id: pt.id, fisio_id: user.id, date: today });
      if (failed(error, 'la asistencia')) return;
      setAttToday(a => [...a, pt.id]);
      setMetrics(m => ({ ...m, today: m.today + 1 }));
      showToast(`✓ Atendiste a ${pt.name} hoy`);
    }
  }

  function toggleRecording() {
    const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SR) return showToast('Tu navegador no soporta dictado (usa Chrome). Puedes escribir el reporte.');
    if (recording) { recRef.current && recRef.current.stop(); return; }
    const rec = new SR();
    rec.lang = 'es-ES'; rec.continuous = true; rec.interimResults = true;
    let base = voiceText ? voiceText + ' ' : '';
    let finalT = '';
    rec.onresult = (e) => {
      let interim = '';
      // Empezar en e.resultIndex (no en 0): en Android Chrome los segmentos ya
      // finalizados se reentregan y, si se recorren desde 0, se duplican.
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalT += t + ' '; else interim += t;
      }
      setVoiceText((base + finalT + interim).trim());
    };
    rec.onend = () => setRecording(false);
    rec.onerror = () => setRecording(false);
    recRef.current = rec; rec.start(); setRecording(true);
  }

  async function parseVoice() {
    if (!voiceText.trim()) return showToast('Dicta o escribe el reporte primero');
    setParsing(true);
    const pid = selPt.id, seq = openSeq.current;
    const { data, error } = await supabase.functions.invoke('parse-report', { body: { transcript: voiceText } });
    if (seq !== openSeq.current || selRef.current !== pid) return;
    setParsing(false);
    if (error) {
      let m = error.message;
      try { const j = await error.context.json(); if (j?.error) m = j.error; } catch (_) {}
      return showToast('Error: ' + m);
    }
    if (data?.error) return showToast('Error: ' + data.error);
    const f = (data && data.fields) || {};
    const dxKeys = ['diagnosis', 'prognosis', 'goals', 'plan'];
    const addEval = {}, addDx = {};
    let n = 0;
    for (const [k, v] of Object.entries(f)) { if (dxKeys.includes(k)) addDx[k] = v; else addEval[k] = v; n++; }
    setEvalData(d => ({ ...d, ...addEval })); setDxData(d => ({ ...d, ...addDx }));
    if (n) setParsedVoice(voiceText);
    showToast(n ? `✓ IA rellenó ${n} campo(s) — revísalos y guarda` : 'La IA no encontró campos');
  }

  async function createPatient() {
    if (!newPt?.name?.trim() || !newPt?.email?.trim()) return showToast('Nombre y correo son obligatorios');
    if ((newPt.password || '').length < 6) return showToast('La contraseña debe tener al menos 6 caracteres');
    setSavingPt(true);
    const { data, error } = await supabase.functions.invoke('create-patient', { body: {
      name: newPt.name, email: newPt.email, password: newPt.password,
      cedula: newPt.cedula, phone: newPt.phone, dob: newPt.dob || null
    }});
    setSavingPt(false);
    if (error) {
      let msg = error.message;
      try { const j = await error.context.json(); if (j?.error) msg = j.error; } catch (_) {}
      return showToast('Error: ' + msg);
    }
    if (data?.error) return showToast('Error: ' + data.error);
    setNewPt(null); showToast('✓ Paciente creado'); init();
  }

  function buildDose(ex) {
    if (ex.doseType === 'timer') {
      const s = Number(ex.seconds) || 0;
      const txt = s >= 60 && s % 60 === 0 ? `${s/60} min` : `${s} seg`;
      return `${Number(ex.series) || 1} × ${txt}`;
    }
    return `${Number(ex.series) || 1} × ${Number(ex.reps) || 0} reps`;
  }

  async function addCustomEx() {
    if (!newEx?.name?.trim()) return showToast('El nombre es obligatorio');
    if (newEx.doseType === 'timer' && !(Number(newEx.seconds) > 0)) return showToast('Indica los segundos del temporizador');
    if (newEx.doseType === 'reps' && !(Number(newEx.reps) > 0)) return showToast('Indica las repeticiones');
    const { doseType, series, reps, seconds, stepsTxt, ...rest } = newEx;
    const { error } = await supabase.from('custom_exercises').insert({ ...rest, sets: buildDose(newEx), fisio_id: user.id,
      steps: (stepsTxt||'').split('\n').filter(Boolean) });
    if (failed(error, 'el ejercicio')) return;
    setNewEx(null); showToast('✓ Ejercicio guardado'); init();
  }

  async function uploadAvatar(file) {
    if (!file) return;
    setUploadingAvatar(true);
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
    const path = `${user.id}.${ext}`;
    const { error } = await supabase.storage.from('avatars').upload(path, file, { upsert: true, cacheControl: '3600' });
    if (error) { setUploadingAvatar(false); return showToast('Error subiendo la foto: ' + error.message); }
    const { data: pub } = supabase.storage.from('avatars').getPublicUrl(path);
    const url = pub.publicUrl + '?v=' + Date.now();
    const { error: pErr } = await supabase.from('profiles').update({ avatar_url: url }).eq('id', user.id);
    setUploadingAvatar(false);
    if (failed(pErr, 'la foto')) return;
    setProfile(p => ({ ...p, avatar_url: url }));
    showToast('✓ Foto actualizada');
  }

  async function openDaySummary(ev) {
    if (!ev.patient) return;
    setDaySel(s => s === ev.id ? null : ev.id);
    if (dayInfo[ev.patient.id]) return;
    const { count } = await supabase.from('sessions').select('id',{count:'exact',head:true}).eq('patient_id', ev.patient.id);
    const p = patients.find(x => x.id === ev.patient.id);
    setDayInfo(m => ({ ...m, [ev.patient.id]: { done: count || 0, planned: p?.plan_sessions || null, diagnosis: p?.diagnosis || '' } }));
  }

  // deja la ficha en blanco: nada de un paciente puede pasar al siguiente
  function resetFicha() {
    openSeq.current++;
    if (recRef.current) { recRef.current.onresult = null; recRef.current.abort?.(); recRef.current = null; }
    setRecording(false); setVoiceText(''); setParsedVoice(''); setParsing(false);
    setReport(null); setReportVer('patient'); setGenReport(false); setSuggesting(false);
    setEvalData({}); setDxData({}); setHistory([]); setSessions([]); setNewSession(null);
    setAssigned([]); setFreq('3x/semana'); setWeekAssign(null); setSelProgram(''); setConfirmClear(false);
  }

  function closePatient() { selRef.current = null; resetFicha(); setSelPt(null); }

  async function openPatient(pt) {
    resetFicha();
    const seq = openSeq.current;
    selRef.current = pt.id; setSelPt(pt); setFicha('cargando');
    const of = t => supabase.from(t).select('*').eq('patient_id', pt.id);
    const [p, as, wa, ev, ss, hs] = await Promise.all([
      supabase.from('patients').select('*').eq('id', pt.id).maybeSingle(),
      of('assignments').maybeSingle(), of('week_assignments').maybeSingle(), of('evaluations').maybeSingle(),
      of('sessions').order('date', { ascending: false }), of('evaluation_history').order('recorded_at', { ascending: false }),
    ]);
    if (seq !== openSeq.current) return; // ya se abrió otra ficha
    if ([p, as, wa, ev, ss].some(r => r.error)) return setFicha('error');
    if (p.data) setSelPt(p.data);
    const ex = as.data?.exercises || [], fr = as.data?.frequency || '3x/semana';
    const e = ev.data?.eval_data || {}, d = ev.data?.diagnosis || {};
    savedRef.current = { ev: JSON.stringify([e, d]), ex: exKey(ex, fr) };
    setAssigned(ex); setFreq(fr); setWeekAssign(wa.data || null); setSelProgram(wa.data?.program_id || '');
    setEvalData(e); setDxData(d); setSessions(ss.data || []); setHistory(hs.data || []);
    setFicha('ok');
  }

  async function loadGcal() {
    const start = new Date(`${hoy()}T00:00:00-04:00`), end = new Date(`${hoy()}T23:59:59-04:00`); // Venezuela
    const { data, error } = await supabase.functions.invoke('google-calendar-today', { body: { timeMin: start.toISOString(), timeMax: end.toISOString() } });
    setGcal(error ? { connected: false } : (data || { connected: false }));
  }

  async function connectGoogle() {
    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
    if (!clientId) return showToast('Falta configurar NEXT_PUBLIC_GOOGLE_CLIENT_ID en Vercel');
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return showToast('Sesión no válida');
    const state = btoa(JSON.stringify({ t: session.access_token, o: window.location.origin }));
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: 'https://xguouudyrveqfpjsaujl.supabase.co/functions/v1/google-oauth-callback',
      response_type: 'code',
      scope: 'https://www.googleapis.com/auth/calendar.readonly openid email',
      access_type: 'offline', prompt: 'consent', state,
    });
    window.location.href = 'https://accounts.google.com/o/oauth2/v2/auth?' + params.toString();
  }

  function openPatientById(id) {
    const p = patients.find(x => x.id === id);
    if (p) openPatient(p); else showToast('Ese paciente no está en tu lista');
  }

  async function savePlan() {
    const { id, plan_sessions = null } = selPt;
    if ((patients.find(p => p.id === id)?.plan_sessions ?? null) === plan_sessions) return;
    const { error } = await supabase.from('patients').update({ plan_sessions }).eq('id', id);
    if (failed(error, 'el ciclo')) return;
    setPatients(ps => ps.map(p => p.id === id ? { ...p, plan_sessions } : p));
    showToast('✓ Ciclo actualizado');
  }

  async function addSession() {
    if (!newSession?.title?.trim() && !newSession?.notes?.trim()) return showToast('Escribe un título o notas de la sesión');
    setSavingSession(true);
    const pid = selPt.id;
    const { error } = await supabase.from('sessions').insert({
      patient_id: selPt.id, fisio_id: user.id,
      title: newSession.title?.trim() || 'Sesión', date: newSession.date || hoy(),
      notes: newSession.notes || '', progress: newSession.progress || ''
    });
    if (failed(error, 'la sesión')) return setSavingSession(false);
    if (selPt.user_id) await supabase.from('notifications').insert({
      user_id: selPt.user_id, title: '📝 Nueva sesión registrada',
      sub: `Tu fisioterapeuta registró una sesión${newSession.title ? ': ' + newSession.title : ''}`, kind: 'general'
    });
    const { data: ss } = await supabase.from('sessions').select('*').eq('patient_id', selPt.id).order('date', { ascending: false });
    setSavingSession(false);
    if (selRef.current !== pid) return;
    if (ss) setSessions(ss);
    setNewSession(null); showToast('✓ Sesión guardada');
  }

  async function suggestTests() {
    const dx = (dxData.diagnosis || selPt.diagnosis || '').trim();
    if (dx.length < 3) return showToast('Escribe primero el diagnóstico/hipótesis en la sección de abajo');
    setSuggesting(true);
    const pid = selPt.id, seq = openSeq.current;
    const an = selPt.anamnesis || {};
    const context = [an.reason, an.origin, an.aggrav, an.painMov ? `Dolor ${an.painMov}/10` : ''].filter(Boolean).join('. ');
    const { data, error } = await supabase.functions.invoke('suggest-tests', { body: { diagnosis: dx, context } });
    if (seq !== openSeq.current || selRef.current !== pid) return;
    setSuggesting(false);
    if (error) { let m = error.message; try { const j = await error.context.json(); if (j?.error) m = j.error; } catch (_) {} return showToast('Error: ' + m); }
    if (data?.error) return showToast('Error: ' + data.error);
    const existing = Array.isArray(evalRef.current.special_tests) ? evalRef.current.special_tests : [];
    const names = new Set(existing.map(t => (t.name || '').toLowerCase()));
    const add = [];
    (data.groups || []).forEach(g => (g.tests || []).forEach(t => {
      if (!names.has((t.name || '').toLowerCase())) {
        add.push({ name: t.name, hypothesis: g.hypothesis, assesses: t.assesses || '', positive: t.positive || '', result: '' });
        names.add((t.name || '').toLowerCase());
      }
    }));
    setEvalData(d => ({ ...d, special_tests: [...existing, ...add] }));
    showToast(add.length ? `✓ ${add.length} prueba(s) sugerida(s) — marca el resultado` : 'Sin pruebas nuevas para agregar');
  }

  function setTestResult(idx, result) {
    const arr = [...(evalData.special_tests || [])];
    arr[idx] = { ...arr[idx], result: arr[idx].result === result ? '' : result };
    setEvalData({ ...evalData, special_tests: arr });
  }

  function removeTest(idx) {
    setEvalData({ ...evalData, special_tests: (evalData.special_tests || []).filter((_, i) => i !== idx) });
  }

  function buildEvalSummary() {
    const lines = [];
    const an = selPt.anamnesis;
    if (an) AN_FIELDS.forEach(([k, l]) => { if (an[k]) lines.push(`${l}: ${an[k]}`); });
    lines.push(...evalLines(evalData, dxData));
    return lines.join('\n');
  }

  async function generateReport() {
    const summary = buildEvalSummary();
    if (summary.length < 20) return showToast('Completa la evaluación antes de generar el informe');
    setGenReport(true);
    const pid = selPt.id, seq = openSeq.current;
    const { data, error } = await supabase.functions.invoke('generate-report', {
      body: { name: selPt.name, diagnosis: dxData.diagnosis || selPt.diagnosis || '', summary }
    });
    if (seq !== openSeq.current || selRef.current !== pid) return; // ya se abrió otra ficha
    setGenReport(false);
    if (error) { let m = error.message; try { const j = await error.context.json(); if (j?.error) m = j.error; } catch (_) {} return showToast('Error: ' + m); }
    if (data?.error) return showToast('Error: ' + data.error);
    setReport(data.report);
    setReportVer('patient');
    showToast('✓ Informe generado — revísalo y descárgalo');
  }

  async function downloadPdf() {
    const el = reportRef.current;
    if (!el) return;
    setPdfing(true);
    try {
      const html2canvas = (await import('html2canvas')).default;
      const { jsPDF } = await import('jspdf');
      const canvas = await html2canvas(el, { scale: 2, backgroundColor: '#ffffff', useCORS: true });
      const img = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pw = pdf.internal.pageSize.getWidth();
      const ph = pdf.internal.pageSize.getHeight();
      const imgH = canvas.height * pw / canvas.width;
      let heightLeft = imgH, pos = 0;
      pdf.addImage(img, 'PNG', 0, pos, pw, imgH);
      heightLeft -= ph;
      while (heightLeft > 0) { pos -= ph; pdf.addPage(); pdf.addImage(img, 'PNG', 0, pos, pw, imgH); heightLeft -= ph; }
      pdf.save(`Informe-${(selPt.name || 'paciente').replace(/\s+/g, '_')}-${reportVer === 'patient' ? 'paciente' : 'clinico'}.pdf`);
    } catch (e) {
      showToast('No se pudo generar el PDF: ' + (e?.message || e));
    }
    setPdfing(false);
  }

  async function saveEvaluation() {
    setSavingEval(true);
    const pid = selPt.id, snap = JSON.stringify([evalData, dxData]);
    const { error } = await supabase.from('evaluations').upsert({
      patient_id: pid, eval_data: evalData, diagnosis: dxData, updated_at: new Date().toISOString()
    });
    if (failed(error, 'la evaluación')) return setSavingEval(false);
    // reflejar el diagnóstico en la ficha (texto corto de la lista)
    if (dxData.diagnosis) {
      const { error: dErr } = await supabase.from('patients').update({ diagnosis: dxData.diagnosis }).eq('id', pid);
      if (failed(dErr, 'el diagnóstico en la ficha')) return setSavingEval(false);
      setPatients(ps => ps.map(p => p.id === pid ? { ...p, diagnosis: dxData.diagnosis } : p));
      setSelPt(s => s?.id === pid ? { ...s, diagnosis: dxData.diagnosis } : s);
    }
    if (selPt.user_id) await supabase.from('notifications').insert({
      user_id: selPt.user_id, title: '🩺 Evaluación actualizada',
      sub: 'Tu fisioterapeuta registró tu evaluación y plan', kind: 'general'
    });
    const { data: hs } = await supabase.from('evaluation_history').select('*').eq('patient_id', pid).order('recorded_at', { ascending: false });
    setSavingEval(false);
    if (selRef.current === pid) { savedRef.current.ev = snap; if (hs) setHistory(hs); }
    showToast('✓ Evaluación guardada');
  }

  async function assignProgram() {
    if (!selProgram) return showToast('Elige un programa');
    const today = hoy();
    const pid = selPt.id;
    const { error } = await supabase.from('week_assignments').upsert({
      patient_id: selPt.id, program_id: selProgram, start_date: today, assigned_by: user.id
    });
    if (failed(error, 'el programa')) return;
    if (selPt.user_id) await supabase.from('notifications').insert({
      user_id: selPt.user_id, title: '📆 Programa semanal asignado',
      sub: `Tu fisioterapeuta te asignó el programa "${weekPrograms[selProgram]?.name}"`, kind: 'assignment'
    });
    if (selRef.current === pid) setWeekAssign({ patient_id: pid, program_id: selProgram, start_date: today, assigned_by: user.id });
    showToast('✓ Programa asignado');
  }

  async function removeProgram() {
    const { error } = await supabase.from('week_assignments').delete().eq('patient_id', selPt.id);
    if (failed(error, 'el cambio')) return;
    setWeekAssign(null); setSelProgram(''); showToast('Programa quitado');
  }

  function toggleEx(ex, sid) {
    const key = e => `${e.id}_${e.sectionId}`;
    const item = { ...ex, sectionId: sid };
    setAssigned(a => a.some(e => key(e) === key(item)) ? a.filter(e => key(e) !== key(item)) : [...a, item]);
  }

  async function saveAssignment() {
    setSaving(true);
    const pid = selPt.id, snap = exKey(assigned, freq);
    const { error } = await supabase.from('assignments').upsert({
      patient_id: pid, exercises: assigned, frequency: freq, assigned_by: user.id
    });
    if (failed(error, 'la asignación')) return setSaving(false);
    if (selRef.current === pid) savedRef.current.ex = snap;
    if (selPt.user_id) await supabase.from('notifications').insert({
      user_id: selPt.user_id, title: '🏋️ Ejercicios actualizados',
      sub: `Tu fisioterapeuta te asignó ${assigned.length} ejercicio(s) · ${freq}`, kind: 'assignment'
    });
    setSaving(false);
    showToast('✓ Guardado');
  }

  async function clearAssignment() {
    const { error } = await supabase.from('assignments').delete().eq('patient_id', selPt.id);
    if (failed(error, 'el cambio')) return;
    savedRef.current.ex = exKey([], freq);
    setAssigned([]); setConfirmClear(false); showToast('Asignación eliminada');
  }

  // un registro por día y fisio (el último guardado); el resto queda en la base de datos
  const seenDays = new Set();
  const historyDays = history.filter(h => { const k = diaLocal(h.recorded_at) + h.fisio_id; return !seenDays.has(k) && seenDays.add(k); });

  const filtered = patients.filter(p =>
    p.name.toLowerCase().includes(search.toLowerCase()) ||
    (p.diagnosis||'').toLowerCase().includes(search.toLowerCase()));

  // búsqueda global (lupa del header): pacientes + ejercicios
  const exFlat = [];
  sections.forEach(s => (exercises[s.id]||[]).forEach(e => exFlat.push({ ...e, section: s.name, icon: s.icon })));
  customs.forEach(c => { const s = sections.find(x=>x.id===c.section_id); exFlat.push({ ...c, section: s?.name||'', icon: s?.icon||'', custom:true }); });
  const gqq = gq.trim().toLowerCase();
  const gPts = gqq ? patients.filter(p => p.name.toLowerCase().includes(gqq) || (p.diagnosis||'').toLowerCase().includes(gqq)).slice(0,6) : [];
  const gExs = gqq ? exFlat.filter(e => (e.name||'').toLowerCase().includes(gqq)).slice(0,6) : [];

  if (!user) return <p style={{padding:40}}>Cargando…</p>;

  return (
    <main style={{maxWidth:900,margin:'0 auto',padding:'32px 20px'}}>
      <Toast msg={toast} />
      <header style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:28}}>
        <div className="logo"><span className="w4">Mom</span><span className="w6">en</span><span className="w7">tum</span></div>
        <div style={{display:'flex',gap:10,alignItems:'center'}}>
          <button className="btn-ol" title="Buscar pacientes / ejercicios" onClick={()=>{setSearchOpen(o=>!o);setGq('');}}
            style={{padding:'6px 11px',fontSize:'1rem',lineHeight:1,...(searchOpen?{background:'var(--accent)',color:'#1a1a1a',borderColor:'var(--accent)'}:{})}}>🔍</button>
          <Notifications userId={user.id} />
          <button className="btn-ol" onClick={()=>guard(async()=>{await supabase.auth.signOut();router.push('/')})}>Salir</button>
        </div>
      </header>

      {leaving && (
        <div role="dialog" aria-modal="true" style={{position:'fixed',inset:0,background:'rgba(0,0,0,.7)',zIndex:2000,display:'flex',alignItems:'center',justifyContent:'center',padding:20}}>
          <div className="card" style={{maxWidth:360,width:'100%'}}>
            <strong>Tienes cambios sin guardar</strong>
            <p style={{fontSize:'.85rem',color:'var(--grey)',margin:'8px 0 16px'}}>Si sales ahora se pierde: {pending.join(', ')} de {selPt?.name}.</p>
            <button className="btn" style={{width:'100%',marginBottom:8}} onClick={()=>setLeaving(null)}>Volver y guardar</button>
            <button className="btn-ol" style={{width:'100%',color:'var(--danger)',borderColor:'var(--danger)'}} onClick={()=>{const g=leaving.go;setLeaving(null);g();}}>Salir sin guardar</button>
          </div>
        </div>
      )}

      {searchOpen && (
        <div className="card" style={{marginBottom:16}}>
          <input autoFocus placeholder="🔍 Buscar paciente o ejercicio…" value={gq}
            onChange={e=>setGq(e.target.value)} style={{marginBottom: gqq?12:0}} />
          {gqq && (
            <div>
              {gPts.length>0 && <p style={{fontSize:'.66rem',letterSpacing:'.1em',textTransform:'uppercase',color:'var(--grey)',margin:'4px 0 6px'}}>Pacientes</p>}
              {gPts.map(p => (
                <div key={'gp'+p.id} onClick={()=>{setSearchOpen(false);setGq('');guard(()=>openPatient(p));}}
                  style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,padding:'8px 0',borderTop:'1px solid var(--border)',cursor:'pointer'}}>
                  <div style={{minWidth:0}}>
                    <strong style={{fontSize:'.85rem'}}>{p.name}</strong>
                    <p style={{fontSize:'.72rem',color:'var(--grey)'}}>{p.diagnosis||'Sin diagnóstico'}</p>
                  </div>
                  <span style={{color:'var(--accent)',fontSize:'.8rem'}}>Ver ficha ›</span>
                </div>
              ))}
              {gExs.length>0 && <p style={{fontSize:'.66rem',letterSpacing:'.1em',textTransform:'uppercase',color:'var(--grey)',margin:'12px 0 6px'}}>Ejercicios</p>}
              {gExs.map((e,i) => (
                <div key={'ge'+i} style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,padding:'8px 0',borderTop:'1px solid var(--border)'}}>
                  <span style={{fontSize:'.82rem'}}>{e.icon} {e.name} {e.custom && <em style={{fontSize:'.66rem',color:'var(--accent)'}}>· propio</em>}</span>
                  <span style={{fontSize:'.7rem',color:'var(--grey)'}}>{e.section}{e.sets?` · ${e.sets}`:''}</span>
                </div>
              ))}
              {!gPts.length && !gExs.length && <p style={{fontSize:'.8rem',color:'var(--grey)'}}>Sin resultados para “{gq}”.</p>}
            </div>
          )}
        </div>
      )}

      {loadErr && (
        <div className="card" style={{marginBottom:14,borderColor:'var(--danger)'}}>
          <p style={{fontSize:'.85rem',marginBottom:10}}>No se pudieron cargar los pacientes. Revisa tu conexión.</p>
          <button className="btn" onClick={init}>Reintentar</button>
        </div>
      )}
      {!selPt ? (
        <>
          <div className="card" style={{marginBottom:14}}>
            <div style={{display:'flex',gap:14,alignItems:'center',flexWrap:'wrap'}}>
              <div onClick={()=>avatarInputRef.current?.click()} title="Cambiar foto de perfil"
                style={{width:64,height:64,borderRadius:'50%',flexShrink:0,cursor:'pointer',overflow:'hidden',position:'relative',
                  background:'var(--adim)',border:'1px solid var(--border)',display:'flex',alignItems:'center',justifyContent:'center'}}>
                {profile?.avatar_url
                  ? <img src={profile.avatar_url} alt="" style={{width:'100%',height:'100%',objectFit:'cover'}} />
                  : <span style={{fontSize:'1.5rem',fontWeight:700,color:'var(--grey)'}}>{(profile?.name||'?').trim().charAt(0).toUpperCase()}</span>}
                <span style={{position:'absolute',bottom:0,right:0,background:'var(--accent)',color:'#1a1a1a',fontSize:'.62rem',padding:'1px 5px',borderTopLeftRadius:7}}>{uploadingAvatar?'…':'✎'}</span>
              </div>
              <input ref={avatarInputRef} type="file" accept="image/*" style={{display:'none'}} onChange={e=>uploadAvatar(e.target.files?.[0])} />
              <div style={{minWidth:0,flex:1}}>
                <strong style={{fontSize:'1.05rem'}}>{profile?.name}</strong> {profile?.role==='admin' && <a href="/admin" style={{fontSize:'.75rem',color:'var(--ok)',marginLeft:6}}>Administración ›</a>}
                <p style={{fontSize:'.75rem',color:'var(--grey)'}}>{user.email}{profile?.phone?` · ${profile.phone}`:''}</p>
              </div>
            </div>
            <div style={{display:'flex',gap:8,marginTop:14,flexWrap:'wrap'}}>
              {[['Pacientes',metrics.pts],['Atendidos hoy',metrics.today],['Sesiones (mes)',metrics.month],['Agenda hoy',gcal?.connected?(gcal.events?.length||0):'—']].map(([l,v])=>(
                <div key={l} style={{flex:'1 1 70px',textAlign:'center',background:'var(--adim)',border:'1px solid var(--border)',borderRadius:10,padding:'10px 6px'}}>
                  <div style={{fontSize:'1.35rem',fontWeight:700}}>{v}</div>
                  <div style={{fontSize:'.57rem',color:'var(--grey)',textTransform:'uppercase',letterSpacing:'.07em'}}>{l}</div>
                </div>
              ))}
            </div>
          </div>

          <div style={{display:'flex',gap:8,marginBottom:16}}>
            {[['hoy','📅 Hoy'],['pacientes','👥 Pacientes']].map(([k,l])=>(
              <button key={k} onClick={()=>setDashTab(k)}
                style={{flex:1,padding:'12px',borderRadius:9,fontSize:'.85rem',fontWeight:600,
                  background:dashTab===k?'var(--accent)':'none',color:dashTab===k?'#1a1a1a':'var(--grey)',
                  border:dashTab===k?'none':'1px solid var(--dim)'}}>{l}</button>
            ))}
          </div>

          {dashTab==='hoy' && (<>
          <div className="card" style={{marginBottom:14}}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:10,flexWrap:'wrap',gap:6}}>
              <strong style={{fontSize:'.8rem'}}>🗓️ Agendados hoy (Google Calendar)</strong>
              {gcal?.connected && <span style={{fontSize:'.62rem',color:'var(--grey)'}}>{gcal.email}</span>}
            </div>
            {!gcal ? (
              <p style={{fontSize:'.78rem',color:'var(--grey)'}}>Cargando…</p>
            ) : !gcal.connected ? (
              <div>
                <p style={{fontSize:'.78rem',color:'var(--grey)',marginBottom:10}}>Conecta tu Google Calendar para ver aquí a tus pacientes agendados hoy.</p>
                <button className="btn" onClick={connectGoogle}>🔗 Conectar Google Calendar</button>
              </div>
            ) : !gcal.events?.length ? (
              <p style={{fontSize:'.78rem',color:'var(--grey)'}}>No tienes eventos hoy en tu calendario.</p>
            ) : (
              gcal.events.map(ev => (
                <div key={ev.id} style={{borderTop:'1px solid var(--border)'}}>
                  <div onClick={()=>ev.patient && openDaySummary(ev)}
                    style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,padding:'9px 0',cursor:ev.patient?'pointer':'default'}}>
                    <div style={{minWidth:0}}>
                      <span style={{fontSize:'.85rem'}}><strong>{ev.time}</strong> · {ev.patient ? ev.patient.name : ev.summary}</span>
                      {!ev.patient && <p style={{fontSize:'.66rem',color:'var(--grey)'}}>Sin paciente enlazado{ev.guests?.length?` · ${ev.guests[0]}`:''}</p>}
                    </div>
                    {ev.patient ? <span style={{color:'var(--accent)',fontSize:'.8rem'}}>{daySel===ev.id?'Ocultar ▲':'Ver ▾'}</span> : <span style={{fontSize:'.62rem',color:'var(--grey)'}}>sin ficha</span>}
                  </div>
                  {ev.patient && daySel===ev.id && (
                    <div style={{background:'var(--adim)',border:'1px solid var(--border)',borderRadius:10,padding:'10px 12px',margin:'0 0 10px'}}>
                      <p style={{fontSize:'.66rem',letterSpacing:'.08em',textTransform:'uppercase',color:'var(--grey)'}}>Diagnóstico</p>
                      <p style={{fontSize:'.85rem',marginBottom:8}}>{dayInfo[ev.patient.id]?.diagnosis || <span style={{color:'var(--grey)'}}>Sin diagnóstico registrado</span>}</p>
                      <p style={{fontSize:'.82rem',marginBottom:10}}>
                        Sesión actual: <strong>{(dayInfo[ev.patient.id]?.done ?? 0) + 1}</strong>
                        {' · '}Realizadas: <strong>{dayInfo[ev.patient.id]?.done ?? 0}</strong>
                        {dayInfo[ev.patient.id]?.planned ? <span style={{color:'var(--grey)'}}> / {dayInfo[ev.patient.id].planned} del ciclo</span> : null}
                      </p>
                      <button className="btn" style={{padding:'7px 14px',fontSize:'.78rem'}} onClick={()=>openPatientById(ev.patient.id)}>Abrir ficha completa ›</button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          </>)}

          {dashTab==='pacientes' && (<>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:16,flexWrap:'wrap',gap:8}}>
            <h2>Pacientes</h2>
            <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
              <button className="btn-ol" onClick={()=>setNewPt(newPt?null:{name:'',email:'',password:'',cedula:'',phone:'',dob:''})}>➕ Nuevo paciente</button>
              <button className="btn-ol" onClick={()=>setNewEx(newEx?null:{section_id:'hombro',name:'',doseType:'reps',series:3,reps:12,seconds:30,zone:'Fuerza',level:'Básico',intent:'',stepsTxt:''})}>➕ Añadir ejercicio</button>
            </div>
          </div>
          {newPt && (
            <div className="card" style={{marginBottom:14,display:'flex',flexDirection:'column',gap:8}}>
              <strong style={{fontSize:'.85rem'}}>Nuevo paciente</strong>
              <p style={{fontSize:'.72rem',color:'var(--grey)',marginTop:-4}}>Se crea la ficha y una cuenta para que el paciente pueda entrar con su correo y contraseña.</p>
              <input placeholder="Nombre y apellido" value={newPt.name} onChange={e=>setNewPt({...newPt,name:e.target.value})} maxLength={80} />
              <input placeholder="Cédula" value={newPt.cedula} onChange={e=>setNewPt({...newPt,cedula:e.target.value})} maxLength={15} />
              <input type="date" value={newPt.dob} onChange={e=>setNewPt({...newPt,dob:e.target.value})} />
              <input placeholder="Teléfono" value={newPt.phone} onChange={e=>setNewPt({...newPt,phone:e.target.value})} maxLength={20} />
              <input type="email" placeholder="correo@ejemplo.com" value={newPt.email} onChange={e=>setNewPt({...newPt,email:e.target.value})} />
              <input type="text" placeholder="Contraseña para el paciente (mín. 6)" value={newPt.password} onChange={e=>setNewPt({...newPt,password:e.target.value})} />
              <div style={{display:'flex',gap:8}}>
                <button className="btn" onClick={createPatient} disabled={savingPt}>{savingPt?'Creando…':'Crear paciente'}</button>
                <button className="btn-ol" onClick={()=>setNewPt(null)}>Cancelar</button>
              </div>
            </div>
          )}
          {newEx && (
            <div className="card" style={{marginBottom:14,display:'flex',flexDirection:'column',gap:8}}>
              <select value={newEx.section_id} onChange={e=>setNewEx({...newEx,section_id:e.target.value})}>
                {sections.map(s=><option key={s.id} value={s.id}>{s.icon} {s.name}</option>)}
              </select>
              <input placeholder="Nombre del ejercicio" value={newEx.name} onChange={e=>setNewEx({...newEx,name:e.target.value})} />

              <div>
                <p style={{fontSize:'.68rem',letterSpacing:'.1em',textTransform:'uppercase',color:'var(--grey)',marginBottom:6}}>Tipo de dosis</p>
                <div style={{display:'flex',gap:8,marginBottom:8}}>
                  {[['reps','🔁 Series × reps'],['timer','⏱ Temporizador']].map(([k,l])=>(
                    <button key={k} type="button" onClick={()=>setNewEx({...newEx,doseType:k})}
                      style={{flex:1,padding:'10px',borderRadius:9,fontSize:'.8rem',fontWeight:600,
                        background:newEx.doseType===k?'var(--accent)':'none',color:newEx.doseType===k?'#1a1a1a':'var(--grey)',
                        border:newEx.doseType===k?'none':'1px solid var(--dim)'}}>{l}</button>
                  ))}
                </div>
                {newEx.doseType==='reps' ? (
                  <div style={{display:'flex',gap:8,alignItems:'center'}}>
                    <input type="number" min="1" placeholder="Series" value={newEx.series} onChange={e=>setNewEx({...newEx,series:e.target.value})} />
                    <span style={{color:'var(--grey)'}}>×</span>
                    <input type="number" min="1" placeholder="Reps" value={newEx.reps} onChange={e=>setNewEx({...newEx,reps:e.target.value})} />
                    <span style={{color:'var(--grey)',fontSize:'.8rem'}}>reps</span>
                  </div>
                ) : (
                  <div style={{display:'flex',gap:8,alignItems:'center'}}>
                    <input type="number" min="1" placeholder="Series" value={newEx.series} onChange={e=>setNewEx({...newEx,series:e.target.value})} />
                    <span style={{color:'var(--grey)'}}>×</span>
                    <input type="number" min="1" placeholder="Segundos" value={newEx.seconds} onChange={e=>setNewEx({...newEx,seconds:e.target.value})} />
                    <span style={{color:'var(--grey)',fontSize:'.8rem'}}>seg</span>
                  </div>
                )}
                <p style={{fontSize:'.72rem',color:'var(--grey)',marginTop:6}}>Dosis: <strong style={{color:'var(--white)'}}>{buildDose(newEx)}</strong></p>
              </div>

              <input placeholder="Intención clínica" value={newEx.intent} onChange={e=>setNewEx({...newEx,intent:e.target.value})} />
              <textarea placeholder="Pasos (uno por línea)" rows={3} value={newEx.stepsTxt} onChange={e=>setNewEx({...newEx,stepsTxt:e.target.value})} />
              <div style={{display:'flex',gap:8}}>
                <button className="btn" onClick={addCustomEx}>Guardar ejercicio</button>
                <button className="btn-ol" onClick={()=>setNewEx(null)}>Cancelar</button>
              </div>
            </div>
          )}
          <input placeholder="🔍 Buscar por nombre o diagnóstico…" value={search}
            onChange={e=>setSearch(e.target.value)} style={{marginBottom:16}} />
          {filtered.map(p => (
            <div key={p.id} className="card" style={{marginBottom:10,cursor:'pointer',display:'flex',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:8}}
              onClick={()=>openPatient(p)}>
              <div style={{minWidth:0}}>
                <strong>{p.name}</strong>
                <p style={{fontSize:'.78rem',color:'var(--grey)'}}>{p.age ? `${p.age} años · ` : ''}{p.diagnosis}</p>
              </div>
              <div style={{display:'flex',alignItems:'center',gap:12,marginLeft:'auto'}} onClick={e=>e.stopPropagation()}>
                <button onClick={()=>toggleAttendance(p)}
                  className={attToday.includes(p.id) ? 'btn' : 'btn-ol'}
                  style={{padding:'7px 12px',fontSize:'.72rem',...(attToday.includes(p.id)?{}:{color:'var(--ok)',borderColor:'var(--ok)'})}}>
                  {attToday.includes(p.id) ? '✓ Atendido hoy' : '+ Atendí hoy'}
                </button>
                <span style={{color:'var(--grey)'}}>›</span>
              </div>
            </div>
          ))}
          {!filtered.length && !loadErr && <p style={{color:'var(--grey)'}}>No hay pacientes aún. Se crean al registrarse con su correo.</p>}
          </>)}
        </>
      ) : (
        <>
          <button className="btn-ol" onClick={()=>guard(closePatient)} style={{marginBottom:18}}>← Pacientes</button>
          <h2>{selPt.name}</h2>
          <p style={{color:'var(--grey)',fontSize:'.85rem',marginBottom:20}}>{selPt.diagnosis}</p>

          {ficha==='cargando' && <p style={{color:'var(--grey)'}}>Cargando ficha…</p>}
          {ficha==='error' && (
            <div className="card" style={{borderColor:'var(--danger)'}}>
              <p style={{fontSize:'.85rem',marginBottom:10}}>No se pudo cargar la ficha completa. Para no pisar datos, no se puede editar hasta que cargue.</p>
              <button className="btn" onClick={()=>openPatient(selPt)}>Reintentar</button>
            </div>
          )}
          {ficha==='ok' && <>

          <div className="card" style={{marginBottom:16}}>
            <h3 style={{fontSize:'.75rem',letterSpacing:'.15em',textTransform:'uppercase',color:'var(--grey)',marginBottom:12}}>
              📋 Historia clínica y evaluación
            </h3>

            <details open style={{marginBottom:14}}>
              <summary style={{cursor:'pointer',fontWeight:600,fontSize:'.85rem'}}>
                Anamnesis del paciente {selPt.anamnesis
                  ? <span style={{color:'var(--ok)',fontSize:'.72rem'}}>· ✓ completada</span>
                  : <span style={{color:'var(--danger)',fontSize:'.72rem'}}>· pendiente</span>}
              </summary>
              {selPt.anamnesis ? (
                <div style={{marginTop:10,display:'flex',flexDirection:'column',gap:8}}>
                  {AN_FIELDS.map(([k,label]) => (
                    <div key={k}>
                      <p style={{fontSize:'.66rem',color:'var(--grey)',textTransform:'uppercase',letterSpacing:'.05em'}}>{label}</p>
                      <p style={{fontSize:'.85rem'}}>{selPt.anamnesis[k] ? selPt.anamnesis[k] : <span style={{color:'var(--grey)'}}>—</span>}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{marginTop:8,fontSize:'.8rem',color:'var(--grey)'}}>
                  El paciente aún no completó su anamnesis (la llena desde su panel → Historia clínica).
                </p>
              )}
            </details>

            <div style={{background:'var(--adim)',border:'1px solid var(--border)',borderRadius:10,padding:'10px 12px',marginBottom:12}}>
              <p style={{fontSize:'.7rem',letterSpacing:'.1em',textTransform:'uppercase',color:'var(--grey)',marginBottom:8}}>🎤 Reporte por voz</p>
              <div style={{display:'flex',gap:8,flexWrap:'wrap',marginBottom:8}}>
                <button className="btn-ol" onClick={toggleRecording} style={recording?{color:'var(--danger)',borderColor:'var(--danger)'}:{}}>{recording?'⏹ Detener':'🎤 Dictar'}</button>
                <button className="btn" onClick={parseVoice} disabled={parsing||!voiceText.trim()}>{parsing?'Analizando…':'✨ Rellenar con IA'}</button>
              </div>
              <textarea rows={3} placeholder="Dicta o escribe aquí el reporte de la evaluación; la IA llenará los campos de abajo (revísalos antes de guardar)…" value={voiceText} onChange={e=>setVoiceText(e.target.value)} />
            </div>

            {EVAL_SECTIONS.map(sec => (
              <div key={sec.title} style={{marginBottom:6}}>
                <p style={{fontSize:'.7rem',letterSpacing:'.1em',textTransform:'uppercase',color:'var(--grey)',margin:'10px 0 8px'}}>{sec.title}</p>
                {sec.fields.map(f => (
                  <div key={f.k} style={{marginBottom:10}}>
                    <label style={{fontSize:'.75rem',color:'var(--grey)'}}>
                      {f.label}{f.type==='range' && <> · <strong style={{color:'var(--white)'}}>{evalData[f.k]==null?'sin registrar':`${evalData[f.k]}/10`}</strong></>}
                    </label>
                    {f.type==='range' && (
                      <PainPicker value={evalData[f.k]} onChange={v=>setEvalData({...evalData,[f.k]:v})} />
                    )}
                    {f.type==='select' && (
                      <select value={evalData[f.k]||''} onChange={e=>setEvalData({...evalData,[f.k]:e.target.value})}>
                        <option value="">—</option>
                        {f.opts.map(o=><option key={o} value={o}>{o}</option>)}
                      </select>
                    )}
                    {f.type==='multi' && (
                      <div style={{display:'flex',flexWrap:'wrap',gap:6,marginTop:4}}>
                        {f.opts.map(o => {
                          const arr = Array.isArray(evalData[f.k]) ? evalData[f.k] : [];
                          const on = arr.includes(o);
                          return (
                            <button key={o} type="button" onClick={()=>setEvalData({...evalData,[f.k]: on ? arr.filter(x=>x!==o) : [...arr,o]})}
                              style={{padding:'5px 10px',borderRadius:14,fontSize:'.72rem',cursor:'pointer',
                                border:'1px solid '+(on?'var(--accent)':'var(--dim)'),background:on?'var(--accent)':'none',color:on?'#1a1a1a':'var(--grey)'}}>{o}</button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ))}
            <div style={{margin:'12px 0'}}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:8,marginBottom:8}}>
                <p style={{fontSize:'.7rem',letterSpacing:'.1em',textTransform:'uppercase',color:'var(--grey)'}}>Pruebas especiales</p>
                <button className="btn-ol" style={{padding:'6px 12px',fontSize:'.72rem'}} onClick={suggestTests} disabled={suggesting}>{suggesting?'Buscando…':'🔎 Sugerir pruebas (IA)'}</button>
              </div>
              {(() => {
                const sts = Array.isArray(evalData.special_tests) ? evalData.special_tests : [];
                if (!sts.length) return <p style={{fontSize:'.74rem',color:'var(--grey)'}}>Pulsa “Sugerir pruebas (IA)” y la IA propondrá, según el diagnóstico, las pruebas para corroborar o descartar. Luego marca el resultado de cada una.</p>;
                const byHyp = {};
                sts.forEach((t,i)=>{ (byHyp[t.hypothesis||'Otras'] = byHyp[t.hypothesis||'Otras']||[]).push({...t,_i:i}); });
                return Object.entries(byHyp).map(([hyp,tests])=>(
                  <div key={hyp} style={{marginBottom:10}}>
                    <p style={{fontSize:'.74rem',fontWeight:600,marginBottom:6}}>{hyp}</p>
                    {tests.map(t=>(
                      <div key={t._i} style={{background:'var(--adim)',border:'1px solid var(--border)',borderRadius:9,padding:'8px 10px',marginBottom:6}}>
                        <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:8}}>
                          <div style={{minWidth:0}}>
                            <strong style={{fontSize:'.8rem'}}>{t.name}</strong>
                            {t.assesses && <p style={{fontSize:'.68rem',color:'var(--grey)'}}>{t.assesses}</p>}
                            {t.positive && <p style={{fontSize:'.66rem',color:'var(--grey)'}}>➜ {t.positive}</p>}
                          </div>
                          <button onClick={()=>removeTest(t._i)} style={{background:'none',border:'none',color:'var(--grey)',fontSize:'.85rem',flexShrink:0}}>✕</button>
                        </div>
                        <div style={{display:'flex',gap:6,marginTop:6,flexWrap:'wrap'}}>
                          {['Positiva','Negativa','No realizada'].map(res=>{
                            const on = t.result===res;
                            const col = res==='Positiva'?'var(--danger)':res==='Negativa'?'var(--ok)':'var(--grey)';
                            return <button key={res} type="button" onClick={()=>setTestResult(t._i,res)}
                              style={{padding:'4px 10px',borderRadius:14,fontSize:'.7rem',cursor:'pointer',border:'1px solid '+(on?col:'var(--dim)'),background:on?col:'none',color:on?'#1a1a1a':'var(--grey)'}}>{res}</button>;
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                ));
              })()}
            </div>
            <div style={{marginBottom:8}}>
              <label style={{fontSize:'.72rem',color:'var(--grey)'}}>Notas y observaciones</label>
              <textarea rows={2} value={evalData.notes||''} onChange={e=>setEvalData({...evalData,notes:e.target.value})} />
            </div>

            <p style={{fontSize:'.7rem',letterSpacing:'.1em',textTransform:'uppercase',color:'var(--grey)',margin:'12px 0 8px'}}>Diagnóstico, pronóstico y plan</p>
            {DX_FIELDS.map(([k,label]) => (
              <div key={k} style={{marginBottom:8}}>
                <label style={{fontSize:'.72rem',color:'var(--grey)'}}>{label}</label>
                <textarea rows={2} value={dxData[k]||''} onChange={e=>setDxData({...dxData,[k]:e.target.value})} />
              </div>
            ))}

            <button className="btn" onClick={saveEvaluation} disabled={savingEval} style={{marginTop:6}}>
              {savingEval ? 'Guardando…' : '💾 Guardar evaluación'}
            </button>

            {historyDays.length>0 && (
              <details style={{marginTop:16,borderTop:'1px solid var(--border)',paddingTop:12}}>
                <summary style={{cursor:'pointer',fontWeight:600,fontSize:'.85rem'}}>🕘 Historial de evaluaciones ({historyDays.length})</summary>
                {historyDays.map(h => {
                  const e = h.eval_data || {}, d = h.diagnosis || {};
                  return (
                    <details key={h.id} style={{borderTop:'1px solid var(--border)',padding:'10px 0',marginTop:8}}>
                      <summary style={{cursor:'pointer',fontSize:'.82rem',lineHeight:1.6}}>
                        <strong>{fechaCorta(h.recorded_at)}</strong>{team[h.fisio_id] ? ` · ${team[h.fisio_id]}` : ''}
                        <span style={{display:'block',color:'var(--grey)'}}>Dolor {e.pain==null?'—':`${e.pain}/10`} · Fuerza {e.strength?`${parseInt(e.strength)}/5`:'—'} · Movilidad {e.rom?`${ROM_PCT[e.rom]}%`:'—'}</span>
                      </summary>
                      <p style={{fontSize:'.8rem',color:'var(--grey)',whiteSpace:'pre-wrap',marginTop:8}}>{evalLines(e, d).join('\n') || 'Sin datos'}</p>
                    </details>
                  );
                })}
              </details>
            )}
          </div>

          <div className="card" style={{marginBottom:16}}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:8,marginBottom:report?12:0}}>
              <h3 style={{fontSize:'.75rem',letterSpacing:'.15em',textTransform:'uppercase',color:'var(--grey)'}}>📄 Informe de evaluación</h3>
              <button className="btn-ol" style={{padding:'6px 12px',fontSize:'.72rem'}} onClick={generateReport} disabled={genReport}>{genReport?'Generando…':'✨ Generar informe (IA)'}</button>
            </div>
            {!report && <p style={{fontSize:'.75rem',color:'var(--grey)'}}>Genera con IA el resumen, pronóstico, objetivos y riesgos — en versión para el paciente y versión clínica, con gráficos y descarga en PDF. Guarda la evaluación antes para incluir todos los datos.</p>}
            {report && (<>
              <div style={{display:'flex',gap:8,marginBottom:12,flexWrap:'wrap',alignItems:'center'}}>
                {[['patient','🧑 Paciente'],['clinico','🩺 Clínico']].map(([k,l])=>(
                  <button key={k} onClick={()=>setReportVer(k)} style={{padding:'7px 14px',borderRadius:9,fontSize:'.78rem',fontWeight:600,background:reportVer===k?'var(--accent)':'none',color:reportVer===k?'#1a1a1a':'var(--grey)',border:reportVer===k?'none':'1px solid var(--dim)'}}>{l}</button>
                ))}
                <div style={{marginLeft:'auto',display:'flex',gap:8}}>
                  <button className="btn" style={{padding:'7px 14px',fontSize:'.76rem'}} onClick={downloadPdf} disabled={pdfing}>{pdfing?'Generando…':'⬇ Descargar PDF'}</button>
                  <button className="btn-ol" style={{padding:'7px 12px',fontSize:'.76rem'}} onClick={()=>setReport(null)}>Cerrar</button>
                </div>
              </div>
              <div ref={reportRef} style={{background:'#fff',color:'#1a1a1a',borderRadius:12,padding:'26px',fontFamily:'system-ui,-apple-system,sans-serif'}}>
                {(() => {
                  const r = report[reportVer] || {};
                  const painV = evalData.pain==null ? null : Number(evalData.pain);
                  const strengthV = evalData.strength ? (parseInt(evalData.strength)||0) : null;
                  const romV = ROM_PCT[evalData.rom] ?? null;
                  const doneTests = (evalData.special_tests||[]).filter(t=>t.result==='Positiva'||t.result==='Negativa').length;
                  const posCount = (evalData.special_tests||[]).filter(t=>t.result==='Positiva').length;
                  const hasStats = painV!==null || strengthV!==null || romV!==null || doneTests>0;
                  const painColor = painV>=7?'#e5484d':painV>=4?'#f5a623':'#30a46c';
                  const today = new Date().toLocaleDateString('es-VE',{timeZone:TZ,day:'2-digit',month:'long',year:'numeric'});
                  return (<>
                    <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',borderBottom:'2px solid #1a1a1a',paddingBottom:12,marginBottom:16}}>
                      <div>
                        <div style={{fontSize:'1.3rem',fontWeight:800,letterSpacing:'-.02em'}}>Momentum</div>
                        <div style={{fontSize:'.7rem',color:'#888'}}>Informe de evaluación fisioterapéutica</div>
                      </div>
                      <div style={{textAlign:'right',fontSize:'.72rem',color:'#666'}}>
                        <div><strong style={{color:'#1a1a1a'}}>{selPt.name}</strong></div>
                        <div>{today}</div>
                        <div>{reportVer==='patient'?'Versión paciente':'Versión clínica'}</div>
                      </div>
                    </div>
                    {(dxData.diagnosis||selPt.diagnosis) && <div style={{marginBottom:16}}><span style={{fontSize:'.66rem',textTransform:'uppercase',letterSpacing:'.08em',color:'#888'}}>Diagnóstico</span><div style={{fontSize:'.95rem',fontWeight:600}}>{dxData.diagnosis||selPt.diagnosis}</div></div>}
                    {hasStats && <div style={{display:'flex',gap:16,flexWrap:'wrap',background:'#f6f6f6',borderRadius:10,padding:'14px 16px',marginBottom:18}}>
                      {painV!==null && <StatBar label="Dolor (EVA)" display={painV+'/10'} pct={painV*10} color={painColor} />}
                      {strengthV!==null && <StatBar label="Fuerza" display={strengthV+'/5'} pct={strengthV*20} color="#3b82f6" />}
                      {romV!==null && <StatBar label="Rango de movimiento" display={romV+'%'} pct={romV} color="#30a46c" />}
                      {doneTests>0 && <StatBar label="Pruebas positivas" display={`${posCount} de ${doneTests}`} pct={posCount/doneTests*100} color="#8b5cf6" />}
                    </div>}
                    <RepSection title="Resumen">{r.resumen}</RepSection>
                    <RepSection title="Pronóstico">{r.pronostico}</RepSection>
                    <RepList title="Objetivos a corto plazo" items={r.objetivos_corto} color="#30a46c" />
                    <RepList title="Objetivos a largo plazo" items={r.objetivos_largo} color="#3b82f6" />
                    <RepList title="Posibles riesgos a corto plazo" items={r.riesgos_corto} color="#e5484d" />
                    <div style={{marginTop:20,paddingTop:12,borderTop:'1px solid #ddd',fontSize:'.64rem',color:'#999'}}>
                      Generado con apoyo de IA en Momentum{profile?.name?` · Fisioterapeuta: ${profile.name}`:''} · Material de apoyo; no sustituye el juicio clínico profesional.
                    </div>
                  </>);
                })()}
              </div>
            </>)}
          </div>

          <div className="card" style={{marginBottom:16}}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
              <h3 style={{fontSize:'.75rem',letterSpacing:'.15em',textTransform:'uppercase',color:'var(--grey)'}}>
                📝 Sesiones clínicas ({sessions.length})
              </h3>
              <button className="btn-ol" style={{padding:'6px 12px',fontSize:'.72rem'}}
                onClick={()=>setNewSession(newSession?null:{date:hoy(),title:'',notes:'',progress:''})}>
                {newSession?'Cancelar':'➕ Nueva sesión'}
              </button>
            </div>

            <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:12,fontSize:'.8rem',flexWrap:'wrap'}}>
              <span style={{color:'var(--grey)'}}>Ciclo planificado:</span>
              <input type="number" min="0" placeholder="—" value={selPt.plan_sessions ?? ''}
                onChange={e=>setSelPt({...selPt, plan_sessions: e.target.value===''?null:Math.max(0,parseInt(e.target.value)||0)})}
                onBlur={savePlan} style={{width:70,padding:'6px 8px'}} />
              <span style={{color:'var(--grey)'}}>sesiones · {sessions.length} realizadas{selPt.plan_sessions?` · faltan ${Math.max(0, selPt.plan_sessions - sessions.length)}`:''}</span>
            </div>

            {newSession && (
              <div style={{background:'var(--adim)',border:'1px solid var(--border)',borderRadius:10,padding:'12px',marginBottom:12,display:'flex',flexDirection:'column',gap:8}}>
                <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
                  <input type="date" value={newSession.date} onChange={e=>setNewSession({...newSession,date:e.target.value})} style={{flex:1,minWidth:140}} />
                  <input placeholder="Título (ej. Sesión 3 — terapia manual)" value={newSession.title} onChange={e=>setNewSession({...newSession,title:e.target.value})} style={{flex:2,minWidth:180}} />
                </div>
                <label style={{fontSize:'.72rem',color:'var(--grey)'}}>Notas de la sesión (puedes dictarlas 🎤)</label>
                <VoiceInput value={newSession.notes} onChange={v=>setNewSession({...newSession,notes:v})} placeholder="Qué se trabajó hoy, hallazgos, respuesta del paciente…" rows={4} />
                <label style={{fontSize:'.72rem',color:'var(--grey)'}}>Progreso / evolución (puedes dictarlo 🎤)</label>
                <VoiceInput value={newSession.progress} onChange={v=>setNewSession({...newSession,progress:v})} placeholder="Cambios respecto a la sesión anterior…" rows={2} />
                <div style={{display:'flex',gap:8}}>
                  <button className="btn" onClick={addSession} disabled={savingSession}>{savingSession?'Guardando…':'Guardar sesión'}</button>
                  <button className="btn-ol" onClick={()=>setNewSession(null)}>Cancelar</button>
                </div>
              </div>
            )}

            {sessions.map(s=>(
              <div key={s.id} style={{padding:'10px 0',borderTop:'1px solid var(--border)'}}>
                <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                  <strong style={{fontSize:'.85rem'}}>{s.title}</strong>
                  <span style={{fontSize:'.7rem',color:'var(--grey)'}}>{s.date}</span>
                </div>
                {s.notes && <p style={{fontSize:'.8rem',color:'var(--grey)',marginTop:4,whiteSpace:'pre-wrap'}}>{s.notes}</p>}
                {s.progress && <p style={{fontSize:'.78rem',marginTop:4}}><span style={{color:'var(--ok)'}}>Progreso:</span> {s.progress}</p>}
              </div>
            ))}
            {!sessions.length && !newSession && <p style={{fontSize:'.8rem',color:'var(--grey)'}}>Sin sesiones registradas. Usa "➕ Nueva sesión".</p>}
          </div>

          <div className="card" style={{marginBottom:16}}>
            <h3 style={{fontSize:'.75rem',letterSpacing:'.15em',textTransform:'uppercase',color:'var(--grey)',marginBottom:12}}>
              Ejercicios asignados ({assigned.length})
            </h3>
            <div style={{display:'flex',flexWrap:'wrap',gap:6,marginBottom:14}}>
              {assigned.map((ex,i) => (
                <span key={i} style={{display:'inline-flex',alignItems:'center',gap:6,background:'var(--adim)',
                  border:'1px solid var(--border)',borderRadius:16,padding:'4px 8px 4px 12px',fontSize:'.72rem'}}>
                  {ex.name}
                  <button onClick={()=>setAssigned(a=>a.filter((_,j)=>j!==i))}
                    style={{background:'none',border:'none',color:'var(--grey)'}}>✕</button>
                </span>
              ))}
              {!assigned.length && <span style={{color:'var(--grey)',fontSize:'.8rem'}}>Ninguno — selecciona abajo</span>}
            </div>
            <select value={freq} onChange={e=>setFreq(e.target.value)} style={{marginBottom:12,maxWidth:220}}>
              {['Diario','3x/semana','4x/semana','5x/semana'].map(x=><option key={x}>{x}</option>)}
            </select>
            <div style={{display:'flex',gap:10,flexWrap:'wrap'}}>
              <button className="btn" onClick={saveAssignment} disabled={saving}>{saving?'Guardando…':'💾 Guardar cambios'}</button>
              {!confirmClear ? (
                <button className="btn-ol" style={{color:'var(--danger)',borderColor:'var(--danger)'}} onClick={()=>setConfirmClear(true)}>🗑 Quitar asignación</button>
              ) : (
                <>
                  <button className="btn-ol" style={{color:'var(--danger)',borderColor:'var(--danger)'}} onClick={clearAssignment}>¿Seguro? Sí, quitar</button>
                  <button className="btn-ol" onClick={()=>setConfirmClear(false)}>Cancelar</button>
                </>
              )}
            </div>
          </div>

          <div className="card" style={{marginBottom:16}}>
            <h3 style={{fontSize:'.75rem',letterSpacing:'.15em',textTransform:'uppercase',color:'var(--grey)',marginBottom:12}}>
              Programa semanal
            </h3>
            {weekAssign ? (
              <p style={{fontSize:'.85rem',marginBottom:12}}>
                {weekPrograms[weekAssign.program_id]?.icon} <strong>{weekPrograms[weekAssign.program_id]?.name}</strong>
                <span style={{color:'var(--grey)'}}> · desde {weekAssign.start_date}</span>
              </p>
            ) : (
              <p style={{fontSize:'.8rem',color:'var(--grey)',marginBottom:12}}>Sin programa asignado</p>
            )}
            <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
              <select value={selProgram} onChange={e=>setSelProgram(e.target.value)} style={{maxWidth:260}}>
                <option value="">Elegir programa…</option>
                {Object.entries(weekPrograms).map(([id,p])=>(
                  <option key={id} value={id}>{p.icon} {p.name} ({p.weeks.length} sem)</option>
                ))}
              </select>
              <button className="btn" onClick={assignProgram}>{weekAssign?'Cambiar':'Asignar'}</button>
              {weekAssign && <button className="btn-ol" style={{color:'var(--danger)',borderColor:'var(--danger)'}} onClick={removeProgram}>Quitar</button>}
            </div>
          </div>

          <h3 style={{marginBottom:12}}>Biblioteca</h3>
          {sections.map(sec => (
            <details key={sec.id} className="card" style={{marginBottom:8}}>
              <summary style={{cursor:'pointer',fontWeight:500}}>{sec.icon} {sec.name} ({(exercises[sec.id]||[]).length})</summary>
              <div style={{marginTop:12}}>
                {[...(exercises[sec.id]||[]), ...customs.filter(ce=>ce.section_id===sec.id).map(ce=>({...ce, id: ce.id, custom:true}))].map(ex => {
                  const sel = assigned.some(a=>a.id===ex.id&&a.sectionId===sec.id);
                  return (
                    <div key={ex.id} onClick={()=>toggleEx(ex,sec.id)}
                      style={{display:'flex',justifyContent:'space-between',padding:'10px 4px',cursor:'pointer',
                        borderTop:'1px solid var(--border)',color:sel?'var(--white)':'var(--grey)'}}>
                      <span style={{fontSize:'.85rem'}}>{ex.name} <em style={{fontSize:'.72rem'}}>· {ex.sets}</em></span>
                      <span>{sel?'✓':'+'}</span>
                    </div>
                  );
                })}
              </div>
            </details>
          ))}
          </>}
        </>
      )}
    </main>
  );
}
