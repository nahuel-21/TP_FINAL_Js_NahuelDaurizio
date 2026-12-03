const API_BASE = "https://site.api.espn.com/apis";
const INTERVALO_ACTUALIZACION = 60000;

const LIGAS = {
  "arg.1": { nombre: "Liga Profesional", tieneTabla: true },
  "arg.copa": { nombre: "Copa Argentina", tieneTabla: false },
  "conmebol.libertadores": { nombre: "Copa Libertadores", tieneTabla: true },
  "conmebol.sudamericana": { nombre: "Copa Sudamericana", tieneTabla: true },
};

let ligaActual = "arg.1";
let filtroEstado = "todos";
let textoBusqueda = "";
let partidosCargados = [];
let temporizador = null;

const grid = document.getElementById("partidosGrid");
const estado = document.getElementById("estado");
const tablas = document.getElementById("tablas");
const tituloTabla = document.getElementById("tituloTabla");
const actualizado = document.getElementById("actualizado");

function formatoFechaApi(fecha) {
  const a = fecha.getFullYear();
  const m = String(fecha.getMonth() + 1).padStart(2, "0");
  const d = String(fecha.getDate()).padStart(2, "0");
  return `${a}${m}${d}`;
}

function listaDeFechas(diasAtras, diasAdelante) {
  const fechas = [];
  for (let i = -diasAtras; i <= diasAdelante; i++) {
    const fecha = new Date();
    fecha.setDate(fecha.getDate() + i);
    fechas.push(formatoFechaApi(fecha));
  }
  return fechas;
}

function formatoFechaLocal(iso) {
  return new Date(iso).toLocaleString("es-AR", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

async function obtenerDatos(url) {
  const respuesta = await fetch(url);
  if (!respuesta.ok) {
    throw new Error(`Error ${respuesta.status} al consultar la API`);
  }
  return respuesta.json();
}

function obtenerPartidosDelDia(liga, fecha) {
  return obtenerDatos(`${API_BASE}/site/v2/sports/soccer/${liga}/scoreboard?dates=${fecha}`);
}

async function obtenerPartidos(liga, fechas) {
  const respuestas = await Promise.allSettled(fechas.map((fecha) => obtenerPartidosDelDia(liga, fecha)));
  const exitosas = respuestas.filter((r) => r.status === "fulfilled");
  if (exitosas.length === 0) throw new Error("La API no respondió");

  const partidos = new Map();
  exitosas.forEach((r) => {
    (r.value.events || []).forEach((evento) => partidos.set(evento.id, evento));
  });
  return [...partidos.values()];
}

function obtenerTabla(liga) {
  return obtenerDatos(`${API_BASE}/v2/sports/soccer/${liga}/standings`);
}

function mostrarCargando(contenedor, texto = "Cargando...") {
  contenedor.classList.remove("error");
  contenedor.innerHTML = `<div class="spinner"></div><p>${texto}</p>`;
}

function mostrarError(contenedor, texto) {
  contenedor.classList.add("error");
  contenedor.innerHTML = `⚠️ ${texto}`;
}

function limpiarEstado() {
  estado.classList.remove("error");
  estado.innerHTML = "";
}

function crearFilaEquipo(competidor, resultado) {
  const fila = document.createElement("div");
  fila.className = "team-row" + (resultado ? ` ${resultado}` : "");

  const escudo = document.createElement("img");
  escudo.src = competidor.team.logo || "";
  escudo.alt = `Escudo de ${competidor.team.displayName}`;
  escudo.loading = "lazy";
  escudo.onerror = () => (escudo.style.visibility = "hidden");

  const nombre = document.createElement("span");
  nombre.className = "team-name";
  nombre.textContent = competidor.team.displayName;

  const info = document.createElement("div");
  info.className = "team-info";
  info.append(escudo, nombre);

  const goles = document.createElement("span");
  goles.className = "team-score";
  goles.textContent = competidor.score ?? "-";

  fila.append(info, goles);
  return fila;
}

function crearBadge(status) {
  const badge = document.createElement("span");
  badge.className = "badge-status";
  const estadoPartido = status.type.state;

  if (estadoPartido === "in") {
    badge.classList.add("live");
    badge.textContent = `EN VIVO ${status.displayClock}`;
  } else if (estadoPartido === "post") {
    badge.textContent = status.type.completed ? "Finalizado" : status.type.description;
  } else {
    badge.textContent = status.type.name === "STATUS_POSTPONED" ? "Postergado" : "Programado";
  }
  return badge;
}

function crearTarjetaPartido(evento) {
  const competencia = evento.competitions[0];
  const local = competencia.competitors.find((c) => c.homeAway === "home");
  const visitante = competencia.competitors.find((c) => c.homeAway === "away");
  const estadoPartido = evento.status.type.state;

  const tarjeta = document.createElement("article");
  tarjeta.className = "match-card" + (estadoPartido === "in" ? " live" : "");

  const cabecera = document.createElement("div");
  cabecera.className = "match-header";
  const fecha = document.createElement("span");
  fecha.textContent = formatoFechaLocal(evento.date);
  cabecera.append(fecha, crearBadge(evento.status));

  const golesL = Number(local.score);
  const golesV = Number(visitante.score);
  const terminado = estadoPartido === "post";
  let resultadoL = "";
  let resultadoV = "";
  if (terminado && golesL !== golesV) {
    resultadoL = golesL > golesV ? "winner" : "loser";
    resultadoV = golesV > golesL ? "winner" : "loser";
  }

  tarjeta.append(
    cabecera,
    crearFilaEquipo(local, resultadoL),
    crearFilaEquipo(visitante, resultadoV)
  );

  const estadio = competencia.venue?.fullName;
  if (estadio) {
    const info = document.createElement("p");
    info.className = "match-footer";
    info.textContent = `🏟️ ${estadio}`;
    tarjeta.append(info);
  }

  return tarjeta;
}

function renderizarPartidos() {
  grid.innerHTML = "";

  const filtrados = partidosCargados.filter((evento) => {
    const coincideEstado = filtroEstado === "todos" || evento.status.type.state === filtroEstado;
    const nombres = evento.competitions[0].competitors
      .map((c) => c.team.displayName.toLowerCase())
      .join(" ");
    const coincideTexto = nombres.includes(textoBusqueda);
    return coincideEstado && coincideTexto;
  });

  if (filtrados.length === 0) {
    estado.classList.remove("error");
    estado.textContent = "No hay partidos para mostrar con esos filtros en estos días.";
    return;
  }

  limpiarEstado();
  filtrados.forEach((evento) => {
    grid.appendChild(crearTarjetaPartido(evento));
  });
}

async function cargarPartidos(liga, silencioso = false) {
  if (!silencioso) {
    grid.innerHTML = "";
    mostrarCargando(estado, `Cargando partidos de ${LIGAS[liga].nombre}...`);
  }

  try {
    const fechas = silencioso ? listaDeFechas(0, 0) : listaDeFechas(7, 7);
    const nuevos = await obtenerPartidos(liga, fechas);
    if (liga !== ligaActual) return;

    const todos = new Map();
    if (silencioso) partidosCargados.forEach((p) => todos.set(p.id, p));
    nuevos.forEach((p) => todos.set(p.id, p));

    const orden = { in: 0, pre: 1, post: 2 };
    partidosCargados = [...todos.values()].sort((a, b) => {
      const diferencia = orden[a.status.type.state] - orden[b.status.type.state];
      if (diferencia !== 0) return diferencia;
      const porFecha = new Date(a.date) - new Date(b.date);
      return a.status.type.state === "post" ? -porFecha : porFecha;
    });

    renderizarPartidos();
    actualizado.textContent = `Última actualización: ${new Date().toLocaleTimeString("es-AR")}`;
  } catch (error) {
    console.error(error);
    if (!silencioso) {
      mostrarError(estado, "No pudimos cargar los partidos. Revisá tu conexión e intentá de nuevo.");
    }
  }
}

function estadisticasComoObjeto(stats) {
  const resultado = {};
  for (const stat of stats) {
    resultado[stat.name] = stat.displayValue;
  }
  return resultado;
}

function crearTablaGrupo(grupo) {
  const contenedor = document.createElement("div");
  contenedor.className = "table-card";

  const titulo = document.createElement("div");
  titulo.className = "table-card-header";
  titulo.textContent = traducirGrupo(grupo.name);

  const tabla = document.createElement("table");
  tabla.innerHTML = `
    <thead>
      <tr><th>#</th><th>Equipo</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>DG</th><th>Pts</th></tr>
    </thead>`;
  const cuerpo = document.createElement("tbody");

  const filas = grupo.standings.entries
    .map((entrada) => ({ equipo: entrada.team, stats: estadisticasComoObjeto(entrada.stats) }))
    .sort((a, b) => Number(a.stats.rank) - Number(b.stats.rank));

  filas.forEach((fila, i) => {
    const tr = document.createElement("tr");
    const escudo = fila.equipo.logos?.[0]?.href || "";
    tr.innerHTML = `
      <td>${fila.stats.rank || i + 1}</td>
      <td class="club"><img src="${escudo}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">${fila.equipo.displayName}</td>
      <td>${fila.stats.gamesPlayed}</td>
      <td>${fila.stats.wins}</td>
      <td>${fila.stats.ties}</td>
      <td>${fila.stats.losses}</td>
      <td>${fila.stats.pointDifferential}</td>
      <td>${fila.stats.points}</td>`;
    cuerpo.appendChild(tr);
  });

  tabla.appendChild(cuerpo);
  contenedor.append(titulo, tabla);
  return contenedor;
}

function traducirGrupo(nombre = "") {
  return nombre.replace("Group", "Zona").replace("Overall", "General");
}

async function cargarTabla(liga) {
  tablas.innerHTML = "";

  if (!LIGAS[liga].tieneTabla) {
    tituloTabla.textContent = "Tabla de posiciones";
    tablas.innerHTML = `<p class="status-msg">La ${LIGAS[liga].nombre} se juega por eliminación directa, no tiene tabla.</p>`;
    return;
  }

  tituloTabla.textContent = `Tabla de posiciones · ${LIGAS[liga].nombre}`;
  const cargando = document.createElement("div");
  cargando.className = "status-msg";
  tablas.appendChild(cargando);
  mostrarCargando(cargando, "Cargando tabla...");

  try {
    const datos = await obtenerTabla(liga);
    if (liga !== ligaActual) return;
    tablas.innerHTML = "";

    const grupos = datos.children?.length ? datos.children : [{ name: datos.name, standings: datos.standings }];
    const conDatos = grupos.filter((g) => g.standings?.entries?.length);

    if (conDatos.length === 0) {
      tablas.innerHTML = `<p class="status-msg">Todavía no hay tabla disponible para este torneo.</p>`;
      return;
    }

    conDatos.forEach((grupo) => tablas.appendChild(crearTablaGrupo(grupo)));
  } catch (error) {
    console.error(error);
    mostrarError(cargando, "No pudimos cargar la tabla de posiciones.");
  }
}

function seleccionarLiga(liga) {
  ligaActual = liga;
  document.querySelectorAll(".tab-btn").forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.liga === liga);
  });
  cargarPartidos(liga);
  cargarTabla(liga);
  reiniciarActualizacion();
}

function reiniciarActualizacion() {
  clearInterval(temporizador);
  temporizador = setInterval(() => {
    if (!document.hidden) cargarPartidos(ligaActual, true);
  }, INTERVALO_ACTUALIZACION);
}

document.getElementById("tabs").addEventListener("click", (e) => {
  const tab = e.target.closest(".tab-btn");
  if (tab) seleccionarLiga(tab.dataset.liga);
});

document.querySelectorAll("[data-ir]").forEach((boton) => {
  boton.addEventListener("click", () => {
    seleccionarLiga(boton.dataset.ir);
    document.getElementById("partidos").scrollIntoView();
  });
});

document.getElementById("filtroEstado").addEventListener("click", (e) => {
  const chip = e.target.closest(".filter-pill");
  if (!chip) return;
  filtroEstado = chip.dataset.estado;
  document.querySelectorAll(".filter-pill").forEach((c) => c.classList.toggle("active", c === chip));
  renderizarPartidos();
});

document.getElementById("buscador").addEventListener("input", (e) => {
  textoBusqueda = e.target.value.trim().toLowerCase();
  renderizarPartidos();
});

document.getElementById("btnActualizar").addEventListener("click", () => {
  cargarPartidos(ligaActual);
  cargarTabla(ligaActual);
});

const menuBtn = document.getElementById("menuBtn");
const menu = document.getElementById("menu");

menuBtn.addEventListener("click", () => {
  const abierto = menu.classList.toggle("abierto");
  menuBtn.classList.toggle("abierto", abierto);
  menuBtn.setAttribute("aria-expanded", abierto);
});

menu.querySelectorAll("a").forEach((enlace) => {
  enlace.addEventListener("click", () => {
    menu.classList.remove("abierto");
    menuBtn.classList.remove("abierto");
    menuBtn.setAttribute("aria-expanded", "false");
  });
});

document.getElementById("anio").textContent = new Date().getFullYear();

const volverArriba = document.getElementById("volverArriba");
window.addEventListener("scroll", () => {
  volverArriba.classList.toggle("visible", window.scrollY > 400);
});
volverArriba.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

const formulario = document.getElementById("formulario");
const selectEquipo = document.getElementById("equipo");
const regexEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const EQUIPOS_RESPALDO = [
  "Argentinos Juniors", "Banfield", "Boca Juniors", "Estudiantes de La Plata", "Huracán",
  "Independiente", "Lanús", "Newell's Old Boys", "Racing Club", "River Plate",
  "Rosario Central", "San Lorenzo", "Talleres", "Vélez Sarsfield",
];

function llenarSelectEquipos(nombres) {
  [...new Set(nombres)].sort((a, b) => a.localeCompare(b, "es")).forEach((nombre) => {
    const opcion = document.createElement("option");
    opcion.value = nombre;
    opcion.textContent = nombre;
    selectEquipo.appendChild(opcion);
  });
}

async function cargarEquiposFormulario() {
  try {
    const datos = await obtenerTabla("arg.1");
    const nombres = [];
    (datos.children || []).forEach((grupo) => {
      grupo.standings.entries.forEach((entrada) => nombres.push(entrada.team.displayName));
    });
    llenarSelectEquipos(nombres.length ? nombres : EQUIPOS_RESPALDO);
  } catch {
    llenarSelectEquipos(EQUIPOS_RESPALDO);
  }
}

function marcarError(campoId, errorId, mensaje) {
  const campo = document.getElementById(campoId);
  document.getElementById(errorId).textContent = mensaje;
  if (campo) campo.classList.toggle("invalido", mensaje !== "");
  return mensaje === "";
}

function validarNombre() {
  const valor = document.getElementById("nombre").value.trim();
  if (valor === "") return marcarError("nombre", "errorNombre", "El nombre es obligatorio.");
  if (valor.length < 2) return marcarError("nombre", "errorNombre", "El nombre debe tener al menos 2 letras.");
  return marcarError("nombre", "errorNombre", "");
}

function validarEmail() {
  const valor = document.getElementById("email").value.trim();
  if (valor === "") return marcarError("email", "errorEmail", "El correo es obligatorio.");
  if (!regexEmail.test(valor)) return marcarError("email", "errorEmail", "Ingresá un correo válido (ej: nombre@mail.com).");
  return marcarError("email", "errorEmail", "");
}

function validarEquipo() {
  if (selectEquipo.value === "") return marcarError("equipo", "errorEquipo", "Elegí tu equipo favorito.");
  return marcarError("equipo", "errorEquipo", "");
}

function validarTorneos() {
  const marcados = formulario.querySelectorAll('input[name="torneos"]:checked');
  if (marcados.length === 0) return marcarError(null, "errorTorneos", "Elegí al menos un torneo.");
  return marcarError(null, "errorTorneos", "");
}

document.getElementById("nombre").addEventListener("input", validarNombre);
document.getElementById("email").addEventListener("blur", validarEmail);
selectEquipo.addEventListener("change", validarEquipo);
formulario.querySelectorAll('input[name="torneos"]').forEach((c) => c.addEventListener("change", validarTorneos));

const mensaje = document.getElementById("mensaje");
const contador = document.getElementById("contador");
mensaje.addEventListener("input", () => {
  contador.textContent = `${mensaje.value.length} / 300`;
});

formulario.addEventListener("submit", (e) => {
  e.preventDefault();
  const exito = document.getElementById("exito");
  exito.textContent = "";

  const resultados = [validarNombre(), validarEmail(), validarEquipo(), validarTorneos()];
  const todoOk = resultados.every(Boolean);

  if (!todoOk) {
    formulario.querySelector(".invalido")?.focus();
    return;
  }

  const nombre = document.getElementById("nombre").value.trim();
  exito.textContent = `¡Gracias, ${nombre}! Te vamos a avisar cuando juegue ${selectEquipo.value}. ⚽`;
  formulario.reset();
  contador.textContent = "0 / 300";
});

seleccionarLiga(ligaActual);
cargarEquiposFormulario();
