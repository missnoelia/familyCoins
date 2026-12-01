//app
const API = './api/';

/** Límite de coins por operación que aplica el backend (Shop::COSTE_MAXIMO). */
const MAX_COINS = 100;

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const state = {
  dash: null,
  garden: null,
  plants: null,
  achievements: [],
  memories: [],
  events: { items: [], total: 0 },
  stats: null,
  chart: null,
  selectedPlant: null,
};

/* ------------------------------------------------------------------ */
/* Utilidades                                                          */
/* ------------------------------------------------------------------ */

function dateISO(date = new Date()) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function money(value) {
  return Number(value || 0).toLocaleString('es-ES');
}

/** "1 día" / "N días" para rachas y progreso. */
function dias(value) {
  const total = Number(value || 0);
  return total === 1 ? '1 día' : `${total} días`;
}

/** "falta 1 día" / "faltan N días". */
function faltanDias(value) {
  const total = Number(value || 0);
  return total === 1 ? 'falta 1 día' : `faltan ${total} días`;
}

function put(selector, value) {
  const element = $(selector);
  if (element) element.textContent = value ?? '—';
}

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatLongDate(value) {
  if (!value) return '—';
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Próxima vez que se cumple el día/mes de una fecha. */
function nextAnniversary(value) {
  if (!value) return null;

  const parts = value.split('-').map(Number);
  if (parts.length !== 3 || parts.some((part) => Number.isNaN(part))) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [, month, day] = parts;
  let next = new Date(today.getFullYear(), month - 1, day);
  next.setHours(0, 0, 0, 0);

  if (next < today) {
    next = new Date(today.getFullYear() + 1, month - 1, day);
    next.setHours(0, 0, 0, 0);
  }

  const days = Math.round((next.getTime() - today.getTime()) / 86400000);

  return { days, isToday: days === 0 };
}

/* ------------------------------------------------------------------ */
/* Cliente HTTP                                                        */
/* ------------------------------------------------------------------ */

async function api(path, options = {}) {
  const opts = { credentials: 'include', ...options };

  if (opts.body && typeof opts.body !== 'string') {
    opts.body = JSON.stringify(opts.body);
  }

  if (opts.body) {
    opts.headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  }

  const response = await fetch(API + path, opts);

  let payload = null;
  try {
    payload = await response.json();
  } catch (error) {
    payload = null;
  }

  if (response.status === 401) {
    window.location.replace('login.html');
    throw new Error('Tu sesión ha caducado.');
  }

  if (!response.ok || payload?.success === false) {
    throw new Error(payload?.message || `HTTP ${response.status}`);
  }

  return payload || {};
}

function toast(message) {
  const element = $('#toast');
  if (!element) {
    window.alert(message);
    return;
  }

  element.textContent = message;
  element.classList.add('show');
  window.setTimeout(() => element.classList.remove('show'), 2800);
}

/* ------------------------------------------------------------------ */
/* Accesos al estado                                                   */
/* ------------------------------------------------------------------ */

const me = () => state.dash?.usuario || {};
const partner = () => state.dash?.pareja || {};
const uid = (person) => Number(person?.id ?? person?.usuario_id ?? 0);
const miId = () => uid(me());
const parejaId = () => uid(partner());

function saldo(personId) {
  const row = (state.dash?.saldos?.usuarios || [])
    .find((item) => Number(item.usuario_id) === Number(personId));

  return Number(row?.saldo || 0);
}

function streakOf(personId) {
  const streak = state.dash?.streak;
  const miembros = streak?.miembros || state.dash?.cuidados?.miembros || [];

  return miembros.find((item) => Number(item.usuario_id) === Number(personId)) || {};
}

function plantOf(personId) {
  return (state.plants?.plantas || [])
    .find((item) => Number(item.usuario_id) === Number(personId)) || null;
}

function ownedItems() {
  return new Set((state.garden?.comprados || []).map(String));
}

/* ------------------------------------------------------------------ */
/* Render: jardín y resumen                                            */
/* ------------------------------------------------------------------ */

function setPersonName(select, index, text) {
  if (select?.options?.[index]) select.options[index].text = text;
}

function paintPlantCard(suffix, plantEntry, personId) {
  const plant = plantEntry?.planta || null;
  const streak = streakOf(personId);

  put(`#streak-${suffix}`, dias(streak.racha_actual || 0));

  if (!plant) {
    put(`#plant-${suffix}`, '🌱');
    put(`#species-${suffix}`, 'Sin planta elegida');
    put(`#level-${suffix}`, '—');
    put(`#progress-${suffix}`, '');
    put(`#progress-label-${suffix}`, 'Elige una planta para empezar');
    return;
  }

  const stage = Number(plant.etapa || 0);
  const stages = state.plants?.etapas || [];
  const nextStage = stages[stage + 1];

  put(`#plant-${suffix}`, plant.emoji || '🌱');
  put(`#species-${suffix}`, `${plant.nombre || 'Planta'} · ${plant.etapa_nombre || ''}`);
  put(`#level-${suffix}`, `Nivel ${stage + 1}`);

  const progress = $(`#progress-${suffix}`);
  if (progress) progress.style.width = `${Math.max(0, Math.min(100, Number(plant.progreso_etapa || 0)))}%`;

  if (plant.completada) {
    put(`#progress-label-${suffix}`, '¡En plena floración!');
  } else if (nextStage) {
    put(
      `#progress-label-${suffix}`,
      `${dias(plant.progreso_dias)} · ${faltanDias(plant.dias_para_siguiente)} para ${nextStage.nombre}`
    );
  } else {
    put(`#progress-label-${suffix}`, `${dias(plant.progreso_dias)} de cuidado`);
  }
}

function renderDash() {
  const yo = me();
  const otro = partner();

  put('#header-user', yo.nombre || 'Mi cuenta');
  put('#name-me', yo.nombre || 'Tú');
  put('#name-partner', otro.nombre || 'Tu pareja');

  put('#balance-me', money(saldo(miId())));
  put('#balance-partner', money(saldo(parejaId())));

  const conjunto = Number(state.dash?.saldos?.saldo_conjunto || 0);
  put('#total-balance', money(conjunto));

  paintPlantCard('me', plantOf(miId()), miId());
  paintPlantCard('partner', plantOf(parejaId()), parejaId());

  const streak = state.dash?.streak || {};
  const sharedDays = Number(streak.racha_actual || 0);
  const partnerName = otro.nombre || 'tu pareja';
  let sharedText = `${dias(sharedDays)} cuidando juntos`;

  if (!streak.completado_hoy) {
    if (streak.yo_he_entrado && !streak.pareja_ha_entrado) {
      sharedText = `${dias(sharedDays)} · falta que cuide ${partnerName}`;
    } else if (!streak.yo_he_entrado && streak.pareja_ha_entrado) {
      sharedText = `${dias(sharedDays)} · falta que cuides tú`;
    } else {
      sharedText = `${dias(sharedDays)} · cuidad hoy para sumar`;
    }
  }

  put('#shared-streak', sharedText);
  put('#shared-count', dias(sharedDays));
  put('#event-count', money(state.events.total));

  const careButton = $('#care-today');
  if (careButton) {
    const already = Boolean(streak.yo_he_entrado || streak.cuido_hoy);
    careButton.disabled = already;
    careButton.textContent = already ? '✓ Ya has cuidado hoy' : '＋ Cuidar el jardín hoy';
  }

  const formPerson = $('#event-form')?.elements?.person;
  setPersonName(formPerson, 0, yo.nombre || 'Yo');
  setPersonName(formPerson, 1, otro.nombre || 'Mi pareja');

  const filterPerson = $('#filter-person');
  setPersonName(filterPerson, 1, yo.nombre || 'Yo');
  setPersonName(filterPerson, 2, otro.nombre || 'Mi pareja');

  renderAnniversary();
}

/* ------------------------------------------------------------------ */
/* Render: actividad                                                   */
/* ------------------------------------------------------------------ */

const ORIGENES = {
  manual: '',
  tienda: 'Tienda',
  tarea: 'Tarea',
  bono: 'Bono',
  planta: 'Planta',
  jardin: 'Jardín',
};

function renderEvents() {
  const list = $('#event-list');
  if (!list) return;

  list.replaceChildren();

  const items = state.events.items || [];
  const empty = $('#events-empty');
  if (empty) empty.hidden = items.length > 0;

  items.forEach((event) => {
    const effect = String(event.efecto || '').toLowerCase();
    const isIncome = effect === 'suma';
    const amount = Number(event.coste || 0);
    const origin = ORIGENES[event.origen] || '';

    const row = document.createElement('article');
    row.className = 'event-row';

    const symbol = document.createElement('span');
    symbol.className = `event-symbol ${isIncome ? 'income' : 'expense'}`;
    symbol.textContent = isIncome ? '+' : '−';

    const detail = document.createElement('div');
    detail.className = 'event-detail';

    const title = document.createElement('b');
    title.textContent = event.nombre || 'Movimiento';

    const meta = document.createElement('small');
    const personName = event.beneficiario_nombre || event.usuario_nombre || 'Alguien';
    const details = [personName, formatDate(event.fecha)];
    if (origin) details.push(origin);
    meta.textContent = details.join(' · ');

    detail.append(title, meta);

    const quantity = document.createElement('strong');
    quantity.textContent = `${isIncome ? '+' : '−'}${money(amount)} F`;
    quantity.className = `event-amount ${isIncome ? 'income' : 'expense'}`;

    row.append(symbol, detail, quantity);
    list.append(row);
  });
}

async function loadEvents() {
  const params = new URLSearchParams({ orden: 'fecha', dir: 'desc', limite: '200' });

  const person = $('#filter-person')?.value || 'all';
  if (person === 'me') params.set('afectado_id', String(miId()));
  if (person === 'partner') params.set('afectado_id', String(parejaId()));

  const type = $('#filter-type')?.value || 'all';
  if (type === 'income') params.set('efecto', 'suma');
  if (type === 'expense') params.set('efecto', 'resta');

  const search = ($('#search-events')?.value || '').trim();
  if (search) params.set('nombre', search);

  const response = await api(`eventos_list.php?${params.toString()}`);

  state.events.items = Array.isArray(response.data) ? response.data : [];
  state.events.total = Number(response.meta?.total ?? state.events.items.length);

  renderEvents();
  put('#event-count', money(state.events.total));
}

/* ------------------------------------------------------------------ */
/* Render: tienda e inventario                                         */
/* ------------------------------------------------------------------ */

function renderShop() {
  const grid = $('#shop-grid');
  if (!grid) return;

  grid.replaceChildren();
  put('#shop-wallet', money(saldo(miId())));

  const owned = ownedItems();
  const catalogo = state.garden?.catalogo || [];

  catalogo.forEach((item) => {
    const key = String(item.clave || '');
    if (!key) return;

    const card = document.createElement('article');
    card.className = 'shop-item';

    const art = document.createElement('span');
    art.className = 'shop-art';
    art.textContent = item.emoji || '🌼';

    const name = document.createElement('b');
    name.textContent = item.nombre || key;

    const description = document.createElement('small');
    description.textContent = item.descripcion || '';

    const type = document.createElement('small');
    type.textContent = item.tipo === 'planta' ? 'Planta' : 'Adorno';

    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.buyItem = key;

    if (owned.has(key)) {
      button.textContent = 'En el jardín';
      button.disabled = true;
    } else if (Number(item.precio) > MAX_COINS) {
      button.textContent = 'Fuera de límite';
      button.disabled = true;
    } else if (Number(item.precio) <= 0) {
      button.textContent = 'Gratis';
      button.disabled = true;
    } else {
      button.textContent = `${money(item.precio)} FamilyCoins`;
    }

    card.append(art, name, description, type, button);
    grid.append(card);
  });
}

function renderInventory() {
  const list = $('#inventory-list');
  if (!list) return;

  list.replaceChildren();

  const inventario = state.garden?.inventario || [];
  const empty = $('#inventory-empty');
  if (empty) empty.hidden = inventario.length > 0;

  inventario.forEach((item) => {
    const chip = document.createElement('span');
    chip.className = 'inventory-item';

    const art = document.createElement('span');
    art.textContent = item.emoji || '🌼';

    const name = document.createElement('b');
    name.textContent = item.nombre || item.item_clave;

    const author = document.createElement('small');
    author.textContent = `por ${item.comprado_por_nombre || 'alguien'}`;

    chip.append(art, name, author);
    list.append(chip);
  });
}

/* ------------------------------------------------------------------ */
/* Render: plantas                                                     */
/* ------------------------------------------------------------------ */

function renderPlantChoices() {
  const wrap = $('#plant-choices');
  if (!wrap) return;

  wrap.replaceChildren();

  const owned = ownedItems();
  const catalogo = state.plants?.catalogo || [];

  if (catalogo.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'muted';
    empty.textContent = 'No hay plantas disponibles.';
    wrap.append(empty);
    return;
  }

  catalogo.forEach((plant) => {
    const key = String(plant.clave || plant.id || '');
    if (!key) return;

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'plant-choice';

    if (key === String(state.selectedPlant)) {
      button.classList.add('selected');
    }

    const emoji = document.createElement('span');
    emoji.textContent = plant.emoji || '🌱';

    const name = document.createElement('b');
    name.textContent = plant.nombre || key;

    const description = document.createElement('small');
    description.textContent = plant.descripcion || '';

    const locked = Number(plant.precio) > 0 && !owned.has(key);

    if (locked) {
      button.disabled = true;
      description.textContent = 'En la tienda';
    }

    button.append(emoji, name, description);

    button.addEventListener('click', () => {
      state.selectedPlant = key;
      renderPlantChoices();
    });

    wrap.append(button);
  });
}

function openPlantDialog() {
  const entry = plantOf(miId());
  state.selectedPlant = entry?.planta?.clave || entry?.planta?.planta_id || null;

  const title = $('#plant-dialog-title');
  if (title) title.textContent = 'Tu planta';

  renderPlantChoices();
  $('#plant-dialog')?.showModal();
}

/* ------------------------------------------------------------------ */
/* Render: logros y recuerdos                                          */
/* ------------------------------------------------------------------ */

function renderAchievements() {
  const list = $('#achievement-list');
  if (!list) return;

  list.replaceChildren();

  state.achievements.forEach((achievement) => {
    const unlocked = achievement.desbloqueado === true;

    const card = document.createElement('article');
    card.className = `achievement${unlocked ? '' : ' locked'}`;

    const icon = document.createElement('span');
    icon.className = 'achievement-icon';
    icon.textContent = achievement.emoji || '✦';

    const text = document.createElement('div');

    const title = document.createElement('b');
    title.textContent = achievement.titulo || 'Logro';

    const detail = document.createElement('small');
    detail.textContent = achievement.detalle || '';

    const status = document.createElement('small');
    status.textContent = unlocked
      ? 'Desbloqueado'
      : `${Number(achievement.progreso || 0)}/${Number(achievement.objetivo || 1)}`;

    text.append(title, detail, status);
    card.append(icon, text);
    list.append(card);
  });
}

function renderMemories() {
  const list = $('#memory-list');
  if (!list) return;

  list.replaceChildren();
  put('#memory-count', money(state.memories.length));

  const empty = $('#memories-empty');
  if (empty) empty.hidden = state.memories.length > 0;

  state.memories.forEach((memory) => {
    const card = document.createElement('article');
    card.className = 'memory-card';

    const title = document.createElement('b');
    title.textContent = memory.titulo || 'Recuerdo';

    const meta = document.createElement('small');
    meta.textContent = `${formatDate(memory.fecha)} · ${memory.creado_por_nombre || 'Alguien'}`;

    const note = document.createElement('p');
    note.textContent = memory.nota || '';

    card.append(title, meta, note);
    list.append(card);
  });
}

/* ------------------------------------------------------------------ */
/* Render: aniversario                                                 */
/* ------------------------------------------------------------------ */

function renderAnniversary() {
  const info = state.dash?.pareja_info || null;
  const fecha = info?.fecha_aniversario || null;
  const titulo = info?.titulo_aniversario || 'Nuestro aniversario';

  const form = $('#anniversary-form');
  if (form) {
    if (form.elements.title) form.elements.title.value = info?.titulo_aniversario || '';
    if (form.elements.date) form.elements.date.value = fecha || '';
  }

  if (!fecha) {
    put('#anniversary-message', 'Guardad vuestra fecha especial');
    put('#anniversary-count', '—');
    put('#anniversary-caption', 'Configurad vuestra fecha');
    return;
  }

  const next = nextAnniversary(fecha);

  put('#anniversary-message', `${titulo} · ${formatLongDate(fecha)}`);
  put('#anniversary-count', next?.isToday ? '¡Hoy!' : `${next?.days ?? 0} días`);
  put('#anniversary-caption', next?.isToday ? 'Feliz aniversario' : 'Para celebrar');
}

/* ------------------------------------------------------------------ */
/* Render: estadísticas                                                */
/* ------------------------------------------------------------------ */

function renderStatsPeople(rows) {
  const container = $('#stats-people');
  if (!container) return;

  container.replaceChildren();

  const withData = [...rows].reverse().find((row) => Number(row.eventos) > 0)
    || rows[rows.length - 1]
    || null;

  const people = withData?.por_usuario || [];

  if (people.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'muted';
    empty.textContent = 'Sin movimientos en el periodo.';
    container.append(empty);
    return;
  }

  people.forEach((person) => {
    const chip = document.createElement('span');
    chip.className = 'stats-person';

    const name = document.createElement('b');
    name.textContent = person.nombre || `Usuario ${person.usuario_id}`;

    const net = document.createElement('small');
    const neto = Number(person.neto || 0);
    net.textContent = `${neto >= 0 ? '+' : '−'}${money(Math.abs(neto))} neto`;
    net.className = neto >= 0 ? 'income' : 'expense';

    chip.append(name, net);
    container.append(chip);
  });
}

function renderChart(stats) {
  const canvas = $('#activity-chart');
  if (!canvas || !window.Chart) return;

  const rows = stats?.data || [];
  const labels = rows.map((row) => row.etiqueta || row.periodo);

  if (state.chart) state.chart.destroy();

  state.chart = new window.Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: 'Ingresos',
          data: rows.map((row) => Number(row.total_suma || 0)),
          backgroundColor: '#75b99b',
          borderRadius: 6,
        },
        {
          label: 'Gastos',
          data: rows.map((row) => Number(row.total_resta || 0)),
          backgroundColor: '#e98b7d',
          borderRadius: 6,
        },
        {
          label: 'Neto',
          type: 'line',
          data: rows.map((row) => Number(row.neto || 0)),
          borderColor: '#43896d',
          backgroundColor: '#43896d',
          tension: 0.3,
          pointRadius: 3,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { boxWidth: 12, font: { size: 10 } } },
      },
      scales: {
        x: { grid: { display: false }, ticks: { font: { size: 9 } } },
        y: { beginAtZero: true, ticks: { font: { size: 9 } } },
      },
    },
  });

  renderStatsPeople(rows);
}

async function loadStats() {
  const granularity = $('#chart-period')?.value || 'mes';
  const response = await api(`stats.php?granularidad=${encodeURIComponent(granularity)}`);

  state.stats = response;
  renderChart(response);
}

/* ------------------------------------------------------------------ */
/* Carga general                                                       */
/* ------------------------------------------------------------------ */

async function loadCore() {
  // dashboard.php devuelve en una sola llamada el panel, los saldos, la racha,
  // el jardín, las plantas, los logros y los recuerdos. Así un fallo parcial
  // no bloquea el repintado de la racha ni del resto del panel.
  const dashboard = await api('dashboard.php');
  state.dash = dashboard.data || null;

  if (!state.dash?.tiene_pareja) {
    window.location.replace('vincular.html');
    return false;
  }

  state.garden = state.dash.jardin || null;
  state.plants = state.dash.planta || null;
  state.achievements = Array.isArray(state.dash.logros) ? state.dash.logros : [];
  state.memories = Array.isArray(state.dash.recuerdos) ? state.dash.recuerdos : [];

  renderDash();
  renderShop();
  renderInventory();
  renderAchievements();
  renderMemories();

  return true;
}

async function refreshAll() {
  const ready = await loadCore();
  if (!ready) return;

  const extras = await Promise.allSettled([loadEvents(), loadStats()]);
  const failed = extras.find((result) => result.status === 'rejected');
  if (failed) throw failed.reason;
}

/* ------------------------------------------------------------------ */
/* Arranque y eventos                                                  */
/* ------------------------------------------------------------------ */

document.addEventListener('DOMContentLoaded', async () => {
  put(
    '#today-label',
    new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })
  );

  const today = dateISO();

  if ($('#event-form')?.elements?.date) $('#event-form').elements.date.value = today;
  if ($('#memory-form')?.elements?.date) $('#memory-form').elements.date.value = today;

  try {
    await refreshAll();
  } catch (error) {
    toast(error.message);
  }

  /* Cuidado diario */
  $('#care-today')?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    if (button.disabled) return;

    const previousText = button.textContent;
    button.disabled = true;
    button.textContent = 'Registrando…';

    try {
      const response = await api('streak_checkin.php', { method: 'POST', body: '{}' });

      // El check-in ya devuelve el estado completo de la racha: se pinta al
      // instante, sin esperar al resto de peticiones del panel.
      if (response.data && state.dash) {
        state.dash.streak = { ...(state.dash.streak || {}), ...response.data };
      }

      renderDash();
      toast(response.message || 'Cuidado registrado');

      refreshAll().catch((error) => toast(error.message));
    } catch (error) {
      button.disabled = false;
      button.textContent = previousText;
      toast(error.message);
    }
  });

  /* Nuevo movimiento */
  $('#event-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();

    const form = event.currentTarget;
    const data = new FormData(form);

    const name = String(data.get('title') || '').trim();
    const amount = Number(data.get('amount'));
    const date = String(data.get('date') || '');
    const person = String(data.get('person') || 'me');
    const type = String(data.get('type') || 'expense');

    if (!name) {
      toast('Ponle un nombre al movimiento.');
      return;
    }

    if (!Number.isInteger(amount) || amount < 1 || amount > MAX_COINS) {
      toast(`La cantidad debe estar entre 1 y ${MAX_COINS} coins.`);
      return;
    }

    try {
      const response = await api('movimiento_create.php', {
        method: 'POST',
        body: {
          nombre: name,
          fecha: date,
          importe: amount,
          tipo: type === 'income' ? 'income' : 'expense',
          persona: person === 'partner' ? 'partner' : 'me',
        },
      });

      form.reset();
      if (form.elements.date) form.elements.date.value = today;

      await refreshAll();
      toast(response.message || 'Movimiento guardado');
    } catch (error) {
      toast(error.message);
    }
  });

  /* Compra en la tienda */
  $('#shop-grid')?.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-buy-item]');
    if (!button) return;

    try {
      const response = await api('jardin_comprar.php', {
        method: 'POST',
        body: { clave: button.dataset.buyItem },
      });

      await refreshAll();
      toast(response.message || 'Compra realizada');
    } catch (error) {
      toast(error.message);
    }
  });

  /* Cambiar de planta */
  $('#edit-plant-me')?.addEventListener('click', openPlantDialog);

  $('#save-plant')?.addEventListener('click', async () => {
    if (!state.selectedPlant) {
      toast('Selecciona una planta');
      return;
    }

    try {
      const response = await api('planta_elegir.php', {
        method: 'POST',
        body: { planta_id: state.selectedPlant },
      });

      $('#plant-dialog')?.close();
      await refreshAll();
      toast(response.message || 'Planta actualizada');
    } catch (error) {
      toast(error.message);
    }
  });

  /* Filtros de actividad */
  let searchTimer = null;

  $('#search-events')?.addEventListener('input', () => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => {
      loadEvents().catch((error) => toast(error.message));
    }, 300);
  });

  $('#filter-person')?.addEventListener('change', () => {
    loadEvents().catch((error) => toast(error.message));
  });

  $('#filter-type')?.addEventListener('change', () => {
    loadEvents().catch((error) => toast(error.message));
  });

  $('#reset-filters')?.addEventListener('click', () => {
    if ($('#search-events')) $('#search-events').value = '';
    if ($('#filter-person')) $('#filter-person').value = 'all';
    if ($('#filter-type')) $('#filter-type').value = 'all';
    loadEvents().catch((error) => toast(error.message));
  });

  /* Gráfica */
  $('#chart-period')?.addEventListener('change', () => {
    loadStats().catch((error) => toast(error.message));
  });

  /* Nuevo recuerdo */
  $('#memory-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();

    const form = event.currentTarget;
    const data = new FormData(form);

    try {
      const response = await api('recuerdo_create.php', {
        method: 'POST',
        body: {
          titulo: String(data.get('title') || '').trim(),
          fecha: String(data.get('date') || ''),
          nota: String(data.get('note') || '').trim(),
        },
      });

      form.reset();
      if (form.elements.date) form.elements.date.value = today;

      const memories = await api('recuerdos_list.php?limite=200');
      state.memories = Array.isArray(memories.data) ? memories.data : [];
      renderMemories();

      toast(response.message || 'Recuerdo guardado');
    } catch (error) {
      toast(error.message);
    }
  });

  /* Aniversario */
  $('#edit-anniversary')?.addEventListener('click', () => {
    renderAnniversary();
    $('#anniversary-dialog')?.showModal();
  });

  $('#anniversary-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();

    const data = new FormData(event.currentTarget);

    try {
      const response = await api('pareja_aniversario.php', {
        method: 'POST',
        body: {
          titulo: String(data.get('title') || '').trim(),
          fecha_aniversario: String(data.get('date') || ''),
        },
      });

      $('#anniversary-dialog')?.close();
      await loadCore();
      toast(response.message || 'Fecha especial guardada');
    } catch (error) {
      toast(error.message);
    }
  });
});
