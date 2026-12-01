
const loginForm = document.getElementById("login-form");
const loginMessage = document.getElementById("login-message");
const loginButton = document.getElementById("login-button");

if (loginForm) {
    loginForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        const email = document.getElementById("email").value.trim();
        const password = document.getElementById("password").value;

        loginMessage.textContent = "";
        loginMessage.className = "";

        if (!email || !password) {
            loginMessage.textContent =
                "Introduce el email y la contraseña.";
            return;
        }

        loginButton.disabled = true;
        loginButton.textContent = "Comprobando...";

        try {
            const response = await fetch("api/login.php", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                credentials: "include",
                body: JSON.stringify({
                    email: email,
                    password: password
                })
            });

            const result = await response.json();

            if (!response.ok || !result.success) {
                throw new Error(
                    result.message || "No se ha podido iniciar sesión."
                );
            }

            // Redirigir según si el usuario tiene pareja
            if (result.data.tiene_pareja) {
                window.location.href = "app.html";
            } else {
                window.location.href = "vincular.html";
            }

        } catch (error) {
            loginMessage.textContent =
                error.message || "Error al iniciar sesión.";

            loginMessage.className = "error-message";

        } finally {
            loginButton.disabled = false;
            loginButton.textContent = "Iniciar sesión";
        }
    });
}
