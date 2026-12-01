<div align="center">

Universidad Interamericana de Puerto Rico  
Recinto de Fajardo

**Sabías que PR: README**

William R. Collado  
COMP2053 - Desarrollo Web Full-Stack  
Profesora Milagros Donato Cintrón  
30 de noviembre de 2026

</div>

# Sabías que PR

Desarrollé Sabías que PR para reunir noticias, contenido educativo y participación comunitaria. En Educación, una cuenta regular permite consultar y gestionar publicaciones propias. Ese recorrido conecta el formulario con la API y con los registros del debate (`frontend/debate.js:70`; `backend/src/routes/foro.js:99,125,146,178,222`).

## Acceso

- Sitio público: [Sabías que PR](https://sabiasquepr.com).
- Repositorio del proyecto: [SabiasquePR-Entrega](https://github.com/Wcollado72/SabiasquePR-Entrega).
- El estudiante facilita por canal privado los datos de la cuenta regular de evaluación.

## Documentos

**Tabla 1**  
*Documentos del proyecto*

| Documento | Contenido |
|---|---|
| [Documento Final](Documento-Final.pdf) | Planificación, arquitectura, evidencias y anexos de base de datos. |
| [Manual de Usuario](Manual-de-Usuario.pdf) | Descripción, requisitos, pasos y capturas del recorrido. |
| [Documentación Técnica](Documentacion-Tecnica.pdf) | Estructura, rutas, endpoints, entorno, autenticación y dependencias. |

## Organización

- `frontend/`: páginas, estilos y JavaScript de la interfaz.
- `backend/`: API, validadores, autenticación y acceso PostgreSQL.
- `backend/sql/schema.sql`: script de creación de la base de datos.

La implementación de referencia es `1057e0682bba4bb4dc06135709d9f7e5614960ae`. El servidor recibe los datos del formulario y revisa la sesión y las reglas antes de guardarlos. Las rutas del debate se localizan en `backend/src/routes/foro.js`.

## Referencias

Collado, W. R. (2026b). *Sabías que PR* [Código fuente, implementación 1057e0682bba4bb4dc06135709d9f7e5614960ae].
