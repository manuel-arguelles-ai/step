# Recorridos del código

Cinco recorridos guiados por los procesos de STEP, en formato [CodeTour](https://aka.ms/codetour-schema):

| Recorrido | Pasos | Qué sigue |
|---|---|---|
| `consulta-de-un-padre.tour` | 14 | Del chat a la respuesta: sesión, enrutador, bucle del agente, herramienta, LMS, cifras y rastro |
| `justificacion-de-una-falta.tour` | 14 | Propuesta del agente, confirmación del padre, idempotencia, LMS y decisión de secretaría |
| `login-y-puerta-de-pruebas.tour` | 14 | Google con Auth.js, identidad → apoderado y la puerta de pruebas (D41) |
| `ingesta-y-busqueda-de-politicas.tour` | 14 | Ingesta en Python, tablas con vectores, `buscar_hibrido` (RRF) y la cita en el chat |
| `seguridad-por-capas.tour` | 14 | Roles y RLS, contexto por transacción, puerta, esquemas estrictos, LMS y redacción de trazas |

Las rutas son relativas a la raíz del repositorio. Cada paso trae un `pattern` (una línea característica) además del número de
línea: si el archivo cambia, el paso se reubica solo.

## Cómo abrirlos

**En VS Code:** instala la extensión CodeTour (`vsls-contrib.codetour`), abre la raíz del repositorio y elige un recorrido en el
panel «CodeTour» del explorador. La carpeta `.tours/` debe estar en la raíz.

**En el explorador local vsc-foquito:** con los recorridos dentro del repositorio basta con abrirlo; si están en otra carpeta, pásala
con `--recorridos`:

```bash
python3 vsc_foquito.py <ruta-del-repo> --recorridos <carpeta-con-los-.tour>
```

Luego pulsa «Recorridos» en la cabecera. Flechas ← → para avanzar, y el enlace `#recorrido=<id>&paso=<n>` abre un paso concreto.
