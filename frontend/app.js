/**
 * ============================================================
 *  LÓGICA DEL FRONTEND
 * ------------------------------------------------------------
 *  Consume las APIs REST de los tres microservicios usando
 *  fetch(). Cada microservicio tiene su propia URL base.
 * ============================================================
 */

// URLs base de cada microservicio
const API = {
  usuarios: 'http://localhost:3001',
  libros: 'http://localhost:3002',
  prestamos: 'http://localhost:3003',
};

// ------------------------------------------------------------
// UTILIDADES
// ------------------------------------------------------------

/**
 * Envía una petición a una API y devuelve el JSON.
 * Si la respuesta no es exitosa lanza un Error con el
 * mensaje que devolvió el microservicio.
 */
async function peticion(url, opciones = {}) {
  const resp = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...opciones,
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(data.error || `Error ${resp.status}`);
  return data;
}

/** Muestra un mensaje temporal de éxito o error en pantalla */
function mostrarMensaje(texto, tipo = 'exito') {
  const caja = document.getElementById('mensaje');
  caja.textContent = texto;
  caja.className = `mensaje ${tipo}`;
  clearTimeout(caja._timer);
  caja._timer = setTimeout(() => caja.classList.add('oculto'), 4500);
}

/** Escapa texto para insertarlo de forma segura en el HTML (evita XSS) */
function esc(valor) {
  return String(valor ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

/** Convierte los datos de un formulario en un objeto JS */
function datosFormulario(form) {
  return Object.fromEntries(new FormData(form).entries());
}

// ------------------------------------------------------------
// NAVEGACIÓN ENTRE PESTAÑAS
// ------------------------------------------------------------
document.querySelectorAll('.tab').forEach((boton) => {
  boton.addEventListener('click', () => {
    // Se desactivan todas las pestañas y se activa la elegida
    document.querySelectorAll('.tab').forEach((b) => b.classList.remove('activa'));
    document.querySelectorAll('.panel').forEach((p) => p.classList.remove('activo'));
    boton.classList.add('activa');
    document.getElementById(boton.dataset.tab).classList.add('activo');

    // Al entrar a Préstamos se recargan los selectores
    if (boton.dataset.tab === 'prestamos') cargarSelectores();
  });
});

// ------------------------------------------------------------
// ESTADO DE LOS MICROSERVICIOS (endpoint /health)
// ------------------------------------------------------------
async function verificarServicios() {
  for (const nombre of Object.keys(API)) {
    const indicador = document.getElementById(`estado-${nombre}`);
    try {
      await peticion(`${API[nombre]}/health`);
      indicador.classList.add('activo');
      indicador.classList.remove('caido');
    } catch {
      indicador.classList.add('caido');
      indicador.classList.remove('activo');
    }
  }
}

// ------------------------------------------------------------
// MÓDULO USUARIOS
// ------------------------------------------------------------

/** Consulta y dibuja la tabla de usuarios */
async function cargarUsuarios() {
  try {
    const usuarios = await peticion(`${API.usuarios}/usuarios`);
    document.getElementById('tabla-usuarios').innerHTML = usuarios.length
      ? usuarios.map((u) => `
          <tr><td>${u.id}</td><td>${esc(u.cedula)}</td><td>${esc(u.nombre)}</td>
          <td>${esc(u.correo)}</td><td>${esc(u.telefono || '—')}</td></tr>`).join('')
      : '<tr><td colspan="5" class="vacio">No hay usuarios registrados</td></tr>';
  } catch (e) {
    mostrarMensaje(`Usuarios: ${e.message}`, 'error');
  }
}

/** Envía el formulario de registro de usuario */
document.getElementById('form-usuario').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  try {
    const u = await peticion(`${API.usuarios}/usuarios`, {
      method: 'POST',
      body: JSON.stringify(datosFormulario(ev.target)),
    });
    mostrarMensaje(`Usuario "${u.nombre}" registrado con ID ${u.id}`);
    ev.target.reset();
    cargarUsuarios();
  } catch (e) {
    mostrarMensaje(e.message, 'error');
  }
});

// ------------------------------------------------------------
// MÓDULO LIBROS
// ------------------------------------------------------------

/** Consulta y dibuja el catálogo (todos o solo disponibles) */
async function cargarLibros() {
  const soloDisp = document.getElementById('solo-disponibles').checked;
  try {
    const libros = await peticion(`${API.libros}/libros${soloDisp ? '?disponibles=true' : ''}`);
    document.getElementById('tabla-libros').innerHTML = libros.length
      ? libros.map((l) => `
          <tr><td>${l.id}</td><td>${esc(l.isbn)}</td><td>${esc(l.titulo)}</td>
          <td>${esc(l.autor)}</td><td>${esc(l.anio || '—')}</td>
          <td><span class="badge ${l.disponible ? 'ok' : 'no'}">${l.disponible ? 'Disponible' : 'Prestado'}</span></td></tr>`).join('')
      : '<tr><td colspan="6" class="vacio">No hay libros para mostrar</td></tr>';
  } catch (e) {
    mostrarMensaje(`Libros: ${e.message}`, 'error');
  }
}

document.getElementById('solo-disponibles').addEventListener('change', cargarLibros);

/** Envía el formulario de registro de libro */
document.getElementById('form-libro').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const datos = datosFormulario(ev.target);
  if (datos.anio) datos.anio = Number(datos.anio);
  try {
    const l = await peticion(`${API.libros}/libros`, { method: 'POST', body: JSON.stringify(datos) });
    mostrarMensaje(`Libro "${l.titulo}" registrado con ID ${l.id}`);
    ev.target.reset();
    cargarLibros();
  } catch (e) {
    mostrarMensaje(e.message, 'error');
  }
});

// ------------------------------------------------------------
// MÓDULO PRÉSTAMOS
// ------------------------------------------------------------

/**
 * Llena los selectores de usuario y libro consultando los
 * microservicios de Usuarios y Libros (solo libros disponibles).
 */
async function cargarSelectores() {
  try {
    const [usuarios, libros] = await Promise.all([
      peticion(`${API.usuarios}/usuarios`),
      peticion(`${API.libros}/libros?disponibles=true`),
    ]);
    document.getElementById('select-usuario').innerHTML =
      '<option value="">— Seleccione —</option>' +
      usuarios.map((u) => `<option value="${u.id}">${u.id} · ${esc(u.nombre)}</option>`).join('');
    document.getElementById('select-libro').innerHTML =
      '<option value="">— Seleccione —</option>' +
      libros.map((l) => `<option value="${l.id}">${l.id} · ${esc(l.titulo)}</option>`).join('');
  } catch (e) {
    mostrarMensaje(e.message, 'error');
  }
}

/** Consulta y dibuja el historial de préstamos */
async function cargarPrestamos() {
  try {
    const prestamos = await peticion(`${API.prestamos}/prestamos`);
    document.getElementById('tabla-prestamos').innerHTML = prestamos.length
      ? prestamos.map((p) => `
          <tr><td>${p.id}</td><td>${esc(p.usuario_nombre)}</td><td>${esc(p.libro_titulo)}</td>
          <td>${p.fecha_prestamo}</td><td>${p.fecha_devolucion}</td>
          <td><span class="badge ${p.estado === 'ACTIVO' ? 'activo' : 'ok'}">${p.estado}</span></td>
          <td>${p.estado === 'ACTIVO'
            ? `<button class="mini" onclick="devolver(${p.id})">Devolver</button>` : '—'}</td></tr>`).join('')
      : '<tr><td colspan="7" class="vacio">Aún no hay préstamos</td></tr>';
  } catch (e) {
    mostrarMensaje(`Préstamos: ${e.message}`, 'error');
  }
}

/** Envía el formulario de préstamo (el backend hace las validaciones) */
document.getElementById('form-prestamo').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const datos = datosFormulario(ev.target);
  try {
    const p = await peticion(`${API.prestamos}/prestamos`, {
      method: 'POST',
      body: JSON.stringify({
        usuario_id: Number(datos.usuario_id),
        libro_id: Number(datos.libro_id),
        fecha_devolucion: datos.fecha_devolucion,
      }),
    });
    mostrarMensaje(`Préstamo #${p.id} registrado: "${p.libro_titulo}" para ${p.usuario_nombre}`);
    ev.target.reset();
    cargarPrestamos();
    cargarSelectores(); // el libro prestado ya no aparece como disponible
    cargarLibros();
  } catch (e) {
    mostrarMensaje(e.message, 'error');
  }
});

/** Registra la devolución de un préstamo */
async function devolver(id) {
  try {
    await peticion(`${API.prestamos}/prestamos/${id}/devolver`, { method: 'PUT' });
    mostrarMensaje(`Préstamo #${id} devuelto; el libro vuelve a estar disponible`);
    cargarPrestamos();
    cargarSelectores();
    cargarLibros();
  } catch (e) {
    mostrarMensaje(e.message, 'error');
  }
}

// ------------------------------------------------------------
// CARGA INICIAL
// ------------------------------------------------------------
// La fecha mínima de devolución es hoy
document.querySelector('[name="fecha_devolucion"]').min = new Date().toLocaleDateString('sv-SE');

verificarServicios();
cargarUsuarios();
cargarLibros();
cargarPrestamos();
setInterval(verificarServicios, 10000); // revisa el estado cada 10 s
