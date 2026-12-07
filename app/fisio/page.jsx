'use client';
import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { sections, exercises, weekPrograms } from '@/lib/data';
import Toast from '@/components/Toast';
import Notifications from '@/components/Notifications';
import Logo from '@/components/Logo';
import Icon from '@/components/Icon';
import Tema from '@/components/Tema';
import PainChart from '@/components/PainChart';
import Hoy from '@/components/fisio/Hoy';
import Agenda from '@/components/fisio/Agenda';
import HojaCita from '@/components/fisio/HojaCita';
import GoogleDia from '@/components/fisio/GoogleDia';
import TraerGoogle from '@/components/fisio/TraerGoogle';
import SesionRapida from '@/components/fisio/SesionRapida';
import { abierta, diasEntre, diaTexto, waLink } from '@/lib/agenda';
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
  const [customs, setCustoms] = useState([]);
  const [newEx, setNewEx] = useState(null);
  const [toast, setToast] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [weekAssign, setWeekAssign] = useState(null);
  const [selProgram, setSelProgram] = useState('');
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
  const [view, setView] = useState('hoy');       // hoy | agenda | pacientes
  const [tab, setTab] = useState('resumen');     // pestaña de la ficha
  const [filtro, setFiltro] = useState('todos');
  const [stats, setStats] = useState({});        // por paciente: n sesiones, última visita, último dolor, evaluado
  const [citasHoy, setCitasHoy] = useState(null);
  const [citasErr, setCitasErr] = useState(false);
  const [agendaV, setAgendaV] = useState(0);
  const [cita, setCita] = useState(null);        // cita abierta en la hoja
  const [menu, setMenu] = useState(false);
  const [traer, setTraer] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [gq, setGq] = useState('');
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
    newSession && (newSession.pain != null || newSession.tec.length > 0 || newSession.notes.trim()) && 'la sesión',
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
    // clínica compartida: todos los fisios ven a TODOS los pacientes
    const { data, error: ptErr } = await supabase.from('patients').select('*').order('created_at');
    setLoadErr(!!ptErr);
    if (ptErr) return;
    setPatients(data || []);
    const { data: tm } = await supabase.rpc('list_fisios');
    setTeam(Object.fromEntries((tm || []).map(t => [t.id, t.name])));
    loadStats(); loadHoy(user.id);
    const { data: ce } = await supabase.from('custom_exercises').select('*');
    setCustoms(ce || []);
    const gc = new URLSearchParams(window.location.search).get('gcal');
    if (gc) {
      window.history.replaceState({}, '', '/fisio');
      setView('agenda');
      showToast({ ok: '✓ Google Calendar conectado', cancelado: 'No se conectó Google Calendar', permisos: '⚠️ Marca todas las casillas de permisos de Google e intenta de nuevo', vencido: '⚠️ El intento venció. Conecta de nuevo.' }[gc] || '⚠️ Google no aceptó la conexión. Intenta de nuevo.', 6000);
    }
    sincronizar(user.id);
  }

  async function loadStats() {
    const [ss, at, ev, ap] = await Promise.all([
      supabase.from('sessions').select('patient_id,date,pain').order('date', { ascending: false }).order('created_at', { ascending: false }),
      supabase.from('attendance').select('patient_id,date'),
      supabase.from('evaluations').select('patient_id'),
      supabase.from('appointments').select('patient_id').gte('date', hoy()).in('status', ['agendada', 'confirmada']),
    ]);
    if (ss.error || at.error || ev.error || ap.error) return;
    const m = {}, de = id => (m[id] = m[id] || { n: 0, last: '', pain: null, pain0: null, np: 0, ev: false, cita: false });
    ss.data.forEach(x => { const t = de(x.patient_id); t.n++; if (x.date > t.last) t.last = x.date; if (x.pain != null) { if (t.pain == null) t.pain = x.pain; t.pain0 = x.pain; t.np++; } });
    at.data.forEach(x => { const t = de(x.patient_id); if (x.date > t.last) t.last = x.date; });
    ev.data.forEach(x => { de(x.patient_id).ev = true; });
    ap.data.forEach(x => { if (x.patient_id) de(x.patient_id).cita = true; });
    setStats(m);
  }

  async function loadHoy(uid = user?.id) {
    const { data, error } = await supabase.from('appointments').select('*').eq('fisio_id', uid).eq('date', hoy()).order('time');
    setCitasErr(!!error);
    if (!error) setCitasHoy(data || []);
  }
  const refrescarCitas = uid => { loadHoy(uid); loadStats(); setAgendaV(v => v + 1); };
  // sube y trae cambios de Google ahora; si falla, el servidor lo repite cada 2 minutos
  async function sincronizar(uid) {
    const { data } = await supabase.functions.invoke('google-sync', { body: { action: 'sync' } });
    if (data?.results?.some(r => r.ok)) refrescarCitas(uid);
  }
  const citasCambiaron = () => { refrescarCitas(); sincronizar(user.id); };

  // lo que cambien otros (o Google) aparece solo, sin recargar
  useEffect(() => {
    if (!user) return;
    const r = () => { if (document.visibilityState === 'visible') refrescarCitas(user.id); };
    const id = setInterval(r, 60000);
    document.addEventListener('visibilitychange', r);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', r); };
  }, [user?.id]);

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
    resetFicha(); setTab('resumen'); window.scrollTo(0, 0);
    const seq = openSeq.current;
    selRef.current = pt.id; setSelPt(pt); setFicha('cargando');
    const of = t => supabase.from(t).select('*').eq('patient_id', pt.id);
    const [p, as, wa, ev, ss, hs] = await Promise.all([
      supabase.from('patients').select('*').eq('id', pt.id).maybeSingle(),
      of('assignments').maybeSingle(), of('week_assignments').maybeSingle(), of('evaluations').maybeSingle(),
      of('sessions').order('date', { ascending: false }).order('created_at', { ascending: false }), of('evaluation_history').order('recorded_at', { ascending: false }),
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
    return true;
  }

  // abre el registro rápido; si el paciente tiene cita hoy, queda enlazada
  async function iniciarSesion(pt, ap) {
    if (selRef.current !== pt.id || ficha !== 'ok') { if (!await openPatient(pt)) return; }
    const c = ap || (citasHoy || []).find(x => x.patient_id === pt.id && abierta(x));
    setNewSession({ date: c?.date && c.date <= hoy() ? c.date : hoy(), pain: null, tec: [], notes: '', cita: c && c.date <= hoy() ? c.id : null, deHoy: !!ap });
    window.scrollTo(0, 0);
  }

  async function connectGoogle() {
    const { data, error } = await supabase.functions.invoke('google-sync', { body: { action: 'start', origin: window.location.origin } });
    if (error || !data?.url) return showToast('⚠️ No se pudo abrir Google. Intenta de nuevo.', 6000);
    window.location.href = data.url;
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
    const d = newSession, pid = selPt.id, pt = selPt;
    setSavingSession(true);
    const { error } = await supabase.from('sessions').insert({
      patient_id: pid, fisio_id: user.id, title: `Sesión ${sessions.length + 1}`, date: d.date,
      notes: d.notes.trim(), progress: '', pain: d.pain, techniques: d.tec, appointment_id: d.cita
    });
    if (failed(error, 'la sesión')) return setSavingSession(false);
    let citaErr = null;
    if (d.cita) ({ error: citaErr } = await supabase.from('appointments').update({ status: 'completada' }).eq('id', d.cita));
    if (pt.user_id) await supabase.from('notifications').insert({
      user_id: pt.user_id, title: 'Nueva sesión registrada', sub: 'Tu fisioterapeuta registró tu sesión', kind: 'general'
    });
    const { data: ss } = await supabase.from('sessions').select('*').eq('patient_id', pid).order('date', { ascending: false }).order('created_at', { ascending: false });
    setSavingSession(false); loadStats(); citasCambiaron();
    if (selRef.current === pid) { if (ss) setSessions(ss); setNewSession(null); setTab('resumen'); window.scrollTo(0, 0); if (d.deHoy && view === 'hoy') closePatient(); }
    showToast(citaErr ? '⚠️ Sesión guardada, pero la cita no quedó como atendida.' : `✓ Sesión de ${pt.name.trim().split(' ')[0]} guardada`, citaErr ? 6000 : 2800);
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
      user_id: selPt.user_id, title: 'Evaluación actualizada',
      sub: 'Tu fisioterapeuta registró tu evaluación y plan', kind: 'general'
    });
    const { data: hs } = await supabase.from('evaluation_history').select('*').eq('patient_id', pid).order('recorded_at', { ascending: false });
    setSavingEval(false); loadStats();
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
      user_id: selPt.user_id, title: 'Programa semanal asignado',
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
      user_id: selPt.user_id, title: 'Ejercicios actualizados',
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

  const diasSin = p => stats[p.id]?.last ? diasEntre(stats[p.id].last, hoy()) : null;
  const grupo = p => {
    const t = stats[p.id], d = diasSin(p);
    return {
      todos: true, evaluar: !t?.ev, activos: d != null && d <= 14,
      sinvenir: d != null && d > 14 && d <= 120 && !(p.plan_sessions && t.n >= p.plan_sessions),
    };
  };
  const sq = search.trim().toLowerCase();
  const filtered = patients
    .filter(p => grupo(p)[filtro] && (p.name.toLowerCase().includes(sq) || (p.diagnosis||'').toLowerCase().includes(sq)))
    .sort((a, b) => a.name.trim().localeCompare(b.name.trim(), 'es'));
  const ir = v => { setView(v); window.scrollTo(0, 0); };
  // a quién conviene contactar hoy: sin cita futura, o a punto de terminar su ciclo
  const st = p => stats[p.id] || {};
  const rec = (a, b) => String(b.created_at).localeCompare(String(a.created_at));
  const seguimiento = !Object.keys(stats).length ? [] : [
    ...patients.filter(p => grupo(p).sinvenir && !st(p).cita).sort((a, b) => diasSin(a) - diasSin(b)).slice(0, 2).map(p => ({ p, tipo: 'volver', texto: `${diasSin(p)} días sin venir` })),
    ...patients.filter(p => p.plan_sessions > 1 && diasSin(p) != null && diasSin(p) <= 14 && p.plan_sessions - st(p).n <= 1 && p.plan_sessions >= st(p).n).slice(0, 2).map(p => ({ p, tipo: 'ciclo', texto: st(p).n === p.plan_sessions ? 'Terminó su ciclo' : 'Le queda 1 sesión del ciclo' })),
    ...patients.filter(p => !st(p).ev && !st(p).cita && !st(p).last).sort(rec).slice(0, 2).map(p => ({ p, tipo: 'evaluar', texto: 'Registrado, falta evaluar' })),
  ];
  const conDolor = patients.filter(p => grupo(p).activos && st(p).np > 1), prom = k => (conDolor.reduce((n, p) => n + st(p)[k], 0) / conDolor.length).toFixed(1).replace('.', ',');
  const dolorProm = conDolor.length >= 3 ? [prom('pain0'), prom('pain')] : null;
  const dolorSerie = sessions.filter(x => x.pain != null).map(x => x.pain).reverse();

  // búsqueda global (lupa del header): pacientes + ejercicios
  const exFlat = [];
  sections.forEach(s => (exercises[s.id]||[]).forEach(e => exFlat.push({ ...e, section: s.name, icon: s.icon })));
  customs.forEach(c => { const s = sections.find(x=>x.id===c.section_id); exFlat.push({ ...c, section: s?.name||'', icon: s?.icon||'', custom:true }); });
  const gqq = gq.trim().toLowerCase();
  const gPts = gqq ? patients.filter(p => p.name.toLowerCase().includes(gqq) || (p.diagnosis||'').toLowerCase().includes(gqq)).slice(0,6) : [];
  const gExs = gqq ? exFlat.filter(e => (e.name||'').toLowerCase().includes(gqq)).slice(0,6) : [];

  if (!user) return <p style={{padding:40}}>Cargando…</p>;

  const sesionAbierta = selPt && ficha === 'ok' && newSession;
  const wa = selPt && waLink(selPt.phone);
  return (
    <main className="shell">
      <Toast msg={toast} />
      {leaving && (
        <div role="dialog" aria-modal="true" style={{position:'fixed',inset:0,background:'rgba(0,0,0,.7)',zIndex:2000,display:'flex',alignItems:'center',justifyContent:'center',padding:20}}>
          <div className="card" style={{maxWidth:360,width:'100%'}}>
            <strong>Tienes cambios sin guardar</strong>
            <p style={{fontSize:'.9rem',color:'var(--grey)',margin:'8px 0 16px'}}>Si sales ahora se pierde: {pending.join(', ')} de {selPt?.name}.</p>
            <button className="btn" style={{width:'100%',marginBottom:8}} onClick={()=>setLeaving(null)}>Volver y guardar</button>
            <button className="btn-ol" style={{width:'100%',color:'var(--danger)',borderColor:'var(--danger)'}} onClick={()=>{const g=leaving.go;setLeaving(null);g();}}>Salir sin guardar</button>
          </div>
        </div>
      )}


      {cita && <HojaCita key={cita.id||'nueva'} cita={cita} patients={patients} team={team} showToast={showToast} onClose={()=>setCita(null)} onSaved={citasCambiaron}
        onSesion={(p,c)=>guard(()=>iniciarSesion(p,c))} onFicha={p=>guard(()=>openPatient(p))} />}

      {traer && <TraerGoogle onClose={()=>setTraer(false)} onDone={citasCambiaron} onConnect={connectGoogle} showToast={showToast} />}

      {!selPt ? (<>
        <header className="top">
          <Logo height={28} />
          <span style={{flex:1,minWidth:0,paddingLeft:12,fontSize:17,fontWeight:500,whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>{view==='hoy' && profile?.name ? `Hola, ${profile.name.trim().split(' ')[0]}` : ''}</span>
          <button className="ib" aria-label="Buscar paciente o ejercicio" aria-expanded={searchOpen} onClick={()=>{setSearchOpen(o=>!o);setGq('');}}><Icon n="search" /></button>
          <Notifications userId={user.id} />
          <button aria-label="Mi cuenta" aria-expanded={menu} className="ib" onClick={()=>setMenu(m=>!m)}>
            <span style={{width:34,height:34,background:'var(--soft)',color:'var(--on-soft)',overflow:'hidden',display:'flex',alignItems:'center',justifyContent:'center',fontWeight:700,fontSize:15}}>
              {profile?.avatar_url ? <img src={profile.avatar_url} alt="" style={{width:'100%',height:'100%',objectFit:'cover'}} /> : (profile?.name||'?').trim().charAt(0).toUpperCase()}
            </span>
          </button>
        </header>
        {menu && (
          <div className="card entra" style={{marginBottom:18}}>
            <b style={{fontSize:17}}>{profile?.name}</b><p className="mut sm" style={{marginBottom:12}}>{user.email}</p>
            <input ref={avatarInputRef} type="file" accept="image/*" style={{display:'none'}} onChange={e=>uploadAvatar(e.target.files?.[0])} />
            <div style={{display:'flex',flexWrap:'wrap',gap:8}}>
              <Tema texto />
              <button className="btn-ol" disabled={uploadingAvatar} onClick={()=>avatarInputRef.current?.click()}>{uploadingAvatar?'Subiendo…':'Cambiar foto'}</button>
              {profile?.role==='admin' && <a className="btn-ol" href="/admin">Administración</a>}
              <button className="btn-ol" onClick={async()=>{await supabase.auth.signOut();router.push('/')}}>Cerrar sesión</button>
            </div>
          </div>
        )}
        {searchOpen && (
          <div style={{marginBottom:18}}>
            <input autoFocus aria-label="Buscar paciente o ejercicio" placeholder="Paciente, lesión o ejercicio" value={gq} onChange={e=>setGq(e.target.value)} />
            {gPts.map(p => <button key={p.id} className="row" onClick={()=>{setSearchOpen(false);setGq('');openPatient(p);}}><span style={{flex:1}}><b>{p.name}</b><span className="mut sm">{p.diagnosis||'Sin diagnóstico'}</span></span><Icon n="next" size={18} /></button>)}
            {gExs.map((e,i) => <div key={'e'+i} className="row" style={{minHeight:52}}><span style={{flex:1}}><b>{e.name}</b><span className="mut sm">{e.section}{e.sets?` · ${e.sets}`:''}</span></span></div>)}
            {gqq && !gPts.length && !gExs.length && <p className="mut" style={{paddingTop:12}}>Sin resultados para “{gq}”.</p>}
          </div>
        )}
      {loadErr && (
        <div className="card" style={{marginBottom:14,borderColor:'var(--danger)'}}>
          <p style={{fontSize:'.9rem',marginBottom:10}}>No se pudieron cargar los pacientes. Revisa tu conexión.</p>
          <button className="btn" onClick={init}>Reintentar</button>
        </div>
      )}

        {view==='hoy' && <Hoy me={user.id} team={team} version={agendaV} citas={citasHoy} error={citasErr} onRetry={()=>loadHoy()} patients={patients} stats={stats} seguimiento={seguimiento} dolor={dolorProm}
          onSesion={iniciarSesion} onFicha={openPatient} onCita={setCita} onNueva={setCita} onEvaluar={async p=>{ if (await openPatient(p)) setTab('evaluacion'); }} onFiltro={f=>{setFiltro(f);setSearch('');ir('pacientes');}} />}

        {view==='agenda' && <Agenda me={user.id} team={team} patients={patients} version={agendaV} onCita={setCita} onNueva={setCita} onTraer={()=>setTraer(true)}
          google={d => <GoogleDia dia={d} onConnect={connectGoogle} showToast={showToast} />} />}

        {view==='pacientes' && <div className="entra">
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:14,gap:8}}>
            <h1 style={{fontSize:28}}>Pacientes</h1>
            <button className="btn-ol" onClick={()=>setNewPt(newPt?null:{name:'',email:'',password:'',cedula:'',phone:'',dob:''})}><Icon n="plus" size={18} />Paciente</button>
          </div>
          {newPt && (
            <div className="card" style={{marginBottom:14,display:'flex',flexDirection:'column',gap:8}}>
              <strong style={{fontSize:'.9rem'}}>Nuevo paciente</strong>
              <p style={{fontSize:'.82rem',color:'var(--grey)',marginTop:-4}}>Se crea la ficha y una cuenta para que el paciente pueda entrar con su correo y contraseña.</p>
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

          <input aria-label="Buscar paciente" placeholder="Nombre o lesión" value={search} onChange={e=>setSearch(e.target.value)} style={{marginBottom:12}} />
          <div className="scrollx" style={{marginBottom:6}}>
            {[['todos','Todos'],['activos','Activos'],['evaluar','Por evaluar'],['sinvenir','Sin venir']].map(([k,l])=><button key={k} className="chip" aria-pressed={filtro===k} onClick={()=>setFiltro(k)}>{l}</button>)}
          </div>
          {filtered.map(p => {
            const t = stats[p.id] || {}, d = diasSin(p);
            return (
              <button key={p.id} className="row" style={{minHeight:76}} onClick={()=>openPatient(p)}>
                <span style={{width:44,height:44,background:'var(--soft)',color:'var(--on-soft)',display:'flex',alignItems:'center',justifyContent:'center',fontWeight:700,flexShrink:0}}>{p.name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase()}</span>
                <span style={{flex:1,minWidth:0}}><b>{p.name}</b><span className="mut sm" style={{display:'block'}}>{p.age?`${p.age} años · `:''}{p.diagnosis}</span>
                  {p.plan_sessions>0 && <span className="bar" style={{display:'block',height:4,marginTop:6}}><div style={{width:`${Math.min(100,(t.n||0)/p.plan_sessions*100)}%`}} /></span>}</span>
                <span className="mut xs" style={{textAlign:'right',flexShrink:0}}>{p.plan_sessions>0 ? `${t.n||0} de ${p.plan_sessions}` : !t.ev ? 'Por evaluar' : ''}{d!=null && <><br />{d===0?'hoy':`hace ${d} d`}</>}</span>
              </button>
            );
          })}
          {!filtered.length && !loadErr && <p className="mut" style={{padding:'18px 0'}}>{patients.length?'Ningún paciente con ese filtro.':'Aún no hay pacientes.'}</p>}
        </div>}

        <div className="foot"><div><nav className="nav" aria-label="Principal">
          {[['hoy','home','Hoy'],['agenda','cal','Agenda'],['pacientes','users','Pacientes']].map(([k,i,l])=><button key={k} aria-current={view===k?'page':undefined} onClick={()=>ir(k)}><Icon n={i} />{l}</button>)}
        </nav></div></div>
      </>) : sesionAbierta ? (
        <SesionRapida d={newSession} set={setNewSession} nombre={selPt.name} numero={sessions.length+1} anterior={sessions[0]} saving={savingSession} onSave={addSession}
          onClose={()=>{ const dej=()=>newSession.deHoy&&view==='hoy'?closePatient():setNewSession(null); (newSession.pain!=null||newSession.tec.length||newSession.notes.trim())?setLeaving({go:dej}):dej(); }} />
      ) : (<>
        <div style={{display:'flex',alignItems:'center',gap:6,padding:'10px 0',marginLeft:-10}}>
          <button className="ib" aria-label="Volver" onClick={()=>guard(closePatient)}><Icon n="back" /></button>
          <div style={{flex:1,minWidth:0}}><h1 style={{fontSize:22}}>{selPt.name}</h1><span className="mut sm">{selPt.diagnosis}</span></div>
          {wa && <a className="btn-ol" href={wa} target="_blank" rel="noreferrer"><Icon n="msg" size={18} />WhatsApp</a>}
        </div>
          {ficha==='cargando' && <p style={{color:'var(--grey)'}}>Cargando ficha…</p>}
          {ficha==='error' && (
            <div className="card" style={{borderColor:'var(--danger)'}}>
              <p style={{fontSize:'.9rem',marginBottom:10}}>No se pudo cargar la ficha completa. Para no pisar datos, no se puede editar hasta que cargue.</p>
              <button className="btn" onClick={()=>openPatient(selPt)}>Reintentar</button>
            </div>
          )}

        {ficha==='ok' && <>
          <div className="tabs" style={{marginBottom:18}}>{[['resumen','Resumen'],['evaluacion','Evaluación'],['sesiones','Sesiones'],['ejercicios','Ejercicios']].map(([k,l])=><button key={k} aria-pressed={tab===k} onClick={()=>{setTab(k);window.scrollTo(0,0);}}>{l}</button>)}</div>

          {tab==='resumen' && <div className="stack entra">
            <section className="card">
              <span className="mut">Dolor</span>
              {dolorSerie.length ? <>
                <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-end',marginBottom:10}}>
                  <p style={{fontSize:44,lineHeight:1,fontWeight:300}}>{dolorSerie[dolorSerie.length-1]}<span style={{fontSize:18}}>/10</span></p>
                  {dolorSerie[0]>dolorSerie[dolorSerie.length-1] && <b style={{color:'var(--ok)'}}>Bajó {dolorSerie[0]-dolorSerie[dolorSerie.length-1]} {dolorSerie[0]-dolorSerie[dolorSerie.length-1]===1?'punto':'puntos'}</b>}
                </div>
                <PainChart values={dolorSerie} /><span className="mut xs">Por sesión, de la primera a la última</span>
              </> : <p style={{marginTop:4}}>{evalData.pain!=null?`${evalData.pain}/10 en la evaluación. `:''}La evolución aparece al registrar sesiones.</p>}
            </section>
            <section className="card">
              <div style={{display:'flex',justifyContent:'space-between',marginBottom:10}}><b>Ciclo de tratamiento</b><span>{sessions.length}{selPt.plan_sessions?` de ${selPt.plan_sessions}`:''} sesiones</span></div>
              {selPt.plan_sessions>0 ? <div className="bar"><div style={{width:`${Math.min(100,sessions.length/selPt.plan_sessions*100)}%`}} /></div> : <button className="btn-ol" onClick={()=>setTab('sesiones')}>Definir cuántas sesiones</button>}
            </section>
            {sessions[0] && <section><b>Última sesión · {diaTexto(sessions[0].date,{day:'numeric',month:'short'})}</b><p className="mut" style={{whiteSpace:'pre-wrap'}}>{[(sessions[0].techniques||[]).join(', '),sessions[0].notes].filter(Boolean).join('. ')||'Sin nota.'}</p></section>}
            {dxData.goals && <section><b>Objetivos</b><p className="mut" style={{whiteSpace:'pre-wrap'}}>{dxData.goals}</p></section>}
            <section><details className="acc" open={!sessions.length}><summary>Lo que contó el paciente<Icon n="down" size={18} /></summary>
              {selPt.anamnesis ? (
                <div style={{marginTop:10,display:'flex',flexDirection:'column',gap:8}}>
                  {AN_FIELDS.map(([k,label]) => (
                    <div key={k}>
                      <p style={{fontSize:'.82rem',color:'var(--grey)',textTransform:'uppercase',letterSpacing:'.05em'}}>{label}</p>
                      <p style={{fontSize:'.9rem'}}>{selPt.anamnesis[k] ? selPt.anamnesis[k] : <span style={{color:'var(--grey)'}}>—</span>}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{marginTop:8,fontSize:'.9rem',color:'var(--grey)'}}>
                  El paciente aún no completó su anamnesis (la llena desde su panel → Historia clínica).
                </p>
              )}
            </details></section>
            <button className="btn-ol" onClick={()=>setCita({date:hoy(),time:'',fisio_id:user.id,patient_id:selPt.id,patient_name:selPt.name})}><Icon n="cal" size={18} />Agendar próxima cita</button>
          </div>}

          {tab==='evaluacion' && <div className="entra">
            <div style={{background:'var(--adim)',border:'1px solid var(--border)',borderRadius:4,padding:'14px',marginBottom:12}}>
              <p style={{fontSize:'.82rem',letterSpacing:'.1em',textTransform:'uppercase',color:'var(--grey)',marginBottom:8}}>Reporte por voz</p>
              <div style={{display:'flex',gap:8,flexWrap:'wrap',marginBottom:8}}>
                <button className="btn-ol" onClick={toggleRecording} style={recording?{color:'var(--danger)',borderColor:'var(--danger)'}:{}}>{recording?'Detener':'Dictar'}</button>
                <button className="btn" onClick={parseVoice} disabled={parsing||!voiceText.trim()}>{parsing?'Analizando…':'Rellenar con IA'}</button>
              </div>
              <textarea rows={3} placeholder="Dicta o escribe aquí el reporte de la evaluación; la IA llenará los campos de abajo (revísalos antes de guardar)…" value={voiceText} onChange={e=>setVoiceText(e.target.value)} />
            </div>


            {EVAL_SECTIONS.map((sec,i) => (
              <details className="acc" key={sec.title} open={i===0}><summary>{sec.title}<Icon n="down" size={18} /></summary>
                <div style={{paddingBottom:12}}>
                {sec.fields.map(f => (
                  <div key={f.k} style={{marginBottom:10}}>
                    <label style={{fontSize:'.9rem',color:'var(--grey)'}}>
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
                              style={{padding:'10px 13px',borderRadius:2,fontSize:'.82rem',cursor:'pointer',
                                border:'1px solid '+(on?'var(--accent)':'var(--dim)'),background:on?'var(--accent)':'none',color:on?'#1a1a1a':'var(--grey)'}}>{o}</button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
                </div>
              </details>
            ))}
            <details className="acc" open><summary>Diagnóstico, pronóstico y plan<Icon n="down" size={18} /></summary>
            {DX_FIELDS.map(([k,label]) => (
              <div key={k} style={{marginBottom:8}}>
                <label style={{fontSize:'.82rem',color:'var(--grey)'}}>{label}</label>
                <textarea rows={2} value={dxData[k]||''} onChange={e=>setDxData({...dxData,[k]:e.target.value})} />
              </div>
            ))}

            </details>
            <div style={{margin:'12px 0'}}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:8,marginBottom:8}}>
                <p style={{fontSize:'.82rem',letterSpacing:'.1em',textTransform:'uppercase',color:'var(--grey)'}}>Pruebas especiales</p>
                <button className="btn-ol" style={{padding:'9px 14px',fontSize:'.82rem'}} onClick={suggestTests} disabled={suggesting}>{suggesting?'Buscando…':'Sugerir pruebas (IA)'}</button>
              </div>
              {(() => {
                const sts = Array.isArray(evalData.special_tests) ? evalData.special_tests : [];
                if (!sts.length) return <p style={{fontSize:'.9rem',color:'var(--grey)'}}>Pulsa “Sugerir pruebas (IA)” y la IA propondrá, según el diagnóstico, las pruebas para corroborar o descartar. Luego marca el resultado de cada una.</p>;
                const byHyp = {};
                sts.forEach((t,i)=>{ (byHyp[t.hypothesis||'Otras'] = byHyp[t.hypothesis||'Otras']||[]).push({...t,_i:i}); });
                return Object.entries(byHyp).map(([hyp,tests])=>(
                  <div key={hyp} style={{marginBottom:10}}>
                    <p style={{fontSize:'.9rem',fontWeight:600,marginBottom:6}}>{hyp}</p>
                    {tests.map(t=>(
                      <div key={t._i} style={{background:'var(--adim)',border:'1px solid var(--border)',borderRadius:2,padding:'8px 10px',marginBottom:6}}>
                        <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:8}}>
                          <div style={{minWidth:0}}>
                            <strong style={{fontSize:'.9rem'}}>{t.name}</strong>
                            {t.assesses && <p style={{fontSize:'.82rem',color:'var(--grey)'}}>{t.assesses}</p>}
                            {t.positive && <p style={{fontSize:'.82rem',color:'var(--grey)'}}>➜ {t.positive}</p>}
                          </div>
                          <button onClick={()=>removeTest(t._i)} style={{background:'none',border:'none',color:'var(--grey)',fontSize:'.9rem',flexShrink:0}}>✕</button>
                        </div>
                        <div style={{display:'flex',gap:6,marginTop:6,flexWrap:'wrap'}}>
                          {['Positiva','Negativa','No realizada'].map(res=>{
                            const on = t.result===res;
                            const col = res==='Positiva'?'var(--danger)':res==='Negativa'?'var(--ok)':'var(--grey)';
                            return <button key={res} type="button" onClick={()=>setTestResult(t._i,res)}
                              style={{padding:'10px 13px',borderRadius:2,fontSize:'.82rem',cursor:'pointer',border:'1px solid '+(on?col:'var(--dim)'),background:on?col:'none',color:on?'var(--s0)':'var(--grey)'}}>{res}</button>;
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                ));
              })()}
            </div>
            <div style={{marginBottom:8}}>
              <label style={{fontSize:'.82rem',color:'var(--grey)'}}>Notas y observaciones</label>
              <textarea rows={2} value={evalData.notes||''} onChange={e=>setEvalData({...evalData,notes:e.target.value})} />
            </div>


            {historyDays.length>0 && (
              <details style={{marginTop:16,borderTop:'1px solid var(--border)',paddingTop:12}}>
                <summary style={{cursor:'pointer',fontWeight:600,fontSize:'.9rem'}}>Historial de evaluaciones ({historyDays.length})</summary>
                {historyDays.map(h => {
                  const e = h.eval_data || {}, d = h.diagnosis || {};
                  return (
                    <details key={h.id} style={{borderTop:'1px solid var(--border)',padding:'10px 0',marginTop:8}}>
                      <summary style={{cursor:'pointer',fontSize:'.9rem',lineHeight:1.6}}>
                        <strong>{fechaCorta(h.recorded_at)}</strong>{team[h.fisio_id] ? ` · ${team[h.fisio_id]}` : ''}
                        <span style={{display:'block',color:'var(--grey)'}}>Dolor {e.pain==null?'—':`${e.pain}/10`} · Fuerza {e.strength?`${parseInt(e.strength)}/5`:'—'} · Movilidad {e.rom?`${ROM_PCT[e.rom]}%`:'—'}</span>
                      </summary>
                      <p style={{fontSize:'.9rem',color:'var(--grey)',whiteSpace:'pre-wrap',marginTop:8}}>{evalLines(e, d).join('\n') || 'Sin datos'}</p>
                    </details>
                  );
                })}
              </details>
            )}

          <div className="card" style={{marginBottom:16}}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:8,marginBottom:report?12:0}}>
              <h3 style={{fontSize:'.9rem',letterSpacing:'.15em',textTransform:'uppercase',color:'var(--grey)'}}>Informe de evaluación</h3>
              <button className="btn-ol" style={{padding:'9px 14px',fontSize:'.82rem'}} onClick={generateReport} disabled={genReport}>{genReport?'Generando…':'Generar informe (IA)'}</button>
            </div>
            {!report && <p style={{fontSize:'.9rem',color:'var(--grey)'}}>Genera con IA el resumen, pronóstico, objetivos y riesgos — en versión para el paciente y versión clínica, con gráficos y descarga en PDF. Guarda la evaluación antes para incluir todos los datos.</p>}
            {report && (<>
              <div style={{display:'flex',gap:8,marginBottom:12,flexWrap:'wrap',alignItems:'center'}}>
                {[['patient','Paciente'],['clinico','Clínico']].map(([k,l])=>(
                  <button key={k} onClick={()=>setReportVer(k)} style={{padding:'9px 14px',borderRadius:2,fontSize:'.9rem',fontWeight:600,background:reportVer===k?'var(--accent)':'none',color:reportVer===k?'#1a1a1a':'var(--grey)',border:reportVer===k?'none':'1px solid var(--dim)'}}>{l}</button>
                ))}
                <div style={{marginLeft:'auto',display:'flex',gap:8}}>
                  <button className="btn" style={{padding:'9px 14px',fontSize:'.9rem'}} onClick={downloadPdf} disabled={pdfing}>{pdfing?'Generando…':'Descargar PDF'}</button>
                  <button className="btn-ol" style={{padding:'9px 14px',fontSize:'.9rem'}} onClick={()=>setReport(null)}>Cerrar</button>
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
                    {hasStats && <div style={{display:'flex',gap:16,flexWrap:'wrap',background:'#f6f6f6',borderRadius:2,padding:'14px 16px',marginBottom:18}}>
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


          </div>}

          {tab==='sesiones' && <div className="entra">
            <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:12,fontSize:'.9rem',flexWrap:'wrap'}}>
              <span style={{color:'var(--grey)'}}>Ciclo planificado:</span>
              <input type="number" min="0" placeholder="—" value={selPt.plan_sessions ?? ''}
                onChange={e=>setSelPt({...selPt, plan_sessions: e.target.value===''?null:Math.max(0,parseInt(e.target.value)||0)})}
                onBlur={savePlan} style={{width:70,padding:'6px 8px'}} />
              <span style={{color:'var(--grey)'}}>sesiones · {sessions.length} realizadas{selPt.plan_sessions?` · faltan ${Math.max(0, selPt.plan_sessions - sessions.length)}`:''}</span>
            </div>


            {sessions.map(x => (
              <div key={x.id} style={{borderTop:'1px solid var(--ln)',padding:'14px 0'}}>
                <div style={{display:'flex',justifyContent:'space-between',gap:10}}><b>{x.title} · {diaTexto(x.date,{day:'numeric',month:'short',year:'numeric'})}</b>{x.pain!=null && <span>Dolor {x.pain}/10</span>}</div>
                {x.techniques?.length>0 && <p>{x.techniques.join(', ')}</p>}
                {x.notes && <p className="mut" style={{whiteSpace:'pre-wrap'}}>{x.notes}</p>}
                {x.progress && <p className="mut">Progreso: {x.progress}</p>}
                {team[x.fisio_id] && <span className="mut xs">{team[x.fisio_id]}</span>}
              </div>
            ))}
            {!sessions.length && <p className="mut">Aún no hay sesiones registradas.</p>}
          </div>}

          {tab==='ejercicios' && <div className="entra">
          <div className="card" style={{marginBottom:16}}>
            <h3 style={{fontSize:'.9rem',letterSpacing:'.15em',textTransform:'uppercase',color:'var(--grey)',marginBottom:12}}>
              Ejercicios asignados ({assigned.length})
            </h3>
            <div style={{display:'flex',flexWrap:'wrap',gap:6,marginBottom:14}}>
              {assigned.map((ex,i) => (
                <span key={i} style={{display:'inline-flex',alignItems:'center',gap:6,background:'var(--adim)',
                  border:'1px solid var(--border)',borderRadius:2,padding:'4px 8px 4px 12px',fontSize:'.82rem'}}>
                  {ex.name}
                  <button onClick={()=>setAssigned(a=>a.filter((_,j)=>j!==i))}
                    style={{background:'none',border:'none',color:'var(--grey)'}}>✕</button>
                </span>
              ))}
              {!assigned.length && <span style={{color:'var(--grey)',fontSize:'.9rem'}}>Ninguno — selecciona abajo</span>}
            </div>
            <select value={freq} onChange={e=>setFreq(e.target.value)} style={{marginBottom:12,maxWidth:220}}>
              {['Diario','3x/semana','4x/semana','5x/semana'].map(x=><option key={x}>{x}</option>)}
            </select>
            <div style={{display:'flex',gap:10,flexWrap:'wrap'}}>
              {!confirmClear ? (
                <button className="btn-ol" style={{color:'var(--danger)',borderColor:'var(--danger)'}} onClick={()=>setConfirmClear(true)}>Quitar asignación</button>
              ) : (
                <>
                  <button className="btn-ol" style={{color:'var(--danger)',borderColor:'var(--danger)'}} onClick={clearAssignment}>¿Seguro? Sí, quitar</button>
                  <button className="btn-ol" onClick={()=>setConfirmClear(false)}>Cancelar</button>
                </>
              )}
            </div>
          </div>

          <div className="card" style={{marginBottom:16}}>
            <h3 style={{fontSize:'.9rem',letterSpacing:'.15em',textTransform:'uppercase',color:'var(--grey)',marginBottom:12}}>
              Programa semanal
            </h3>
            {weekAssign ? (
              <p style={{fontSize:'.9rem',marginBottom:12}}>
                <strong>{weekPrograms[weekAssign.program_id]?.name}</strong>
                <span style={{color:'var(--grey)'}}> · desde {weekAssign.start_date}</span>
              </p>
            ) : (
              <p style={{fontSize:'.9rem',color:'var(--grey)',marginBottom:12}}>Sin programa asignado</p>
            )}
            <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
              <select value={selProgram} onChange={e=>setSelProgram(e.target.value)} style={{maxWidth:260}}>
                <option value="">Elegir programa…</option>
                {Object.entries(weekPrograms).map(([id,p])=>(
                  <option key={id} value={id}>{p.name} ({p.weeks.length} sem)</option>
                ))}
              </select>
              <button className="btn" onClick={assignProgram}>{weekAssign?'Cambiar':'Asignar'}</button>
              {weekAssign && <button className="btn-ol" style={{color:'var(--danger)',borderColor:'var(--danger)'}} onClick={removeProgram}>Quitar</button>}
            </div>
          </div>

          <h3 style={{marginBottom:12}}>Biblioteca</h3>
          {sections.map(sec => (
            <details key={sec.id} className="card" style={{marginBottom:8}}>
              <summary style={{cursor:'pointer',fontWeight:500}}>{sec.name} ({(exercises[sec.id]||[]).length})</summary>
              <div style={{marginTop:12}}>
                {[...(exercises[sec.id]||[]), ...customs.filter(ce=>ce.section_id===sec.id).map(ce=>({...ce, id: ce.id, custom:true}))].map(ex => {
                  const sel = assigned.some(a=>a.id===ex.id&&a.sectionId===sec.id);
                  return (
                    <div key={ex.id} onClick={()=>toggleEx(ex,sec.id)}
                      style={{display:'flex',justifyContent:'space-between',padding:'10px 4px',cursor:'pointer',
                        borderTop:'1px solid var(--border)',color:sel?'var(--white)':'var(--grey)'}}>
                      <span style={{fontSize:'.9rem'}}>{ex.name} <em style={{fontSize:'.82rem'}}>· {ex.sets}</em></span>
                      <span>{sel?'✓':'+'}</span>
                    </div>
                  );
                })}
              </div>
            </details>
          ))}

            <button className="btn-ol" style={{marginTop:10}} onClick={()=>setNewEx(newEx?null:{section_id:'hombro',name:'',doseType:'reps',series:3,reps:12,seconds:30,zone:'Fuerza',level:'Básico',intent:'',stepsTxt:''})}><Icon n="plus" size={18} />Crear ejercicio propio</button>
          {newEx && (
            <div className="card" style={{marginBottom:14,display:'flex',flexDirection:'column',gap:8}}>
              <select value={newEx.section_id} onChange={e=>setNewEx({...newEx,section_id:e.target.value})}>
                {sections.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <input placeholder="Nombre del ejercicio" value={newEx.name} onChange={e=>setNewEx({...newEx,name:e.target.value})} />

              <div>
                <p style={{fontSize:'.82rem',letterSpacing:'.1em',textTransform:'uppercase',color:'var(--grey)',marginBottom:6}}>Tipo de dosis</p>
                <div style={{display:'flex',gap:8,marginBottom:8}}>
                  {[['reps','Series × reps'],['timer','Temporizador']].map(([k,l])=>(
                    <button key={k} type="button" onClick={()=>setNewEx({...newEx,doseType:k})}
                      style={{flex:1,padding:'10px',borderRadius:2,fontSize:'.9rem',fontWeight:600,
                        background:newEx.doseType===k?'var(--accent)':'none',color:newEx.doseType===k?'#1a1a1a':'var(--grey)',
                        border:newEx.doseType===k?'none':'1px solid var(--dim)'}}>{l}</button>
                  ))}
                </div>
                {newEx.doseType==='reps' ? (
                  <div style={{display:'flex',gap:8,alignItems:'center'}}>
                    <input type="number" min="1" placeholder="Series" value={newEx.series} onChange={e=>setNewEx({...newEx,series:e.target.value})} />
                    <span style={{color:'var(--grey)'}}>×</span>
                    <input type="number" min="1" placeholder="Reps" value={newEx.reps} onChange={e=>setNewEx({...newEx,reps:e.target.value})} />
                    <span style={{color:'var(--grey)',fontSize:'.9rem'}}>reps</span>
                  </div>
                ) : (
                  <div style={{display:'flex',gap:8,alignItems:'center'}}>
                    <input type="number" min="1" placeholder="Series" value={newEx.series} onChange={e=>setNewEx({...newEx,series:e.target.value})} />
                    <span style={{color:'var(--grey)'}}>×</span>
                    <input type="number" min="1" placeholder="Segundos" value={newEx.seconds} onChange={e=>setNewEx({...newEx,seconds:e.target.value})} />
                    <span style={{color:'var(--grey)',fontSize:'.9rem'}}>seg</span>
                  </div>
                )}
                <p style={{fontSize:'.82rem',color:'var(--grey)',marginTop:6}}>Dosis: <strong style={{color:'var(--white)'}}>{buildDose(newEx)}</strong></p>
              </div>

              <input placeholder="Intención clínica" value={newEx.intent} onChange={e=>setNewEx({...newEx,intent:e.target.value})} />
              <textarea placeholder="Pasos (uno por línea)" rows={3} value={newEx.stepsTxt} onChange={e=>setNewEx({...newEx,stepsTxt:e.target.value})} />
              <div style={{display:'flex',gap:8}}>
                <button className="btn" onClick={addCustomEx}>Guardar ejercicio</button>
                <button className="btn-ol" onClick={()=>setNewEx(null)}>Cancelar</button>
              </div>
            </div>
          )}

          </div>}

          <div className="foot"><div style={{padding:'12px 20px 16px'}}>
            {tab==='evaluacion' ? <button className="cta" disabled={savingEval||!pending.includes('la evaluación')} onClick={saveEvaluation}>{savingEval?'Guardando…':pending.includes('la evaluación')?'Guardar evaluación':'Evaluación sin cambios'}</button>
              : tab==='ejercicios' ? <button className="cta" disabled={saving||!pending.includes('los ejercicios')} onClick={saveAssignment}>{saving?'Guardando…':pending.includes('los ejercicios')?'Guardar ejercicios':'Ejercicios sin cambios'}</button>
              : <button className="cta" onClick={()=>iniciarSesion(selPt)}>Registrar sesión</button>}
          </div></div>
        </>}
      </>)}
    </main>
  );
}
