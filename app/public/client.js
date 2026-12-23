/**
 * Tres pantallas sobre la misma sala:
 *   /        móvil de cada jugador
 *   /?dj     panel del DJ
 *   /?tele   pantalla grande
 * El servidor decide todo; aquí solo se pinta `view` y se mandan intenciones.
 */
const q = new URLSearchParams(location.search);
const room = q.get("room") || "main";
const MODE = q.has("dj") ? "dj" : q.has("tele") ? "tele" : "movil";
const link = (m) => {
  const u = new URL("/", location.origin);
  if (room !== "main") u.searchParams.set("room", room);
  return u.href + (m ? (u.search ? "&" : "?") + m : "");
};

const MOMENTS = {
  joven: "La bailaba de joven",
  favorita: "Es de mis favoritas",
  alguien: "Me recuerda a alguien",
  amor: "Un amor o un ligue",
  viaje: "Un viaje o un verano",
  tierra: "Un momento «tierra, trágame»",
};

const TEAMS = ["Los Turrones", "Los Polvorones", "Los Mazapanes"];
const TESTS = {
  tres: { t: "Tres segundos", pts: 3, buzz: 1, d: "Suenan solo tres segundos. El primero que pulse dice canción y artista.", dj: "Pincha 3 segundos y corta." },
  mezcla: { t: "Dos en una", pts: 3, buzz: 1, d: "Suenan dos canciones mezcladas. El primero que pulse tiene que decir las dos.", dj: "Mezcla una de ahora con una de antes." },
  letra: { t: "Sigue la letra", pts: 2, d: "Cuando se corte la música, el equipo tiene que seguir cantando.", dj: "Un equipo cada vez. Corta justo antes del estribillo." },
  baile: { t: "Bailar como entonces", pts: 2, d: "Una persona joven y una mayor de cada equipo bailan la canción como en su época. Deciden los aplausos.", dj: "Pon algo que los mayores bailaran de jóvenes." },
};
const GENS = `<option value="joven">De los jóvenes</option><option value="mayor">De los mayores</option>`;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const pl = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// ── identidad ──
let pid;
try { pid = localStorage.getItem("cs:pid"); } catch {}
if (!pid) {
  pid = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
  try { localStorage.setItem("cs:pid", pid); } catch {}
}

// ── red ──
let ws, retry = 0, lastMsg = 0, v = null, timer;
function connect() {
  clearTimeout(timer);
  const s = (ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws/${encodeURIComponent(room)}`));
  s.onopen = () => { retry = 0; s.send(JSON.stringify({ type: "join", playerId: pid })); };
  s.onmessage = (e) => {
    lastMsg = Date.now();
    if (e.data === "__pong") return;
    let m;
    try { m = JSON.parse(e.data); } catch { return; }
    if (m.type === "error") toast(m.error);
    if (m.type === "state" && m.view) { v = m.view; paint(); }
  };
  s.onclose = () => {
    if (s !== ws) return;
    if (retry > 1) toast("Sin conexión, reintentando…");
    timer = setTimeout(connect, Math.min(5000, 400 * 2 ** retry++));
  };
}
const up = () => ws && ws.readyState === 1;
setInterval(() => up() && ws.send("__ping"), 20000);
// Al volver de bloquear el móvil el socket puede estar muerto sin avisar.
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return;
  if (!up()) { retry = 0; connect(); return; }
  const t = Date.now();
  ws.send("__ping");
  setTimeout(() => { if (lastMsg < t) { retry = 0; connect(); } }, 2500);
});
function act(action) {
  if (!up()) { toast("Sin conexión, prueba otra vez"); return false; }
  ws.send(JSON.stringify({ type: "action", action }));
  return true;
}
let tt;
function toast(m) { $("toast").textContent = m; clearTimeout(tt); tt = setTimeout(() => ($("toast").textContent = ""), 3500); }

// ── pintado: conserva lo que se está escribiendo ──
const ui = { confirm: null, hide: true };
try { ui.hide = localStorage.getItem("cs:hide") !== "0"; } catch {}
let last = "";
function paint() {
  if (!v) return;
  const html = MODE === "dj" ? dj() : MODE === "tele" ? tele() : movil();
  document.body.classList.toggle("spin", v.phase === "vote");
  $("app").className = MODE === "tele" ? "tv" : "";
  if (html === last) return;
  last = html;
  const keep = {}, a = document.activeElement, focus = a && a.id;
  let sel = null;
  try { sel = [a.selectionStart, a.selectionEnd]; } catch {}
  $("app").querySelectorAll("input,textarea,select").forEach((e) => (keep[e.id] = e.value));
  $("app").innerHTML = html;
  for (const id in keep) {
    const e = $(id);
    if (e && !e.dataset.fixed) e.value = keep[id];
  }
  if (focus && $(focus)) {
    $(focus).focus({ preventScroll: true });
    try { if (sel) $(focus).setSelectionRange(...sel); } catch {}
  }
}

const nameOf = (k) => (v.players.find((p) => p.k === k) || {}).name || "";
const pic = (k, c = "") => {
  const p = v.players.find((x) => x.k === k);
  if (!p) return "";
  return p.photo ? `<img class="pic ${c}" alt="" src="/foto/${encodeURIComponent(room)}/${p.k}?${p.photo}">` : `<span class="pic ${c}" aria-hidden="true">${esc([...p.name][0]).toUpperCase()}</span>`;
};
const names = (ks) => ks.map(nameOf).join(", ");
const sorted = () => [...v.players].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, "es"));
const rank = (n = 99) => `<ol class="rank">${sorted().slice(0, n).map((p) => {
  const g = v.round?.reveal?.gains?.[p.k];
  return `<li>${pic(p.k, "s")}<span>${esc(p.name)}</span>${g ? `<span class="pts">+${g}</span>` : ""}<b>${p.score}</b></li>`;
}).join("")}</ol>`;

const songForm = (pre, extra = "") => `
<form data-f="song" class="card" id="${pre}form">
  <h2>${pre === "h" ? "Añadir una canción" : v.mySongs.length ? "Añade otra canción" : "Tu primera canción"}</h2>
  ${extra}
  <label>Canción y artista<input id="${pre}title" maxlength="100" placeholder="Escríbela lo más clara posible" autocomplete="off"></label>
  <label>¿Qué te recuerda?<select id="${pre}moment"><option value="">Elige una opción</option>${Object.entries(MOMENTS).map(([k, t]) => `<option value="${k}">${t}</option>`).join("")}</select></label>
  <label>La historia, en una frase<textarea id="${pre}story" maxlength="240" placeholder="Se lee cuando descubrimos de quién es"></textarea></label>
  <button class="go">Guardar en secreto</button>
</form>`;

const teamBoard = () => `<ol class="rank">${v.teams.map((t, i) => ({ ...t, i })).sort((a, b) => b.score - a.score).map((t) => `<li><span>${TEAMS[t.i]}</span><b>${t.score}</b></li>`).join("")}</ol>`;
const teamList = () => v.teams.map((_, i) => `<div><h3 class="pts">${TEAMS[i]}</h3><p>${esc(names(v.players.filter((p) => p.team === i).map((p) => p.k)))}</p></div>`).join("");
const buzzer = () => v.players.find((p) => p.k === v.battle?.buzz);
const wonText = () => (v.battle.won < 0 ? "Nadie se lo lleva" : `¡Punto para ${TEAMS[v.battle.won]}!`);

function revealBox() {
  const x = v.round.reveal;
  return `<div class="card"><p class="muted">Era de…</p>${pic(x.by, "l")}<p class="big" style="font-size:2.6em;color:var(--gold)">${esc(nameOf(x.by))}</p>
  <h3>${esc(x.title)}</h3><p class="pts">${MOMENTS[x.moment]}</p>${x.story ? `<p>«${esc(x.story)}»</p>` : ""}
  <p class="muted">${x.right.length ? `Acertaron: ${esc(names(x.right))}` : "¡No lo ha acertado nadie!"}</p></div>`;
}

// ── móvil ──
function movil() {
  const html = jugador();
  return v.isHost ? `<a class="btn sm" style="background:#4a1226;justify-self:start" href="${esc(link("dj"))}">Volver al panel del DJ</a>${html}` : html;
}
function jugador() {
  if (!v.me) return `<h1>La Canción Secreta</h1>
    <p>Apunta tus canciones sin que nadie las vea. Cuando suenen, los demás tendrán que adivinar que son tuyas.</p>
    ${v.players.some((p) => !p.phone) ? `<div class="card"><h2>¿Quién eres?</h2><div class="grid">${v.players.filter((p) => !p.phone).map((p) => `<button class="${ui.confirm === "claim" + p.k ? "on" : ""}" data-a="claim" data-k="${p.k}" data-sure="1">${ui.confirm === "claim" + p.k ? `${pic(p.k, "m")}¿Eres ${esc(p.name)}? Toca otra vez` : pic(p.k, "m") + esc(p.name)}</button>`).join("")}</div></div>` : ""}
    <form data-f="name" class="card">${v.players.some((p) => !p.phone) ? "<h2>¿No estás en la lista?</h2>" : ""}<label>¿Cómo te llamas?<input id="name" maxlength="20" autocomplete="given-name"></label><label>¿De qué bando eres?<select id="gen">${GENS}</select></label><button class="go">Entrar</button></form>
    <form data-f="take" class="card"><label>¿Has cambiado de móvil? Pide un código al DJ<input id="code" maxlength="4" inputmode="numeric" autocomplete="off"></label><button>Recuperar mi sitio</button></form>`;
  const r = v.round;
  if (v.phase === "vote") {
    if (r.mode === "liar" && (r.yours || r.liar)) return `<h1>${r.yours ? "Di la verdad" : "Te toca mentir"}</h1>
      <p class="note">${r.yours ? "Esta canción es la tuya. Cuenta tu historia real y que te crean." : "Esta canción no es tuya. Invéntate una historia y convéncelos: ganas 1 punto por cada voto."}</p>
      <p>Contad la historia por turnos: ${esc(names(r.cands))}.</p><p class="muted">Que nadie te vea la pantalla.</p>`;
    const opts = r.mode === "liar" ? r.cands : v.players.filter((p) => p.k !== v.me.k).map((p) => p.k);
    return `<h1>${r.mode === "liar" ? "¿Quién dice la verdad?" : "¿De quién es?"}</h1>
      ${r.yours ? `<p class="note">Es la tuya. Vota a cualquiera para disimular: tu voto no cuenta.</p>` : ""}
      <div class="grid">${opts.map((k) => `<button data-a="who" data-k="${k}" class="${r.mine?.who === k ? "on" : ""}" aria-pressed="${r.mine?.who === k}">${pic(k, "m")}${esc(nameOf(k))}</button>`).join("")}</div>
      ${r.mode === "normal" ? `<h2>¿Y qué le recuerda?</h2><div class="grid">${Object.entries(MOMENTS).map(([k, t]) => `<button data-a="moment" data-k="${k}" class="${r.mine?.moment === k ? "on" : ""}" aria-pressed="${r.mine?.moment === k}">${t}</button>`).join("")}</div>` : ""}
      <p class="muted">Puedes cambiar tu voto hasta que el DJ cierre la votación.</p>`;
  }
  if (v.phase === "reveal") {
    const g = r.reveal.gains[v.me.k] || 0;
    return `<h1>${g ? `+${pl(g, "punto", "puntos")}` : "Esta vez, nada"}</h1>${revealBox()}<div class="card"><h2>Clasificación</h2>${rank()}</div>`;
  }
  if (v.phase === "battle") {
    const b = v.battle, team = TEAMS[v.me.team] || "Sin equipo", w = buzzer();
    if (!b) return `<h1>${team}</h1><p>Este es tu equipo para la batalla de generaciones.</p><div class="card">${teamList()}</div>`;
    const T = TESTS[b.test], out = b.out.includes(v.me.team);
    return `<h1>${b.won !== null ? wonText() : T.t}</h1>${b.won === null ? `<p>${T.d}</p>` : ""}
      ${T.buzz && b.won === null ? `<button class="buzz" data-a="buzz" ${w || out ? "disabled" : ""}>${w ? (w.k === v.me.k ? "¡Tú! Responde" : `Ha pulsado ${esc(w.name)}`) : out ? "Tu equipo ya ha fallado" : "¡Me la sé!"}</button>` : ""}
      <div class="card"><h2>${team}</h2>${teamBoard()}</div>`;
  }
  if (v.phase === "end") return `<h1>${sorted()[0]?.k === v.me.k ? "¡Has ganado!" : "Se acabó"}</h1><div class="card"><h2>Clasificación final</h2>${rank()}</div>${v.teams.length ? `<div class="card"><h2>Batalla de generaciones</h2>${teamBoard()}</div>` : ""}`;
  const n = v.mySongs.length;
  const has = v.players.find((p) => p.k === v.me.k).photo;
  return `<div class="row">${pic(v.me.k, "m")}<h1 class="sp">Hola, ${esc(v.me.name)}</h1></div>
    ${has ? `<div class="row"><button class="sm" data-a="selfie" data-k="${v.me.k}">Otro selfie</button>${photoBtn(v.me.k, has)}</div>` : `<div class="card"><h2>Ponte cara</h2><p>Saldrá en la tele y cuando los demás voten.</p><button class="go" data-a="selfie" data-k="${v.me.k}">Hacerme un selfie</button><button data-a="photo" data-k="${v.me.k}">Elegir una foto que ya tengo</button></div>`}
    <p>${n >= 3 ? "Ya tienes tus tres canciones. Guarda el secreto y espera a que suenen." : `Llevas ${n} de 3 canciones. Con dos ya puedes jugar.`}</p>
    ${n ? `<div class="card"><h2>Tus canciones</h2><ul>${v.mySongs.map((s) => `<li class="item"><h3>${esc(s.title)}</h3><p class="muted">${MOMENTS[s.moment]}${s.story ? ` · ${esc(s.story)}` : ""}</p>${s.played ? `<p class="pts">Ya ha sonado</p>` : `<div class="row">${sure("unsong", s.id, "Borrar")}</div>`}</li>`).join("")}</ul></div>` : ""}
    ${n < 3 ? songForm("m") : ""}
    ${v.players.some((p) => p.score) ? `<div class="card"><h2>Clasificación</h2>${rank()}</div>` : ""}`;
}

// Botón que pide un segundo toque para lo que no tiene vuelta atrás.
const sure = (a, k, t, ask = "¿Seguro? Toca otra vez") =>
  `<button class="sm" data-a="${a}" data-k="${esc(k)}" data-sure="1">${ui.confirm === a + k ? ask : t}</button>`;

const photoBtn = (k, has) => `<button class="sm" data-a="photo" data-k="${k}">${has ? "Cambiar foto" : "Poner foto"}</button>${has ? sure("unphoto", k, "Quitar foto") : ""}`;

// ── DJ ──
function dj() {
  if (!v.isHost) return `<h1>Panel del DJ</h1><p>${v.hasHost ? "Ya hay un DJ. Si eres tú desde otro móvil, escribe tu PIN." : "Elige un PIN para que solo tú puedas manejar el juego. Apúntalo por si cambias de móvil."}</p>
    <form data-f="host" class="card"><label>PIN (mínimo 4 cifras)<input id="pin" maxlength="12" inputmode="numeric" autocomplete="off"></label><button class="go">Entrar como DJ</button></form>`;
  const r = v.round, todo = v.songs.filter((s) => !s.played && s.id !== r?.songId), done = v.songs.filter((s) => s.played);
  const live = v.phase === "vote", cur = live && v.songs.find((s) => s.id === r.songId);
  const canLie = v.players.length >= 4;
  let top;
  if (live) top = `<div class="card"><p class="muted">${r.mode === "liar" ? "¿Quién miente?" : "Sonando ahora"}</p><h2>${esc(cur.title)}</h2>
      ${ui.hide ? "" : `<p>Es de <b>${esc(nameOf(cur.by))}</b> · ${MOMENTS[cur.moment]}</p>`}${r.mode === "liar" ? `<p>Cuentan su historia: ${esc(names(r.cands))}</p>` : ""}
      <p class="pts">Han votado ${r.votes} de ${r.voters}</p>
      <button class="go" data-a="reveal">Cerrar votos y descubrir</button>${sure("cancel", "", "Cancelar esta canción")}</div>`;
  else if (v.phase === "reveal") top = `${revealBox()}<button data-a="lobby">Volver a la pantalla del QR</button>`;
  else if (v.phase === "end") top = `<div class="card"><h2>Partida terminada</h2>${rank()}<button data-a="lobby">Seguir jugando</button>${sure("again", "", "Empezar de cero con las mismas canciones", "¿Poner puntos a cero? Toca otra vez")}</div>`;
  else if (v.phase === "battle") top = battleDj();
  else top = `<p>${pl(v.players.length, "persona", "personas")} y ${pl(v.total, "canción", "canciones")}. Pon una canción en la mesa y elige aquí el juego.</p><div class="card"><h2>Batalla de generaciones</h2><p>Reparte a jóvenes y mayores en equipos mezclados. Comprueba antes el bando de cada uno en la lista de gente.</p><div class="grid"><button class="go" data-a="teams" data-k="2">Hacer 2 equipos</button><button data-a="teams" data-k="3">Hacer 3 equipos</button></div>${v.teams.length ? `<button data-a="test" data-k="tres">Seguir con los equipos de antes</button>` : ""}</div>`;
  return `<h1>Panel del DJ</h1>
  <div class="row"><a class="btn sm" style="background:#4a1226" href="${esc(link())}">Ir a mi móvil de jugador</a><button class="sm ${ui.hide ? "on" : ""}" data-a="hide" aria-pressed="${ui.hide}">${ui.hide ? "Yo también juego: secretos ocultos" : "Ocultar secretos (yo también juego)"}</button></div>${top}
  ${live ? "" : `<div class="card"><h2>Por sonar (${todo.length})</h2>${todo.length ? `<button data-a="random">Elegir una al azar</button>` : `<p class="muted">Cuando la gente apunte canciones, saldrán aquí.</p>`}
    <ul>${todo.map((s) => `<li class="item" id="${s.id}"><h3>${esc(s.title)}</h3>${ui.hide ? "" : `<p class="muted">${esc(nameOf(s.by))} · ${MOMENTS[s.moment]}${s.story ? ` · ${esc(s.story)}` : ""}</p>`}
      <div class="row"><button class="sm go" data-a="liar" data-k="${s.id}" ${canLie ? "" : "disabled"}>¿Quién miente?</button><button class="sm" data-a="play" data-k="${s.id}">¿De quién es?</button><a class="btn sm" style="background:#4a1226" target="_blank" rel="noopener" href="https://www.youtube.com/results?search_query=${encodeURIComponent(s.title)}">Buscarla</a>${sure("unsong", s.id, "Borrar")}</div></li>`).join("")}</ul>
    ${canLie ? "" : `<p class="muted">«¿Quién miente?» necesita al menos 4 personas.</p>`}</div>`}
  <div class="card"><h2>Gente (${v.players.length})</h2><ul>${v.players.map((p) => `<li class="item"><div class="row">${pic(p.k, "s")}<h3 class="sp">${esc(p.name)}</h3><button class="sm" data-a="gen" data-k="${p.k}" aria-label="Cambiar el bando de ${esc(p.name)}">${p.gen === "mayor" ? "Mayor" : "Joven"}</button><span class="muted">${pl(p.songs, "canción", "canciones")}</span><b class="pts">${pl(p.score, "punto", "puntos")}</b></div>
      ${p.code ? `<p class="note">Código para su móvil: ${esc(p.code)}</p>` : ""}
      <div class="row">${photoBtn(p.k, p.photo)}<button class="sm" data-a="minus" data-k="${p.k}" aria-label="Quitar un punto a ${esc(p.name)}">−1</button><button class="sm" data-a="plus" data-k="${p.k}" aria-label="Dar un punto a ${esc(p.name)}">+1</button><button class="sm" data-a="code" data-k="${p.k}">${p.phone ? "Cambiar móvil" : "Darle móvil"}</button>${live || v.phase === "reveal" || v.battle ? "" : sure("kick", p.k, "Quitar")}</div></li>`).join("")}</ul>
    <form data-f="add" class="row"><label class="sp">Añadir gente a la lista<input id="gname" maxlength="400" autocomplete="off" placeholder="Carmen, Paco, Lucía"></label><label class="sp">Bando<select id="ggen">${GENS}</select></label><button style="align-self:end">Añadir</button></form><p class="muted">Puedes poner varios nombres separados por comas. Al escanear el QR, cada persona toca el suyo. A quien no tenga móvil, ponle tú las canciones.</p></div>
  ${v.players.length ? songForm("h", `<label>¿De quién es?<select id="hk">${v.players.map((p) => `<option value="${p.k}">${esc(p.name)}</option>`).join("")}</select></label>`) : ""}
  <div class="card"><h2>Enlaces</h2><p>Para la familia: <a href="${esc(link())}">${esc(link())}</a></p><button data-a="copy">Copiar enlace para WhatsApp</button><a class="btn" style="background:#4a1226" target="_blank" href="${esc(link("tele"))}">Abrir la pantalla de la tele</a><p class="muted">En la tele u ordenador, abre: ${esc(link("tele"))}</p></div>
  ${done.length ? `<div class="card"><h2>Ya han sonado (${done.length})</h2><ul>${done.map((s) => `<li>${esc(s.title)} <span class="muted">· ${esc(nameOf(s.by))}</span></li>`).join("")}</ul></div>` : ""}
  ${live || v.phase === "end" ? "" : sure("end", "", "Terminar y mostrar al ganador")}
  ${live ? "" : sure("wipe", "", "Borrar toda la partida", "Se borran personas y canciones. Toca otra vez")}`;
}

function battleDj() {
  const b = v.battle, w = buzzer(), T = b && TESTS[b.test];
  const wins = `<div class="grid">${v.teams.map((_, i) => `<button data-a="win" data-k="${i}">Gana ${TEAMS[i]}</button>`).join("")}</div>`;
  return `<div class="card">${b ? `<h2>${b.won !== null ? wonText() : T.t}</h2>${b.won !== null ? "" : `<p>${T.dj}</p>${T.buzz
      ? w ? `<p class="note">Ha pulsado ${esc(w.name)}, de ${TEAMS[w.team]}</p><button class="go" data-a="win" data-k="${w.team}">Acierta: +${T.pts}</button><button data-a="wrong">Falla, rebote</button>` : `<p class="pts">Esperando a que alguien pulse…</p>`
      : wins}`}` : `<h2>Equipos</h2>${teamList()}`}</div>
    <div class="card"><h2>${b && b.won === null ? "Cambiar de prueba" : "Siguiente prueba"}</h2><div class="grid">${Object.entries(TESTS).map(([k, t]) => `<button class="${b && b.won === null ? "" : "go"}" data-a="test" data-k="${k}">${t.t}</button>`).join("")}</div></div>
    <div class="card"><h2>Marcador</h2>${teamBoard()}<button data-a="lobby">Terminar la batalla</button></div>`;
}

// ── tele ──
let qrSvg;
function qr() {
  if (!qrSvg) {
    const c = qrcode(0, "M");
    c.addData(link());
    c.make();
    qrSvg = c.createSvgTag({ cellSize: 8, margin: 16, scalable: true });
  }
  return `<div class="qr" role="img" aria-label="Código QR para entrar al juego">${qrSvg}</div>`;
}
function tele() {
  const r = v.round;
  if (v.phase === "vote") {
    const pool = v.players.filter((p) => p.phone && !(r.cands || []).includes(p.k));
    return `<section><h1>${r.mode === "liar" ? "¿Quién dice la verdad?" : "¿De quién es esta canción?"}</h1>
      ${r.mode === "liar" ? `<div class="trio">${r.cands.map((k) => `<div>${pic(k, "l")}<h2>${esc(nameOf(k))}</h2></div>`).join("")}</div><p>Los tres dicen que es suya. Solo uno dice la verdad.</p>` : `<p>Votad en el móvil quién la eligió y qué le recuerda.</p>`}
      <p class="pts">Han votado ${r.votes} de ${r.voters}</p><div class="names">${pool.map((p) => `<span class="${p.voted ? "on" : ""}">${esc(p.name)}</span>`).join("")}</div></section>
      <section><div class="card"><h2>Clasificación</h2>${rank(8)}</div></section>`;
  }
  if (v.phase === "reveal") return `<section>${revealBox()}</section><section><div class="card"><h2>Clasificación</h2>${rank(10)}</div></section>`;
  if (v.phase === "battle") {
    const b = v.battle, w = buzzer(), board = `<section><div class="card"><h2>Marcador</h2>${teamBoard()}</div></section>`;
    if (!b) return `<section><h1>Batalla de generaciones</h1>${teamList()}</section>${board}`;
    if (b.won !== null) return `<section><h1>${wonText()}</h1></section>${board}`;
    return `<section>${w ? `<p>Ha pulsado</p>${pic(w.k, "l")}<h1>${esc(w.name)}</h1><h2 class="pts">${TEAMS[w.team]}</h2>` : `<h1>${TESTS[b.test].t}</h1><p>${TESTS[b.test].d}</p>${b.out.length ? `<p class="pts">Ya han fallado: ${b.out.map((i) => TEAMS[i]).join(", ")}</p>` : ""}`}</section>${board}`;
  }
  if (v.phase === "end") {
    const s = sorted(), win = s.filter((p) => p.score === s[0].score), low = s.filter((p) => p.score === s.at(-1).score);
    return `<section><p>${win.length > 1 ? "Empate entre" : "Gana la noche"}</p><h1>${esc(win.map((p) => p.name).join(" y "))}</h1><p class="pts">con ${pl(s[0]?.score ?? 0, "punto", "puntos")}</p>${low.length < 4 && low[0]?.score < s[0]?.score ? `<p>${low.length > 1 ? `A ${esc(low.map((p) => p.name).join(" y a "))} les toca` : `Y a ${esc(low[0].name)} le toca`} bailar la canción que elija quien ha ganado.</p>` : ""}</section><section><div class="card"><h2>Clasificación final</h2>${rank(12)}</div>${v.teams.length ? `<div class="card"><h2>Batalla de generaciones</h2>${teamBoard()}</div>` : ""}</section>`;
  }
  return `<section><h1>La Canción Secreta</h1><p>Escanea el código con la cámara del móvil, pon tu nombre y apunta tus canciones. ¡Que nadie las vea!</p>
    ${v.players.length ? `<p class="pts">${pl(v.players.length, "persona", "personas")} · ${pl(v.total, "canción", "canciones")}</p><div class="names">${v.players.map((p) => `<span class="${p.songs >= 2 ? "on" : ""}">${p.photo ? pic(p.k, "s") : ""}${esc(p.name)}</span>`).join("")}</div>` : ""}</section>
    <section>${qr()}<p class="url">${esc(link().replace(/^https?:\/\/|\/$/g, ""))}</p></section>`;
}

// ── acciones ──
const pick = (l) => l[crypto.getRandomValues(new Uint32Array(1))[0] % l.length];
const shuffle = (l) => { l = [...l]; const o = []; while (l.length) o.push(l.splice(l.indexOf(pick(l)), 1)[0]); return o; };
$("app").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-a]");
  if (!b) return;
  const { a, k } = b.dataset;
  if (a === "hide") {
    ui.hide = !ui.hide;
    try { localStorage.setItem("cs:hide", ui.hide ? "1" : "0"); } catch {}
    paint();
    return;
  }
  if (b.dataset.sure && ui.confirm !== a + k) {
    ui.confirm = a + k; paint();
    setTimeout(() => { if (ui.confirm === a + k) { ui.confirm = null; paint(); } }, 3500);
    return;
  }
  ui.confirm = null;
  const up = () => scrollTo({ top: 0 });
  if (a === "who") act({ t: "vote", who: k });
  else if (a === "moment") act({ t: "vote", moment: k });
  else if (a === "play") { act({ t: "play", id: k }); up(); }
  else if (a === "liar") {
    const by = v.songs.find((s) => s.id === k).by;
    const o = shuffle(v.players.filter((p) => p.k !== by)), phones = o.filter((p) => p.phone);
    // Los mentirosos necesitan móvil para enterarse; si faltan, se completa con el resto.
    const two = [...phones, ...o.filter((p) => !p.phone)].slice(0, 2).map((p) => p.k);
    act({ t: "play", id: k, mode: "liar", cands: shuffle([by, ...two]) }); up();
  } else if (a === "random") {
    const s = pick(v.songs.filter((x) => !x.played));
    $(s.id).scrollIntoView({ block: "center" });
    $(s.id).querySelector("button").focus({ preventScroll: true });
    toast(s.title);
  } else if (a === "plus" || a === "minus") act({ t: "points", k, d: a === "plus" ? 1 : -1 });
  else if (a === "buzz") { navigator.vibrate?.(80); act({ t: "buzz" }); }
  else if (a === "gen") act({ t: a, k });
  else if (a === "test") { act({ t: a, test: k }); up(); }
  else if (a === "win") act({ t: a, team: +k });
  else if (a === "teams") {
    const n = +k, start = Math.floor(Math.random() * n);
    // Mayores primero y jóvenes después, en rueda: cada equipo queda mezclado y parejo.
    const o = [...shuffle(v.players.filter((p) => p.gen === "mayor")), ...shuffle(v.players.filter((p) => p.gen !== "mayor"))];
    act({ t: "teams", n, of: o.map((p, i) => ({ k: p.k, team: (i + start) % n })) }); up();
  }
  else if (a === "code") act({ t: "code", k, code: String(1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000)) });
  else if (a === "copy") {
    try { await navigator.clipboard.writeText(`¡Este año jugamos a La Canción Secreta! Entra, pon tu nombre y apunta 2 o 3 canciones sin decírselo a nadie: ${link()}`); toast("Copiado"); }
    catch { toast("No se ha podido copiar"); }
  } else if (a === "photo" || a === "selfie") choosePhoto(k, a === "selfie");
  else if (a === "unsong") act({ t: a, id: k });
  else if (a === "kick" || a === "claim" || a === "unphoto") act({ t: a, k });
  else { act({ t: a }); if (a === "reveal" || a === "end") up(); }
});
$("app").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target.dataset.f, val = (id) => $(id).value.trim();
  if (f === "name") { if (!val("name")) return toast("Escribe tu nombre"); act({ t: "name", name: val("name"), gen: val("gen") }); }
  if (f === "take") act({ t: "take", code: val("code") });
  if (f === "host") act({ t: "host", pin: val("pin") });
  if (f === "add") { const l = val("gname").split(",").map((n) => n.trim()).filter(Boolean); if (l.length && l.every((name) => act({ t: "add", name, gen: val("ggen") }))) $("gname").value = ""; }
  if (f === "song") {
    const p = MODE === "dj" ? "h" : "m";
    if (!val(p + "title")) return toast("Escribe la canción");
    if (!val(p + "moment")) return toast("Elige qué te recuerda");
    if (p === "h" && v.players.find((x) => x.k === val("hk"))?.songs >= 3) return toast("Esa persona ya tiene 3 canciones");
    if (act({ t: "song", title: val(p + "title"), moment: val(p + "moment"), story: val(p + "story"), ...(p === "h" ? { k: val("hk") } : {}) })) {
      for (const x of ["title", "moment", "story"]) $(p + x).value = "";
      document.activeElement?.blur();
      toast("Guardada en secreto");
    }
  }
});
// ── foto: elegir, encuadrar y mandar en pequeño ──
const file = $("file"), dlg = $("crop"), cv = $("cv"), zoom = $("zoom"), SIZE = 320;
let shot = null;
function choosePhoto(k, selfie) {
  shot = { k };
  // En el móvil, "capture" abre directamente la cámara frontal.
  if (selfie) file.setAttribute("capture", "user"); else file.removeAttribute("capture");
  file.value = ""; file.click(); }
file.addEventListener("change", () => {
  const f = file.files[0];
  if (!f || !shot) return;
  const img = new Image(), url = URL.createObjectURL(f);
  img.onload = () => { Object.assign(shot, { img, url, x: 0.5, y: 0.5 }); zoom.value = 1; $("cropname").textContent = nameOf(shot.k); draw(); dlg.showModal(); };
  img.onerror = () => { URL.revokeObjectURL(url); toast("No puedo abrir esa foto. Prueba con un JPG o una captura"); };
  img.src = url;
});
function draw() {
  const { img } = shot, side = Math.min(img.naturalWidth, img.naturalHeight) / zoom.value;
  const cl = (c, full) => Math.min(1 - side / 2 / full, Math.max(side / 2 / full, c));
  shot.x = cl(shot.x, img.naturalWidth); shot.y = cl(shot.y, img.naturalHeight); shot.side = side;
  cv.getContext("2d").drawImage(img, shot.x * img.naturalWidth - side / 2, shot.y * img.naturalHeight - side / 2, side, side, 0, 0, SIZE, SIZE);
}
zoom.addEventListener("input", draw);
cv.addEventListener("pointerdown", (e) => { cv.setPointerCapture(e.pointerId); shot.p = [e.clientX, e.clientY]; });
cv.addEventListener("pointermove", (e) => {
  if (!shot?.p) return;
  const k = shot.side / cv.clientWidth;
  shot.x -= ((e.clientX - shot.p[0]) * k) / shot.img.naturalWidth;
  shot.y -= ((e.clientY - shot.p[1]) * k) / shot.img.naturalHeight;
  shot.p = [e.clientX, e.clientY];
  draw();
});
for (const t of ["pointerup", "pointercancel"]) cv.addEventListener(t, () => shot && (shot.p = null));
dlg.addEventListener("close", () => { if (shot?.url) URL.revokeObjectURL(shot.url); shot = null; });
$("cropno").addEventListener("click", () => dlg.close());
$("cropok").addEventListener("click", () => {
  let q = 0.82, data;
  do { data = cv.toDataURL("image/jpeg", q).split(",")[1]; q -= 0.12; } while (data.length > 68000 && q > 0.2);
  if (act({ t: "photo", k: shot.k, data })) dlg.close();
});

if (MODE === "tele") {
  const wake = () => navigator.wakeLock?.request("screen").catch(() => {});
  wake(); document.addEventListener("visibilitychange", () => document.hidden || wake()); addEventListener("click", wake);
}
connect();
