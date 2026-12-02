/**
 * FamilyCoins - Gestión de eventos
 * Consulta, creación y renderizado de eventos mediante la API.
 */

const API_EVENTS = "api/eventos_list.php";
const API_EVENT_CREATE = "api/evento_create.php";

/**
 * Obtiene eventos de la API.
 */
export async function getEvents(filters = {}) {
    const params = new URLSearchParams();

    Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== "") {
            params.append(key, value);
        }
    });

    const url = `${API_EVENTS}?${params.toString()}`;

    const response = await fetch(url, {
        method: "GET",
        credentials: "same-origin",
        headers: {
            Accept: "application/json"
        }
    });

    if (!response.ok) {
        throw new Error("No se pudieron cargar los eventos.");
    }

    const result = await response.json();

    if (result.ok === false) {
        throw new Error(result.mensaje || "Error al cargar eventos.");
    }

    return result.data ?? result;
}

/**
 * Crea un evento.
 */
export async function createEvent(eventData) {
    const response = await fetch(API_EVENT_CREATE, {
        method: "POST",
        credentials: "same-origin",
        headers: {
            "Content-Type": "application/json",
            Accept: "application/json"
        },
        body: JSON.stringify(eventData)
    });

    if (!response.ok) {
        throw new Error("No se pudo crear el evento.");
    }

    const result = await response.json();

    if (result.ok === false) {
        throw new Error(result.mensaje || "Error al crear el evento.");
    }

    return result;
}

/**
 * Convierte fechas para mostrarlas.
 */
export function formatEventDate(dateValue) {
    if (!dateValue) return "Sin fecha";

    const date = new Date(`${dateValue}T00:00:00`);

    if (Number.isNaN(date.getTime())) {
        return dateValue;
    }

    return date.toLocaleDateString("es-ES", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric"
    });
}

/**
 * Formatea cantidades monetarias.
 */
export function formatEventCost(value) {
    const number = Number(value || 0);

    return number.toLocaleString("es-ES", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }) + " FC";
}

/**
 * Crea una tarjeta visual para un evento.
 */
export function createEventCard(event) {
    const card = document.createElement("article");
    card.className = "event-card";

    const name = document.createElement("h3");
    name.className = "event-card-title";
    name.textContent = event.nombre || "Evento";

    const date = document.createElement("p");
    date.className = "event-card-date";
    date.textContent = formatEventDate(event.fecha);

    const cost = document.createElement("p");
    cost.className = "event-card-cost";
    cost.textContent = formatEventCost(event.coste);

    const effect = document.createElement("p");
    effect.className = "event-card-effect";
    effect.textContent = event.efecto || "";

    card.append(name, date, cost, effect);

    return card;
}

/**
 * Renderiza eventos en un contenedor.
 */
export function renderEvents(events, container) {
    if (!container) return;

    container.replaceChildren();

    if (!Array.isArray(events) || events.length === 0) {
        const empty = document.createElement("p");
        empty.className = "empty-state";
        empty.textContent = "Todavía no hay eventos registrados.";
        container.appendChild(empty);
        return;
    }

    events.forEach(event => {
        container.appendChild(createEventCard(event));
    });
}

/**
 * Recarga eventos desde la API y los renderiza.
 */
export async function loadEvents(container, filters = {}) {
    if (!container) return [];

    container.innerHTML = `
        <p class="loading-state">Cargando eventos...</p>
    `;

    try {
        const events = await getEvents(filters);

        const normalizedEvents = Array.isArray(events)
            ? events
            : events?.eventos ?? events?.items ?? [];

        renderEvents(normalizedEvents, container);

        return normalizedEvents;
    } catch (error) {
        container.replaceChildren();

        const message = document.createElement("p");
        message.className = "error-state";
        message.textContent = error.message || "Error al cargar los eventos.";

        container.appendChild(message);

        return [];
    }
}

/**
 * Vincula el formulario de creación de eventos.
 */
export function bindEventForm(form, onSuccess = null) {
    if (!form) return;

    form.addEventListener("submit", async event => {
        event.preventDefault();

        const submitButton = form.querySelector(
            'button[type="submit"], input[type="submit"]'
        );

        if (submitButton) {
            submitButton.disabled = true;
        }

        try {
            const formData = new FormData(form);

            const eventData = {
                usuario_id: formData.get("usuario_id")
                    ? Number(formData.get("usuario_id"))
                    : undefined,

                nombre: String(formData.get("nombre") || "").trim(),

                fecha: String(formData.get("fecha") || ""),

                coste: Number(formData.get("coste") || 0),

                efecto: String(formData.get("efecto") || "").trim()
            };

            if (!eventData.nombre) {
                throw new Error("Introduce un nombre para el evento.");
            }

            if (!eventData.fecha) {
                throw new Error("Selecciona una fecha.");
            }

            if (!Number.isFinite(eventData.coste) || eventData.coste < 0) {
                throw new Error("El coste debe ser un número válido.");
            }

            await createEvent(eventData);

            form.reset();

            if (typeof onSuccess === "function") {
                await onSuccess();
            }
        } catch (error) {
            alert(error.message || "No se pudo guardar el evento.");
        } finally {
            if (submitButton) {
                submitButton.disabled = false;
            }
        }
    });
}