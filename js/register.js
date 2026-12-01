
const form = document.getElementById("register-form");
const message = document.getElementById("register-message");
const button = document.getElementById("register-button");
const linkToggle = document.getElementById("register-link-toggle");
const linkToMyAccount = document.getElementById("link-to-my-account");
const currentAccountName = document.getElementById("current-account-name");

let cuentaActual = null;

// Si ya hay una sesión abierta y sin pareja, ofrecemos vincular la nueva
// cuenta con ella al crearla (evita el lío de códigos entre dos cuentas).
const sesionLista = (async () => {
    try {
        const response = await fetch("api/check_login.php", {
            credentials: "include",
            cache: "no-store"
        });

        const result = await response.json();

        if (
            response.ok &&
            result.success &&
            result.data &&
            result.data.logged &&
            !result.data.tiene_pareja &&
            result.data.usuario &&
            linkToggle &&
            currentAccountName
        ) {
            cuentaActual = result.data.usuario;
            currentAccountName.textContent = cuentaActual.nombre;
            linkToggle.hidden = false;
        }
    } catch (error) {
        // Si no se puede comprobar la sesión, se registra con normalidad.
    }
})();

if (form) {
    form.addEventListener("submit", async (event) => {
        event.preventDefault();

        const nombre = document.getElementById("nombre").value.trim();
        const email = document.getElementById("email").value.trim();
        const fechaNacimiento = document.getElementById("fecha-nacimiento").value;
        const password = document.getElementById("password").value;
        const confirmPassword = document.getElementById("confirm-password").value;

        message.textContent = "";
        message.className = "";

        // Validar campos
        if (!nombre || !email || !password || !confirmPassword) {
            message.textContent = "Todos los campos obligatorios deben rellenarse.";
            return;
        }

        // Comprobar que las contraseñas coinciden
        if (password !== confirmPassword) {
            message.textContent = "Las contraseñas no coinciden.";
            return;
        }

        // Validar contraseña según las reglas del Back-End
        if (password.length < 4 || !/[A-Z]/.test(password)) {
            message.textContent =
                "La contraseña necesita al menos 4 caracteres y una mayúscula.";
            return;
        }

        await sesionLista;

        button.disabled = true;
        button.textContent = "Creando cuenta...";

        try {
            const response = await fetch("api/register.php", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                credentials: "include",
                body: JSON.stringify({
                    nombre: nombre,
                    email: email,
                    password: password,
                    fecha_nacimiento: fechaNacimiento || null
                })
            });

            const result = await response.json();

            if (!response.ok || !result.success) {
                throw new Error(
                    result.message || "No se pudo crear la cuenta."
                );
            }

            const codigo = result.data.codigo || "No disponible";
            let vinculada = false;

            // Vincular automáticamente con la cuenta que tiene la sesión.
            if (cuentaActual && linkToMyAccount && linkToMyAccount.checked) {
                try {
                    const linkResponse = await fetch("api/pareja_vincular.php", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json"
                        },
                        credentials: "include",
                        body: JSON.stringify({ codigo: codigo })
                    });

                    const linkResult = await linkResponse.json();
                    vinculada = linkResponse.ok && linkResult.success;
                } catch (error) {
                    vinculada = false;
                }
            }

            form.reset();

            if (vinculada) {
                message.textContent =
                    "¡Cuenta creada y vinculada con " + cuentaActual.nombre +
                    "! El código de la nueva cuenta es: " + codigo +
                    ". Entrando en vuestro jardín...";
                message.className = "success-message";

                setTimeout(() => {
                    window.location.href = "app.html";
                }, 3500);

                return;
            }

            message.textContent =
                "¡Cuenta creada correctamente! El código de la cuenta es: " +
                codigo +
                ". Te redirigiremos al login.";

            message.className = "success-message";

            // Redirigir al login después de 4 segundos
            setTimeout(() => {
                window.location.href = "login.html";
            }, 4000);

        } catch (error) {
            message.textContent =
                error.message || "No se ha podido conectar con el servidor.";

            message.className = "error-message";

        } finally {
            button.disabled = false;
            button.textContent = "Crear mi cuenta";
        }
    });
}
