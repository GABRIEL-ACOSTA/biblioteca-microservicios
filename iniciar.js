/**
 * Script de arranque: levanta los 3 microservicios y el frontend
 * con un solo comando (npm start). Cada uno corre como un proceso
 * independiente, tal como exige la arquitectura de microservicios.
 */
const { spawn } = require('child_process');
const path = require('path');

const procesos = [
  { nombre: 'usuarios ', carpeta: 'usuarios-service', archivo: 'index.js' },
  { nombre: 'libros   ', carpeta: 'libros-service', archivo: 'index.js' },
  { nombre: 'prestamos', carpeta: 'prestamos-service', archivo: 'index.js' },
  { nombre: 'frontend ', carpeta: 'frontend', archivo: 'server.js' },
];

for (const p of procesos) {
  const hijo = spawn(process.execPath, [p.archivo], { cwd: path.join(__dirname, p.carpeta) });
  // Prefijamos cada línea de log con el nombre del servicio
  const log = (d) => d.toString().trim().split('\n').forEach((l) => console.log(`[${p.nombre}] ${l}`));
  hijo.stdout.on('data', log);
  hijo.stderr.on('data', log);
}
