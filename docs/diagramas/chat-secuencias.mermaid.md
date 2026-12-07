# Secuencias del chat de STEP

Las mismas tres secuencias de los diagramas interactivos (`chat-consulta`, `chat-justificacion`, `chat-politica`), en Mermaid para que GitHub las dibuje. Todos los datos de STEP son simulados. Cada participante y cada mensaje existe en el código.

## 1. Consulta: asistencia y promedio

```mermaid
sequenceDiagram
    autonumber
    actor Padre
    participant Portal as Portal (ruta de chat y contexto)
    participant LMS as LMS simulado
    participant Tools as Herramientas (crearHerramientas)
    participant Agente as Agente (ejecutarAgente)
    participant Jev as Jev (enrutador)
    participant Cola as Cola (fetchConCola)
    participant Modelo as DeepSeek (Groq de respaldo)
    participant Rastro as decision_log y traza MLflow

    Padre->>Portal: POST /api/chat
    Note over Portal: Sesión, CSRF, rol, límite de 20 turnos por minuto y cuerpo con Zod
    Portal->>LMS: hijosDeApoderado (contextoDesdeSesion)
    LMS-->>Portal: hijos del padre
    Note over Portal: Hijos de la sesión cruzados con los vínculos bajo RLS y un trace_id nuevo
    Portal->>Agente: ejecutarAgente
    Agente->>Jev: enrutar(pregunta redactada)
    Jev-->>Agente: intención (0,8 o más) o modo modelo
    Agente-)Rastro: evento ruteo
    Agente->>Cola: generateText con herramientas acotadas
    Cola->>Modelo: POST con ritmo por proveedor
    Modelo-->>Agente: tool-call consultar_asistencia
    Agente->>Tools: consultar_asistencia
    Tools->>LMS: GET asistencia
    LMS-->>Tools: registros
    Tools-->>Agente: cifras calculadas por el sistema
    Agente->>Tools: consultar_notas
    Tools->>LMS: GET notas
    LMS-->>Tools: notas
    Tools-->>Agente: promedios
    Agente-)Rastro: evento herramienta
    Agente->>Cola: 2.ª llamada al modelo
    Cola->>Modelo: POST con ritmo por proveedor
    Modelo-->>Agente: texto final
    Note over Agente: verificarCifras, verificarDerivacion y fechas legibles
    Agente-->>Portal: texto verificado
    Agente-)Rastro: eventos del modelo y fin de la traza
    Portal-->>Padre: pasos en vivo y texto al cerrar el bucle

    rect rgb(255, 244, 224)
    Note over Tools,Agente: Variante con dos hijos y sin nombre
    Tools-->>Agente: necesitaAclaracion con las opciones
    Agente-->>Portal: data-aclaracion
    Portal-->>Padre: ¿De cuál hijo?
    Padre->>Portal: De Ana (turno nuevo)
    end
```

## 2. Justificar una falta

```mermaid
sequenceDiagram
    autonumber
    actor Padre
    participant Portal as Portal (rutas de API)
    participant Agente as Agente (ejecutarAgente)
    participant Modelo as DeepSeek (Groq de respaldo)
    participant Tools as Herramientas
    participant LMS as LMS simulado
    participant PG as Postgres (RLS y decision_log)
    actor Sec as Secretaría

    rect rgb(232, 245, 243)
    Note over Padre,PG: El agente propone y no escribe nada
    Padre->>Portal: POST /api/chat
    Portal->>Agente: ejecutarAgente
    Agente->>Modelo: generateText
    Modelo-->>Agente: tool-call solicitar_justificacion
    Agente->>Tools: solicitar_justificacion
    Tools->>LMS: GET asistencia del día
    LMS-->>Tools: estado falta
    Tools->>PG: justificacionesDe (solo lectura)
    PG-->>Tools: sin solicitud abierta
    Tools-->>Agente: propuesta con enviado false
    Agente->>Modelo: 2.ª llamada
    Modelo-->>Agente: texto
    Agente-->>Portal: texto y propuesta
    Portal-->>Padre: data-propuesta (tarjeta)
    end

    rect rgb(255, 244, 224)
    Note over Padre,PG: El padre confirma con un clic
    Padre->>Portal: POST /api/solicitudes/justificacion (confirmado y clave de idempotencia)
    Note over Portal: Sesión, CSRF, Zod estricto e idempotencia con huella del contenido
    Portal->>PG: vínculo del alumno bajo RLS
    Portal->>LMS: POST justificación
    LMS-->>Portal: pendiente con id
    Portal->>PG: INSERT solicitud pendiente
    Portal-)PG: decision_log solicitud_creada (confirmada por el apoderado)
    Portal-->>Padre: 201 pendiente
    end

    rect rgb(253, 236, 239)
    Note over Sec,PG: Una persona decide, nunca el agente
    Sec->>Portal: POST /api/secretaria/justificaciones/id (decisión y comentario)
    Portal->>PG: FOR UPDATE y sigue pendiente
    Portal->>LMS: PATCH decisión
    LMS-->>Portal: falta justificada
    Portal-)PG: decision_log decision_secretaria
    Portal-->>Sec: 200 aprobada
    end

    Padre->>Portal: GET /api/solicitudes
    Portal->>PG: solicitudes con RLS
    Portal->>LMS: justificaciones (comentario)
    Portal-->>Padre: aprobada con comentario
```

## 3. Pregunta de política

```mermaid
sequenceDiagram
    autonumber
    actor Padre
    participant Portal as Portal (ruta de chat)
    participant Jev as Jev (enrutador)
    participant Agente as Agente (ejecutarAgente)
    participant Modelo as DeepSeek (agente y reranker)
    participant Tools as Herramientas (recuperador)
    participant Emb as Ollama (bge-m3)
    participant PG as Postgres (buscar_hibrido)
    participant Rastro as decision_log

    Padre->>Portal: POST /api/chat
    Portal->>Agente: ejecutarAgente
    Agente->>Jev: enrutar(pregunta redactada)
    Jev-->>Agente: intención políticas (0,8 o más)
    Agente-)Rastro: evento ruteo
    Agente->>Modelo: generateText con buscar_politicas activa
    Modelo-->>Agente: tool-call buscar_politicas

    rect rgb(232, 245, 243)
    Note over Agente,PG: Búsqueda híbrida
    Agente->>Tools: buscar_politicas
    Tools->>Emb: embeber(consulta)
    Emb-->>Tools: vector de 1024 (nulo si Ollama no responde)
    Tools->>PG: buscar_hibrido con 20 candidatos
    PG-->>Tools: RRF de vector y texto completo, solo vigentes
    end

    rect rgb(255, 244, 224)
    Note over Tools,Modelo: Reranking listwise (D42, STEP_RERANKING)
    Tools->>Modelo: rerank listwise (un solo llamado)
    Modelo-->>Tools: puntajes de 0 a 3
    Tools-)Rastro: evento reranking (ids y puntajes)
    end

    Tools-->>Agente: fragmentos con título, versión y vigencia
    Agente->>Modelo: 2.ª llamada
    Modelo-->>Agente: texto con cita
    Agente-->>Portal: texto verificado
    Portal-->>Padre: texto y data-citas

    rect rgb(253, 236, 239)
    Note over Tools,Agente: Si el reranking falla (timeout, error o salida inválida)
    Modelo--xTools: sin puntajes
    Tools-->>Agente: orden RRF marcado como degradado
    end

    rect rgb(240, 240, 250)
    Note over Tools,Padre: Sin política vigente: abstención
    Tools-->>Agente: sinResultados
    Agente->>Tools: escalar_a_persona
    Tools-->>Agente: escalado a secretaría
    Agente-->>Portal: sin cita ni cifra
    Portal-->>Padre: derivación a una persona
    end
```
