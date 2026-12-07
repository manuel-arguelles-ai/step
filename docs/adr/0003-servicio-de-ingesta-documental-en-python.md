# 0003 · Servicio de ingesta documental en Python como tercer servicio

- **Estado:** aceptada
- **Fecha:** 2026-11-27
- **Decide:** Manuel Argüelles
- **Enmienda:** ADR 0001 (pasa de dos a tres servicios) y ADR 0002 (Python solo en este servicio)
- **Relacionadas:** matriz de decisiones D21, D23 y D24

## Contexto y problema

El RAG responde con las políticas de la institución, y esos documentos llegan en formatos mixtos: a veces PDF
nativo, con texto seleccionable, y a veces PDF escaneado, que es una imagen. Hace falta extraer bloques de texto
de forma fiable, aplicar OCR cuando no hay texto, no procesar dos veces el mismo documento y registrar hasta cuándo
es vigente cada política.

Las mejores herramientas para esto están en Python. El resto del sistema (portal y LMS simulado) es TypeScript,
y no conviene mezclar los lenguajes dentro de un mismo servicio.

## Factores de decisión

1. Robustez ante PDF nativos y escaneados.
2. Idempotencia: el mismo archivo no debe generar fragmentos duplicados.
3. Metadatos de vigencia para poder citar y declarar «esta política ya no rige».
4. Mantener el portal y el LMS en TypeScript, sin mezclar lenguajes dentro de un servicio.
5. Disco y tiempo limitados.

## Opciones consideradas

- **A. Ingesta en TypeScript dentro de `step`:** sin servicio extra, pero con herramientas más débiles para PDF y OCR.
- **B. Servicio de ingesta en Python separado (elegida):** PyMuPDF para bloques de PDF nativos, Tesseract para OCR,
  SHA-256 por documento.
- **C. Docling o Unstructured en Python:** más potentes con documentos complejos, pero pesados (suelen traer modelos de
  aprendizaje automático de varios GB, sin verificar aquí) y con el disco limitado. Quedan nombrados para más adelante.
- **D. Solo Markdown:** no demuestra procesamiento documental.

## Decisión

Se adopta la **opción B**:

1. Un tercer servicio, `services/ingesta`, en **Python**, con su propio entorno (una versión estable de Python
   gestionada con `uv`; el Python del sistema es 3.15 y puede no tener paquetes precompilados).
2. **SHA-256** de cada documento: si ya existe, no se reprocesa; si cambia, se crea una versión nueva.
3. **PDF nativos:** extracción por bloques con PyMuPDF. **Escaneados:** OCR con Tesseract en español.
4. **Metadatos de vigencia** por documento y por fragmento (desde y hasta).
5. El servicio también **fragmenta y calcula los embeddings**, porque dependen de los bloques que extrae. Usa el mismo
   modelo de embeddings y la misma normalización que la consulta en `step`; el modelo y la dimensión se guardan
   como metadatos.
6. Escribe en Postgres con un **rol propio** que solo puede modificar las tablas de documentos y fragmentos. `step` los
   lee con su rol de aplicación sujeto a RLS.
7. Las pruebas del servicio usan `pytest`, y el CI ejecuta un job de Node y otro de Python.

## Consecuencias

**Positivas**
- La ingesta es robusta frente a los dos tipos de PDF y repetible: mismo documento, mismo resultado.
- Python queda aislado en un servicio y el resto sigue en TypeScript.

**Negativas y riesgos**
- Tercer servicio que construir, probar y desplegar, y una segunda cadena de herramientas (Python).
- **Tesseract** está instalado en el equipo pero solo con datos de inglés: falta el idioma español (`spa`).
- **PyMuPDF** no está instalado, y su licencia es AGPL (conocimiento general, a verificar): para un demo privado no
  es un problema, pero si el proyecto se distribuyera habría que revisarla o cambiar a una librería de licencia permisiva.
- Los embeddings de ingesta y de consulta deben coincidir; una diferencia silenciosa degrada la recuperación.

**Hipótesis no verificada:** que los documentos reales de una institución lleguen realmente en ambos formatos. Es lo
habitual, pero no se ha comprobado con ninguna institución concreta.
