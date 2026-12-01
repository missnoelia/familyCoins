const logoutButton = document.getElementById("logout-button");

if (logoutButton) {
    logoutButton.addEventListener("click", async () => {
        logoutButton.disabled = true;

        try {
            const response = await fetch("api/logout.php", {
                method: "POST",
                credentials: "include"
            });

            const result = await response.json();

            if (response.ok && result.success) {
                window.location.replace("login.html");
            } else {
                alert(result.message || "No se ha podido cerrar la sesión.");
                logoutButton.disabled = false;
            }
        } catch (error) {
            alert("Error al conectar con el servidor.");
            logoutButton.disabled = false;
        }
    });
}