/**
 * FamilyCoins - Gestión de plantas
 * Integración con api/planta.php y api/planta_elegir.php
 */

const API_PLANT = "api/planta.php";
const API_CHOOSE_PLANT = "api/planta_elegir.php";

/**
 * Petición GET para consultar el estado de las plantas.
 */
export async function getPlantState() {
    const response = await fetch(API_PLANT, {
        method: "GET",
        credentials: "same-origin",
        headers: {
            Accept: "application/json"
        }
    });

    const result = await response.json();

    if (!response.ok || result.success !== true) {
        throw new Error(
            result.message ||
            result.mensaje ||
            "No se pudo consultar el estado de las plantas."
        );
    }

    return result.data;
}

/**
 * Petición POST para cambiar la planta elegida.
 */
export async function choosePlant(plantId) {
    if (!plantId) {
        throw new Error("Debes seleccionar una planta.");
    }

    const response = await fetch(API_CHOOSE_PLANT, {
        method: "POST",
        credentials: "same-origin",
        headers: {
            "Content-Type": "application/json",
            Accept: "application/json"
        },
        body: JSON.stringify({
            planta_id: plantId
        })
    });

    const result = await response.json();

    if (!response.ok || result.success !== true) {
        throw new Error(
            result.message ||
            result.mensaje ||
            "No se pudo cambiar la planta."
        );
    }

    return result.data;
}

/**
 * Obtiene el identificador de una planta del catálogo.
 */
export function getPlantIdentifier(plant) {
    return plant?.clave ?? plant?.planta_id ?? plant?.id ?? "";
}

/**
 * Formatea un precio.
 */
export function formatPlantPrice(price) {
    return `${Number(price || 0)} FC`;
}

/**
 * Crea una tarjeta de catálogo.
 */
export function createPlantCard(plant, currentPlantId = null) {
    const card = document.createElement("article");
    card.className = "plant-card plant-catalog-card";

    const identifier = getPlantIdentifier(plant);

    card.dataset.plantId = identifier;

    if (
        currentPlantId !== null &&
        String(identifier) === String(currentPlantId)
    ) {
        card.classList.add("selected");
    }

    const emoji = document.createElement("div");
    emoji.className = "plant-card-emoji";
    emoji.textContent = plant.emoji || "🌱";

    const name = document.createElement("h3");
    name.className = "plant-card-name";
    name.textContent = plant.nombre || "Planta";

    const description = document.createElement("p");
    description.className = "plant-card-description";
    description.textContent = plant.descripcion || "";

    const price = document.createElement("span");
    price.className = "plant-card-price";
    price.textContent = formatPlantPrice(plant.precio);

    card.append(
        emoji,
        name,
        description,
        price
    );

    return card;
}

/**
 * Renderiza el catálogo de plantas.
 */
export function renderPlantCatalog(
    catalog,
    container,
    currentPlantId = null
) {
    if (!container) return;

    container.replaceChildren();

    if (!Array.isArray(catalog) || catalog.length === 0) {
        const empty = document.createElement("p");
        empty.className = "empty-state";
        empty.textContent = "No hay plantas disponibles.";

        container.appendChild(empty);
        return;
    }

    catalog.forEach(plant => {
        container.appendChild(
            createPlantCard(plant, currentPlantId)
        );
    });
}

/**
 * Renderiza una planta individual.
 */
export function renderCurrentPlant(plant, container) {
    if (!container) return;

    container.replaceChildren();

    if (!plant) {
        const empty = document.createElement("p");
        empty.className = "empty-state";
        empty.textContent = "Todavía no tienes una planta elegida.";

        container.appendChild(empty);
        return;
    }

    const wrapper = document.createElement("article");
    wrapper.className = "current-plant-card";

    const emoji = document.createElement("div");
    emoji.className = "current-plant-emoji";
    emoji.textContent = plant.emoji || "🌱";

    const name = document.createElement("h3");
    name.textContent = plant.nombre || "Tu planta";

    const stage = document.createElement("p");
    stage.className = "current-plant-stage";
    stage.textContent = plant.etapa_nombre || "Semilla";

    const progressText = document.createElement("p");
    progressText.className = "current-plant-progress-text";

    progressText.textContent = plant.completada
        ? "¡Tu planta ha alcanzado su máximo crecimiento!"
        : `${plant.progreso_dias || 0} días de progreso`;

    const progressTrack = document.createElement("div");
    progressTrack.className = "plant-progress-track";

    const progressBar = document.createElement("div");
    progressBar.className = "plant-progress-bar";

    const percentage = Math.max(
        0,
        Math.min(100, Number(plant.progreso_etapa || 0))
    );

    progressBar.style.width = `${percentage}%`;

    progressTrack.appendChild(progressBar);

    const remaining = document.createElement("small");
    remaining.className = "plant-progress-remaining";

    if (plant.completada) {
        remaining.textContent = "Etapa final completada";
    } else {
        remaining.textContent =
            `${plant.dias_para_siguiente ?? 0} días para la siguiente etapa`;
    }

    wrapper.append(
        emoji,
        name,
        stage,
        progressText,
        progressTrack,
        remaining
    );

    container.appendChild(wrapper);
}

/**
 * Renderiza las plantas de ambos miembros.
 */
export function renderCouplePlants(plants, container) {
    if (!container) return;

    container.replaceChildren();

    if (!Array.isArray(plants) || plants.length === 0) {
        const empty = document.createElement("p");
        empty.className = "empty-state";
        empty.textContent = "No hay datos de plantas.";

        container.appendChild(empty);
        return;
    }

    plants.forEach(member => {
        const card = document.createElement("article");
        card.className = "couple-plant-card";

        const heading = document.createElement("h3");
        heading.textContent = member.nombre_usuario || "Miembro";

        const plant = member.planta;

        const emoji = document.createElement("div");
        emoji.className = "couple-plant-emoji";
        emoji.textContent = plant?.emoji || "🌱";

        const plantName = document.createElement("p");
        plantName.textContent = plant?.nombre || "Sin planta";

        const stage = document.createElement("p");
        stage.textContent = plant?.etapa_nombre || "Sin etapa";

        const progress = document.createElement("div");
        progress.className = "plant-progress-track";

        const bar = document.createElement("div");
        bar.className = "plant-progress-bar";

        bar.style.width = `${
            Math.max(
                0,
                Math.min(
                    100,
                    Number(plant?.progreso_etapa || 0)
                )
            )
        }%`;

        progress.appendChild(bar);

        card.append(
            heading,
            emoji,
            plantName,
            stage,
            progress
        );

        if (member.es_mia) {
            card.classList.add("my-plant");
        }

        container.appendChild(card);
    });
}

/**
 * Actualiza una vista con los datos del endpoint.
 */
export async function loadPlant(container) {
    if (!container) return null;

    container.innerHTML = `
        <p class="loading-state">Cargando planta...</p>
    `;

    try {
        const state = await getPlantState();

        renderCurrentPlant(
            state.mi_planta ?? state.planta,
            container
        );

        return state;
    } catch (error) {
        container.replaceChildren();

        const message = document.createElement("p");
        message.className = "error-state";
        message.textContent =
            error.message || "No se pudo cargar la planta.";

        container.appendChild(message);

        return null;
    }
}

/**
 * Vincula el catálogo con el proceso de selección.
 *
 * onSelected permite recargar la información tras cambiar la planta.
 */
export function bindPlantCatalog(
    container,
    currentPlantId = null,
    onSelected = null
) {
    if (!container) return;

    container.addEventListener("click", async event => {
        const card = event.target.closest("[data-plant-id]");

        if (!card || !container.contains(card)) return;

        const plantId = card.dataset.plantId;

        if (!plantId) return;

        try {
            const selected = await choosePlant(plantId);

            container.querySelectorAll(".plant-catalog-card")
                .forEach(element => {
                    element.classList.remove("selected");
                });

            card.classList.add("selected");

            if (typeof onSelected === "function") {
                await onSelected(selected);
            }
        } catch (error) {
            alert(
                error.message ||
                "No se pudo seleccionar la planta."
            );
        }
    });
}

/**
 * Carga el catálogo y lo representa.
 */
export async function loadPlantCatalog(
    container,
    currentPlantId = null
) {
    if (!container) return null;

    container.innerHTML = `
        <p class="loading-state">Cargando catálogo...</p>
    `;

    try {
        const state = await getPlantState();

        renderPlantCatalog(
            state.catalogo || [],
            container,
            currentPlantId ?? state.mi_planta?.planta_id
        );

        return state;
    } catch (error) {
        container.replaceChildren();

        const message = document.createElement("p");
        message.className = "error-state";
        message.textContent =
            error.message || "No se pudo cargar el catálogo.";

        container.appendChild(message);

        return null;
    }
}

/**
 * Carga y renderiza los datos completos de las plantas de la pareja.
 */
export async function loadCouplePlants(container) {
    if (!container) return null;

    container.innerHTML = `
        <p class="loading-state">Cargando jardín...</p>
    `;

    try {
        const state = await getPlantState();

        renderCouplePlants(
            state.plantas || [],
            container
        );

        return state;
    } catch (error) {
        container.replaceChildren();

        const message = document.createElement("p");
        message.className = "error-state";
        message.textContent =
            error.message || "No se pudo cargar el jardín.";

        container.appendChild(message);

        return null;
    }
}