
const vincularForm = document.getElementById("vincular-form");
const vincularMessage = document.getElementById("vincular-message");
const vincularButton = document.getElementById("vincular-button");
const myCode = document.getElementById("my-code");
const sessionUser = document.getElementById("session-user");
const switchAccount = document.getElementById("switch-account");
const copyCode = document.getElementById("copy-code");

let miCodigo = "";
let miNombre = "";

function mostrarError(texto) {
    vincularMessage.className = "error-message";
    vincularMessage.textContent = texto;
}

function mostrarExito(texto) {
    vincularMessage.className = "success-message";
    vincularMessage.textContent = texto;
}

async function cargarDatos() {
    try {
        const response = await fetch("api/check_login.php", {
            credentials: "include",
            cache: "no-store"
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error("No se ha podido comprobar la sesión.");
        }

        if (!result.data.logged) {
            window.location.href = "login.html";
            return;
        }

        if (result.data.tiene_pareja) {
            window.location.href = "app.html";
            return;
        }

        const usuario = result.data.usuario;

        miCodigo = usuario.codigo;
        miNombre = usuario.nombre;

        myCode.textContent = miCodigo;

        if (sessionUser) {
            sessionUser.textContent = "Estás conectado como " + miNombre;
        }

        if (copyCode) {
            copyCode.hidden = false;
        }
    } catch (error) {
        myCode.textContent = "No disponible";

        if (sessionUser) {
            sessionUser.textContent = "No se ha podido comprobar la sesión.";
        }

        mostrarError(error.message);
    }
}

// Copiar el código propio
if (copyCode) {
    copyCode.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(miCodigo);
            copyCode.textContent = "¡Copiado!";
        } catch (error) {
            copyCode.textContent = "Copia: " + miCodigo;
        }

        setTimeout(() => {
            copyCode.textContent = "Copiar código";
        }, 2200);
    });
}

// Cerrar sesión para entrar con la otra cuenta
if (switchAccount) {
    switchAccount.addEventListener("click", async () => {
        switchAccount.disabled = true;
        switchAccount.textContent = "Cerrando sesión…";

        try {
            await fetch("api/logout.php", {
                method: "POST",
                credentials: "include"
            });
        } catch (error) {
            // Aunque falle la petición, volvemos al login.
        }

        window.location.href = "login.html";
    });
}

// Consultar el código al abrir la pantalla
cargarDatos();

// Enviar el código de la otra cuenta
vincularForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const input = document.getElementById("codigo");
    const codigo = input.value.trim().toUpperCase();

    vincularMessage.textContent = "";
    vincularMessage.className = "";

    if (!/^[A-Z]{3}[0-9]{4}$/.test(codigo)) {
        mostrarError("El código debe tener 3 letras y 4 números (por ejemplo, ABC1234).");
        return;
    }

    // Evita el error "no puedes vincularte contigo mismo" y lo explica.
    if (miCodigo && codigo === miCodigo) {
        mostrarError(
            "Ese es tu propio código (" + miCodigo + "). " +
            "Para vincular dos cuentas, escribe el código de la OTRA cuenta. " +
            "Si la otra cuenta también es tuya, pulsa «Cambiar de cuenta», " +
            "entra en ella, copia su código y vuelve a entrar con esta."
        );
        input.select();
        return;
    }

    vincularButton.disabled = true;
    vincularButton.textContent = "Vinculando...";

    try {
        const response = await fetch("api/pareja_vincular.php", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            credentials: "include",
            body: JSON.stringify({ codigo: codigo })
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
            const mensaje = result.message || "No se ha podido vincular la pareja.";

            if (mensaje.toLowerCase().includes("contigo mismo")) {
                throw new Error(
                    "Ese es el código de esta misma cuenta. " +
                    "Escribe el código de la otra cuenta."
                );
            }

            throw new Error(mensaje);
        }

        mostrarExito("¡Cuentas vinculadas correctamente! Ya podéis compartir vuestro jardín.");

        setTimeout(() => {
            window.location.href = "app.html";
        }, 1500);

    } catch (error) {
        mostrarError(error.message);
    } finally {
        vincularButton.disabled = false;
        vincularButton.textContent = "Vincular cuentas";
    }
});
