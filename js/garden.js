/* =========================================================
   FAMILYCOINS — JARDÍN CONECTADO A LA API
   El servidor PHP gestiona las rachas y el estado real.
   No se modifican balances ni rachas de forma local.
   ========================================================= */

const API = "./api/";

async function apiRequest(endpoint, options = {}) {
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
        throw new Error("El servidor no ha devuelto una respuesta válida.");
    }

    if (!response.ok || result.success === false) {
        throw new Error(
            result.message || "No se ha podido realizar la operación."
        );
    }

    return result;
}

/* =========================================================
   CUIDADO INDIVIDUAL

   Cada usuario registra su propio cuidado.
   El servidor identifica al usuario mediante su sesión.
   ========================================================= */

export async function careForPerson() {
    try {
        const result = await apiRequest("streak_checkin.php", {
            method: "POST",
            body: JSON.stringify({})
        });

        return {
            ok: true,
            message: result.message || "¡Tu planta ha recibido sus cuidados! 🌱",
            data: result.data || null
        };

    } catch (error) {
        return {
            ok: false,
            message: error.message
        };
    }
}

/* =========================================================
   CUIDADO DE UNA PERSONA

   No registra el cuidado de la pareja automáticamente.
   ========================================================= */

export async function careTogether() {
    return careForPerson();
}

/* =========================================================
   CONSULTAR ESTADO DEL JARDÍN
   ========================================================= */

export async function getGardenState() {
    try {
        const result = await apiRequest("jardin.php");

        return {
            ok: true,
            data: result.data
        };

    } catch (error) {
        return {
            ok: false,
            message: error.message
        };
    }
}

/* =========================================================
   CONSULTAR PLANTAS
   ========================================================= */

export async function getPlantState() {
    try {
        const result = await apiRequest("planta.php");

        return {
            ok: true,
            data: result.data
        };

    } catch (error) {
        return {
            ok: false,
            message: error.message
        };
    }
}

/* =========================================================
   CAMBIAR PLANTA

   El servidor valida el cambio y el coste.
   ========================================================= */

export async function choosePlant(plantId) {
    try {
        const result = await apiRequest("planta_elegir.php", {
            method: "POST",
            body: JSON.stringify({
                planta_id: plantId
            })
        });

        return {
            ok: true,
            message: result.message || "Planta actualizada.",
            data: result.data || null
        };

    } catch (error) {
        return {
            ok: false,
            message: error.message
        };
    }
}

/* =========================================================
   RENDER DEL JARDÍN

   Renderiza los datos recibidos de la API.
   No crea monedas, rachas ni crecimiento ficticios.
   ========================================================= */

export function renderGarden(data) {
    if (!data) return;

    const setText = (selector, value) => {
        const element = document.querySelector(selector);

        if (element) {
            element.textContent = value ?? "";
        }
    };

    const setProgress = (selector, value) => {
        const element = document.querySelector(selector);

        if (element) {
            element.style.width = `${Math.max(
                0,
                Math.min(100, Number(value) || 0)
            )}%`;
        }
    };

    const usuarios = data.usuarios || data.plantas || [];

    usuarios.forEach(usuario => {
        const isMe = usuario.es_mia === true ||
            usuario.es_mia === 1;

        const id = isMe ? "me" : "partner";
        const planta = usuario.planta || {};

        setText(
            `#plant-${id}`,
            planta.emoji || planta.icono || "🌱"
        );

        setText(
            `#name-${id}`,
            usuario.nombre_usuario || usuario.nombre || ""
        );

        setText(
            `#species-${id}`,
            planta.nombre || planta.nombre_planta || "Planta"
        );

        setText(
            `#level-${id}`,
            `Nivel ${planta.nivel || 1}`
        );

        setText(
            `#streak-${id}`,
            `${usuario.racha_actual || 0} días`
        );

        setProgress(
            `#progress-${id}`,
            planta.progreso || 0
        );
    });
}

/* =========================================================
   ESTADO DE LA RACHA

   No se calcula una racha ficticia desde el navegador.
   ========================================================= */

export function sharedStreak(data) {
    if (!data) return 0;

    return Number(
        data.racha_actual ??
        data.racha ??
        0
    );
}