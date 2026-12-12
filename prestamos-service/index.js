/**
 * ============================================================
 *  MICROSERVICIO DE PRÉSTAMOS
 * ------------------------------------------------------------
 *  Responsabilidad única: registrar préstamos y llevar su
 *  historial.
 *  Base de datos propia e independiente: prestamos.db (SQLite).
 *  Puerto por defecto: 3003
 *
 *  COMUNICACIÓN ENTRE SERVICIOS:
 *  Antes de registrar un préstamo, este servicio consulta vía
 *  HTTP (REST) a:
 *    - Microservicio de Usuarios -> que el usuario exista.
 *    - Microservicio de Libros   -> que el libro exista y esté
 *                                   disponible.
 *  Luego le pide al servicio de Libros que marque el libro
 *  como NO disponible.
 *  Este servicio NUNCA lee las bases de datos de los otros.
 * ============================================================
 */

const express = require('express');
const cors = require('cors');
const Database = require('better-sqlite3');
const path = require('path');

const PORT = process.env.PORT || 3003;

// URLs de los otros microservicios (configurables para Docker)
const USUARIOS_URL = process.env.USUARIOS_URL || 'http://localhost:3001';
const LIBROS_URL = process.env.LIBROS_URL || 'http://localhost:3002';

// ------------------------------------------------------------
// 1. BASE DE DATOS PROPIA DEL SERVICIO
// ------------------------------------------------------------
const db = new Database(path.join(__dirname, 'prestamos.db'));

// Tabla "prestamos". Solo guarda los IDs de usuario y libro
// (referencias lógicas, no claves foráneas físicas, porque
// esos datos viven en otras bases de datos) y una copia de
// los nombres para que el historial sea legible.
db.exec(`
  CREATE TABLE IF NOT EXISTS prestamos (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario_id        INTEGER NOT NULL,
    usuario_nombre    TEXT    NOT NULL,
    libro_id          INTEGER NOT NULL,
    libro_titulo      TEXT    NOT NULL,
    fecha_prestamo    TEXT    NOT NULL DEFAULT (date('now','localtime')),
    fecha_devolucion  TEXT    NOT NULL,          -- fecha límite pactada
    estado            TEXT    NOT NULL DEFAULT 'ACTIVO'  -- ACTIVO | DEVUELTO
  )
`);

// ------------------------------------------------------------
// 2. CONFIGURACIÓN DE EXPRESS
// ------------------------------------------------------------
const app = express();
app.use(cors());
app.use(express.json());

// ------------------------------------------------------------
// 3. FUNCIONES DE COMUNICACIÓN CON OTROS MICROSERVICIOS
// ------------------------------------------------------------

/**
 * Realiza una petición HTTP a otro microservicio.
 * Devuelve { ok, status, data }. Si el servicio está caído,
 * devuelve status 503 (Servicio no disponible).
 * Usa fetch, incluido de forma nativa en Node.js 18+.
 */
async function llamarServicio(url, opciones = {}) {
  try {
    const resp = await fetch(url, {
      headers: { 'Content-Type': 'application/json' },
      ...opciones,
    });
    const data = await resp.json().catch(() => ({}));
    return { ok: resp.ok, status: resp.status, data };
  } catch (err) {
    // No se pudo conectar con el otro servicio
    return { ok: false, status: 503, data: { error: `No se pudo conectar con ${url}` } };
  }
}

// ------------------------------------------------------------
// 4. ENDPOINTS (API REST)
// ------------------------------------------------------------

/** GET /health — estado del servicio */
app.get('/health', (req, res) => {
  res.json({ servicio: 'prestamos', estado: 'activo' });
});

/**
 * POST /prestamos
 * Registra un préstamo luego de validar contra los otros
 * microservicios.
 * Cuerpo esperado: { usuario_id, libro_id, fecha_devolucion }
 */
app.post('/prestamos', async (req, res) => {
  const { usuario_id, libro_id, fecha_devolucion } = req.body;

  // 4.1 Validación de datos de entrada
  if (!usuario_id || !libro_id || !fecha_devolucion) {
    return res.status(400).json({ error: 'usuario_id, libro_id y fecha_devolucion son obligatorios' });
  }
  // Fecha local en formato AAAA-MM-DD (el locale sv-SE usa ese formato)
  const hoy = new Date().toLocaleDateString('sv-SE');
  if (fecha_devolucion < hoy) {
    return res.status(400).json({ error: 'La fecha de devolución no puede ser anterior a hoy' });
  }

  // 4.2 VALIDACIÓN CONTRA EL MICROSERVICIO DE USUARIOS
  const usuario = await llamarServicio(`${USUARIOS_URL}/usuarios/${usuario_id}`);
  if (usuario.status === 404) {
    return res.status(404).json({ error: 'El usuario no existe (validado con el microservicio de Usuarios)' });
  }
  if (!usuario.ok) {
    return res.status(503).json({ error: 'Microservicio de Usuarios no disponible' });
  }

  // 4.3 VALIDACIÓN CONTRA EL MICROSERVICIO DE LIBROS
  const libro = await llamarServicio(`${LIBROS_URL}/libros/${libro_id}`);
  if (libro.status === 404) {
    return res.status(404).json({ error: 'El libro no existe (validado con el microservicio de Libros)' });
  }
  if (!libro.ok) {
    return res.status(503).json({ error: 'Microservicio de Libros no disponible' });
  }
  if (!libro.data.disponible) {
    return res.status(409).json({ error: `El libro "${libro.data.titulo}" no está disponible (ya está prestado)` });
  }

  // 4.4 Se marca el libro como NO disponible en su microservicio
  const actualizacion = await llamarServicio(`${LIBROS_URL}/libros/${libro_id}/disponibilidad`, {
    method: 'PATCH',
    body: JSON.stringify({ disponible: false }),
  });
  if (!actualizacion.ok) {
    return res.status(502).json({ error: 'No se pudo actualizar la disponibilidad del libro' });
  }

  // 4.5 Se registra el préstamo en la base de datos propia
  const resultado = db
    .prepare(`INSERT INTO prestamos (usuario_id, usuario_nombre, libro_id, libro_titulo, fecha_devolucion)
              VALUES (?, ?, ?, ?, ?)`)
    .run(usuario_id, usuario.data.nombre, libro_id, libro.data.titulo, fecha_devolucion);

  const prestamo = db.prepare('SELECT * FROM prestamos WHERE id = ?').get(resultado.lastInsertRowid);
  res.status(201).json(prestamo);
});

/**
 * GET /prestamos
 * Consulta el historial completo de préstamos.
 * Filtro opcional: ?usuario_id=N para ver el historial de un usuario.
 */
app.get('/prestamos', (req, res) => {
  const { usuario_id } = req.query;
  const prestamos = usuario_id
    ? db.prepare('SELECT * FROM prestamos WHERE usuario_id = ? ORDER BY id DESC').all(usuario_id)
    : db.prepare('SELECT * FROM prestamos ORDER BY id DESC').all();
  res.json(prestamos);
});

/**
 * PUT /prestamos/:id/devolver
 * Registra la devolución de un libro (funcionalidad adicional):
 * cambia el estado del préstamo y vuelve a dejar el libro
 * disponible en el microservicio de Libros.
 */
app.put('/prestamos/:id/devolver', async (req, res) => {
  const prestamo = db.prepare('SELECT * FROM prestamos WHERE id = ?').get(req.params.id);
  if (!prestamo) return res.status(404).json({ error: 'Préstamo no encontrado' });
  if (prestamo.estado === 'DEVUELTO') {
    return res.status(409).json({ error: 'Este préstamo ya fue devuelto' });
  }

  // Se avisa al microservicio de Libros que el libro vuelve a estar disponible
  const actualizacion = await llamarServicio(`${LIBROS_URL}/libros/${prestamo.libro_id}/disponibilidad`, {
    method: 'PATCH',
    body: JSON.stringify({ disponible: true }),
  });
  if (!actualizacion.ok) {
    return res.status(502).json({ error: 'No se pudo actualizar la disponibilidad del libro' });
  }

  db.prepare("UPDATE prestamos SET estado = 'DEVUELTO' WHERE id = ?").run(prestamo.id);
  res.json(db.prepare('SELECT * FROM prestamos WHERE id = ?').get(prestamo.id));
});

// ------------------------------------------------------------
// 5. INICIO DEL SERVIDOR
// ------------------------------------------------------------
app.listen(PORT, () => {
  console.log(`✔ Microservicio de Préstamos escuchando en http://localhost:${PORT}`);
  console.log(`  -> Usuarios en ${USUARIOS_URL} | Libros en ${LIBROS_URL}`);
});
