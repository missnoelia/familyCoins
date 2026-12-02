"use strict";

const API = "../api/";
let usersCache = [];
let couplesCache = [];

async function adminRequest(endpoint, options = {}) {
  const method = options.method || "GET";
  const response = await fetch(API + endpoint, {
    method,
    credentials: "include",
    headers: { "Accept": "application/json", ...(options.body ? { "Content-Type": "application/json" } : {}) },
    ...(options.body ? { body: JSON.stringify(options.body) } : {})
  });

  let result;

  try {
    result = await response.json();
  } catch {
    throw new Error("El servidor devolvió una respuesta inválida.");
  }

  if (!response.ok || result.success === false) {
    throw new Error(result.message || "No se pudo completar la operación.");
  }

  return result;
}

const adminFetch = (endpoint) => adminRequest(endpoint);

function showSuccess(message) {
  const target = document.getElementById("admin-message");
  target.textContent = message || "";
  target.classList.toggle("success", Boolean(message));
}

function showMessage(message) {
  const target = document.getElementById("admin-message");
  target.textContent = message || "";
  target.classList.remove("success");
}

function safe(value) {
  const span = document.createElement("span");
  span.textContent = value == null ? "" : String(value);
  return span.innerHTML;
}

/* RESUMEN */

async function loadSummary() {
  const result = await adminFetch("admin_resumen.php");
  const data = result.data;

  document.getElementById("total-users").textContent =
    data.usuarios?.total ?? 0;

  document.getElementById("active-users").textContent =
    "Activos: " + (data.usuarios?.activos ?? 0);

  document.getElementById("active-admins").textContent =
    "Superadmins activos: " + (data.usuarios?.superadmins_activos ?? 0);

  document.getElementById("total-couples").textContent =
    data.parejas?.total ?? 0;

  document.getElementById("total-events").textContent =
    data.eventos?.total ?? 0;

  document.getElementById("active-events").textContent =
    "Activos: " + (data.eventos?.activos ?? 0);

  document.getElementById("total-recharges").textContent =
    data.recargas?.total ?? 0;

  document.getElementById("recharge-amount").textContent =
    "Importe: " + (data.recargas?.importe_total ?? 0) + " FC";
}

/* USUARIOS */

async function loadUsers(query = "") {
  const tbody = document.getElementById("users-table");
  tbody.innerHTML = "<tr><td colspan='5'>Cargando...</td></tr>";

  try {
    const url = "admin_usuarios_list.php?limite=100&q=" +
      encodeURIComponent(query);

    const result = await adminFetch(url);

    const users = result.data || [];

    if (!users.length) {
      tbody.innerHTML =
        "<tr><td colspan='5'>No hay usuarios encontrados.</td></tr>";
      return;
    }

    tbody.innerHTML = users.map(user => {
      const active = user.activo == 1 || user.activo === true;
      const role = user.rol || "usuario";

      return `
        <tr>
          <td>${safe(user.id)}</td>
          <td>
            <strong>${safe(user.nombre)}</strong><br>
            <small>${safe(user.email)}</small>
          </td>
          <td>
            <span class="status ${role === "superadmin" ? "admin" : ""}">
              ${safe(role)}
            </span>
          </td>
          <td>
            <span class="status ${active ? "active" : "inactive"}">
              ${active ? "Activo" : "Inactivo"}
            </span>
          </td>
          <td class="actions-cell">
            <button type="button" class="row-action" data-edit-user="${safe(user.id)}">Editar</button>
            ${active ? `<button type="button" class="row-action danger" data-disable-user="${safe(user.id)}">Dar de baja</button>` : ""}
          </td>
        </tr>
      `;
    }).join("");

  } catch (error) {
    tbody.innerHTML =
      "<tr><td colspan='5'>No se pudieron cargar los usuarios.</td></tr>";

    showMessage(error.message);
  }
}

function fillCoupleUserSelects(users) {
  ["couple-user-one", "couple-user-two"].forEach((id) => {
    const select = document.getElementById(id);
    if (!select) return;
    const previous = select.value;
    select.replaceChildren(new Option("Selecciona un usuario…", ""));
    users.filter((user) => user.activo == 1 || user.activo === true).forEach((user) => {
      select.add(new Option(`${user.nombre} · ${user.email}`, String(user.id)));
    });
    if ([...select.options].some((option) => option.value === previous)) select.value = previous;
  });
}

async function loadAllUsersForCouples() {
  const result = await adminFetch("admin_usuarios_list.php?limite=200");
  usersCache = result.data || [];
  fillCoupleUserSelects(usersCache);
}

async function loadGlobalEvents() {
  const tbody = document.getElementById("events-table");
  const params = new URLSearchParams({ limite: "100" });
  const query = document.getElementById("event-search").value.trim();
  const from = document.getElementById("event-from").value;
  const to = document.getElementById("event-to").value;
  const effect = document.getElementById("event-effect").value;
  const annulled = document.getElementById("event-annulled").value;
  if (from && to && from > to) throw new Error("La fecha Desde no puede ser posterior a Hasta.");
  if (query) params.set("q", query);
  if (from) params.set("desde", from);
  if (to) params.set("hasta", to);
  if (effect) params.set("efecto", effect);
  if (annulled) params.set("anulado", annulled);

  tbody.innerHTML = "<tr><td colspan='7'>Cargando eventos...</td></tr>";
  try {
    const result = await adminFetch(`admin_eventos_list.php?${params}`);
    const rows = result.data || [];
    if (!rows.length) {
      tbody.innerHTML = "<tr><td colspan='7'>No hay eventos con esos filtros.</td></tr>";
      return;
    }
    tbody.innerHTML = rows.map((row) => `
      <tr class="${row.anulado ? "row-annulled" : ""}">
        <td>${safe(row.fecha)}</td>
        <td>${safe(row.nombre)}</td>
        <td>${safe(row.usuario_nombre)}</td>
        <td>${safe(row.registrado_por_nombre)}</td>
        <td>${row.efecto === "suma" ? "Ingreso" : "Gasto"}</td>
        <td>${safe(row.coste)}</td>
        <td>${row.anulado ? "Anulado" : "Activo"}</td>
      </tr>
    `).join("");
  } catch (error) {
    tbody.innerHTML = `<tr><td colspan='7'>${safe(error.message || "No se pudieron cargar los eventos.")}</td></tr>`;
    throw error;
  }
}

async function loadGlobalRecharges() {
  const tbody = document.getElementById("recharges-table");
  const params = new URLSearchParams({ limite: "100" });
  const query = document.getElementById("recharge-search").value.trim();
  const from = document.getElementById("recharge-from").value;
  const to = document.getElementById("recharge-to").value;
  if (from && to && from > to) throw new Error("La fecha Desde no puede ser posterior a Hasta.");
  if (query) params.set("q", query);
  if (from) params.set("desde", from);
  if (to) params.set("hasta", to);

  tbody.innerHTML = "<tr><td colspan='4'>Cargando recargas...</td></tr>";
  try {
    const result = await adminFetch(`admin_recargas_list.php?${params}`);
    const rows = result.data || [];
    if (!rows.length) {
      tbody.innerHTML = "<tr><td colspan='4'>No hay recargas con esos filtros.</td></tr>";
      return;
    }
    tbody.innerHTML = rows.map((row) => `
      <tr>
        <td>${safe(row.fecha)}</td>
        <td>${safe(row.usuario_nombre)}</td>
        <td>${safe(row.motivo || "—")}</td>
        <td>${safe(row.importe)} FC</td>
      </tr>
    `).join("");
  } catch (error) {
    tbody.innerHTML = `<tr><td colspan='4'>${safe(error.message || "No se pudieron cargar las recargas.")}</td></tr>`;
    throw error;
  }
}

/* PAREJAS */

async function loadCouples(query = "") {
  const tbody = document.getElementById("couples-table");
  tbody.innerHTML = "<tr><td colspan='3'>Cargando...</td></tr>";

  try {
    const url = "admin_parejas_list.php?limite=100&q=" +
      encodeURIComponent(query);

    const result = await adminFetch(url);
    const couples = result.data || [];
    couplesCache = couples;

    if (!couples.length) {
      tbody.innerHTML =
        "<tr><td colspan='3'>No hay parejas encontradas.</td></tr>";
      return;
    }

    tbody.innerHTML = couples.map(couple => {
      const first = couple.usuario_1 || {};
      const second = couple.usuario_2 || {};

      return `
        <tr>
          <td>${safe(couple.id)}</td>
          <td>
            <strong>${safe(first.nombre || "Usuario 1")}</strong>
            <small>${safe(first.email || "")}</small>
            <br>
            <span>♥</span>
            <br>
            <strong>${safe(second.nombre || "Usuario 2")}</strong>
            <small>${safe(second.email || "")}</small>
          </td>
          <td class="actions-cell">
            <button type="button" class="row-action" data-edit-couple="${safe(couple.id)}">Editar</button>
            <button type="button" class="row-action danger" data-delete-couple="${safe(couple.id)}">Desvincular</button>
          </td>
        </tr>
      `;
    }).join("");

  } catch (error) {
    tbody.innerHTML =
      "<tr><td colspan='3'>No se pudieron cargar las parejas.</td></tr>";

    showMessage(error.message);
  }
}

function resetUserForm() {
  const form = document.getElementById("user-form");
  form.reset();
  form.elements.id.value = "";
  form.elements.password.required = false;
  form.elements.password.value = "";
  form.hidden = true;
  document.getElementById("user-form-title").textContent = "Crear usuario";
  document.getElementById("save-user").textContent = "Crear usuario";
  document.getElementById("password-help").textContent = "Mínimo 4 caracteres y una mayúscula";
}

function openUserForm(user = null) {
  const form = document.getElementById("user-form");
  form.reset();
  form.hidden = false;
  form.elements.id.value = user?.id || "";
  form.elements.nombre.value = user?.nombre || "";
  form.elements.email.value = user?.email || "";
  form.elements.password.value = "";
  form.elements.password.required = !user;
  form.elements.rol.value = user?.rol || "usuario";
  form.elements.activo.value = !user || user.activo == 1 || user.activo === true ? "true" : "false";
  form.elements.saldo_inicial.value = user?.saldo_inicial ?? "";
  form.elements.fecha_nacimiento.value = user?.fecha_nacimiento || "";
  document.getElementById("user-form-title").textContent = user ? `Editar usuario #${user.id}` : "Crear usuario";
  document.getElementById("save-user").textContent = user ? "Guardar cambios" : "Crear usuario";
  document.getElementById("password-help").textContent = user
    ? "Déjalo vacío para conservar la contraseña actual"
    : "Mínimo 4 caracteres y una mayúscula";
  form.scrollIntoView({ behavior: "smooth", block: "center" });
}

async function editUser(id) {
  const result = await adminFetch(`admin_usuario_get.php?id=${encodeURIComponent(id)}`);
  openUserForm(result.data?.usuario || null);
}

function resetCoupleForm() {
  const form = document.getElementById("couple-form");
  form.reset();
  form.elements.id.value = "";
  document.getElementById("couple-form-title").textContent = "Crear o cambiar una pareja";
  document.getElementById("save-couple").textContent = "Guardar vinculación";
  document.getElementById("cancel-couple").hidden = true;
}

async function editCouple(id) {
  const result = await adminFetch(`admin_pareja_get.php?id=${encodeURIComponent(id)}`);
  const couple = result.data || {};
  const form = document.getElementById("couple-form");
  form.elements.id.value = couple.id || id;
  form.elements.usuario_1_id.value = String(couple.usuario_1?.id || "");
  form.elements.usuario_2_id.value = String(couple.usuario_2?.id || "");
  document.getElementById("couple-form-title").textContent = `Editar pareja #${id}`;
  document.getElementById("save-couple").textContent = "Guardar cambios";
  document.getElementById("cancel-couple").hidden = false;
  form.scrollIntoView({ behavior: "smooth", block: "center" });
}

async function refreshAdminData() {
  const userQuery = document.getElementById("user-search").value.trim();
  const coupleQuery = document.getElementById("couple-search").value.trim();
  await Promise.all([
    loadSummary(), loadAllUsersForCouples(), loadUsers(userQuery), loadCouples(coupleQuery),
    loadGlobalEvents(), loadGlobalRecharges(),
  ]);
}

document.getElementById("new-user").addEventListener("click", () => {
  const form = document.getElementById("user-form");
  if (!form.hidden && !form.elements.id.value) {
    resetUserForm();
    return;
  }
  openUserForm();
});

document.getElementById("cancel-user").addEventListener("click", resetUserForm);

document.getElementById("user-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const editing = Boolean(form.elements.id.value);
  const password = form.elements.password.value;
  if ((!editing || password) && (password.length < 4 || !/[A-Z]/.test(password))) {
    showMessage("La contraseña necesita al menos 4 caracteres y una mayúscula.");
    return;
  }

  const payload = {
    nombre: form.elements.nombre.value.trim(),
    email: form.elements.email.value.trim(),
    rol: form.elements.rol.value,
    activo: form.elements.activo.value === "true",
    saldo_inicial: form.elements.saldo_inicial.value === "" ? null : Number(form.elements.saldo_inicial.value),
    fecha_nacimiento: form.elements.fecha_nacimiento.value || null,
  };
  if (editing) payload.id = Number(form.elements.id.value);
  if (password) payload.password = password;

  try {
    const result = await adminRequest(editing ? "admin_usuario_update.php" : "admin_usuario_create.php", {
      method: "POST",
      body: payload,
    });
    resetUserForm();
    await refreshAdminData();
    showSuccess(result.message || (editing ? "Usuario actualizado." : "Usuario creado."));
  } catch (error) { showMessage(error.message); }
});

document.getElementById("users-table").addEventListener("click", async (event) => {
  const edit = event.target.closest("[data-edit-user]");
  const deactivate = event.target.closest("[data-disable-user]");
  if (edit) {
    try { await editUser(edit.dataset.editUser); }
    catch (error) { showMessage(error.message); }
  } else if (deactivate) {
    if (!window.confirm("¿Dar de baja esta cuenta? Se conservarán sus datos e historial.")) return;
    try {
      const result = await adminRequest("admin_usuario_baja.php", {
        method: "POST", body: { id: Number(deactivate.dataset.disableUser) },
      });
      await refreshAdminData();
      showSuccess(result.message || "Usuario dado de baja.");
    } catch (error) { showMessage(error.message); }
  }
});

document.getElementById("couple-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const firstId = Number(form.elements.usuario_1_id.value);
  const secondId = Number(form.elements.usuario_2_id.value);
  const editingId = Number(form.elements.id.value || 0);
  if (!firstId || !secondId || firstId === secondId) {
    showMessage("Selecciona dos usuarios distintos para vincularlos.");
    return;
  }

  const exactPair = couplesCache.find((couple) =>
    Number(couple.usuario_1?.id) === firstId && Number(couple.usuario_2?.id) === secondId
    || Number(couple.usuario_1?.id) === secondId && Number(couple.usuario_2?.id) === firstId
  );
  if ((!exactPair || Number(exactPair.id) !== editingId) &&
      !window.confirm("Al guardar, cualquier pareja actual de esos usuarios se sustituirá. ¿Continuar?")) return;

  try {
    const result = await adminRequest("admin_pareja_set.php", {
      method: "POST", body: { usuario_1_id: firstId, usuario_2_id: secondId },
    });
    resetCoupleForm();
    await refreshAdminData();
    showSuccess(result.message || "Vinculación guardada.");
  } catch (error) { showMessage(error.message); }
});

document.getElementById("cancel-couple").addEventListener("click", resetCoupleForm);

document.getElementById("couples-table").addEventListener("click", async (event) => {
  const edit = event.target.closest("[data-edit-couple]");
  const remove = event.target.closest("[data-delete-couple]");
  if (edit) {
    try { await editCouple(edit.dataset.editCouple); }
    catch (error) { showMessage(error.message); }
  } else if (remove) {
    if (!window.confirm("¿Desvincular esta pareja? Los usuarios y sus movimientos se conservarán.")) return;
    try {
      const result = await adminRequest("admin_pareja_delete.php", {
        method: "POST", body: { id: Number(remove.dataset.deleteCouple) },
      });
      resetCoupleForm();
      await refreshAdminData();
      showSuccess(result.message || "Pareja desvinculada.");
    } catch (error) { showMessage(error.message); }
  }
});

/* BOTONES */

document.getElementById("search-users").addEventListener("click", () => {
  loadUsers(document.getElementById("user-search").value.trim());
});

document.getElementById("reload-users").addEventListener("click", () => {
  document.getElementById("user-search").value = "";
  loadUsers();
});

document.getElementById("search-couples").addEventListener("click", () => {
  loadCouples(document.getElementById("couple-search").value.trim());
});

document.getElementById("reload-couples").addEventListener("click", () => {
  document.getElementById("couple-search").value = "";
  loadCouples();
});

document.getElementById("search-events").addEventListener("click", () => {
  loadGlobalEvents().catch((error) => showMessage(error.message));
});

document.getElementById("search-recharges").addEventListener("click", () => {
  loadGlobalRecharges().catch((error) => showMessage(error.message));
});

/* INICIO */

async function initAdmin() {
  try {
    showMessage("");

    const session = await adminFetch("check_login.php");
    if (!session.data?.logged) {
      window.location.replace("../login.html");
      return;
    }
    if (session.data.usuario?.rol !== "superadmin") {
      window.location.replace(session.data.tiene_pareja ? "../app.php" : "../vincular.html");
      return;
    }

    await loadSummary();
    await loadAllUsersForCouples();
    await loadUsers();
    await loadCouples();
    await Promise.all([loadGlobalEvents(), loadGlobalRecharges()]);

  } catch (error) {
    showMessage(error.message);
  }
}

initAdmin();
