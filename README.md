# Misión Panamá

Aplicación web educativa para que estudiantes de 1.º a 6.º grado aprendan Geografía e Historia de Panamá jugando. Incluye un panel para que cada profesor vea el avance de sus estudiantes.

## Qué incluye

- 93 misiones con juegos de clasificar, elegir, ordenar, memoria, encontrar en una ilustración y mapas de Panamá.
- Lectura en voz alta, perfiles de estudiantes, 12 insignias y la mascota Harpi (1.º y 2.º grado).
- **Panel del profesor** (`/profesor.html`): cada profesor entra con su código de 4 números y su clave, y ve el avance de sus estudiantes por grado, sus insignias y las misiones completadas.
- **Conexión del estudiante**: en «Mi profesor» (arriba a la derecha) el estudiante escribe su nombre y el código de su profesor. Es opcional: la aplicación funciona igual sin conectarse. El avance se envía solo después de cada misión.

## Estructura

```
public/        Aplicación (HTML, CSS y JavaScript del navegador)
server.js      Servidor Express: sirve la aplicación y la API
db.js          Base de datos: PostgreSQL (con DATABASE_URL) o SQLite local
```

## Ejecutar en un equipo

Requiere Node.js 22.13 o superior.

```bash
npm install
npm start
```

Abre http://localhost:3000. Sin `DATABASE_URL` se usa SQLite en `data/mision.db` y se crean 3 profesores de prueba; sus códigos y claves quedan en `data/profesores-de-prueba.txt` (la carpeta `data/` no se sube al repositorio).

## Variables de entorno (Railway)

| Variable | Para qué sirve |
|---|---|
| `DATABASE_URL` | Conexión a PostgreSQL. Railway la crea al agregar la base de datos. |
| `PROFESORES` | Lista de profesores en JSON: `[{"nombre":"Miguel","codigo":"1234","clave":"...","grado":6}]`. El grado (1 a 6) limita a sus estudiantes a ese grado y a los anteriores. Se lee al iniciar: crea los profesores nuevos y actualiza nombre y clave de los existentes (por código). |
| `SESSION_SECRET` | Texto largo y secreto para firmar las sesiones de los profesores. |
| `PORT` | Lo define Railway. |

Los códigos y las claves de los profesores **nunca** se guardan en el repositorio.

## API

| Método y ruta | Uso |
|---|---|
| `POST /api/estudiantes/conectar` | `{nombre, codigo}` → conecta al estudiante con su profesor y devuelve un token. |
| `PUT /api/estudiantes/:id/progreso` | Envía el avance (con el token). El servidor une el avance de varios equipos. |
| `POST /api/profesor/login` | `{codigo, clave}` → sesión del profesor (12 horas). |
| `GET /api/profesor/estudiantes` | Lista de estudiantes del profesor con su avance. |
| `DELETE /api/profesor/estudiantes/:id` | Quita a un estudiante de la lista del profesor. |
| `GET /api/salud` | Comprueba que el servidor y la base de datos funcionan. |

Los intentos de conexión y de inicio de sesión están limitados por minuto para evitar que se adivinen los códigos.
