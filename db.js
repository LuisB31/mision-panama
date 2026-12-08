// ============================================================
// Base de datos de Misión Panamá
// - En Railway (o donde exista DATABASE_URL) se usa PostgreSQL.
// - En un equipo local, sin DATABASE_URL, se usa SQLite (incluido en Node).
// Todas las consultas se escriben con parámetros $1, $2... para ambos motores.
// ============================================================
'use strict';
const path = require('node:path');
const fs = require('node:fs');

async function abrir() {
  if (process.env.DATABASE_URL) return abrirPostgres(process.env.DATABASE_URL);
  return abrirSqlite(process.env.SQLITE_PATH || path.join(__dirname, 'data', 'mision.db'));
}

async function abrirPostgres(url) {
  const { Pool } = require('pg');
  // La red interna de Railway no usa SSL; la conexión pública sí.
  const interna = /\.railway\.internal|localhost|127\.0\.0\.1/.test(url);
  const pool = new Pool({ connectionString: url, ssl: interna ? false : { rejectUnauthorized: false }, max: 5 });
  const db = {
    motor: 'postgres',
    async all(sql, params = []) { return (await pool.query(sql, params)).rows; },
    async get(sql, params = []) { return (await pool.query(sql, params)).rows[0]; },
    async run(sql, params = []) { const r = await pool.query(sql, params); return { cambios: r.rowCount, filas: r.rows }; },
    async cerrar() { await pool.end(); }
  };
  await db.run(`CREATE TABLE IF NOT EXISTS profesores (
    id SERIAL PRIMARY KEY,
    nombre TEXT NOT NULL,
    codigo TEXT NOT NULL UNIQUE,
    clave_hash TEXT NOT NULL,
    creado TEXT NOT NULL)`);
  await crearTablasComunes(db);
  return db;
}

async function abrirSqlite(archivo) {
  const { DatabaseSync } = require('node:sqlite');
  fs.mkdirSync(path.dirname(archivo), { recursive: true });
  const s = new DatabaseSync(archivo);
  s.exec('PRAGMA foreign_keys = ON');
  // SQLite acepta parámetros numerados como ?1, ?2...
  const conv = sql => sql.replace(/\$(\d+)/g, '?$1');
  const db = {
    motor: 'sqlite',
    async all(sql, params = []) { return s.prepare(conv(sql)).all(...params); },
    async get(sql, params = []) { return s.prepare(conv(sql)).get(...params); },
    async run(sql, params = []) {
      if (/\bRETURNING\b/i.test(sql)) { const filas = s.prepare(conv(sql)).all(...params); return { cambios: filas.length, filas }; }
      const r = s.prepare(conv(sql)).run(...params); return { cambios: Number(r.changes), filas: [] };
    },
    async cerrar() { s.close(); }
  };
  await db.run(`CREATE TABLE IF NOT EXISTS profesores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    codigo TEXT NOT NULL UNIQUE,
    clave_hash TEXT NOT NULL,
    creado TEXT NOT NULL)`);
  await crearTablasComunes(db);
  return db;
}

async function crearTablasComunes(db) {
  // Versión 2.1: cada profesor tiene un grado asignado (los estudiantes solo acceden hasta ese grado)
  try { await db.run('ALTER TABLE profesores ADD COLUMN grado INTEGER'); } catch (e) { /* la columna ya existe */ }
  await db.run(`CREATE TABLE IF NOT EXISTS estudiantes (
    id TEXT PRIMARY KEY,
    profesor_id INTEGER NOT NULL REFERENCES profesores(id) ON DELETE CASCADE,
    nombre TEXT NOT NULL,
    nombre_norm TEXT NOT NULL,
    progreso TEXT NOT NULL DEFAULT '{}',
    resumen TEXT NOT NULL DEFAULT '{}',
    creado TEXT NOT NULL,
    actualizado TEXT NOT NULL,
    UNIQUE (profesor_id, nombre_norm))`);
  await db.run(`CREATE TABLE IF NOT EXISTS estudiante_tokens (
    token_hash TEXT PRIMARY KEY,
    estudiante_id TEXT NOT NULL REFERENCES estudiantes(id) ON DELETE CASCADE,
    creado TEXT NOT NULL)`);
}

module.exports = { abrir };
