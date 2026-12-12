/**
 * Servidor estático mínimo para el frontend (puerto 3000).
 * Solo entrega los archivos HTML, CSS y JS; toda la lógica de
 * datos vive en los microservicios.
 */
const express = require('express');
const path = require('path');

const PORT = process.env.PORT || 3000;
const app = express();

// Sirve index.html, styles.css y app.js desde esta carpeta
app.use(express.static(path.join(__dirname)));

app.listen(PORT, () => {
  console.log(`✔ Frontend disponible en http://localhost:${PORT}`);
});
