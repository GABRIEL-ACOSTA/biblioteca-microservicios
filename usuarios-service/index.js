/**
 * ============================================================
 *  MICROSERVICIO DE USUARIOS
 * ------------------------------------------------------------
 *  Responsabilidad única: administrar los usuarios de la
 *  biblioteca (registrar y consultar).
 *  Base de datos propia e independiente: usuarios.db (SQLite).
 *  Puerto por defecto: 3001
 * ============================================================
 */

// Importamos las dependencias necesarias
const express = require('express');      // Framework para crear la API REST
const cors = require('cors');            // Permite que el frontend (otro origen) consuma la API
const Database = require('better-sqlite3'); // Motor de base de datos SQLite
const path = require('path');

// Puerto configurable por variable de entorno (útil para Docker)
const PORT = process.env.PORT || 3001;

// ------------------------------------------------------------
// 1. CONEXIÓN Y CREACIÓN DE LA BASE DE DATOS PROPIA
// ------------------------------------------------------------
// Cada microservicio tiene su propio archivo de base de datos;
// ningún otro servicio accede directamente a esta tabla.
const db = new Database(path.join(__dirname, 'usuarios.db'));

// Creamos la tabla "usuarios" si todavía no existe
db.exec(`
  CREATE TABLE IF NOT EXISTS usuarios (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    cedula         TEXT    NOT NULL UNIQUE,   -- identificación única
    nombre         TEXT    NOT NULL,
    correo         TEXT    NOT NULL UNIQUE,
    telefono       TEXT,
    fecha_registro TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
  )
`);

// ------------------------------------------------------------
// 2. CONFIGURACIÓN DE EXPRESS
// ------------------------------------------------------------
const app = express();
app.use(cors());          // Habilita CORS para el frontend
app.use(express.json());  // Permite recibir cuerpos JSON en las peticiones

// ------------------------------------------------------------
// 3. ENDPOINTS (API REST)
// ------------------------------------------------------------

/**
 * GET /health
 * Verifica que el servicio esté activo (usado para monitoreo).
 */
app.get('/health', (req, res) => {
  res.json({ servicio: 'usuarios', estado: 'activo' });
});

/**
 * POST /usuarios
 * Registra un nuevo usuario.
 * Cuerpo esperado: { cedula, nombre, correo, telefono? }
 */
app.post('/usuarios', (req, res) => {
  const { cedula, nombre, correo, telefono } = req.body;

  // Validación de campos obligatorios
  if (!cedula || !nombre || !correo) {
    return res.status(400).json({ error: 'Los campos cédula, nombre y correo son obligatorios' });
  }

  // Validación simple del formato de la cédula ecuatoriana (10 dígitos)
  if (!/^\d{10}$/.test(cedula)) {
    return res.status(400).json({ error: 'La cédula debe tener 10 dígitos numéricos' });
  }

  try {
    // Usamos consultas preparadas para evitar inyección SQL
    const resultado = db
      .prepare('INSERT INTO usuarios (cedula, nombre, correo, telefono) VALUES (?, ?, ?, ?)')
      .run(cedula, nombre.trim(), correo.trim(), telefono || null);

    // Devolvemos el usuario recién creado con código 201 (Created)
    const usuario = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(resultado.lastInsertRowid);
    res.status(201).json(usuario);
  } catch (err) {
    // Error por cédula o correo duplicado (restricción UNIQUE)
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(409).json({ error: 'Ya existe un usuario con esa cédula o correo' });
    }
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

/**
 * GET /usuarios
 * Consulta todos los usuarios registrados.
 */
app.get('/usuarios', (req, res) => {
  const usuarios = db.prepare('SELECT * FROM usuarios ORDER BY id DESC').all();
  res.json(usuarios);
});

/**
 * GET /usuarios/:id
 * Consulta un usuario por su id.
 * Este endpoint es el que usa el microservicio de Préstamos
 * para validar que el usuario exista.
 */
app.get('/usuarios/:id', (req, res) => {
  const usuario = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(req.params.id);
  if (!usuario) {
    return res.status(404).json({ error: 'Usuario no encontrado' });
  }
  res.json(usuario);
});

// ------------------------------------------------------------
// 4. INICIO DEL SERVIDOR
// ------------------------------------------------------------
app.listen(PORT, () => {
  console.log(`✔ Microservicio de Usuarios escuchando en http://localhost:${PORT}`);
});
