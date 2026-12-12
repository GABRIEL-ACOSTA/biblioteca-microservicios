/**
 * ============================================================
 *  MICROSERVICIO DE LIBROS
 * ------------------------------------------------------------
 *  Responsabilidad única: administrar el catálogo de libros
 *  (registrar, consultar y controlar su disponibilidad).
 *  Base de datos propia e independiente: libros.db (SQLite).
 *  Puerto por defecto: 3002
 * ============================================================
 */

const express = require('express');
const cors = require('cors');
const Database = require('better-sqlite3');
const path = require('path');

const PORT = process.env.PORT || 3002;

// ------------------------------------------------------------
// 1. BASE DE DATOS PROPIA DEL SERVICIO
// ------------------------------------------------------------
const db = new Database(path.join(__dirname, 'libros.db'));

// Tabla "libros". El campo "disponible" funciona como booleano:
// 1 = disponible para préstamo, 0 = prestado.
db.exec(`
  CREATE TABLE IF NOT EXISTS libros (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    isbn            TEXT    NOT NULL UNIQUE,
    titulo          TEXT    NOT NULL,
    autor           TEXT    NOT NULL,
    anio            INTEGER,
    categoria       TEXT,
    disponible      INTEGER NOT NULL DEFAULT 1,
    fecha_registro  TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
  )
`);

// ------------------------------------------------------------
// 2. CONFIGURACIÓN DE EXPRESS
// ------------------------------------------------------------
const app = express();
app.use(cors());
app.use(express.json());

/**
 * Convierte el valor numérico de SQLite (0/1) en booleano
 * para que la respuesta JSON sea más clara.
 */
const formatear = (libro) => libro && { ...libro, disponible: libro.disponible === 1 };

// ------------------------------------------------------------
// 3. ENDPOINTS (API REST)
// ------------------------------------------------------------

/** GET /health — estado del servicio */
app.get('/health', (req, res) => {
  res.json({ servicio: 'libros', estado: 'activo' });
});

/**
 * POST /libros
 * Registra un nuevo libro (queda disponible por defecto).
 * Cuerpo esperado: { isbn, titulo, autor, anio?, categoria? }
 */
app.post('/libros', (req, res) => {
  const { isbn, titulo, autor, anio, categoria } = req.body;

  // Validación de campos obligatorios
  if (!isbn || !titulo || !autor) {
    return res.status(400).json({ error: 'Los campos ISBN, título y autor son obligatorios' });
  }

  try {
    const resultado = db
      .prepare('INSERT INTO libros (isbn, titulo, autor, anio, categoria) VALUES (?, ?, ?, ?, ?)')
      .run(isbn.trim(), titulo.trim(), autor.trim(), anio || null, categoria || null);

    const libro = db.prepare('SELECT * FROM libros WHERE id = ?').get(resultado.lastInsertRowid);
    res.status(201).json(formatear(libro));
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(409).json({ error: 'Ya existe un libro con ese ISBN' });
    }
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

/**
 * GET /libros
 * Consulta los libros. Por defecto devuelve todos.
 * Con ?disponibles=true devuelve SOLO los libros disponibles.
 */
app.get('/libros', (req, res) => {
  const soloDisponibles = req.query.disponibles === 'true';
  const sql = soloDisponibles
    ? 'SELECT * FROM libros WHERE disponible = 1 ORDER BY titulo'
    : 'SELECT * FROM libros ORDER BY titulo';
  res.json(db.prepare(sql).all().map(formatear));
});

/**
 * GET /libros/:id
 * Consulta un libro por id. Lo usa el microservicio de
 * Préstamos para validar que el libro exista y esté disponible.
 */
app.get('/libros/:id', (req, res) => {
  const libro = db.prepare('SELECT * FROM libros WHERE id = ?').get(req.params.id);
  if (!libro) {
    return res.status(404).json({ error: 'Libro no encontrado' });
  }
  res.json(formatear(libro));
});

/**
 * PATCH /libros/:id/disponibilidad
 * Cambia la disponibilidad de un libro.
 * Cuerpo esperado: { disponible: true | false }
 * Lo invoca el microservicio de Préstamos al prestar o devolver.
 */
app.patch('/libros/:id/disponibilidad', (req, res) => {
  const { disponible } = req.body;
  if (typeof disponible !== 'boolean') {
    return res.status(400).json({ error: 'El campo "disponible" debe ser true o false' });
  }

  const resultado = db
    .prepare('UPDATE libros SET disponible = ? WHERE id = ?')
    .run(disponible ? 1 : 0, req.params.id);

  if (resultado.changes === 0) {
    return res.status(404).json({ error: 'Libro no encontrado' });
  }
  const libro = db.prepare('SELECT * FROM libros WHERE id = ?').get(req.params.id);
  res.json(formatear(libro));
});

// ------------------------------------------------------------
// 4. INICIO DEL SERVIDOR
// ------------------------------------------------------------
app.listen(PORT, () => {
  console.log(`✔ Microservicio de Libros escuchando en http://localhost:${PORT}`);
});
