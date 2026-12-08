/* ============================================================
   PANEL DEL PROFESOR
   El profesor entra con su código de 4 números y su clave, y ve el avance
   de los estudiantes que se conectaron con ese código.
   ============================================================ */
const panel = document.getElementById('panel');
const AREAS = ['Geografía', 'Historia'];
const SESION_KEY = 'misionPanamaSesionProfesor';
let datos = null, abiertos = new Set(), refresco = null;

function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function toast(msg) { const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2600); }
// Mismo orden de misiones que usa la aplicación del estudiante
function listFor(g, a) { return [...((WORD[g] || {})[a] || []), ...(g === 2 ? topics2[a] : [])]; }
function sesion() { try { return JSON.parse(sessionStorage.getItem(SESION_KEY)); } catch (e) { return null; } }
function guardarSesion(s) { try { s ? sessionStorage.setItem(SESION_KEY, JSON.stringify(s)) : sessionStorage.removeItem(SESION_KEY); } catch (e) { } }

async function api(ruta, opciones = {}) {
  const s = sesion();
  const r = await fetch(ruta, { ...opciones, headers: { 'Content-Type': 'application/json', ...(s ? { Authorization: 'Bearer ' + s.token } : {}), ...(opciones.headers || {}) } });
  const d = r.status === 204 ? {} : await r.json().catch(() => ({}));
  if (r.status === 401 && s) { guardarSesion(null); mostrarLogin('Tu sesión terminó. Vuelve a entrar.'); throw new Error('sesión'); }
  if (!r.ok) throw new Error(d.error || 'No se pudo conectar con el servidor.');
  return d;
}

// ---------- Cálculos de avance ----------
// Grados que ve el profesor: el que tiene asignado y los anteriores (versión 2.1)
function gradosVisibles() { const g = datos && datos.profesor.grado; return Array.from({ length: g || 6 }, (_, i) => i + 1); }
function avanceGrado(est, g) {
  const hechas = new Set(est.progreso.completed || []);
  let total = 0, listas = 0;
  for (const a of AREAS) listFor(g, a).forEach((_, i) => { total++; if (hechas.has(`${g}-${a}-${i}`)) listas++; });
  return { listas, total, pct: total ? Math.round(listas / total * 100) : 0 };
}
function hace(iso) {
  if (!iso) return '—';
  const min = Math.round((Date.now() - new Date(iso)) / 60000);
  if (min < 1) return 'hace un momento';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60); if (h < 24) return `hace ${h} h`;
  return new Date(iso).toLocaleDateString('es-PA', { day: 'numeric', month: 'short', year: 'numeric' });
}

// ---------- Pantallas ----------
function mostrarLogin(aviso, codigo = '') {
  clearInterval(refresco);
  document.getElementById('salirBtn').hidden = true;
  document.getElementById('profNombre').textContent = 'Panel del profesor';
  panel.innerHTML = `<div class="panel" style="max-width:640px;margin:0 auto"><span class="pill">PANEL DEL PROFESOR</span>
    <h1 class="page-title">Entrar al panel</h1>
    <p class="page-subtitle">Escribe tu código de 4 números y tu clave. Tus estudiantes usan el mismo código para conectarse contigo, pero la clave es solo tuya.</p>
    ${aviso ? `<p class="aviso-error">⚠️ ${esc(aviso)}</p>` : ''}
    <form id="loginForm" class="form-profe">
      <label>Código del profesor<input id="codigo" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="username" required placeholder="0000" value="${esc(codigo)}"></label>
      <label>Clave<input id="clave" type="password" autocomplete="current-password" required></label>
      <button class="btn btn-green" type="submit">Entrar</button>
    </form></div>`;
  document.getElementById(codigo ? 'clave' : 'codigo').focus();
}

function mostrarPanel() {
  const { profesor, estudiantes } = datos;
  document.getElementById('profNombre').textContent = '👩‍🏫 ' + profesor.nombre + (profesor.grado ? ` · ${profesor.grado}.º grado` : '');
  document.getElementById('salirBtn').hidden = false;
  const conAvance = estudiantes.filter(e => (e.progreso.completed || []).length);
  const promedio = estudiantes.length ? Math.round(estudiantes.reduce((n, e) => n + (e.progreso.completed || []).length, 0) / estudiantes.length) : 0;
  const activosHoy = estudiantes.filter(e => Date.now() - new Date(e.actualizado) < 86400000).length;

  panel.innerHTML = `
    <div class="section-head" style="margin-top:0"><div><h1 class="page-title">Avance de mis estudiantes</h1>
      <p class="page-subtitle" style="margin:0">Código para tus estudiantes: <b style="font-size:22px;letter-spacing:.1em">${esc(profesor.codigo)}</b>. Ellos lo escriben en «Mi profesor», arriba a la derecha de la aplicación.${profesor.grado ? ` Grado asignado: <b>${profesor.grado}.º</b>; tus estudiantes pueden jugar ese grado y los anteriores, y los grados superiores les aparecen con candado.` : ''}</p></div>
      <button class="btn btn-light" id="actualizarBtn">🔄 Actualizar</button></div>
    <div class="result-stats">
      <div class="stat-card"><strong>${estudiantes.length}</strong><span>Estudiantes conectados</span></div>
      <div class="stat-card"><strong>${promedio}</strong><span>Misiones completadas en promedio</span></div>
      <div class="stat-card"><strong>${activosHoy}</strong><span>Activos en las últimas 24 horas</span></div>
    </div>
    ${estudiantes.length ? `<div class="tabla-wrap"><table class="tabla">
      <thead><tr><th>Estudiante</th>${gradosVisibles().map(g => `<th>${g}.º</th>`).join('')}<th>Misiones</th><th>Insignias</th><th>Última actividad</th><th></th></tr></thead>
      <tbody>${estudiantes.map(filaEstudiante).join('')}</tbody></table></div>`
      : `<div class="panel"><h2 style="margin-top:0">Todavía no hay estudiantes</h2><p class="empty-note">Comparte el código <b>${esc(profesor.codigo)}</b> con tu grupo. Cuando un estudiante se conecte y termine una misión, aparecerá aquí.</p></div>`}
    <p class="empty-note" style="color:#dbe5ff">${conAvance.length} de ${estudiantes.length} estudiantes ya completaron al menos una misión. La lista se actualiza sola cada 30 segundos.</p>`;
}

function filaEstudiante(e) {
  const total = (e.progreso.completed || []).length, insignias = (e.resumen.insignias || []);
  const celdas = gradosVisibles().map(g => { const a = avanceGrado(e, g);
    return `<td title="${a.listas} de ${a.total} misiones"><span class="pct">${a.pct}%</span><div class="barra"><span style="width:${a.pct}%"></span></div></td>`; }).join('');
  const abierto = abiertos.has(e.id);
  return `<tr><td><b>${esc(e.nombre)}</b></td>${celdas}<td>${total}</td><td>${insignias.length}</td><td>${hace(e.actualizado)}</td>
    <td style="white-space:nowrap"><button class="btn btn-light" data-ver="${esc(e.id)}" aria-expanded="${abierto}">${abierto ? 'Ocultar' : 'Ver detalle'}</button></td></tr>
    ${abierto ? `<tr><td colspan="${gradosVisibles().length + 5}">${detalle(e)}</td></tr>` : ''}`;
}

function detalle(e) {
  const hechas = new Set(e.progreso.completed || []);
  const grados = gradosVisibles().filter(g => AREAS.some(a => listFor(g, a).some((_, i) => hechas.has(`${g}-${a}-${i}`))));
  const insignias = e.resumen.insignias || [];
  return `<div><b>Insignias:</b> ${insignias.length ? insignias.map(n => `<span class="chip-insignia">${esc(n)}</span>`).join('') : 'todavía ninguna.'}</div>
    ${grados.length ? `<div class="detalle-grado">${grados.map(g => AREAS.map(a => {
      const lista = listFor(g, a); const n = lista.filter((_, i) => hechas.has(`${g}-${a}-${i}`)).length;
      return `<section><h4>${g}.º grado · ${a} (${n}/${lista.length})</h4><ul>${lista.map((t, i) => `<li>${hechas.has(`${g}-${a}-${i}`) ? '✅' : '⬜'} ${esc(t.title)}</li>`).join('')}</ul></section>`;
    }).join('')).join('')}</div>` : '<p class="empty-note">Todavía no ha completado misiones.</p>'}
    <div class="button-row" style="margin-top:10px"><button class="btn btn-light" data-quitar="${esc(e.id)}" data-nombre="${esc(e.nombre)}">🗑️ Quitar de mi lista</button></div>`;
}

// ---------- Acciones ----------
async function cargar(silencioso) {
  try { datos = await api('/api/profesor/estudiantes'); mostrarPanel(); }
  catch (e) { if (e.message !== 'sesión' && !silencioso) toast(e.message); }
}
function empezarRefresco() { clearInterval(refresco); refresco = setInterval(() => cargar(true), 30000); }

document.addEventListener('submit', async ev => {
  if (ev.target.id !== 'loginForm') return;
  ev.preventDefault();
  const boton = ev.target.querySelector('button'); boton.disabled = true;
  try {
    const r = await api('/api/profesor/login', { method: 'POST', body: JSON.stringify({ codigo: document.getElementById('codigo').value, clave: document.getElementById('clave').value }) });
    guardarSesion(r); await cargar(); empezarRefresco();
  } catch (e) { mostrarLogin(e.message, document.getElementById('codigo').value); }
});

document.addEventListener('click', async ev => {
  const b = ev.target.closest('button'); if (!b) return;
  if (b.id === 'salirBtn') { guardarSesion(null); datos = null; mostrarLogin(); return; }
  if (b.id === 'actualizarBtn') { await cargar(); toast('Lista actualizada.'); return; }
  if (b.dataset.ver) { abiertos.has(b.dataset.ver) ? abiertos.delete(b.dataset.ver) : abiertos.add(b.dataset.ver); mostrarPanel(); return; }
  if (b.dataset.quitar) {
    if (!confirm(`¿Quitar a ${b.dataset.nombre} de tu lista? Se borrará su avance del panel. Si vuelve a conectarse, aparecerá otra vez.`)) return;
    try { await api('/api/profesor/estudiantes/' + encodeURIComponent(b.dataset.quitar), { method: 'DELETE' }); toast('Estudiante quitado.'); await cargar(); }
    catch (e) { if (e.message !== 'sesión') toast(e.message); }
  }
});

if (sesion()) { cargar().then(empezarRefresco); } else { mostrarLogin(); }
