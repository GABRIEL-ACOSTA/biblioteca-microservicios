# 📚 Biblioteca Digital — Arquitectura de Microservicios

Aplicación web para gestionar una biblioteca, construida con **tres microservicios independientes** (Usuarios, Libros y Préstamos), cada uno con **su propia base de datos SQLite**, y un **frontend web** que consume sus APIs REST.

## Arquitectura

```
                 ┌───────────────────────┐
                 │  Frontend (HTML/JS)   │  :3000
                 └───────────┬───────────┘
          HTTP/REST          │            HTTP/REST
     ┌───────────────────────┼───────────────────────┐
     ▼                       ▼                       ▼
┌──────────┐          ┌────────────┐          ┌──────────┐
│ Usuarios │  :3001   │ Préstamos  │  :3003   │  Libros  │  :3002
│ usuarios │◄─────────│ prestamos  │─────────►│  libros  │
│   .db    │ valida   │    .db     │ valida y │   .db    │
└──────────┘ usuario  └────────────┘ actualiza└──────────┘
```

## Tecnologías
- **Backend:** Node.js 18+, Express, better-sqlite3
- **Frontend:** HTML5, CSS3, JavaScript (fetch API)
- **Comunicación:** REST/JSON sobre HTTP

## Instalación y ejecución

```bash
# 1. Instalar dependencias de los 4 módulos
npm run instalar

# 2. Levantar los 3 microservicios y el frontend
npm start
```

Abrir **http://localhost:3000** en el navegador.

También se puede levantar cada servicio por separado: `cd usuarios-service && npm start`.

## Endpoints

| Servicio  | Método | Ruta                               | Descripción                               |
|-----------|--------|------------------------------------|-------------------------------------------|
| Usuarios  | POST   | `/usuarios`                        | Registrar usuario                         |
| Usuarios  | GET    | `/usuarios`                        | Consultar usuarios registrados            |
| Usuarios  | GET    | `/usuarios/:id`                    | Consultar un usuario (lo usa Préstamos)   |
| Libros    | POST   | `/libros`                          | Registrar libro                           |
| Libros    | GET    | `/libros?disponibles=true`         | Consultar libros (disponibles)            |
| Libros    | GET    | `/libros/:id`                      | Consultar un libro (lo usa Préstamos)     |
| Libros    | PATCH  | `/libros/:id/disponibilidad`       | Cambiar disponibilidad                    |
| Préstamos | POST   | `/prestamos`                       | Registrar préstamo (valida Usuarios/Libros) |
| Préstamos | GET    | `/prestamos`                       | Historial de préstamos                    |
| Préstamos | PUT    | `/prestamos/:id/devolver`          | Registrar devolución                      |

Todos los servicios exponen además `GET /health`.

## Estructura del proyecto

```
biblioteca-microservicios/
├── usuarios-service/   index.js · package.json   (BD: usuarios.db)
├── libros-service/     index.js · package.json   (BD: libros.db)
├── prestamos-service/  index.js · package.json   (BD: prestamos.db)
├── frontend/           index.html · app.js · styles.css · server.js
├── iniciar.js          arranca todo con "npm start"
└── package.json
```
