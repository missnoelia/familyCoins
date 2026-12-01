
const form = document.getElementById("register-form");
const message = document.getElementById("register-message");
const button = document.getElementById("register-button");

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

            message.textContent =
                "¡Cuenta creada correctamente! Tu código personal es: " +
                (result.data.codigo || "No disponible") +
                ". Te redirigiremos al login.";

            message.className = "success-message";

            form.reset();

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
