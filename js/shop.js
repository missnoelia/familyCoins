/* =========================================================
   FAMILYCOINS — TIENDA
   Conexión con el catálogo e inventario del servidor.
   Las compras se validan en PHP.
   ========================================================= */

const API = "./api/";

async function shopAPI(endpoint, options = {}) {
    const response = await fetch(API + endpoint, {
        credentials: "include",
        headers: {
            "Content-Type": "application/json"
        },
        ...options
    });

    let result;

    try {
        result = await response.json();
    } catch {
        throw new Error("Respuesta inválida del servidor.");
    }

    if (!response.ok || result.success === false) {
        throw new Error(
            result.message || "No se ha podido completar la operación."
        );
    }

    return result;
}

/* =========================================================
   CARGAR CATÁLOGO DE DECORACIÓN
   ========================================================= */

export async function getShopItems() {
    try {
        const response = await shopAPI("jardin.php");

        return {
            ok: true,
            items: response.data?.catalogo || [],
            data: response.data
        };

    } catch (error) {
        return {
            ok: false,
            items: [],
            message: error.message
        };
    }
}

/* =========================================================
   CARGAR INVENTARIO
   ========================================================= */

export async function getInventory() {
    try {
        const response = await shopAPI("inventario.php");

        return {
            ok: true,
            inventory: response.data?.inventario || [],
            data: response.data
        };

    } catch (error) {
        return {
            ok: false,
            inventory: [],
            message: error.message
        };
    }
}

/* =========================================================
   COMPRAR DECORACIÓN
   ========================================================= */

export async function buyGardenItem(clave) {
    if (!clave) {
        return {
            ok: false,
            message: "El artículo no es válido."
        };
    }

    try {
        const response = await shopAPI("jardin_comprar.php", {
            method: "POST",
            body: JSON.stringify({
                clave: clave
            })
        });

        return {
            ok: true,
            message: response.message || "Compra realizada.",
            data: response.data || null
        };

    } catch (error) {
        return {
            ok: false,
            message: error.message
        };
    }
}

/* =========================================================
   CARGAR TIENDA DE RECOMPENSAS / TAREAS
   Esta tienda es distinta de la decoración del jardín.
   ========================================================= */

export async function getRewardShop() {
    try {
        const response = await shopAPI("tienda.php");

        return {
            ok: true,
            items: response.data || [],
            data: response.data
        };

    } catch (error) {
        return {
            ok: false,
            items: [],
            message: error.message
        };
    }
}

/* =========================================================
   CREAR TAREA / SOLICITUD DE RECOMPENSA
   El servidor gestiona la validación.
   ========================================================= */

export async function requestReward(itemId) {
    if (!itemId) {
        return {
            ok: false,
            message: "Selecciona una recompensa."
        };
    }

    try {
        const response = await shopAPI("tarea_create.php", {
            method: "POST",
            body: JSON.stringify({
                item_id: itemId
            })
        });

        return {
            ok: true,
            message: response.message || "Solicitud creada.",
            data: response.data || null
        };

    } catch (error) {
        return {
            ok: false,
            message: error.message
        };
    }
}

/* =========================================================
   RENDERIZAR CATÁLOGO DEL JARDÍN
   ========================================================= */

export function renderShop(items, containerSelector = "#shop-grid") {
    const container = document.querySelector(containerSelector);

    if (!container) return;

    container.replaceChildren();

    if (!Array.isArray(items) || items.length === 0) {
        const empty = document.createElement("p");
        empty.textContent = "No hay artículos disponibles.";
        container.appendChild(empty);
        return;
    }

    items.forEach(item => {
        const card = document.createElement("article");
        card.className = "shop-item";

        const emoji = document.createElement("span");
        emoji.className = "shop-art";
        emoji.textContent = item.emoji || "🌿";

        const name = document.createElement("b");
        name.textContent = item.nombre || "Artículo";

        const description = document.createElement("small");
        description.textContent = item.descripcion || "";

        const price = document.createElement("small");
        price.textContent =
            `${Number(item.precio || 0).toLocaleString("es-ES")} FamilyCoins`;

        const button = document.createElement("button");
        button.type = "button";
        button.dataset.buyItem = item.clave || "";

        if (item.comprado) {
            button.textContent = "Comprado";
            button.disabled = true;
        } else if (item.comprable === false) {
            button.textContent = "No disponible";
            button.disabled = true;
        } else {
            button.textContent = "Comprar";
        }

        card.append(
            emoji,
            name,
            description,
            price,
            button
        );

        container.appendChild(card);
    });
}

/* =========================================================
   EVENTO DE COMPRA
   ========================================================= */

export function bindShop(containerSelector = "#shop-grid", onSuccess) {
    const container = document.querySelector(containerSelector);

    if (!container || container.dataset.shopBound === "true") {
        return;
    }

    container.dataset.shopBound = "true";

    container.addEventListener("click", async event => {
        const button = event.target.closest("[data-buy-item]");

        if (!button || button.disabled) return;

        const clave = button.dataset.buyItem;

        button.disabled = true;
        button.textContent = "Comprando…";

        const result = await buyGardenItem(clave);

        if (!result.ok) {
            button.disabled = false;
            button.textContent = "Comprar";

            alert(result.message);
            return;
        }

        if (typeof onSuccess === "function") {
            await onSuccess(result);
        } else {
            button.textContent = "Comprado";
        }
    });
}