// ============================================================
// Servidor de Misión Panamá
// - Sirve la aplicación (carpeta public/).
// - Guarda en la base de datos el avance de los estudiantes conectados a un profesor.
// - Da acceso al panel del profesor con su código y su clave.
// ============================================================
'use strict';
const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');
const { abrir } = require('./db');

const argPuerto = (process.argv.find(a => a.startsWith('--port=')) || '').split('=')[1];
const PUERTO = Number(process.env.PORT) || Number(argPuerto) || 3000;
const SECRETO = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const DURACION_SESION_MS = 12 * 60 * 60 * 1000; // 12 horas

// ---------- Utilidades ----------
const ahora = () => new Date().toISOString();
const sha256 = t => crypto.createHash('sha256').update(t).digest('hex');
const normalizar = n => n.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const limpiarNombre = n => String(n || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 30);

function hashClave(clave) {
  const sal = crypto.randomBytes(16).toString('hex');
  return sal + ':' + crypto.scryptSync(String(clave), sal, 32).toString('hex');
}
function claveCorrecta(clave, guardado) {
  const [sal, hash] = String(guardado).split(':');
  if (!sal || !hash) return false;
  const a = crypto.scryptSync(String(clave), sal, 32), b = Buffer.from(hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function firmar(datos) {
  const cuerpo = Buffer.from(JSON.stringify(datos)).toString('base64url');
  return cuerpo + '.' + crypto.createHmac('sha256', SECRETO).update(cuerpo).digest('base64url');
}
function verificar(token) {
  const [cuerpo, firma] = String(token || '').split('.');
  if (!cuerpo || !firma) return null;
  const esperada = crypto.createHmac('sha256', SECRETO).update(cuerpo).digest('base64url');
  if (firma.length !== esperada.length || !crypto.timingSafeEqual(Buffer.from(firma), Buffer.from(esperada))) return null;
  const datos = JSON.parse(Buffer.from(cuerpo, 'base64url').toString());
  return datos.exp > Date.now() ? datos : null;
}

// Límite de intentos por IP (evita adivinar códigos de 4 dígitos)
function limitador(max, ventanaMs) {
  const intentos = new Map();
  return (req, res, next) => {
    const clave = req.ip, t = Date.now();
    const r = intentos.get(clave) || { n: 0, fin: t + ventanaMs };
    if (t > r.fin) { r.n = 0; r.fin = t + ventanaMs; }
    r.n++; intentos.set(clave, r);
    if (r.n > max) return res.status(429).json({ error: 'Demasiados intentos. Espera un minuto y vuelve a intentarlo.' });
    next();
  };
}

// Valida y une el avance (si el estudiante usa varios equipos, no se pierde nada)
const CLAVE_MISION = /^[1-6]-(Geografía|Historia)-\d{1,3}$/;
function limpiarProgreso(p) {
  p = p && typeof p === 'object' ? p : {};
  const lista = (a, f, max) => Array.isArray(a) ? [...new Set(a.filter(x => typeof x === 'string' && f(x)))].slice(0, max) : [];
  const num = x => Number.isFinite(Number(x)) ? Math.max(0, Math.min(1e6, Math.floor(Number(x)))) : 0;
  return {
    completed: lista(p.completed, x => CLAVE_MISION.test(x), 300),
    badges: lista(p.badges, x => /^[a-z-]{1,30}$/.test(x), 40),
    attempts: num(p.attempts), correct: num(p.correct), racha: num(p.racha)
  };
}
function unirProgreso(a, b) {
  return {
    completed: [...new Set([...a.completed, ...b.completed])],
    badges: [...new Set([...a.badges, ...b.badges])],
    attempts: Math.max(a.attempts, b.attempts), correct: Math.max(a.correct, b.correct), racha: b.racha
  };
}
function limpiarResumen(r) {
  r = r && typeof r === 'object' ? r : {};
  const insignias = Array.isArray(r.insignias) ? r.insignias.filter(x => typeof x === 'string').map(x => x.slice(0, 40)).slice(0, 40) : [];
  return { insignias };
}
const leerJSON = (t, def) => { try { return JSON.parse(t); } catch { return def; } };
// Grado asignado al profesor (1 a 6). Sin grado, sus estudiantes acceden a todos los grados.
const gradoValido = g => { const n = Number(g); return Number.isInteger(n) && n >= 1 && n <= 6 ? n : null; };
// Solo cuentan las misiones del grado del profesor y de los grados anteriores
const hastaGrado = (p, grado) => grado ? { ...p, completed: p.completed.filter(k => Number(k[0]) <= grado) } : p;

// ---------- Profesores ----------
async function cargarProfesores(db) {
  let lista = [];
  if (process.env.PROFESORES) {
    lista = JSON.parse(process.env.PROFESORES);
  } else {
    const hay = await db.get('SELECT COUNT(*) AS n FROM profesores');
    if (Number(hay.n) > 0) return;
    // Sin configuración: se crean 3 profesores de prueba (solo para ensayar en un equipo local)
    const fs = require('node:fs');
    lista = [4, 5, 6].map((g, i) => ({ nombre: `Profesor de prueba ${i + 1}`, grado: g, codigo: String(1000 + crypto.randomInt(9000)), clave: crypto.randomBytes(4).toString('hex') }));
    const archivo = path.join(__dirname, 'data', 'profesores-de-prueba.txt');
    fs.mkdirSync(path.dirname(archivo), { recursive: true });
    fs.writeFileSync(archivo, lista.map(p => `${p.nombre} | grado ${p.grado} | código ${p.codigo} | clave ${p.clave}`).join('\n') + '\n');
    console.log(`Se crearon 3 profesores de prueba. Sus códigos y claves están en ${archivo}`);
  }
  for (const p of lista) {
    const nombre = limpiarNombre(p.nombre), codigo = String(p.codigo || '').trim(), grado = gradoValido(p.grado);
    if (!nombre || !/^\d{4}$/.test(codigo) || !p.clave) { console.warn('Profesor ignorado (revisa nombre, código de 4 dígitos y clave):', nombre || '(sin nombre)'); continue; }
    const existe = await db.get('SELECT id, clave_hash FROM profesores WHERE codigo = $1', [codigo]);
    if (existe) {
      const hash = claveCorrecta(p.clave, existe.clave_hash) ? existe.clave_hash : hashClave(p.clave);
      await db.run('UPDATE profesores SET nombre = $1, clave_hash = $2, grado = $3 WHERE id = $4', [nombre, hash, grado, existe.id]);
    } else {
      await db.run('INSERT INTO profesores (nombre, codigo, clave_hash, creado, grado) VALUES ($1, $2, $3, $4, $5)', [nombre, codigo, hashClave(p.clave), ahora(), grado]);
    }
  }
}

// ---------- Aplicación ----------
async function iniciar() {
  const db = await abrir();
  await cargarProfesores(db);
  if (!process.env.SESSION_SECRET) console.warn('Aviso: falta SESSION_SECRET; las sesiones de los profesores se cerrarán al reiniciar el servidor.');

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));
  app.use((req, res, next) => { res.set('X-Content-Type-Options', 'nosniff'); res.set('Referrer-Policy', 'same-origin'); next(); });
  const api = (fn) => (req, res) => fn(req, res).catch(e => { console.error(e); res.status(500).json({ error: 'Error del servidor. Inténtalo más tarde.' }); });

  app.get('/api/salud', (req, res) => res.json({ ok: true, motor: db.motor }));

  // Estudiante: conectarse con su profesor (nombre + código de 4 dígitos)
  app.post('/api/estudiantes/conectar', limitador(15, 60_000), api(async (req, res) => {
    const nombre = limpiarNombre(req.body.nombre), codigo = String(req.body.codigo || '').trim();
    if (nombre.length < 2) return res.status(400).json({ error: 'Escribe tu nombre (al menos 2 letras).' });
    if (!/^\d{4}$/.test(codigo)) return res.status(400).json({ error: 'El código del profesor tiene 4 números.' });
    const prof = await db.get('SELECT id, nombre, grado FROM profesores WHERE codigo = $1', [codigo]);
    if (!prof) return res.status(404).json({ error: 'No encontramos ese código. Pídeselo otra vez a tu profesor.' });
    const norm = normalizar(nombre);
    let est = await db.get('SELECT id FROM estudiantes WHERE profesor_id = $1 AND nombre_norm = $2', [prof.id, norm]);
    if (!est) {
      est = { id: crypto.randomUUID() };
      await db.run('INSERT INTO estudiantes (id, profesor_id, nombre, nombre_norm, creado, actualizado) VALUES ($1, $2, $3, $4, $5, $6)', [est.id, prof.id, nombre, norm, ahora(), ahora()]);
    }
    const token = crypto.randomBytes(24).toString('base64url');
    await db.run('INSERT INTO estudiante_tokens (token_hash, estudiante_id, creado) VALUES ($1, $2, $3)', [sha256(token), est.id, ahora()]);
    res.json({ id: est.id, token, nombre, profesor: prof.nombre, grado: gradoValido(prof.grado) });
  }));

  // Estudiante: enviar su avance
  app.put('/api/estudiantes/:id/progreso', limitador(120, 60_000), api(async (req, res) => {
    const token = String(req.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const ok = token && await db.get('SELECT estudiante_id FROM estudiante_tokens WHERE token_hash = $1', [sha256(token)]);
    if (!ok || ok.estudiante_id !== req.params.id) return res.status(401).json({ error: 'Conéctate otra vez con tu profesor.' });
    const est = await db.get('SELECT e.progreso, p.nombre AS profesor, p.grado FROM estudiantes e JOIN profesores p ON p.id = e.profesor_id WHERE e.id = $1', [req.params.id]);
    if (!est) return res.status(404).json({ error: 'Tu profesor ya no te tiene en su lista. Conéctate otra vez.' });
    const grado = gradoValido(est.grado);
    const unido = hastaGrado(unirProgreso(limpiarProgreso(leerJSON(est.progreso, {})), limpiarProgreso(req.body.progreso)), grado);
    await db.run('UPDATE estudiantes SET progreso = $1, resumen = $2, actualizado = $3 WHERE id = $4',
      [JSON.stringify(unido), JSON.stringify(limpiarResumen(req.body.resumen)), ahora(), req.params.id]);
    res.json({ progreso: unido, profesor: est.profesor, grado });
  }));

  // Profesor: iniciar sesión con su código y su clave
  app.post('/api/profesor/login', limitador(10, 60_000), api(async (req, res) => {
    const codigo = String(req.body.codigo || '').trim(), clave = String(req.body.clave || '');
    const prof = /^\d{4}$/.test(codigo) && await db.get('SELECT id, nombre, clave_hash FROM profesores WHERE codigo = $1', [codigo]);
    if (!prof || !claveCorrecta(clave, prof.clave_hash)) return res.status(401).json({ error: 'El código o la clave no son correctos.' });
    res.json({ token: firmar({ p: prof.id, exp: Date.now() + DURACION_SESION_MS }), nombre: prof.nombre, codigo });
  }));

  const soloProfesor = async (req, res, next) => {
    const s = verificar(String(req.get('Authorization') || '').replace(/^Bearer\s+/i, ''));
    const prof = s && await db.get('SELECT id, nombre, codigo, grado FROM profesores WHERE id = $1', [s.p]);
    if (!prof) return res.status(401).json({ error: 'Tu sesión terminó. Vuelve a entrar.' });
    req.profesor = prof; next();
  };

  // Profesor: ver a sus estudiantes
  app.get('/api/profesor/estudiantes', (req, res, next) => soloProfesor(req, res, next).catch(next), api(async (req, res) => {
    const filas = await db.all('SELECT id, nombre, progreso, resumen, creado, actualizado FROM estudiantes WHERE profesor_id = $1 ORDER BY nombre', [req.profesor.id]);
    res.json({
      profesor: { nombre: req.profesor.nombre, codigo: req.profesor.codigo, grado: gradoValido(req.profesor.grado) },
      estudiantes: filas.map(f => ({ id: f.id, nombre: f.nombre, creado: f.creado, actualizado: f.actualizado, progreso: leerJSON(f.progreso, {}), resumen: leerJSON(f.resumen, {}) }))
    });
  }));

  // Profesor: quitar a un estudiante de su lista
  app.delete('/api/profesor/estudiantes/:id', (req, res, next) => soloProfesor(req, res, next).catch(next), api(async (req, res) => {
    const r = await db.run('DELETE FROM estudiantes WHERE id = $1 AND profesor_id = $2', [req.params.id, req.profesor.id]);
    res.status(r.cambios ? 204 : 404).end();
  }));

  app.use('/api', (req, res) => res.status(404).json({ error: 'No existe.' }));
  app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));

  app.listen(PUERTO, () => console.log(`Misión Panamá en http://localhost:${PUERTO} (base de datos: ${db.motor})`));
}

iniciar().catch(e => { console.error('No se pudo iniciar el servidor:', e); process.exit(1); });
