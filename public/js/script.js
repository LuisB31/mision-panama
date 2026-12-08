const app = document.getElementById('app');
const toastEl = document.getElementById('toast');
const gradeColors = ['#29b9e9', '#18b981', '#ff9d24', '#ff5b79', '#9b70f5', '#2461d9'];
const gradeTints = ['#e0f6ff', '#dcf8ea', '#fff0d6', '#ffe4ea', '#eee6ff', '#e3eaff'];

/* CONTENIDO: viene de js/contenido.js (Word) y js/actividades2.js (2.º grado) */
const topics = { Geografía: [], Historia: [] };
const contenidosPorGrado = {};
for (let g = 1; g <= 6; g++) {
  contenidosPorGrado[g] = {};
  for (const a of Object.keys(topics)) contenidosPorGrado[g][a] = [...((WORD[g] || {})[a] || []), ...(g === 2 ? topics2[a] : [])];
}
for (const g in contenidosPorGrado) for (const a in contenidosPorGrado[g]) contenidosPorGrado[g][a].forEach(t => { t.photo = FOTOS[g + '|' + t.title] || FOTOS[t.title] || t.photo; });
function listFor(g, a) { return contenidosPorGrado[g]?.[a] || []; }

/* ============================================================
   ESTADO Y UTILIDADES
   ============================================================ */
const state = { screen: 'inicio', grade: 1, area: 'Geografía', topicIndex: 0, questionIndex: 0, answers: [], selected: null, locked: false, lastResult: null };
/* PERFILES: cada estudiante guarda su propio avance en este navegador.
   El perfil «Estudiante» usa la clave antigua, así no se pierde el avance que ya existía. */
const PERFILES_KEY = 'misionPanamaPerfiles', PERFIL_ACTUAL_KEY = 'misionPanamaPerfilActual';
function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }
function perfiles() { try { const p = JSON.parse(lsGet(PERFILES_KEY)); if (Array.isArray(p) && p.length) return p; } catch (e) { } return ['Estudiante']; }
let perfilActual = perfiles().includes(lsGet(PERFIL_ACTUAL_KEY)) ? lsGet(PERFIL_ACTUAL_KEY) : perfiles()[0];
function progressKey() { return perfilActual === 'Estudiante' ? 'misionPanamaProgress' : 'misionPanamaProgress:' + perfilActual; }

const saved = loadSaved();

function loadSaved() {
  const base = { completed: [], badges: [], attempts: 0, correct: 0 };
  try { return Object.assign(base, JSON.parse(lsGet(progressKey()))); } catch (e) { return base; }
}
function save() { lsSet(progressKey(), JSON.stringify(saved)); sincronizar(); }

/* CONEXIÓN CON EL PROFESOR (opcional: la aplicación funciona igual sin conectarse).
   Cada perfil puede conectarse con un profesor usando su nombre y el código de 4 dígitos.
   El avance se envía solo, después de cada misión. */
const CONEXION_KEY = () => 'misionPanamaConexion:' + perfilActual;
/* GRADO DEL PROFESOR (versión 2.1): si el estudiante está conectado con un profesor que tiene grado,
   solo puede entrar a ese grado y a los anteriores. Los grados superiores se muestran con candado. */
function gradoMax() { const c = conexion(); return c && c.grado ? Number(c.grado) : 6; }
function gradoBloqueado(g) { return Number(g) > gradoMax(); }
function avisoBloqueado(g) { const c = conexion(); toast(`🔒 ${g}.º grado está bloqueado. ${c ? c.profesor : 'Tu profesor'} te asignó hasta ${gradoMax()}.º grado.`); }
function conexion() { try { return JSON.parse(lsGet(CONEXION_KEY())) || null; } catch (e) { return null; } }
function guardarConexion(c) { if (c) lsSet(CONEXION_KEY(), JSON.stringify(c)); else { try { localStorage.removeItem(CONEXION_KEY()); } catch (e) { } } updateProfesorBtn(); }
function updateProfesorBtn() {
  const b = document.getElementById('profesorBtn'); if (!b) return;
  const c = conexion();
  b.classList.toggle('conectado', !!c);
  b.title = c ? `Conectado con ${c.profesor}` : 'Conectarme con mi profesor';
  b.setAttribute('aria-label', b.title);
  b.querySelector('.profe-txt').textContent = c ? c.profesor : 'Mi profesor';
}
async function api(ruta, opciones = {}) {
  const r = await fetch(ruta, { ...opciones, headers: { 'Content-Type': 'application/json', ...(opciones.headers || {}) } });
  const datos = r.status === 204 ? {} : await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(datos.error || 'No se pudo conectar con el servidor.'); e.status = r.status; throw e; }
  return datos;
}
let syncTimer = null;
function sincronizar(inmediato) {
  clearTimeout(syncTimer);
  const perfil = perfilActual, c = conexion();
  if (!c || !c.id || !c.token) return Promise.resolve();
  return new Promise(listo => { syncTimer = setTimeout(async () => {
    // Cada envío pertenece al perfil que lo empezó: si se cambió de perfil, no se mezcla nada
    if (perfilActual !== perfil) { listo(); return; }
    const clave = CONEXION_KEY();
    const actualizar = cambios => { try { const viejo = JSON.parse(lsGet(clave)); if (viejo && viejo.id === c.id) lsSet(clave, JSON.stringify({ ...viejo, ...cambios })); } catch (e) { } updateProfesorBtn(); };
    try {
      const r = await api(`/api/estudiantes/${encodeURIComponent(c.id)}/progreso`, { method: 'PUT', headers: { Authorization: 'Bearer ' + c.token },
        body: JSON.stringify({ progreso: saved, resumen: { insignias: earnedNames() } }) });
      const antes = gradoMax();
      actualizar({ profesor: r.profesor || c.profesor, grado: r.grado || null, ultimoEnvio: new Date().toISOString(), error: '' });
      if (perfilActual === perfil) {
        // Une lo que el servidor ya tenía (por ejemplo, de otro equipo)
        saved.completed = [...new Set([...saved.completed, ...r.progreso.completed])];
        saved.badges = [...new Set([...saved.badges, ...r.progreso.badges])];
        lsSet(progressKey(), JSON.stringify(saved));
        if (gradoMax() !== antes && state.screen === 'inicio') render();
      }
    } catch (e) {
      actualizar({ error: e.status === 401 || e.status === 404 ? e.message : 'No se pudo enviar tu avance. Se enviará la próxima vez.' });
    }
    if (state.screen === 'conexion') render();
    listo();
  }, inmediato ? 0 : 800); });
}
async function conectarProfesor(nombre, codigo) {
  const boton = document.querySelector('#formProfesor button[type=submit]'); if (boton) boton.disabled = true;
  try {
    const r = await api('/api/estudiantes/conectar', { method: 'POST', body: JSON.stringify({ nombre, codigo }) });
    guardarConexion({ id: r.id, token: r.token, nombre: r.nombre, profesor: r.profesor, grado: r.grado || null, ultimoEnvio: '', error: '' });
    toast(r.grado ? `¡Listo! ${r.profesor} te asignó hasta ${r.grado}.º grado.` : `¡Listo! Ahora ${r.profesor} puede ver tu avance.`);
    await sincronizar(true);
    if (state.screen === 'conexion') render();
  } catch (e) {
    // Se deja el formulario como estaba para que el estudiante corrija el dato
    toast(e.status ? e.message : 'No se pudo conectar. Revisa tu internet e inténtalo otra vez.');
    if (boton) boton.disabled = false;
  }
}
function renderConexion() {
  const c = conexion();
  const hora = iso => iso ? new Date(iso).toLocaleString('es-PA', { dateStyle: 'short', timeStyle: 'short' }) : 'todavía no';
  app.innerHTML = `<button class="back-btn" data-go="inicio">← Volver al inicio</button><div class="panel"><span class="pill">MI PROFESOR</span>
    ${c ? `<h1 class="page-title">Estás conectado ✅</h1>
      <p class="page-subtitle">Tu profesor <b>${esc(c.profesor)}</b> puede ver tu avance como <b>${esc(c.nombre)}</b>. Se envía solo cada vez que terminas una misión.</p>
      ${c.grado ? `<p class="empty-note">🔓 Tu profesor te asignó hasta <b>${c.grado}.º grado</b>: puedes jugar ese grado y los anteriores. Los grados superiores aparecen con candado.</p>` : ''}
      <p class="empty-note">Último envío: ${hora(c.ultimoEnvio).replace(/\.?$/, '.')}</p>
      ${c.error ? `<p class="aviso-error">⚠️ ${esc(c.error)}</p>` : ''}
      <div class="button-row"><button class="btn btn-primary" data-action="enviar-avance">📤 Enviar mi avance ahora</button><button class="btn btn-light" data-action="desconectar">Desconectar</button></div>`
    : `<h1 class="page-title">Conéctate con tu profesor</h1>
      <p class="page-subtitle">Escribe tu nombre y el código de 4 números que te dio tu profesor. Así podrá ver tu avance. Puedes seguir jugando aunque no te conectes.</p>
      <form id="formProfesor" class="form-profe">
        <label>Tu nombre<input id="nombreEst" maxlength="30" autocomplete="off" required value="${perfilActual === 'Estudiante' ? '' : esc(perfilActual)}" placeholder="Nombre y apellido"></label>
        <label>Código del profesor<input id="codigoProf" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="off" required placeholder="0000"></label>
        <button class="btn btn-green" type="submit">🔗 Conectarme</button>
      </form>`}</div>`;
}
function usarPerfil(nombre) {
  clearTimeout(syncTimer); // un envío pendiente del perfil anterior no debe mezclarse con el nuevo
  perfilActual = nombre; lsSet(PERFIL_ACTUAL_KEY, nombre);
  for (const k of Object.keys(saved)) delete saved[k];
  Object.assign(saved, loadSaved());
  updateAvatar(); updateProfesorBtn(); sincronizar(); toast(`¡Hola, ${nombre}! Este es tu avance.`); go('inicio');
}
function crearPerfil(nombre) {
  nombre = nombre.trim().replace(/\s+/g, ' ').slice(0, 20);
  if (!nombre) { toast('Escribe un nombre o apodo.'); return; }
  const lista = perfiles();
  if (!lista.includes(nombre)) { lista.push(nombre); lsSet(PERFILES_KEY, JSON.stringify(lista)); }
  usarPerfil(nombre);
}
function updateAvatar() { const b = document.getElementById('profileBtn'); if (b) { b.title = 'Perfil: ' + perfilActual + ' (tocar para cambiar)'; b.setAttribute('aria-label', b.title); } }
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function toast(msg) { toastEl.textContent = msg; toastEl.classList.add('show'); setTimeout(() => toastEl.classList.remove('show'), 2400); }
function go(screen) { callar(); state.screen = screen; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); }

/* LECTURA EN VOZ ALTA: usa la voz del navegador (no necesita internet en la mayoría de equipos) */
const vozDisponible = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
function vozEspanol() {
  const voces = vozDisponible ? speechSynthesis.getVoices().filter(v => /^es/i.test(v.lang)) : [];
  return voces.find(v => /PA|419|MX|US/i.test(v.lang)) || voces[0] || null;
}
function leer(texto) {
  if (!vozDisponible) { toast('Este navegador no puede leer en voz alta.'); return; }
  speechSynthesis.cancel();
  // Los espacios para completar (______) se leen como «espacio en blanco»
  const u = new SpeechSynthesisUtterance(String(texto).replace(/\s*_{2,}\s*([.,]?)/g, ' espacio en blanco$1 ').replace(/\s{2,}/g, ' ').trim());
  u.lang = 'es-ES'; u.rate = 0.9;
  const v = vozEspanol(); if (v) { u.voice = v; u.lang = v.lang; }
  speechSynthesis.speak(u);
}
function callar() { if (vozDisponible) speechSynthesis.cancel(); }
function btnLeer(texto, etiqueta = 'Escuchar en voz alta') {
  return vozDisponible ? `<button class="leer-btn" data-action="leer" data-texto="${esc(texto)}" aria-label="${etiqueta}" title="${etiqueta}">🔊</button>` : '';
}

/* MASCOTA GUÍA: Harpi, el águila harpía (ave nacional de Panamá).
   Solo aparece en las actividades de 1.º y 2.º grado (lección, juego y resultado).
   «lectura» es lo que lee el botón 🔊 (si no se indica, lee el mensaje). */
function harpiActiva() { return state.grade <= 2; }
function mascota(msg, lectura) {
  if (!harpiActiva()) return '';
  return `<div class="mascota" role="note"><div class="mascota-ave" aria-hidden="true">🦅</div><div class="mascota-globo"><b>Harpi:</b> ${esc(msg)} ${btnLeer(lectura || msg, 'Escuchar a Harpi')}</div></div>`;
}
// Une frases sin repetir los puntos finales
function frases(lista) {
  return lista.filter(Boolean).map(s => String(s).trim().replace(/[.\s]+$/, '')).filter(Boolean)
    .map(s => /[?!:]$/.test(s) ? s : s + '.').join(' ');
}
function slug(s) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }

function topicList() { return listFor(state.grade, state.area); }
function currentTopic() { return topicList()[state.topicIndex] || topicList()[0]; }
function artOf(t) { return t.art || ''; }
function doneKey() { return `${state.grade}-${state.area}-${state.topicIndex}`; }
function isDone(g, a, i) { return saved.completed.includes(`${g}-${a}-${i}`); }
function gradePercent(g) {
  let all = 0, done = 0;
  for (const a of Object.keys(topics)) listFor(g, a).forEach((t, i) => { all++; if (isDone(g, a, i)) done++; });
  return all ? Math.round(done / all * 100) : 0;
}

// ESPACIO PARA IMAGEN: muestra la imagen; si no existe, un recuadro punteado indica qué archivo poner.
function slot(src, cls, emoji, alt) {
  return `<img class="slot ${cls}" src="${esc(src)}" alt="${esc(alt || '')}" onerror="this.outerHTML='<div class=&quot;ph ${cls}&quot;>${emoji}<small>Pon tu imagen aquí:<br>${esc(src)}</small></div>'">`;
}

/* ============================================================
   PANTALLAS
   ============================================================ */
function render() {
  if (['areas', 'temas', 'leccion', 'juego', 'preprueba', 'prueba', 'resultado'].includes(state.screen) && gradoBloqueado(state.grade)) { avisoBloqueado(state.grade); state.screen = 'inicio'; }
  const nav = state.screen === 'progreso' || state.screen === 'insignias' ? 'progreso' : 'inicio';
  document.querySelectorAll('.nav-link').forEach(b => b.classList.toggle('active', b.dataset.go === nav));
  ({ conexion: renderConexion, perfil: renderPerfil, inicio: renderHome, juego: renderGame, areas: renderAreas, temas: renderTopics, leccion: renderLesson, preprueba: renderQuizIntro, prueba: renderQuiz, resultado: renderResult, progreso: renderProgress, insignias: renderBadges }[state.screen] || renderHome)();
  hydrate();
}

function renderHome() {
  const icons = ['📘', '🔎', '🌟', '🧩', '🧭', '🏅'];
  const subs = ['Primeros descubrimientos', 'Nuevos conocimientos', 'Explora y aprende', 'Retos para pensar', 'Conecta las ideas', 'Conviértete en experto'];
  app.innerHTML = `<section class="hero"><div class="hero-content">
    <div class="hero-art">🧭 🌎 ⭐</div>
    <div class="eyebrow">¡Tu aventura comienza aquí!</div>
    <h1>Misión Panamá</h1>
    <p>Explora la historia y geografía de nuestro país. Aprende, supera retos y gana insignias mientras te diviertes.</p>
    <div style="max-width:380px;height:200px;margin:0 auto 18px"><img src="https://upload.wikimedia.org/wikipedia/commons/a/ab/Flag_of_Panama.svg" alt="Bandera de Panamá" style="max-height:200px;border-radius:16px" onerror="this.style.display='none'"></div>
<button class="btn btn-orange" data-go="areas" data-grade="1" style="margin-top: 25px;">🚀 ¡Empezar aventura!</button>
    <div class="section-head"><div><h2>¿En qué grado estás?</h2><p>Elige tu nivel para comenzar a explorar.</p></div><span class="pill">${gradoMax() < 6 ? `🔓 Hasta ${gradoMax()}.º grado` : '1.º a 6.º grado'}</span></div>
    <section class="grade-grid">${Array.from({ length: 6 }, (_, n) => { const g = n + 1, p = gradePercent(g);
      const bloq = gradoBloqueado(g);
      return `<button class="grade-card${bloq ? ' bloqueado' : ''}" ${bloq ? `data-bloqueado="${g}" aria-disabled="true" aria-label="${g}.º grado, bloqueado"` : `data-go="areas" data-grade="${g}"`} style="--accent:${gradeColors[n]};--tint:${gradeTints[n]}">${bloq ? '<span class="candado" aria-hidden="true">🔒</span>' : ''}<div class="grade-top"><span class="grade-emoji">${icons[n]}</span><span class="grade-number">NIVEL ${g}</span></div><h3>${g}.º Grado</h3><p>${subs[n]}</p><div class="progress-line"><span style="width:${p}%"></span></div><div class="grade-bottom"><span>${p}% completado</span><span>Entrar →</span></div></button>`; }).join('')}</section>
    <div class="section-head"><div><h2>Tu aventura</h2><p>Continúa aprendiendo a tu ritmo.</p></div><button class="small-link" data-go="progreso">Ver mi progreso →</button></div>
    <section class="panel" style="display:flex;align-items:center;gap:18px;flex-wrap:wrap"><div style="font-size:46px">🏆</div><div style="flex:1;min-width:180px"><h3 style="margin:0 0 5px">¡Cada reto cuenta!</h3><p class="empty-note" style="margin:0">Completa temas y pruebas para desbloquear insignias.</p></div><button class="btn btn-light" data-go="insignias">Ver mis insignias</button></section>`;
}

function renderPerfil() {
  app.innerHTML = `<button class="back-btn" data-go="inicio">← Volver al inicio</button><div class="panel"><span class="pill">PERFILES</span><h1 class="page-title">¿Quién va a jugar?</h1><p class="page-subtitle">Cada perfil guarda su propio avance en este navegador. Usa solo tu nombre o un apodo.</p>
    <div class="button-row">${perfiles().map(n => `<button class="btn ${n === perfilActual ? 'btn-primary' : 'btn-light'}" data-perfil="${esc(n)}">${n === perfilActual ? '✅ ' : '👤 '}${esc(n)}</button>`).join('')}</div>
    <form id="nuevoPerfil" class="button-row" style="margin-top:18px"><input id="nombrePerfil" maxlength="20" autocomplete="off" placeholder="Nombre o apodo" aria-label="Nombre del nuevo perfil" style="font:inherit;padding:10px 14px;border-radius:14px;border:2px solid #cbd5e1;flex:1;min-width:0"><button class="btn btn-green" type="submit">➕ Crear perfil</button></form></div>`;
}

function renderAreas() {
  app.innerHTML = `<button class="back-btn" data-go="inicio">← Volver a los grados</button><div class="panel"><span class="pill">GRADO ${state.grade}.º</span><h1 class="page-title">¿Qué quieres explorar?</h1><p class="page-subtitle">Elige un área para descubrir los temas de este grado.</p>
    <div class="area-grid"><button class="area-card geo" data-area="Geografía"><span class="big-emoji">🌎</span><h3>Geografía</h3><p>Conoce lugares, mapas, naturaleza y nuestro territorio.</p><span class="white-chip">Explorar →</span></button>
    <button class="area-card hist" data-area="Historia"><span class="big-emoji">📜</span><h3>Historia</h3><p>Viaja por el pasado, las tradiciones y los símbolos patrios.</p><span class="white-chip">Explorar →</span></button></div></div>`;
}

function renderTopics() {
  app.innerHTML = `<button class="back-btn" data-go="areas">← Volver a las áreas</button>
    <div class="section-head" style="margin-top:0"><div><span class="pill">${state.grade}.º grado · ${state.area}</span><h1 class="page-title">Elige una misión</h1><p class="page-subtitle" style="margin-bottom:0">Mira las imágenes, aprende algo nuevo y escoge la mejor respuesta.</p></div></div>
    <section class="topic-grid">${topicList().map((t, i) => `<button class="topic-card" data-topic="${i}">
      <div class="topic-thumb">${/* IMAGEN 2: miniatura de cada tema (usa la misma imagen de la lección) */ `<span class="ph big" ${t.photo ? '' : `data-q="${esc((t.imgs || [t.title])[0])}"`}><i>${t.emoji}</i>${t.photo ? `<img src="${esc(t.photo)}" alt="${esc(t.title)}">` : ''}</span>`}</div>
      <h3>${esc(t.title)}</h3><p>${esc(t.desc)}</p><div class="topic-meta">${isDone(state.grade, state.area, i) ? '✅ ¡Completado!' : t.games ? '🎮 Lección + juegos' : '📖 Lección + prueba'}</div></button>`).join('')}</section>`;
}

function renderLesson() {
  const t = currentTopic();
  if (t.games) return renderActLesson(t);
  app.innerHTML = `<button class="back-btn" data-go="temas">← Volver a los temas</button>
    <div class="section-head" style="margin-top:0"><div><span class="pill">${state.grade}.º grado · ${state.area}</span><h1 class="page-title">${esc(t.title)}</h1><p class="page-subtitle">Mira la imagen y aprende con frases cortitas.</p></div></div>
    <div class="lesson-layout"><div class="lesson-visual">${/* IMAGEN 3: imagen grande de la lección */ slot(artOf(t), 'lesson-img', t.emoji, 'Ilustración de ' + t.title)}</div>
    <article class="panel lesson-copy"><h2>📚 ¿Qué aprenderemos?</h2><p>${esc(t.lesson)}</p><h3>⭐ Recuerda</h3><ul>${t.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul>
    <div class="tip">💡 <b>¡Consejo!</b> Trata de explicar con tus propias palabras lo que aprendiste. Así lo recordarás mejor.</div>
    <div class="button-row"><button class="btn btn-green" data-go="preprueba">📝 ¡Hacer la prueba!</button><button class="btn btn-light" data-go="temas">Ver otros temas</button></div></article></div>`;
}

function renderQuizIntro() {
  const t = currentTopic();
  app.innerHTML = `<button class="back-btn" data-go="leccion">← Volver a la lección</button>
    <section class="quiz-banner"><div style="font-size:46px">🎯 ✨</div><h2>¿Listo para demostrar lo aprendido?</h2><p>Responde las preguntas sobre «${esc(t.title)}» y gana puntos.</p><button class="btn btn-orange" data-action="start-quiz">🚀 ¡Empezar!</button></section>
    <section class="panel"><h3>¿Cómo funciona?</h3><p class="empty-note">Observa las imágenes y toca la mejor respuesta. Verás enseguida si acertaste.</p></section>`;
}

function startQuiz() { Object.assign(state, { questionIndex: 0, answers: [], selected: null, locked: false, screen: 'prueba' }); render(); }

function renderQuiz() {
  const t = currentTopic(), q = t.questions[state.questionIndex], num = state.questionIndex + 1, total = t.questions.length;
  const hasImg = !!q.images, right = state.locked && state.selected === q.a;
  app.innerHTML = `<button class="back-btn" data-go="leccion">← Salir de la prueba</button>
    <div class="quiz-progress-head"><span>Pregunta ${num} de ${total}</span><span>${Math.round((num - 1) / total * 100)}% completado</span></div>
    <div class="progress-line" style="margin-bottom:20px"><span style="width:${(num - 1) / total * 100}%;background:var(--green)"></span></div>
    <section class="question-card"><span class="pill">${state.area} · ${state.grade}.º grado</span><div class="question-art">${t.emoji}</div><h2>${esc(q.q)}</h2>
    <div class="answer-list ${hasImg ? 'with-img' : ''}">${q.opts.map((opt, i) => {
      let cls = '';
      if (state.locked) cls = i === q.a ? 'correct' : (i === state.selected ? 'wrong' : '');
      return `<button class="answer-option ${cls}" data-answer="${i}" ${state.locked ? 'disabled' : ''}><span class="option-letter">${String.fromCharCode(65 + i)}</span>${hasImg ? slot(q.images[i], 'answer-image', '🖼️', opt) : ''}<span class="answer-text">${esc(opt)}</span></button>`; }).join('')}</div>
    ${state.locked ? `<div class="feedback ${right ? 'good' : 'bad'}">${right ? '🎉 ¡Correcto! ' : '🤔 ¡Casi! '}${esc(q.why)}</div>` : ''}
    <div class="quiz-footer"><span class="empty-note">👀 Mira las imágenes y elige.</span><button class="btn btn-primary" data-action="next-question" ${state.locked ? '' : 'disabled'}>${num === total ? 'Ver resultado 🏁' : 'Siguiente →'}</button></div></section>`;
}

function answer(i) { if (state.locked) return; state.selected = i; state.locked = true; render(); }
function nextQuestion() {
  if (!state.locked) { toast('Elige una respuesta para continuar.'); return; }
  state.answers[state.questionIndex] = state.selected;
  if (state.questionIndex < currentTopic().questions.length - 1) { state.questionIndex++; state.selected = null; state.locked = false; render(); }
  else finishQuiz();
}

function finishQuiz() {
  const t = currentTopic(), score = state.answers.reduce((n, a, i) => n + (a === t.questions[i].a ? 1 : 0), 0), pct = Math.round(score / t.questions.length * 100);
  saved.attempts++; saved.correct += score;
  const key = doneKey(); if (pct >= 60 && !saved.completed.includes(key)) saved.completed.push(key);
  const give = id => { if (!saved.badges.includes(id)) saved.badges.push(id); };
  if (pct >= 60) { give('primer-paso'); give('mente-curiosa'); } if (pct === 100) give('perfecto');
  registrarRacha(pct); state.nuevas = [];
  save(); state.lastResult = { score, total: t.questions.length, pct }; go('resultado');
}

function renderResult() {
  const r = state.lastResult || { score: 0, total: 3, pct: 0 }, ok = r.pct >= 60;
  const titulo = r.pct === 100 ? '¡Excelente trabajo!' : ok ? '¡Buen trabajo!' : '¡Sigue practicando!';
  const detalle = r.pct === 100 ? 'Respondiste todo correctamente.' : ok ? 'Has avanzado en tu misión.' : 'Repasa la lección e inténtalo de nuevo. ¡Tú puedes!';
  // Lectura del resultado en voz alta (todos los grados)
  const lecturaResultado = frases([titulo, detalle, `Correctas al primer intento: ${r.score} de ${r.total}`, `Aciertos: ${r.pct} por ciento`, `Puntos ganados: ${r.points ?? r.score * 10}`,
    ok ? '' : 'Necesitas 60 por ciento o más para completar esta misión', state.nuevas && state.nuevas.length ? 'Nueva insignia: ' + state.nuevas.join(', ') : '']);
  app.innerHTML = `<section class="result-hero"><div class="result-emoji">${r.pct === 100 ? '🏆' : ok ? '🎉' : '💪'}</div><h1>${titulo} ${btnLeer(lecturaResultado, 'Escuchar el resultado')}</h1><p>${detalle}</p></section>
    <div class="result-stats"><div class="stat-card"><strong>${r.score}/${r.total}</strong><span>Correctas al primer intento</span></div><div class="stat-card"><strong>${r.pct}%</strong><span>Aciertos</span></div><div class="stat-card"><strong>+${r.points ?? r.score * 10}</strong><span>Puntos ganados</span></div></div>
    ${ok ? '' : '<p class="empty-note" style="text-align:center">Necesitas 60 % o más para completar esta misión. ¡Inténtalo otra vez!</p>'}
    ${mascota(r.pct === 100 ? '¡Volaste alto! Respondiste todo bien.' : ok ? '¡Muy bien! Completaste la misión. ¿Vamos por la siguiente?' : 'Casi lo logras. Repasa la lección y vuelve a intentarlo. ¡Yo te acompaño!')}
    <section class="panel"><h2 style="margin-top:0">🏅 Tus insignias</h2><p class="empty-note">Llevas ${badgeCount()} de ${badges.length} insignias. ${state.nuevas && state.nuevas.length ? '¡Nueva: ' + state.nuevas.map(esc).join(', ') + '!' : 'Cada misión te acerca a la siguiente.'}</p>
    <div class="button-row"><button class="btn btn-green" data-action="retry">🔄 Intentar otra vez</button><button class="btn btn-primary" data-go="temas">Seguir aprendiendo →</button><button class="btn btn-outline" data-go="progreso">🏆 Mi progreso</button></div></section>`;
}

function renderProgress() {
  const completed = saved.completed.filter(k => k.startsWith(state.grade + '-')).length, total = saved.completed.length, pct = gradePercent(state.grade);
  app.innerHTML = `<div class="hero" style="background:linear-gradient(120deg,#7c5cff,#d94fd0)"><div class="hero-content"><div class="hero-art">🏆 ⭐</div><h1>Mi progreso</h1><p>Mira cuánto has aprendido y sigue avanzando.</p></div></div>
    <div class="section-head"><div><h2>Resumen de aprendizaje</h2><p>Tu avance se guarda en este navegador.</p></div></div>
    <div class="result-stats"><div class="stat-card"><strong>${completed}</strong><span>Temas completados en ${state.grade}.º grado</span></div><div class="stat-card"><strong>${pct}%</strong><span>Progreso del ${state.grade}.º grado</span></div><div class="stat-card"><strong>${badgeCount()}</strong><span>Insignias ganadas</span></div></div>
    <div class="progress-summary"><section class="summary-card"><h3>📊 Progreso por área (${state.grade}.º grado)</h3>${Object.keys(topics).map(a => {
      const list = listFor(state.grade, a), done = list.filter((_, i) => isDone(state.grade, a, i)).length, p = list.length ? Math.round(done / list.length * 100) : 0;
      return `<div class="area-progress"><div class="line-label"><span>${a === 'Geografía' ? '🌎' : '📜'} ${a}</span><span>${p}%</span></div><div class="progress-line"><span style="width:${p}%;background:${a === 'Geografía' ? 'var(--green)' : 'var(--orange)'}"></span></div></div>`; }).join('')}</section>
    <section class="summary-card"><h3>🌟 Tu recorrido</h3><p class="empty-note">${total ? `¡Ya completaste ${total} tema(s) en total! Sigue con el siguiente reto.` : 'Aún no completas temas. Elige un grado, estudia una lección y juega la misión.'}</p>
    <div class="button-row"><button class="btn btn-primary" data-go="inicio">${total ? 'Seguir aprendiendo' : 'Comenzar aventura'}</button><button class="btn btn-light" data-go="insignias">Ver insignias</button></div></section></div>`;
}

/* Insignias: una sola regla para «Mi progreso» y «Mis insignias» */
const badges = [['primer-paso', '🌱', 'Primer paso', 'Completa tu primera misión.'], ['mente-curiosa', '🧭', 'Explorador del saber', 'Consigue 60 % o más en una misión.'], ['perfecto', '🌟', 'Mente brillante', 'Responde bien todas las preguntas.'], ['constante', '🔥', 'Siempre adelante', 'Completa cinco misiones.'], ['geografo', '🌎', 'Pequeño geógrafo', 'Completa una misión de Geografía.'], ['historiador', '📜', 'Detective de la historia', 'Completa una misión de Historia.'],
  ['mapas', '🗺️', 'Explorador de mapas', 'Completa una misión del mapa de Panamá.'], ['racha', '⚡', 'Racha brillante', 'Logra 100 % en tres misiones seguidas.'], ['diez', '🎯', 'Diez misiones', 'Completa diez misiones.'], ['geo-experto', '🏔️', 'Experto en Geografía', 'Completa todas las misiones de Geografía de un grado.'], ['hist-experto', '🏛️', 'Experto en Historia', 'Completa todas las misiones de Historia de un grado.'], ['campeon', '🏆', 'Campeón del grado', 'Completa todas las misiones de un grado.']];
function areaCompleta(g, a) { const l = listFor(g, a); return l.length > 0 && l.every((_, i) => isDone(g, a, i)); }
function algunGrado(fn) { for (let g = 1; g <= 6; g++) if (fn(g)) return true; return false; }
function esMapa(k) { const [g, a, i] = k.split('-'); const t = listFor(Number(g), a)[Number(i)]; return !!(t && t.mapa); }
function earnedOf(id) {
  const c = saved.completed;
  switch (id) {
    case 'constante': return c.length >= 5;
    case 'diez': return c.length >= 10;
    case 'geografo': return c.some(k => k.includes('-Geografía-'));
    case 'historiador': return c.some(k => k.includes('-Historia-'));
    case 'mapas': return c.some(esMapa);
    case 'geo-experto': return algunGrado(g => areaCompleta(g, 'Geografía'));
    case 'hist-experto': return algunGrado(g => areaCompleta(g, 'Historia'));
    case 'campeon': return algunGrado(g => areaCompleta(g, 'Geografía') && areaCompleta(g, 'Historia'));
    default: return saved.badges.includes(id);
  }
}
function badgeCount() { return badges.filter(b => earnedOf(b[0])).length; }
function earnedNames() { return badges.filter(b => earnedOf(b[0])).map(b => b[2]); }
// Racha: misiones seguidas con 100 %
function registrarRacha(pct) {
  saved.racha = pct === 100 ? (saved.racha || 0) + 1 : 0;
  if (saved.racha >= 3 && !saved.badges.includes('racha')) saved.badges.push('racha');
}

function renderBadges() {
  const count = badgeCount();
  app.innerHTML = `<button class="back-btn" data-go="progreso">← Volver a mi progreso</button><div class="section-head" style="margin-top:0"><div><h1 class="page-title">🏅 Mis insignias</h1><p class="page-subtitle">Cada insignia reconoce un logro en tu aventura.</p></div><span class="pill">${count}/${badges.length} logros</span></div>
    <section class="badge-grid">${badges.map(([id, emoji, title, desc]) => { const e = earnedOf(id); return `<article class="badge-card ${e ? 'earned' : ''}"><div class="badge-icon">${emoji}</div><h3>${title}</h3><p>${e ? '¡Insignia obtenida!' : desc}</p></article>`; }).join('')}</section>`;
}

/* ============================================================
   EVENTOS (un solo manejador para toda la página)
   ============================================================ */
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.action === 'leer') { leer(d.texto); return; }
  if (d.action === 'enviar-avance') { b.disabled = true; sincronizar(true).then(() => { const c = conexion(); toast(c && !c.error ? '📤 ¡Avance enviado!' : (c && c.error) || 'No se pudo enviar.'); }); return; }
  if (d.action === 'desconectar') { if (confirm('¿Quieres dejar de enviar tu avance a tu profesor? Se quitará el límite de grado que te asignó.')) { guardarConexion(null); toast('Te desconectaste de tu profesor.'); render(); } return; }
  if (b.id === 'profileBtn') { go('perfil'); return; }
  if (d.perfil !== undefined) { usarPerfil(d.perfil); return; }
  if (d.g) { gameClick(b); return; }
  if (d.bloqueado) { avisoBloqueado(d.bloqueado); return; }
  if (d.grade && gradoBloqueado(d.grade)) { avisoBloqueado(d.grade); return; }
  if (d.grade) state.grade = Number(d.grade);
  if (d.area) { state.area = d.area; go('temas'); return; }
  if (d.topic !== undefined) { state.topicIndex = Number(d.topic); go('leccion'); return; }
  if (d.answer !== undefined) { answer(Number(d.answer)); return; }
  if (d.action === 'start-game') { startGame(); return; }
  if (d.action === 'retry') { currentTopic().games ? startGame() : startQuiz(); return; }
  if (d.action === 'start-quiz') { startQuiz(); return; }
  if (d.action === 'next-question') { nextQuestion(); return; }
  if (d.go) go(d.go);
});
document.addEventListener('submit', e => {
  if (e.target.id === 'formProfesor') { e.preventDefault(); conectarProfesor(document.getElementById('nombreEst').value, document.getElementById('codigoProf').value); return; }
  if (e.target.id !== 'nuevoPerfil') return;
  e.preventDefault(); crearPerfil(document.getElementById('nombrePerfil').value);
});

updateAvatar();
updateProfesorBtn();
render();
sincronizar();
