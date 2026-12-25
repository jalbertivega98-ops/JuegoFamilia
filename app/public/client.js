/**
 * Tres pantallas sobre la misma sala:
 *   /        móvil de cada jugador (y, para quien organiza, un solo botón que avanza)
 *   /?tele   pantalla grande: QR, música, turnos y puntos
 *   /?dj     ajustes de quien organiza
 * El servidor decide todo; aquí solo se pinta `view` y se mandan intenciones.
 */
const qs = new URLSearchParams(location.search);
const room = qs.get("room") || "main";
const MODE = qs.has("dj") ? "dj" : qs.has("tele") ? "tele" : "movil";
const link = (m) => {
  const u = new URL("/", location.origin);
  if (room !== "main") u.searchParams.set("room", room);
  return u.href + (m ? (u.search ? "&" : "?") + m : "");
};

const VER = 38;
// Al rellenar no se explica para qué es nada: forma parte de la gracia.
const KINDS = {
  verdad: { t: "Una canción muy tuya", d: "La que te define o te trae un buen recuerdo." },
  oculta: { t: "Una que nadie se espere", d: "Te encanta, pero si se enteraran se quedarían de piedra." },
};
// `how` y `pts` salen en la tele y en el móvil al presentar cada juego.
const GAMES = {
  canciones: { t: "¿Quién la ha elegido?", d: "El rápido. Suena una canción y tocáis una cara.",
    how: ["Suena una canción que ha elegido alguien de aquí.", "Todos a la vez, toca en el móvil la cara de quien creas que es.", "Corre: quien acierta antes gana más. Si es la tuya, disimula y vota a otro."],
    pts: [["El primero en acertar", "+3"], ["El segundo", "+2"], ["Los demás que acierten", "+1"], ["Si es tuya y no te pillan", "+2"]] },
  anecdotas: { t: "¿A quién le pasó?", d: "Sale algo curioso y tres personas lo cuentan como suyo.",
    how: ["Sale algo que le pasó a alguien de aquí, y tres personas dicen que fue a ellas.", "Por turnos, cada una lo cuenta. Los demás, preguntad todo lo que queráis.", "Votad en el móvil a quien os convenza. Y por descarte no vale: de cada uno pueden salir dos, una o ninguna."],
    pts: [["Si aciertas de quién es", "+2"], ["Si eres quien más votos saca", "+3"]] },
  epoca: { t: "¿Quién nació ese año?", d: "Salen tres cosas que pasaron un año, con una canción de entonces.",
    how: ["Salen tres cosas que pasaron en el mundo el mismo año, y suena una canción de entonces.", "Toca en el móvil la cara de quien creas que nació ese año. En la tele se ve a quién vota cada uno.", "Ganan los tres que más se acercan. Si hay empate, el más rápido. Si es tu año, disimula."],
    pts: [["Quien más se acerque", "+3"], ["El segundo", "+2"], ["El tercero", "+1"], ["Los demás que acierten justo", "+1"], ["Si es tu año y no te pillan", "+2"]] },
  apuesta: { t: "Me la juego", d: "Suena una canción y cada uno arriesga 1, 2 o 3 puntos.",
    how: ["Suena otra canción de alguien de aquí. Esta vez, sin prisa.", "Elige cuánto te juegas y toca la cara de quien creas que es.", "Si lo tienes claro, a por el 3. Si dudas, el 1 no te quita nada."],
    pts: [["Si te juegas 1", "+1 o nada"], ["Si te juegas 2", "+2 o −1"], ["Si te juegas 3", "+3 o −2"], ["Si es tuya y no te pillan", "+2"]] },
  odios: { t: "¿Quién lo odia a muerte?", d: "Sale algo odiado y tres personas defienden por qué no lo soportan.",
    how: ["Sale algo que alguien de aquí odia, y tres personas dicen que son ellas.", "Por turnos, cada una explica por qué no lo soporta. Los demás, preguntad.", "Votad en el móvil a quien os convenza. Y por descarte no vale: de cada uno pueden salir dos, una o ninguna."],
    pts: [["Si aciertas de quién es", "+2"], ["Si eres quien más votos saca", "+3"]] },
  batalla: { t: "Páralo y canta", d: "Tres equipos al azar con portavoz. Quien para la canción canta lo que sigue. Tú dices si era así.",
    how: ["Tres equipos al azar, cada uno con su portavoz.", "Suena un éxito. El primer portavoz que pulsa la para en seco: no pulses hasta que te la sepas.", "El portavoz canta lo que sigue, y después suena cómo era."],
    pts: [["Si la canta bien, cada uno de su equipo", "+3"], ["Si la canta mal, cada uno de su equipo", "−1"]] },
};
// Lo que escribe cada uno: cómo se pide y cómo se juega.
const TEXTS = {
  anecdotas: {
    t: "Algo curioso que te haya pasado", d: "En dos o tres frases y en primera persona. Sin nombres ni pistas de quién eres.", ph: "Una vez me quedé encerrado en…", min: 20, more: "Otra cosa curiosa que te haya pasado", dm: "La segunda, y que no se parezca a la primera. Sin nombres ni pistas de quién eres.",
    ideas: ["Una vez me quedé encerrado en…", "Me caí delante de todo el mundo cuando…", "Mandé un mensaje a quien no era y decía…", "Me perdí en…", "Rompí algo y le eché la culpa a…", "Me quedé dormido en…", "Conocí a un famoso y…", "Me echaron de…", "Me colé en…", "De pequeño me escapé…", "Saludé a alguien que no conocía y…", "Me equivoqué de coche y…", "Lo peor que he comido fue…", "En un viaje me pasó que…", "Me pillaron mintiendo sobre…", "El peor corte de pelo me lo hicieron…", "Un animal me persiguió…", "En una boda, yo…", "Se me rompió el pantalón cuando…", "Mi primer día de trabajo…"],
    q: "¿A quién le pasó esto?", rule: "Los tres dirán que les pasó a ellos. Solo a uno le pasó de verdad.", how: "Por turnos, cada uno cuenta cómo fue. Los demás, preguntad todo lo que queráis.",
    by: "Le pasó a…", mine: "Es lo tuyo: cuéntalo con detalles para que te crean.", fake: "No te pasó a ti, pero di que sí e invéntate los detalles.",
  },
  odios: {
    t: "Algo que odies a muerte", d: "Una manía, una comida, una costumbre… y por qué te pone de los nervios. Que no sea nadie de la familia.", ph: "Que mastiquen con la boca abierta, porque…", min: 6, more: "Otra cosa que odies a muerte", dm: "La segunda: una manía, una comida, una costumbre… y por qué. Que no sea nadie de la familia.",
    ideas: ["Que mastiquen con la boca abierta, porque…", "Los audios de más de un minuto, porque…", "Las aceitunas, porque…", "Que me hablen recién levantado, porque…", "La arena de la playa, porque…", "Que dejen un culín de leche en el cartón, porque…", "El cilantro, porque…", "Que me despierten de la siesta, porque…", "Los grupos de WhatsApp, porque…", "Hacer cola, porque…", "Que hablen en el cine, porque…", "La gente que llega tarde, porque…", "Que me toquen los pies, porque…", "El reguetón a todo volumen, porque…", "Doblar la ropa, porque…", "Las pasas en la comida, porque…", "Que conduzcan lento por la izquierda, porque…", "El ruido de los cubiertos en el plato, porque…", "Los calcetines mojados, porque…", "Que me digan «tranquilízate», porque…"],
    q: "¿Quién odia esto a muerte?", rule: "Los tres dirán que lo odian. Solo uno lo ha escrito.", how: "Por turnos, cada uno explica por qué no lo soporta. Los demás, preguntad todo lo que queráis.",
    by: "Lo odia…", mine: "Es lo tuyo: explica por qué lo odias tanto para que te crean.", fake: "No es tuyo, pero di que lo odias e invéntate por qué.",
  },
};
const howTo = (g) => `<ol class="todo how">${GAMES[g].how.map((x) => `<li>${x}</li>`).join("")}</ol>`;
const ptsBox = (g) => `<div class="card"><h2>Puntos</h2><dl class="pay">${GAMES[g].pts.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("")}</dl></div>`;
const hush = `<div class="card"><h2>Clasificación</h2><p>Secreta hasta el final. ¡Todavía puede ganar cualquiera!</p></div>`;
const TEAMS = ["Los Turrones", "Los Polvorones", "Los Mazapanes"];
const ERAS = { 60: "Años 60", 70: "Años 70", 80: "Años 80", 90: "Años 90", "00": "Años 2000", 10: "Años 2010", 20: "Años 2020" };
// La fiesta: sale en la portada, en la tele y en el final.
const PARTY = { title: "La Canción Secreta de los Vega", when: "Nochebuena, 24 de diciembre", crown: "La corona de los Vega", host: "Joel", hi: "Soy Joel. Hoy yo pongo la música… y vosotros, la vergüenza." };
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const pl = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const list = (a) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} y ${a.at(-1)}`);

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
    if (m.type === "state" && m.view) { v = m.view; if (v.ver && v.ver !== VER && stale()) return; comeBack(); paint(); }
  };
  s.onclose = () => {
    if (s !== ws) return;
    if (retry > 1) toast("Sin conexión, reintentando…");
    timer = setTimeout(connect, Math.min(5000, 400 * 2 ** retry++));
  };
}
/** Quien escanea el QR que le enseña quien organiza (?c=…) recupera su sitio sin escribir nada. */
let ticket = MODE === "movil" ? qs.get("c") : null, back = false;
function comeBack() {
  if (ticket) {
    const code = ticket;
    ticket = null; back = true;
    history.replaceState(null, "", link());
    if (v.players.length) act({ t: "take", code });
  } else if (back && v.me) { back = false; toast(`¡Hola otra vez, ${v.me.name}!`); }
}
/** Esta pantalla es de otra versión: se recarga, como mucho una vez cada 15 s. */
function stale() {
  try {
    if (Date.now() - (sessionStorage.getItem("cs:reload") || 0) < 15000) return false;
    sessionStorage.setItem("cs:reload", Date.now());
  } catch { return false; }
  location.reload();
  return true;
}
const up = () => ws && ws.readyState === 1;
setInterval(() => up() && ws.send("__ping"), 20000);
// Al volver de bloquear el móvil o de la cámara, el socket puede estar muerto sin avisar.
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

// ── pintado ──
const ui = { confirm: null, edit: null, sound: false, start: false, fold: null, person: null, hear: null, bet: 1 };
let last = "", lastBar = "", lastSig = "", lastPhase = "";
const typing = () => document.activeElement?.matches?.("#app input,#app textarea");
// Repintar con el dedo sobre un botón haría perder el toque: se espera a que lo suelte.
let press = 0;
addEventListener("pointerdown", () => (press = Date.now()));
for (const e of ["pointerup", "pointercancel"]) addEventListener(e, () => setTimeout(() => { press = 0; paint(); }, 60));
const hop = $("hop");
function paint() {
  if (!v) return;
  if (hop.open) { if (v.phase !== "lobby") { hop.close(); toast("¡Empieza el juego!"); } else hopRank(); }
  if (MODE === "movil" && Date.now() - press < 2000) return;
  document.body.classList.toggle("spin", v.phase === "stage");
  const full = (!v.me && !ui.start) || v.me && (!v.me.photo || (v.me.ready && (v.phase === "stage" || (v.phase === "vote" && v.round && isTale()) || (v.phase === "battle" && v.battle?.won === null))));
  $("app").className = MODE === "tele" ? "tv" : MODE === "dj" && v.isHost ? "board" : MODE === "movil" ? `phone${full ? " full" : ""}${!v.me && !ui.start ? " hello" : ""}` : "";
  document.body.classList.toggle("istv", MODE === "tele");
  document.body.classList.toggle("mesa", MODE === "tele" && v.phase === "lobby");
  document.body.classList.toggle("welcome", MODE === "movil" && !v.me && !ui.start);
  const bar = MODE === "movil" ? hostBar() : "";
  if (bar !== lastBar) { $("bar").innerHTML = lastBar = bar; document.body.classList.toggle("hasbar", !!bar); document.body.style.setProperty("--bar", `${$("bar").offsetHeight}px`); }
  if (MODE === "tele") { $("gate").hidden = ui.sound; music(); cheer(); }
  const sig = JSON.stringify([v.me, v.mySongs, v.phase, v.isHost, ui]);
  const html = MODE === "dj" ? ajustes() : MODE === "tele" ? tele() : movil();
  if (html === last) return;
  const moved = lastPhase !== v.phase + v.rounds;
  // Repintar mientras alguien escribe cierra el teclado del iPhone: se espera.
  if (typing() && sig === lastSig) return;
  lastSig = sig;
  last = html;
  const keep = {};
  $("app").querySelectorAll("input,textarea").forEach((e) => (keep[e.id] = e.value));
  $("app").innerHTML = html;
  for (const id in keep) if ($(id)) $(id).value = keep[id];
  showResults();
  if (moved) { lastPhase = v.phase + v.rounds; scrollTo(0, 0); }
  if (MODE === "tele") fit();
}
/** La letra más grande con la que todo cabe en la tele sin tener que bajar. */
function fit() {
  const el = $("app");
  if (innerWidth <= 700) { el.style.removeProperty("--f"); return; }
  // Se mide sin animaciones: a medio salto, una cara parece no caber.
  document.body.classList.add("still");
  let f = Math.min(innerWidth / 58, innerHeight / 31);
  const over = () => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1;
  for (let i = 0; i < 30; i++) { el.style.setProperty("--f", `${f}px`); if (!over()) break; f *= 0.95; }
  document.body.classList.remove("still");
}
if (MODE === "tele") { addEventListener("resize", () => v && fit()); document.fonts?.ready.then(() => v && fit()); }
$("app").addEventListener("focusout", () => setTimeout(paint, 150));

const P = (k) => v.players.find((p) => p.k === k);
const nameOf = (k) => P(k)?.name || "";
const names = (ks) => list(ks.map(nameOf));
const pic = (k, c = "") => {
  const p = P(k);
  if (!p) return "";
  return p.photo ? `<img class="pic ${c}" alt="" src="/foto/${encodeURIComponent(room)}/${p.k}?${p.photo}">` : `<span class="pic ${c}" aria-hidden="true">${esc([...p.name][0]).toUpperCase()}</span>`;
};
// Quien invita recibe a la gente con su foto.
const hostPic = () => `<img class="pic m" alt="" src="/joel.avif">`;
const songCard = (s) => `<div class="song">${s.art ? `<img alt="" src="${esc(s.art)}">` : `<i class="disc"></i>`}<div><b>${esc(s.title)}</b><span>${esc(s.artist)}</span></div></div>`;
const sorted = () => [...v.players].filter((p) => p.done || v.rounds && p.score !== 10).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, "es"));
const rank = (n = 99) => `<ol class="rank ${MODE === "tele" && Math.min(n, sorted().length) > 7 ? "two" : ""}">${sorted().slice(0, n).map((p) => {
  const g = v.round?.reveal?.gains?.[p.k];
  return `<li>${pic(p.k, "s")}<span>${esc(p.name)}</span>${g ? `<span class="${g > 0 ? "pts" : "loss"}">${g > 0 ? "+" : "−"}${Math.abs(g)}</span>` : ""}<b>${p.score}</b></li>`;
}).join("")}</ol>`;
const teamBoard = () => `<ol class="rank">${v.teams.map((t, i) => ({ ...t, i })).sort((a, b) => b.score - a.score).map((t) => `<li>${pic(t.cap, "s")}<span>${TEAMS[t.i]}</span><b>${String(t.score).replace("-", "−")}</b></li>`).join("")}</ol>`;
const wonText = () => { const b = v.battle; return b.won < 0 ? "Nadie la ha parado" : b.good ? `¡Bien! +3 para ${TEAMS[b.won]}` : `Mal: −1 para ${TEAMS[b.won]}`; };
const captain = (i) => v.teams[i]?.cap;
const missing = () => v.players.filter((p) => !p.ready);

/** Las tres personas que salen. Lo que dice cada una no se enseña: lo cuentan ellas. */
const trio = (size) => `<div class="trio">${v.round.cands.map((k) => `<div>${pic(k, size)}<h3>${esc(nameOf(k))}</h3></div>`).join("")}</div>`;
const isTale = () => TEXTS[v.round.game];
const isYear = () => v.round.game === "epoca";
const question = () => isTale()?.q || (isYear() ? "¿Quién nació ese año?" : "") || "¿Quién la ha elegido?";
const rule = () => isTale().rule;
const quote = () => (isTale() ? `<blockquote>${esc(v.round.text)}</blockquote>` : "");
/** Las tres personas con las caras de quienes les van votando. */
const podium = () => `<div class="trio">${v.round.cands.map((k) => {
  const got = (v.round.tally || []).filter((x) => x.who === k);
  return `<div class="${v.round.reveal ? (k === v.round.reveal.by ? "yes" : "no") : ""}">${pic(k, "l")}<h3>${esc(nameOf(k))}</h3><p class="got" aria-label="${pl(got.length, "voto", "votos")}">${got.map((x) => pic(x.k, `s ${MODE === "tele" ? fresh(x.k + x.who) : ""}`)).join("")}</p></div>`;
}).join("")}</div>`;
/** Caras de quienes han votado a alguien, en pequeño. */
const votesFor = (k, max) => {
  const got = v.round.tally.filter((x) => x.who === k);
  return got.length ? `<span class="mini" aria-label="${pl(got.length, "voto", "votos")}">${got.slice(0, max).map((x) => pic(x.k, `s ${MODE === "tele" ? fresh(x.k + x.who) : ""}`)).join("")}${got.length > max ? `<i>+${got.length - max}</i>` : ""}</span><em class="count" aria-hidden="true">${got.length}</em>` : `<span class="mini"></span>`;
};
const best = () => {
  const { cands, tally, reveal } = v.round;
  const n = cands.map((k) => tally.filter((y) => y.who === k && y.k !== reveal.by).length), top = Math.max(...n);
  return { top, who: cands.filter((_, i) => top && n[i] === top) };
};
function story() {
  const { by } = v.round.reveal, { top, who } = best(), n = pl(top, "voto", "votos");
  if (!who.length) return "Nadie ha votado.";
  if (isTale()) return who.includes(by) ? `Le habéis creído: ${n}.` : `Os la ha colado ${esc(names(who))}, con ${n}.`;
  return who.includes(by) ? `Le habéis pillado, con ${n}.` : `Más votos para ${esc(names(who))}. ¡Se ha librado!`;
}
const revealBox = () => {
  const x = v.round.reveal;
  if (isYear()) return `<div class="card rev"><p class="muted">Era el año</p><p class="big year">${x.year}</p><div class="row">${x.all.slice(0, 4).map((k) => pic(k, "m")).join("")}<p class="big who">${esc(names(x.all))}</p></div><ul class="past">${v.round.clues.map(([c]) => `<li>${esc(c)}</li>`).join("")}</ul>${v.round.tune.title ? `<p>Sonaba: <b>${esc(v.round.tune.title)}</b>, de ${esc(v.round.tune.artist)}</p>` : ""}
  ${x.podium.length ? `<p class="near">Más cerca: ${x.podium.map((k, i) => `<span>${pic(k, "s")}${esc(nameOf(k))} <b class="pts">+${3 - i}</b></span>`).join("")}</p>` : ""}
  <p class="muted">${x.right.length ? `${x.right.length > 1 ? "Acertaron" : "Acertó"} justo: ${esc(names(x.right))}` : "Nadie ha acertado justo."}</p></div>`;
  return `<div class="card rev"><p class="muted">${isTale()?.by || "La ha elegido…"}</p>${pic(x.by, "l")}<p class="big who">${esc(nameOf(x.by))}</p><p>${story()}</p>${x.song ? songCard(x.song) : quote()}
  <p class="muted">${x.right.length ? `Acertó: ${esc(names(x.right))}`.replace("Acertó", x.right.length > 1 ? "Acertaron" : "Acertó") : "¡No lo ha acertado nadie!"}</p></div>`;
};
// Botón que pide un segundo toque para lo que no tiene vuelta atrás.
const sure = (a, k, t, ask = "¿Seguro? Toca otra vez") =>
  `<button class="sm" data-a="${a}" data-k="${esc(k)}" data-sure="1">${ui.confirm === a + k ? ask : t}</button>`;

/** Tocadiscos de la bienvenida. */
const deck = `<svg class="deck" viewBox="0 0 320 236" role="img" aria-label="Un tocadiscos girando"><rect x="8" y="22" width="304" height="206" rx="26" fill="#240410"/><rect x="8" y="22" width="304" height="194" rx="26" fill="#4a1226"/><circle cx="132" cy="120" r="88" fill="#240410"/><g class="disk"><circle cx="132" cy="120" r="83" fill="#16020a"/>${[74, 66, 58, 50, 42].map((n) => `<circle cx="132" cy="120" r="${n}" fill="none" stroke="#3a0a1c" stroke-width="2.5"/>`).join("")}<path d="M132 120 78 57a83 83 0 0 1 30-16zM132 120l54 63a83 83 0 0 1-30 16z" fill="#fff4e6" opacity=".1"/><circle cx="132" cy="120" r="57" fill="#ffc93c"/><clipPath id="face"><circle cx="132" cy="120" r="53"/></clipPath><image href="/joel.avif" x="79" y="67" width="106" height="106" clip-path="url(#face)"/></g><g class="arm"><path d="M268 62v70l-62 42" fill="none" stroke="#fff4e6" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><rect x="190" y="164" width="26" height="15" rx="4" fill="#ffc93c" transform="rotate(-34 203 171)"/><circle cx="268" cy="60" r="17" fill="#fff4e6"/><circle cx="268" cy="60" r="7" fill="#b4132b"/></g><g class="eq" fill="#ffc93c">${[0, 1, 2, 3].map((n) => `<rect x="${244 + n * 14}" y="168" width="9" height="34" rx="3" style="animation-delay:-${n * 0.37}s"/>`).join("")}</g></svg>`;

// ── móvil: siempre una sola cosa que hacer ──
const steps = (n) => `<div class="steps"><p>Paso ${n} de 9</p><div aria-hidden="true">${"<i></i>".repeat(9).replace(/<i>/g, (m, at) => (at / 7 < n ? '<i class="on">' : m))}</div></div>`;
/** Pantalla para escribir un texto (nuevo o cambiando el que había). */
const writer = (g, nth, n) => {
  const x = TEXTS[g], old = v.me.texts[g][nth], id = g + nth;
  return `${n ? steps(n) : ""}<h1>${nth ? x.more : x.t}</h1><p>${nth ? x.dm : x.d}</p>
    <form data-f="text" data-k="${id}" class="card"><label>Escríbelo aquí<textarea id="t-${id}" rows="4" maxlength="300" placeholder="${x.ph}">${esc(old?.text || "")}</textarea></label><button class="go">Guardar en secreto</button></form>
    <div class="card"><h2>¿No se te ocurre nada?</h2><p class="muted">Toca un ejemplo y termina la frase.</p><div class="ideas">${ideas(g, nth).map((s) => `<button class="sm" data-a="idea" data-k="${esc(s)}">${esc(s)}</button>`).join("")}</div><button class="sm" data-a="ideas">Ver otros ejemplos</button></div>${old ? `<button data-a="noedit">Dejar lo que tenía</button>` : ""}`;
};
/** Cuatro ejemplos cada vez, y cada móvil empieza por uno distinto para que no se repitan. */
const luck = Math.floor(Math.random() * 20);
const ideas = (g, nth) => { const l = TEXTS[g].ideas; return [0, 1, 2, 3].map((i) => l[(luck + ((ui.ideas || 0) + nth) * 4 + i) % l.length]); };
const editText = (id) => { const g = id?.slice(0, -1); return TEXTS[g] && [g, +id.slice(-1)]; };
const yearForm = (n) => `${n ? steps(n) : ""}<h1>¿En qué año naciste?</h1><p>Sin quitarte años, que saldrá en la tele.</p>
    <form data-f="born" class="card"><label>Año<input id="born" maxlength="4" inputmode="numeric" autocomplete="off" placeholder="1980" value="${v.me.year || ""}"></label><button class="go">Guardar</button></form>${v.me.year ? `<button data-a="noedit">Dejar el que tenía</button>` : ""}`;
const wiki = (name) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(name)}?width=960`;
const clueList = (list) => `<div class="clues">${list.map(([x, img], i) => `<div class="card ${img ? "shot" : ""}" style="animation-delay:${(i * 6 - Math.max(0, 32 - ((v.due || 0) - Date.now()) / 1000)).toFixed(1)}s">${img ? `<img alt="" src="${esc(wiki(img))}">` : ""}<b>${esc(x)}</b></div>`).join("")}</div>`;
const searchBox = (kind) => `<div class="card"><label>Busca la canción<input id="q" data-kind="${kind}" maxlength="100" autocomplete="off" autocorrect="off" enterkeyhint="search" placeholder="Título y artista"></label><div id="res"></div></div>`;
const picker = (kind) => `<h1>${KINDS[kind].t}</h1><p>${KINDS[kind].d}</p>${searchBox(kind)}`;

// ── final ──
const royal = (k) => `<div class="royal"><svg viewBox="0 0 120 74" aria-hidden="true"><path d="M8 66 2 18l28 20L60 4l30 34 28-20-6 48z" fill="#ffc93c"/><path d="M8 66h104l1.500-12h-107z" fill="#e8a51d"/><g fill="#b4132b"><circle cx="60" cy="60" r="5"/><circle cx="32" cy="60" r="4"/><circle cx="88" cy="60" r="4"/></g><g fill="#fff4e6"><circle cx="60" cy="6" r="5"/><circle cx="4" cy="18" r="4"/><circle cx="116" cy="18" r="4"/></g></svg>${pic(k, "l")}</div>`;
/** Los últimos, si no son demasiados ni van empatados con quien gana. */
const losers = () => {
  const s = sorted(), low = s.filter((p) => p.score === s.at(-1).score);
  return low.length < 4 && low[0]?.score < s[0]?.score ? low : [];
};
const confetti = () => `<div class="confetti" aria-hidden="true">${Array.from({ length: 36 }, (_, i) => `<i style="left:${(i * 37) % 100}%;animation-delay:-${((i * 53) % 60) / 10}s;animation-duration:${5 + (i % 5)}s"></i>`).join("")}</div>`;
/** Los premios de la noche. Solo salen los que tengan ganador. */
function recap() {
  const { liar, eye, best: b } = v.end;
  const card = (t, k, body) => `<div class="card prize"><h2>${t}</h2><div class="row">${k.slice(0, 3).map((x) => pic(x, "m")).join("")}<b>${esc(k.length > 3 ? `${k.length} empatados` : names(k))}</b></div>${body}</div>`;
  const said = (x) => `<blockquote>${esc(x.text)}</blockquote><p>${x.who === x.by ? `Le creyeron ${pl(x.n, "persona", "personas")}.` : `Pero ${esc(nameOf(x.who))} se llevó ${pl(x.n, "voto", "votos")}.`}</p>`;
  return [
    liar && card("Quien más ha engañado", liar.who, `<p>${liar.who.length > 1 ? "Cada uno ha" : "Ha"} confundido a los demás ${pl(liar.n, "vez", "veces")}.</p>`),
    eye && card("El mejor ojo", eye.who, `<p>${eye.who.length > 1 ? "Cada uno ha" : "Ha"} acertado ${pl(eye.n, "vez", "veces")}.</p>`),
    b.song && P(b.song.by) && card("La canción más inesperada", [b.song.by], `${songCard(b.song)}<p>${b.song.n === b.song.of ? "No lo acertó nadie." : `Fallaron ${b.song.n} de ${b.song.of}.`}</p>`),
    b.anecdotas && P(b.anecdotas.by) && card("La anécdota de la noche", [b.anecdotas.by], said(b.anecdotas)),
    b.odios && P(b.odios.by) && card("El odio de la noche", [b.odios.by], said(b.odios)),
  ].filter(Boolean).join("");
}

// ── la foto de recuerdo ──
// Título y chiste de cada premio. `n` es la cifra que se lo ha dado.
const JOKES = {
  rey: ["Leyenda de los Vega", (n) => `Ha ganado con ${pl(n, "punto", "puntos")}. Mañana no habrá quien le aguante.`],
  farol: ["Farolillo rojo", () => "Alguien tenía que quedar el último. Gracias por el sacrificio."],
  bien: ["La voz del comedor", (n) => `Clavó ${pl(n, "canción", "canciones")}. Que alguien llame a Rosalía.`],
  mal: ["Karaoke ilegal", (n) => `Destrozó ${pl(n, "canción", "canciones")}. Los vecinos ya han llamado.`],
  casino: ["Ruina en el casino", (n) => `Se dejó ${pl(n, "punto", "puntos")} apostando. No le deis el aguinaldo.`],
  poker: ["Cara de póker", (n) => `Engañó ${pl(n, "vez", "veces")} a su propia familia. En Nochebuena. Y sonriendo.`],
  turbo: ["Dedo turbo", (n) => `Acertó antes que nadie ${pl(n, "vez", "veces")}. Pensar es de cobardes.`],
  cni: ["Agente del CNI", (n) => `Acertó ${pl(n, "vez", "veces")}. Lo sabe todo de todos. Cuidado.`],
  fijo: ["Obsesión fatal", (n, who) => `Votó ${pl(n, "vez", "veces")} a ${who}. Esto hay que hablarlo.`],
  culpa: ["Culpable de todo", (n) => `Le señalaron ${pl(n, "vez", "veces")} sin haber hecho nada. Tiene cara de culpable.`],
  suerte: ["Suerte sospechosa", (n) => `Ganó ${pl(n, "punto", "puntos")} arriesgando. Que compre El Niño.`],
  brujula: ["Brújula rota", (n) => `Falló ${pl(n, "voto", "votos")}. ¿Seguro que conoce a esta gente?`],
  resto0: ["Vino por las gambas", () => "El juego, bien. Pero las gambas, mejor."],
  resto1: ["Modo avión", () => "Estuvo toda la noche. O eso dicen los testigos."],
  resto2: ["Perfil bajo", () => "Ni primero ni último: la táctica de quien no quiere fregar."],
  resto3: ["Suplente de lujo", () => "Calentó en la banda hasta los turrones."],
  resto4: ["Infiltrado en la cena", () => "Nadie sabe muy bien qué hizo, pero cenó de maravilla."],
  resto5: ["Aplaudir también cuenta", () => "No ganó, pero animó más que las burbujas."],
};
/**
 * Lo que ha pasado, con guasa. Salen como mucho cuatro cosas y ninguna repite el título.
 * Cada chiste tiene varias versiones, y a cada persona le toca una y en otro orden, para
 * que al comparar las fotos no sean todas iguales.
 */
function gossip(m) {
  const id = m.title?.id, pct = m.votes ? m.hits / m.votes : 0, g = Object.entries(m.pts).filter(([k]) => GAMES[k]).sort((a, b) => b[1] - a[1]);
  const [star] = g, flop = g.at(-1), d = v.end.dance, seed = +String(v.me.k).slice(1) || 0;
  const who = (x) => nameOf(x[0]), one = (...l) => l[seed % l.length];
  const jokes = [
    m.crush && m.crush[1] > 1 && id !== "fijo" && P(m.crush[0]) && `Votó ${m.crush[1]} veces a ${who(m.crush)}. ` + one("¿Algo que contarnos?", "Eso ya es personal.", "Que alguien le quite el móvil."),
    m.votes > 0 && id !== "cni" && id !== "brujula" && `Acertó ${m.hits} de ${pl(m.votes, "voto", "votos")}. ` + (pct < 0.25 ? one("Una moneda al aire lo hacía mejor.", "¿Es de esta familia?", "Votó con los ojos cerrados.") : pct < 0.5 ? one("Ni bien ni mal: como el turrón de fruta.", "Aprobado raspado, como en el cole.", "Se puede mejorar.") : one("Aquí alguien ha hecho trampas.", "Que le registren el móvil.", "Da un poco de miedo.")),
    m.fan && m.fan[1] > 1 && P(m.fan[0]) && `${who(m.fan)} le votó ${m.fan[1]} veces. ` + one("No se fía ni para pasar el pan.", "Hay tema pendiente entre estos dos.", "En el amigo invisible, cuidado."),
    m.burn > 1 && id !== "casino" && `Perdió ${m.burn} puntos apostando. ` + one("Como la lotería, pero más rápido.", "Que nadie le deje la tarjeta.", "La casa siempre gana."),
    m.bad > 0 && id !== "mal" && `Cantó mal ${pl(m.bad, "canción", "canciones")}. ` + one("El disco ha pedido perdón.", "El perro del vecino aún aúlla.", "Shazam no la reconoció."),
    m.good > 0 && id !== "bien" && `Cantó bien ${pl(m.good, "canción", "canciones")}. ` + one("La ducha ha dado sus frutos.", "Ya puede ir a La Voz.", "Fue el cava."),
    m.fooled > 2 && id !== "poker" && `Coló ${m.fooled} mentiras. ` + one("En Nochebuena. Qué bonito.", "Los Reyes Magos toman nota.", "Con esa cara de no haber roto un plato."),
    m.votes > 3 && !m.fooled && "No engañó a nadie: se le nota todo en la cara.",
    star && star[1] > 2 && `Lo petó en «${GAMES[star[0]].t}»: ${star[1]} puntos. ` + one("Al currículum.", "Que lo sepa todo el mundo.", "Ahí nació una estrella."),
    flop && flop !== star && flop[1] < 5 && `En «${GAMES[flop[0]].t}» hizo ${String(flop[1]).replace("-", "−")}. ` + one("Mejor no hablamos de eso.", "Estaría en el baño.", "Un minuto de silencio."),
  ].filter(Boolean);
  const turn = jokes.length ? seed % jokes.length : 0;
  return [d && losers().some((p) => p.k === v.me.k) && `Le tocó bailar «${d.title}». Hay vídeos.`, ...jokes.slice(turn), ...jokes.slice(0, turn)].filter(Boolean).slice(0, 4);
}
const memo = { key: "", url: "", file: null };
/** Dibuja la foto en el propio móvil, en vertical, para guardarla o pasarla por WhatsApp. */
async function drawKeepsake() {
  const m = v.end?.mine, me = v.me;
  if (!m?.title || !me) return;
  const key = JSON.stringify([m, me.photo, me.name, v.end.dance?.title]);
  if (key === memo.key) return;
  memo.key = key;
  const facts = gossip(m), [name, joke] = JOKES[m.title.id], line = joke(m.title.n, m.title.who ? nameOf(m.title.who) : "");
  const img = new Image();
  const [ok] = await Promise.all([
    me.photo ? new Promise((r) => { img.onload = () => r(true); img.onerror = () => r(false); img.src = `/foto/${encodeURIComponent(room)}/${me.k}?${me.photo}`; }) : false,
    document.fonts?.load("80px Shrikhand"), document.fonts?.load("600 40px Outfit"), document.fonts?.load("800 40px Outfit"),
  ].map((x) => Promise.race([Promise.resolve(x).catch(() => false), new Promise((r) => setTimeout(r, 6000, false))])));
  const W = 1080, H = 1920, c = document.createElement("canvas"), x = c.getContext("2d");
  c.width = W; c.height = H;
  const RED = "#b4132b", INK = "#240410", CREAM = "#fff4e6", GOLD = "#ffc93c";
  const disc = (cx, cy, r, f) => { x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fillStyle = f; x.fill(); };
  /** Texto en varias líneas: baja el cuerpo hasta que cabe. Devuelve dónde acaba. */
  const text = (s, y, { size, font, color, w = 900, max = 2, gap = 1.16, left }) => {
    let rows;
    for (; ; size -= 3) {
      x.font = font.replace("$", size);
      rows = [""];
      for (const word of s.split(" ")) { const t = `${rows.at(-1)} ${word}`.trim(); if (x.measureText(t).width > w && rows.at(-1)) rows.push(word); else rows[rows.length - 1] = t; }
      if ((rows.length <= max && rows.every((r) => x.measureText(r).width <= w)) || size < 26) break;
    }
    x.fillStyle = color; x.textAlign = left === undefined ? "center" : "left"; x.textBaseline = "top";
    for (const r of rows) { x.fillText(r, left ?? W / 2, y); y += size * gap; }
    return y;
  };
  const SHOW = '$px Shrikhand, Georgia, serif', BODY = '600 $px Outfit, system-ui, sans-serif', BOLD = '800 $px Outfit, system-ui, sans-serif';
  x.fillStyle = RED; x.fillRect(0, 0, W, H);
  // Luces de Navidad arriba y el vinilo asomando detrás de la cara, como en la tele.
  x.fillStyle = INK; x.fillRect(0, 0, W, 8);
  for (let i = 0; i < 14; i++) { x.beginPath(); x.ellipse(40 + i * 77, 34, 15, 23, 0, 0, 7); x.fillStyle = i % 2 ? CREAM : GOLD; x.fill(); }
  const cy = 470;
  disc(W / 2, cy, 310, INK);
  x.lineWidth = 2; x.strokeStyle = "#ffffff14";
  for (let r = 252; r < 306; r += 9) { x.beginPath(); x.arc(W / 2, cy, r, 0, 7); x.stroke(); }
  disc(W / 2, cy, 241, GOLD);
  text(PARTY.when, 86, { size: 40, font: BOLD, color: GOLD, max: 1 });
  x.save();
  x.beginPath(); x.arc(W / 2, cy, 226, 0, 7); x.clip();
  if (ok) { const k = Math.min(img.width, img.height); x.drawImage(img, (img.width - k) / 2, (img.height - k) / 2, k, k, W / 2 - 226, cy - 226, 452, 452); }
  else { x.fillStyle = "#7d0a1e"; x.fillRect(0, 0, W, H); text([...me.name][0].toUpperCase(), cy - 130, { size: 260, font: SHOW, color: CREAM, max: 1 }); }
  x.restore();
  if (m.title.id === "rey") {
    x.save(); x.translate(W / 2 - 50, cy - 196); x.rotate(-0.12); x.scale(2.3, 2.3); x.translate(-60, -62);
    x.fillStyle = GOLD; x.fill(new Path2D("M8 66 2 18l28 20L60 4l30 34 28-20-6 48z"));
    x.fillStyle = "#e8a51d"; x.fill(new Path2D("M8 66h104l1.500-12h-107z"));
    for (const [a, b, r, f] of [[60, 60, 5, RED], [32, 60, 4, RED], [88, 60, 4, RED], [60, 6, 5, CREAM], [4, 18, 4, CREAM], [116, 18, 4, CREAM]]) disc(a, b, r, f);
    x.restore();
  }
  let y = text(me.name, 806, { size: 62, font: BOLD, color: CREAM, max: 1 });
  y = text(name, y + 2, { size: 112, font: SHOW, color: GOLD, w: 980, max: 1, gap: 1.2 });
  y = text(line, y + 2, { size: 44, font: BODY, color: CREAM, w: 900, max: 3, gap: 1.24 }) + 34;
  // Puesto, puntos y aciertos.
  [[`${m.place}.º`, `de ${m.of}`], [m.score, "puntos"], [m.hits, "aciertos"]].forEach(([a, b], i) => {
    const cx = 210 + i * 330;
    x.fillStyle = INK; x.beginPath(); x.roundRect(cx - 145, y, 290, 158, 30); x.fill();
    x.textAlign = "center"; x.textBaseline = "top";
    x.fillStyle = GOLD; x.font = SHOW.replace("$", 76); x.fillText(a, cx, y + 18);
    x.fillStyle = CREAM; x.font = BODY.replace("$", 34); x.fillText(b, cx, y + 104);
  });
  y += 200;
  const room4 = (H - 96 - y) / Math.max(1, facts.length);
  facts.forEach((f, i) => { const top = y + i * room4; disc(96, top + 25, 11, GOLD); text(f, top, { size: 39, font: BODY, color: CREAM, w: 850, max: 2, gap: 1.2, left: 130 }); });
  text("La Canción Secreta de los Vega", H - 74, { size: 38, font: SHOW, color: GOLD, max: 1 });
  const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.92));
  if (!blob || key !== memo.key) return;
  if (memo.url) URL.revokeObjectURL(memo.url);
  memo.file = new File([blob], `Nochebuena de ${me.name}.jpg`.replace(/[^\p{L}\d. _-]/gu, ""), { type: "image/jpeg" });
  memo.url = URL.createObjectURL(blob);
  paint();
}
function souvenir() {
  if (!v.end?.mine?.title) return "";
  drawKeepsake();
  return `<div class="card souvenir"><h2>Tu foto de la noche</h2>${memo.url ? `<img alt="Tu resumen de la noche" src="${memo.url}"><button class="go" data-a="keep">Guardar la foto</button><p class="muted">También puedes mantener el dedo sobre la foto para guardarla.</p>` : "<p>Preparándola…</p>"}</div>`;
}
/** En el móvil se abre el menú de compartir, que deja guardarla o mandarla; si no hay, se descarga. */
async function keepShot() {
  if (!memo.file) return;
  if (navigator.canShare?.({ files: [memo.file] })) {
    try { await navigator.share({ files: [memo.file] }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  const a = document.createElement("a");
  a.href = memo.url; a.download = memo.file.name; a.click();
}

// ── caras que saltan en la tele al ganar puntos ──
let cheered = null, cheering;
function cheer() {
  const r = v.round, b = v.battle, now = v.phase === "reveal" && r?.reveal ? `r${v.rounds}` : v.phase === "battle" && b?.won >= 0 && b.good ? `b${v.rounds}` : "";
  const first = cheered === null;
  if (now === cheered) return;
  cheered = now;
  clearTimeout(cheering);
  $("stars").hidden = true;
  if (!now || first) return;
  const won = b ? v.players.filter((p) => p.team === b.won).sort((x, y) => (y.k === captain(b.won)) - (x.k === captain(b.won))).map((p) => [p.k, 3])
    : Object.entries(r.reveal.gains || {}).filter(([k, n]) => n > 0 && P(k)).sort((x, y) => y[1] - x[1]);
  if (!won.length) return;
  // Primero se ve de quién era; un momento después salen los que han ganado algo.
  cheering = setTimeout(() => {
    $("stars").innerHTML = won.slice(0, 6).map(([k, n], i) => `<div style="--d:${i * 0.13}s"><i></i>${pic(k, "l")}<b>+${n}</b><span>${esc(nameOf(k))}</span></div>`).join("");
    $("stars").hidden = false;
    cheering = setTimeout(() => ($("stars").hidden = true), 3400);
  }, b ? 500 : 1900);
}

function movil() {
  // En un ordenador, el enlace normal pregunta si esa pantalla es la tele.
  if (!v.me && !ui.player && matchMedia("(min-width:900px) and (pointer:fine)").matches) return `<div class="ask" style="display:grid;gap:22px"><h1>${PARTY.title}</h1><p>¿Qué va a ser esta pantalla?</p><div class="grid"><a class="btn go" href="${esc(link("tele"))}">La tele del juego</a><button class="btn" data-a="player">Un jugador</button></div><p class="muted">Para jugar es mejor el móvil: escanea el QR que sale en la tele.</p></div>`;
  if (!v.me) {
    if (!ui.start) {
      const crew = v.players.filter((p) => p.photo);
      return `${confetti()}<div class="lights" aria-hidden="true">${"<i></i>".repeat(11)}</div>${deck}<div class="host"><b>¡Feliz Navidad, familia!</b>${PARTY.hi}</div><p class="when">${PARTY.when}</p><h1>${PARTY.title}</h1>
        <p class="lead">Un selfie, dos canciones y dos confesiones. Lo demás, ya lo verás.</p>
        ${crew.length ? `<div class="crew">${crew.slice(-6).map((p) => pic(p.k, "s")).join("")}<span>${esc(list(crew.length > 3 ? [...crew.slice(-2).map((p) => p.name), `${crew.length - 2} más`] : crew.map((p) => p.name)))} ya ${crew.length > 1 ? "están" : "está"} dentro</span></div>` : ""}
        <button class="go" data-a="start">¡Quiero jugar!</button><p class="made">Diseñado y programado por ${PARTY.host}</p>`;
    }
    const free = v.players.filter((p) => !p.phone);
    return `${steps(1)}<h1>${free.length ? "¿Quién eres?" : "¿Cómo te llamas?"}</h1>
    ${free.length ? `<div class="card"><p>Toca tu nombre</p><div class="grid">${free.map((p) => `<button class="${ui.confirm === "claim" + p.k ? "on" : ""}" data-a="claim" data-k="${p.k}" data-sure="1">${pic(p.k, "m")}${ui.confirm === "claim" + p.k ? `¿Eres ${esc(p.name)}? Toca otra vez` : esc(p.name)}</button>`).join("")}</div></div>` : ""}
    <form data-f="name" class="card">${free.length ? "<h2>¿No estás en la lista?</h2>" : ""}<label>Tu nombre<input id="name" maxlength="20" autocomplete="given-name"></label><button class="go">Entrar</button></form>
    ${v.players.length ? `<details><summary>He cambiado de móvil</summary><form data-f="take" class="card"><label>Pide un código a quien organiza<input id="code" maxlength="4" inputmode="numeric" autocomplete="off"></label><button>Recuperar mi sitio</button></form></details>` : ""}`;
  }
  const me = v.me, r = v.round;
  if (!me.photo) return `${steps(2)}<h1>Ponte cara, ${esc(me.name)}</h1><p>Selfie de ahora mismo, sin trampas. Saldrá en la tele y cuando los demás voten.</p>
    <button class="go" data-a="selfie" data-k="${me.k}">Hacerme un selfie</button>`;
  if (!v.mySongs.verdad) return steps(3) + picker("verdad");
  if (!v.mySongs.oculta) return steps(4) + picker("oculta");

  if (v.phase === "lobby" || v.phase === "intro") {
    for (const [g, at] of [["anecdotas", 5], ["odios", 7]]) if (me.texts[g].length < 2) return writer(g, me.texts[g].length, at + me.texts[g].length);
    if (!me.year) return yearForm(9);
    if (ui.edit === "born" && !me.aged) return yearForm();
    const e = editText(ui.edit);
    if (e && !me.texts[e[0]][e[1]]?.locked) return writer(...e);
  }
  if (v.phase === "intro") {
    const { game: g, at, of } = v.intro;
    return `<p class="when">Juego ${at} de ${of}</p><h1>${GAMES[g].t}</h1>${howTo(g)}${ptsBox(g)}${v.rounds ? `<div class="card"><h2>Así vais</h2>${rank()}</div>` : ""}`;
  }
  if (v.phase === "stage" || v.phase === "vote") {
    if (r.role && isTale()) return `<h1>${r.role.owner ? "¡Es lo tuyo!" : "Te toca mentir"}</h1><p class="note">${r.role.owner ? isTale().mine : isTale().fake} Si eres quien más votos saca, ganas 3 puntos.</p>${quote()}<p>${v.phase === "vote" ? "Los demás están votando. Aguanta la cara hasta el final." : `Hablad por turnos: ${esc(names(r.cands))}.`}</p><p class="muted">Que nadie te vea la pantalla.</p>`;
    if (!isTale()) return `<div class="row"><h1 class="sp">${question()}</h1><span class="chips">${pl(me.score, "punto", "puntos")}</span></div>
      ${r.game !== "apuesta" ? "" : `<div class="bets"><p>¿Cuánto te juegas?</p>${[1, 2, 3].map((n) => `<button data-a="bet" data-k="${n}" class="${(r.bet || ui.bet) === n ? "on" : ""}" aria-pressed="${(r.bet || ui.bet) === n}" aria-label="Jugarse ${n}"><b>+${n}</b><small>${n > 1 ? `o −${n - 1}` : "o nada"}</small></button>`).join("")}</div>`}
      <div class="crowd ${r.cands.length > 10 ? "many" : ""} ${isYear() ? "polls" : ""}">${r.cands.filter((k) => k !== me.k).map((k) => `<button data-a="vote" data-k="${k}" class="${r.mine === k ? "on" : ""}" aria-pressed="${r.mine === k}">${pic(k, "m")}${esc(nameOf(k))}${isYear() ? votesFor(k, 3) : ""}</button>`).join("")}</div>
      <p class="muted">${r.own && isYear() ? "¡Es tu año! Disimula y vota a otro. Si el más votado no eres tú, ganas 2 puntos." : r.own ? "Es la tuya: disimula y vota a otro. Si el más votado no eres tú, ganas 2 puntos." : r.mine ? `Hecho.${r.game === "apuesta" ? "" : " Si cambias, pierdes tu puesto."} Lo sabréis cuando voten todos.` : r.game === "apuesta" ? "Arriba, lo que ganas si aciertas; debajo, lo que pasa si fallas." : isYear() ? "Ganan los tres que más se acercan al año: 3, 2 y 1 puntos. Si hay empate, el más rápido." : "El primero en acertar gana 3 puntos; el segundo, 2; los demás, 1."}</p>`;
    if (v.phase === "stage") return `<h1>Escucha y fíjate bien</h1><p>${rule()}</p>${quote()}${trio("m")}<p class="muted">Hazles preguntas a los tres: enseguida votas.</p>`;
    return `<h1>${question()}</h1><p>${isTale() ? "Vota a quien te haya convencido." : "Vota a quien creas que la eligió, diga lo que diga."}</p><div class="picks">${r.cands.map((k) => `<button data-a="vote" data-k="${k}" class="${r.mine === k ? "on" : ""}" aria-pressed="${r.mine === k}">${pic(k, "m")}${esc(nameOf(k))}</button>`).join("")}</div>
      <p class="muted">${r.mine ? "Votado. Puedes cambiarlo hasta que voten todos." : "Acertar son 2 puntos."}</p>`;
  }
  if (v.phase === "reveal") {
    const g = r.reveal.gains[me.k] || 0;
    return `<h1>${g > 0 ? `+${pl(g, "punto", "puntos")}` : g < 0 ? `Pierdes ${pl(-g, "punto", "puntos")}` : "Te quedas igual"}</h1>${revealBox()}${v.last ? hush : `<div class="card"><h2>Clasificación</h2>${rank()}</div>`}`;
  }
  if (v.phase === "battle") {
    const b = v.battle, i = me.team, team = TEAMS[i] || "Sin equipo", cap = captain(i), boss = cap === me.k;
    const board = `<div class="card"><h2>Marcador</h2>${teamBoard()}</div>`;
    if (!b) return `<p>Tu equipo</p><h1>${team}</h1>${boss ? `<p class="note">Eres el portavoz: solo tú puedes parar la canción por tu equipo.</p>` : cap ? `<p>Vuestro portavoz es <b class="pts">${esc(nameOf(cap))}</b>.</p>` : ""}<div class="faces">${v.players.filter((p) => p.team === i).map((p) => `<div>${pic(p.k, "m")}<b>${esc(p.name)}</b></div>`).join("")}</div>`;
    if (b.won !== null) return `<h1>${wonText()}</h1>${songCard(b.song)}${board}`;
    if (b.buzz === null) return boss
      ? `<h1>¿Os la sabéis?</h1><p>Si pulsas, la canción se para en seco y tienes que cantar lo que sigue. No pulses hasta que te la sepas. Bien, +3 para cada uno. Mal, −1.</p><button class="buzz" data-a="buzz">¡Páralo!</button>`
      : `<h1>¿Os la sabéis?</h1><p>Si te la sabes, díselo a ${esc(nameOf(cap))}, que es quien puede pararla.</p>${pic(cap, "l")}`;
    const singer = captain(b.buzz), ours = b.buzz === i;
    if (b.step === "sing") return singer === me.k
      ? `<h1>¡Canta lo que sigue!</h1><p>Tu equipo puede ayudarte, pero la respuesta es la tuya.</p><button class="buzz" data-a="sung">¡Ya está!</button>`
      : `<h1>${ours ? "¡Os toca!" : `Canta ${esc(nameOf(singer))}`}</h1><p>${ours ? `Ayuda a ${esc(nameOf(singer))}: la respuesta la da el portavoz.` : "Escucha bien, que ahora suena cómo era."}</p>${pic(singer, "l")}`;
    return `<h1>¿Era así?</h1><p>Escuchad cómo seguía la canción.</p>${pic(singer, "l")}`;
  }
  if (v.phase === "end") {
    const e = v.end, won = e.winners.includes(me.k), low = losers(), d = e.dance;
    if (won && low.length && (!d || ui.edit === "dance")) return `<div class="crowned">${royal(me.k)}</div><h1>¡La corona es tuya!</h1><p>Elige qué baila ${esc(names(low.map((p) => p.k)))}. Sonará en la tele.</p>${searchBox("dance")}`;
    return `${won ? `<div class="crowned">${royal(me.k)}</div>` : ""}<h1>${won ? "¡Has ganado!" : low.some((p) => p.k === me.k) ? "Te toca bailar" : "Se acabó"}</h1>
      ${d ? `<p>${esc(nameOf(d.by))} ha elegido:</p>${songCard(d)}` : won ? "" : `<p>Gana ${esc(names(e.winners))}.</p>`}${won && d ? `<button data-a="edit" data-k="dance">Cambiar la canción</button>` : ""}
      ${souvenir()}<div class="card"><h2>Clasificación final</h2>${rank()}</div>${recap()}`;
  }

  if (KINDS[ui.edit] && !v.mySongs[ui.edit]?.locked) return `${picker(ui.edit)}<button data-a="noedit">Dejar la que tenía</button>`;
  return `<div class="row">${pic(me.k, "m")}<h1 class="sp">¡Listo, ${esc(me.name)}!</h1></div>
    <p>${v.rounds ? "Espera a la siguiente ronda." : "Ya está todo. No le cuentes a nadie lo que has puesto: luego sabrás por qué."}</p>
    ${v.phase === "lobby" ? `<div class="card"><h2>Mientras esperas: ¡Salta!</h2><p>Salta, vuela, ve del revés y mata marcianitos con tu propia cara. Hay ranking. No da puntos para esta noche, solo gloria.</p>${jumpers().length ? jumpRank(99) : ""}<button class="go" data-a="jump">${P(me.k).jump ? "Volver a jugar" : "Jugar"}</button></div>` : ""}
    ${Object.entries(KINDS).map(([kind, K]) => `<div class="card"><h2>${K.t}</h2>${songCard(v.mySongs[kind])}${v.mySongs[kind].locked ? `<p class="muted">Ya ha sonado</p>` : `<button class="sm" data-a="edit" data-k="${kind}">Cambiarla</button>`}</div>`).join("")}
    ${Object.entries(TEXTS).map(([g, x]) => me.texts[g].map((o, i) => `<div class="card"><h2>${i ? x.more : x.t}</h2><p>${esc(o.text)}</p>${o.locked ? `<p class="muted">Ya ha salido</p>` : `<button class="sm" data-a="edit" data-k="${g}${i}">Cambiarlo</button>`}</div>`).join("")).join("")}
    <div class="card"><h2>Tu año</h2><p>${me.year}</p>${me.aged ? `<p class="muted">Ya ha salido</p>` : `<button class="sm" data-a="edit" data-k="born">Cambiarlo</button>`}</div>
    <button class="sm" data-a="selfie" data-k="${me.k}">Hacerme otra foto</button>
    ${v.rounds && !v.last ? `<div class="card"><h2>Clasificación</h2>${rank()}</div>` : ""}`;
}

const jumpers = () => v.players.filter((p) => p.jump).sort((a, b) => b.jump - a.jump);
const jumpRank = (n) => `<ol class="rank jumps">${jumpers().slice(0, n).map((p, i) => `<li class="${p.k === v.me?.k ? "me" : ""}"><span>${i + 1}</span>${pic(p.k, "s")}<span>${esc(p.name)}</span><b class="pts">${p.jump}</b></li>`).join("")}</ol>`;
/** Quien organiza juega como todos; solo tiene, además, el botón que avanza. */
function hostBar() {
  if (!v.isHost || !v.me?.ready) return "";
  const c = control();
  return `${c.cue}${c.text ? `<p>${c.text}</p>` : ""}${c.main}<div class="row">${c.more}<a href="${esc(link("dj"))}">Panel</a></div>`;
}
/** Lo único que hay que tocar en cada momento, con su explicación. */
function control() {
  const r = v.round, m = missing();
  const go = (a, t, off) => `<button class="go" data-a="${a}" ${off ? "disabled" : ""}>${t}</button>`;
  const cue = r?.cue && v.phase === "vote" ? `<p class="cue">Pon tú la música: <b>${esc(r.cue.title)}</b>, ${esc(r.cue.artist)}</p>` : "";
  // Al acabar las rondas de un juego se pasa al siguiente; tras el último, el ganador.
  const quit = v.then ? sure("leave", "", "Dejar este juego") : sure("end", "", "Acabar ya");
  const next = { cue, main: v.left > 0 ? go("next", `Siguiente ronda (quedan ${v.left})`) : v.then ? go("next", `Pasar a «${GAMES[v.then].t}»`) : go("end", "Ver quién ha ganado"), more: v.left > 0 ? quit : "" };
  if (v.phase === "intro") return { cue: "", title: `Juego ${v.intro.at}: ${GAMES[v.game].t}`, text: "La explicación está en la tele y en los móviles. Cuando lo tengan claro, empieza.", main: go("next", "Empezar"), more: `<button class="sm" data-a="lobby">Volver al QR</button>${v.then ? sure("leave", "", "Saltar este juego") : ""}` };
  if (v.phase === "battle") {
    const b = v.battle, out = quit;
    if (!b) return { cue: "", title: "Equipos hechos", text: "En la tele salen los equipos y sus portavoces.", main: go("next", "Empezar"), more: `<button class="sm" data-a="teams" data-k="${v.teams.length}">Otros equipos</button>${out}` };
    if (b.won !== null) return { cue: "", title: wonText(), text: "", main: v.left > 0 ? go("next", `Siguiente canción (quedan ${v.left})`) : next.main, more: v.left > 0 ? out : "" };
    if (b.buzz === null) return { cue: "", title: "Está sonando", text: "Un portavoz tiene que pararla. Si nadie lo hace, no pasa nada.", main: "", more: `<button class="sm" data-a="replay">Desde el principio</button>${sure("skip", "", "Saltar canción")}` };
    const singer = esc(nameOf(captain(b.buzz))), judge = `<div class="grid"><button class="go" data-a="yes">Bien, +3</button><button data-a="no">Mal, −1</button></div>`;
    if (b.step === "sing") return { cue: "", title: `Canta ${singer}`, text: "En unos segundos sonará cómo seguía. Va solo.", main: judge, more: `<button class="sm" data-a="sung">Que suene ya</button>` };
    return { cue: "", title: `¿Lo ha dicho bien ${singer}?`, text: "Está sonando cómo seguía.", main: judge, more: "" };
  }
  if (v.phase === "stage") return { cue, title: "Están hablando", text: "Cuando los tres hayan contado su historia, abre la votación.", main: go("tovote", "Ya han hablado: a votar"), more: `${isTale() ? "" : `<button class="sm" data-a="replay">Repetir la música</button>`}${sure("skip", "", "Saltar ronda")}` };
  if (v.phase === "vote") {
    const w = r.voters.filter((k) => !P(k).voted);
    return { cue, title: "Están votando", text: `Han votado ${r.votes} de ${r.voters.length}. Se cierra solo${isTale() ? " cuando voten todos" : ", al votar todos o al acabarse el tiempo"}.`, main: "", more: (isTale() ? "" : `<button class="sm" data-a="replay">Repetir la música</button>`) + sure("reveal", "", w.length && w.length < 4 ? `Cerrar sin ${esc(names(w))}` : "Cerrar ya") };
  }
  if (v.phase === "reveal") return { ...next, title: isYear() ? `${r.reveal.year}: ${esc(names(r.reveal.all))}` : `Era de ${esc(nameOf(r.reveal.by))}`, text: "Comentadlo, y cuando queráis, seguid." };
  if (v.phase === "end") return { cue, title: "Partida terminada", text: v.end.page ? "" : "Quien ha ganado elige en su móvil qué se baila.", main: go("page", v.end.page ? "Volver a la corona" : "Ver el resumen de la noche"), more: `<button class="sm" data-a="lobby">Seguir jugando</button>` };
  if (v.rounds) return { ...next, title: "En pausa", text: `Lleváis ${pl(v.rounds, "ronda", "rondas")}.` };
  const who = m.length ? ` Falta: ${esc(names(m.slice(0, 5).map((p) => p.k)))}${m.length > 5 ? " y más" : ""}.` : "";
  return { cue, title: v.canPlay < 4 ? "Esperando a la gente" : "Ya podéis empezar", text: `${v.canPlay < 4 ? `Hacen falta 4 personas listas y hay ${v.canPlay}.` : m.length ? `Hay ${v.readyCount} listos de ${v.players.length}.` : `Están los ${v.readyCount} listos.`}${who}`, main: go("next", "Empezar el juego", v.canPlay < 4 || !v.left), more: "" };
}

// ── buscador de canciones (catálogo de iTunes, con 30 s de audio) ──
let found = { q: "", list: null }, st;
$("app").addEventListener("input", (e) => {
  if (e.target.id !== "q") return;
  clearTimeout(st);
  const q = e.target.value.trim();
  if (q.length < 2) { found = { q, list: null }; showResults(); return; }
  st = setTimeout(() => search(q), 400);
});
/** Canciones de la app: se piden a la API de Apple por su ficha, al empezar la ronda. */
const tracks = {}, asked = {};
const load = (id) => (asked[id] ??= (async () => {
  for (const u of [`https://itunes.apple.com/lookup?id=${id}&country=ES`, `/buscar?id=${id}`]) {
    try {
      const x = (await (await fetch(u)).json()).results[0];
      if (x?.previewUrl) return (tracks[id] = { src: x.previewUrl, art: String(x.artworkUrl100 || "").replace("100x100", "300x300") });
    } catch {}
  }
  delete asked[id];
})());
async function search(q) {
  found = { q, list: null, busy: true };
  showResults();
  const p = new URLSearchParams({ term: q, entity: "song", country: "ES", limit: "12" });
  let list = [];
  // Directo y, si el móvil lo bloquea, a través de nuestro servidor.
  for (const base of ["https://itunes.apple.com/search?", "/buscar?"]) {
    try {
      const j = await (await fetch(base + p)).json();
      list = j.results.map((x) => ({ title: String(x.trackName || "").slice(0, 100), artist: String(x.artistName || "").slice(0, 80), preview: x.previewUrl || "", art: String(x.artworkUrl100 || "").replace("100x100", "300x300") })).filter((x) => x.title);
      break;
    } catch {}
  }
  if (found.q !== q) return;
  found = { q, list };
  showResults();
}
function showResults() {
  const el = $("res");
  if (!el) return;
  if (!$("q").value) found = { q: "", list: null };
  el.innerHTML = found.busy ? `<p class="muted">Buscando…</p>` : !found.list ? "" : `${found.list.length ? "" : `<p>No la encuentro. Prueba solo con el título.</p>`}
    ${found.list.map((s, i) => `<div class="pickrow"><button class="hit" data-a="pick" data-k="${i}">${songCard(s)}</button>${s.preview ? `<button class="hear" data-a="hear" data-k="${i}" aria-label="Escuchar ${esc(s.title)}"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="${ui.hear === s.preview ? "M6 5h4v14H6zM14 5h4v14h-4z" : "M7 4v16l13-8z"}"/></svg></button>` : ""}</div>`).join("")}
    <button class="sm" data-a="pick" data-k="mano">No sale: usar «${esc(found.q)}»</button>`;
}

// ── ajustes de quien organiza ──
const status = (p) => (p.ready ? "Listo" : !p.phone ? "No ha entrado" : !p.photo ? "Le falta la foto" : p.done && p.texts === 4 ? "Le falta el año" : p.done ? (p.texts === 3 ? "Le falta 1 texto" : `Le faltan ${4 - p.texts} textos`) : p.songs ? "Le falta 1 canción" : "Le faltan 2 canciones");
const fold = (id, title, hint, body) => `<div class="card fold"><button class="head" data-a="fold" data-k="${id}" aria-expanded="${ui.fold === id}"><span><b>${title}</b><small>${hint}</small></span><i aria-hidden="true">${ui.fold === id ? "−" : "+"}</i></button>${ui.fold === id ? body : ""}</div>`;
function person() {
  const p = P(ui.person);
  if (!p) return "";
  return `<div class="card sheet"><div class="row">${pic(p.k, "m")}<div class="sp"><h2>${esc(p.name)}</h2><p class="muted">${status(p)} · ${pl(p.score, "punto", "puntos")}</p></div><button class="sm" data-a="person" data-k="">Cerrar</button></div>
    ${p.code ? `<div class="again"><h3>Que ${esc(p.name)} escanee esto con su móvil</h3>${qr(link("c=" + p.code), `Código QR para que vuelva a entrar ${p.name}`)}<p class="muted">Entra directamente, con su foto, sus canciones y sus puntos. Solo sirve una vez. Si no puede escanear: «He cambiado de móvil» y el código <b>${esc(p.code)}</b>.</p></div>` : ui.code === p.k ? `<p class="note">Listo, ${esc(p.name)} ya está dentro.</p>` : ""}
    <div class="grid"><button data-a="photo" data-k="${p.k}">${p.photo ? "Cambiarle la foto" : "Ponerle foto"}</button><button data-a="code" data-k="${p.k}">${p.code ? "Hacer otro QR" : p.phone ? "Volver a enlazar su móvil" : "Enlazar su móvil"}</button><button data-a="plus" data-k="${p.k}">Dar 1 punto</button><button data-a="minus" data-k="${p.k}">Quitar 1 punto</button></div>
    ${v.phase === "lobby" || v.phase === "end" ? sure("kick", p.k, "Sacar del juego", `¿Sacar a ${esc(p.name)} y sus canciones? Toca otra vez`) : ""}</div>`;
}
function ajustes() {
  if (!v.isHost) return `<h1>Panel del organizador</h1><p>${v.hasHost ? "Ya hay alguien organizando. Si eres tú, escribe tu PIN." : "Elige un PIN para que solo tú puedas llevar el juego. Apúntalo por si cambias de móvil."}</p>
    <form data-f="host" class="card"><label>PIN (mínimo 4 cifras)<input id="pin" maxlength="12" inputmode="numeric" autocomplete="off"></label><button class="go">Entrar</button></form>`;
  const c = control(), busy = v.phase === "stage" || v.phase === "vote" || (v.phase === "battle" && v.battle && v.battle.won === null);
  const first = v.phase === "lobby" && !v.rounds;
  return `<h1>Panel</h1><div>
  ${`<div class="card now"><p class="muted">Ahora</p><h2>${c.title}</h2>${c.cue}${c.text ? `<p>${c.text}</p>` : ""}${c.main}${c.more ? `<div class="row">${c.more}</div>` : ""}</div>`}
  ${busy ? "" : `<div class="card"><h2>Los juegos de la noche</h2><div class="games">${v.plan.map(({ g, n, c: k, done }) => `<button class="${v.game === g ? "on" : ""}" data-a="game" data-k="${g}" aria-pressed="${v.game === g}"><b>${GAMES[g].t}</b><span>${GAMES[g].d}</span><small>${done ? "Jugado" : k ? `${k} de ${pl(n, "ronda", "rondas")}` : pl(n, "ronda", "rondas")}</small></button>`).join("")}</div><p class="muted">Van en este orden y cada uno se presenta solo en la tele. Todos los puntos se suman, y quien gana sale al final. Si tocas otro, pasáis a ese.</p><h3>¿Cuántas canciones en «${GAMES.batalla.t}»?</h3><div class="size"><button data-a="size" data-k="${v.size - 1}" aria-label="Una menos" ${v.size <= 1 ? "disabled" : ""}>−</button><b class="big" aria-live="polite">${v.size}</b><button data-a="size" data-k="${v.size + 1}" aria-label="Una más" ${v.size >= 40 ? "disabled" : ""}>+</button></div><div class="size">${[5, 10, 16, 20, 30].map((n) => `<button class="sm ${n === v.size ? "on" : ""}" data-a="size" data-k="${n}" aria-pressed="${n === v.size}">${n}</button>`).join("")}</div><p class="muted">Unos ${Math.max(1, Math.round(v.size * 1.25))} minutos. Puedes cambiarlo también a mitad, entre canción y canción.</p>${v.game === "batalla" && v.phase === "battle" ? `<div class="grid"><button data-a="teams" data-k="2">Sortear 2 equipos</button><button data-a="teams" data-k="3">Sortear 3 equipos</button></div>${v.teams.length ? `<p>Toca a alguien para hacerle portavoz de su equipo:</p>${v.teams.map((x, i) => `<div><b class="pts">${TEAMS[i]}</b><div class="names">${v.players.filter((p) => p.team === i).map((p) => `<button class="sm ${x.cap === p.k ? "on" : ""}" data-a="cap" data-k="${p.k}" aria-pressed="${x.cap === p.k}">${esc(p.name)}</button>`).join("")}</div></div>`).join("")}` : ""}` : ""}</div>`}
  ${v.me ? `<a class="btn" style="background:var(--deep)" href="${esc(link())}">${v.me.ready ? "Ir a mi pantalla de jugador" : "Terminar lo mío"}</a>` : ""}
  <p class="muted">Las fotos de los años son de Wikimedia Commons: <a href="/creditos.html" target="_blank">autores y licencias</a>.</p>
  <p class="muted">Este panel no enseña de quién es nada, así que puedes tenerlo a la vista. Para jugar, usa tu móvil como los demás.</p>
  </div><div>  ${first ? `<div class="card"><h2>Para empezar</h2><ol class="todo">
    <li><b>Abre la tele</b><span>En el ordenador del comedor: <a target="_blank" href="${esc(link("tele"))}">${esc(link("tele").replace(/^https?:\/\//, ""))}</a>. Toca la pantalla para encender el sonido: tiene que oírse música.</span></li>
    <li><b>Que entren todos</b><span>Escanean el QR de la tele. A quien no esté, mándale el enlace.</span><button class="sm" data-a="copy">Copiar mensaje para WhatsApp</button></li>
    <li><b>Dale a «Empezar el juego»</b><span>Desde ahí, tele y móviles van diciendo qué hacer.</span></li></ol></div>` : ""}
  <div class="card"><h2>Gente</h2><p class="muted">${v.players.length ? `${v.readyCount} de ${v.players.length} listos. Toca a alguien para ver sus opciones.` : "Todavía no ha entrado nadie."}</p>
    <div class="faces">${v.players.map((p) => `<button class="${p.ready ? "ok" : ""}" data-a="person" data-k="${p.k}" aria-pressed="${ui.person === p.k}">${pic(p.k, "m")}<b>${esc(p.name)}</b><small>${status(p)}</small></button>`).join("")}</div>${person()}</div>
  <h2>Más opciones</h2>
  ${fold("add", "Preparar la lista de nombres", "Cada persona tocará el suyo al entrar", `<form data-f="add"><label>Nombres separados por comas<input id="gname" maxlength="400" autocomplete="off" placeholder="Carmen, Paco, Lucía"></label><button class="go">Añadir a la lista</button></form>`)}
  ${fold("music", "Quién pone la música", v.music === "tele" ? "Ahora: la tele, sola" : "Ahora: tú, en la mesa", `<p>${v.music === "tele" ? "La tele pone 30 segundos de cada canción. No tienes que hacer nada." : "En cada canción te sale el título aquí y en tu móvil, y la pinchas tú. «Páralo y canta» lo pone siempre la tele."}</p><button data-a="music">${v.music === "tele" ? "Prefiero pincharla yo" : "Que la ponga la tele"}</button>`)}
  ${busy ? "" : fold("night", "Empezar de cero", "Después de una prueba, o para otra noche", `<p>Volver a empezar: todos con 10 puntos y todos los juegos sin jugar. Las canciones y lo que ha escrito cada uno se quedan.</p>${sure("restart", "", "Volver a empezar", "Se borran los puntos. Toca otra vez")}<p>Partida nueva: se quedan las personas y sus fotos, con 10 puntos cada una y todo por rellenar.</p>${sure("again", "", "Preparar partida nueva", "Se borra lo que han puesto. Toca otra vez")}<p>Borrarlo todo: también personas y fotos.</p>${sure("wipe", "", "Borrarlo todo", "Se borra todo. Toca otra vez")}`)}</div>`;
}
// ── tele ──
/** Barra de tiempo: arranca donde toque aunque la pantalla se recargue. */
const clock = (secs) => {
  const left = Math.max(0, Math.min(secs, ((v.due || 0) - Date.now()) / 1000));
  return v.due ? `<div class="clock" aria-hidden="true"><i style="animation-duration:${secs}s;animation-delay:${(left - secs).toFixed(1)}s"></i></div>` : "";
};
// Solo se anima la cara que acaba de votar, no todas en cada voto.
let shown = new Set();
const fresh = (k) => { const id = `${v.rounds}-${k}`, is = !shown.has(id); shown.add(id); return is ? "new" : ""; };
const qrs = {};
function qr(url = link(), label = "Código QR para entrar al juego") {
  if (!qrs[url]) {
    const c = qrcode(0, "M");
    c.addData(url);
    c.make();
    qrs[url] = c.createSvgTag({ cellSize: 8, margin: 16, scalable: true });
  }
  return `<div class="qr" role="img" aria-label="${esc(label)}">${qrs[url]}</div>`;
}
const flow = (n) => `<p class="flow">${[isTale() ? "Contar" : "Escuchar y hablar", "Votar", "Descubrir"].map((t, i) => `<span class="${i === n ? "on" : ""}">${t}</span>`).join("")}</p>`;
function tele() {
  const r = v.round;
  if (v.phase === "intro") {
    const { game: g, at, of, rounds: n } = v.intro, side = v.rounds && sorted().length;
    const final = at > 1 && v.last ? `<p class="pts">Último juego: la clasificación se esconde hasta el final.</p>` : "";
    return `<section><p class="when">Juego ${at} de ${of} · ${pl(n, g === "batalla" ? "canción" : "ronda", g === "batalla" ? "canciones" : "rondas")}</p><h1>${GAMES[g].t}</h1>${howTo(g)}${final}${side ? ptsBox(g) : ""}</section><section>${side ? `<div class="card"><h2>Así vais</h2>${rank(14)}</div>` : ptsBox(g)}</section>`;
  }
  if (v.phase === "stage") return `<section class="wide">${flow(0)}<h1>${question()}</h1>${quote() || `<p>${rule()}</p>`}${trio("l")}<p class="pts">${isTale() ? isTale().how : "Escuchad la canción. Después, por turnos, cada uno dice si es suya o no, y los demás preguntáis."}</p></section>`;
  if (v.phase === "vote" && isYear()) return `<section class="wide ages"><h1>${question()}</h1>${clueList(r.clues)}
    <div class="all polls" style="--n:${[6, 12, 15, 24].findIndex((x) => r.cands.length <= x) + 3 || 7}">${r.cands.map((k) => `<div class="${r.tally.some((x) => x.who === k) ? "in" : ""}">${pic(k, "m")}<b>${esc(nameOf(k))}</b>${votesFor(k, 5)}</div>`).join("")}</div><div class="row tick">${clock(32)}<b>${r.votes} de ${r.voters.length} votos</b></div></section>`;
  if (v.phase === "vote" && !isTale()) return `<section class="wide"><p>${GAMES[r.game].t === question() ? `Ronda ${v.rounds}` : GAMES[r.game].t}</p><h1>${question()}</h1><div class="wave" aria-hidden="true">${"<i></i>".repeat(24)}</div>
    <div class="all">${r.voters.map((k) => `<div class="${P(k).voted ? `in ${fresh(k)}` : ""}">${pic(k, "m")}<b>${esc(nameOf(k))}</b></div>`).join("")}</div>${clock(r.game === "apuesta" ? 40 : 22)}<p class="pts">${r.game === "apuesta" ? "Apostad en el móvil. Cuanto más arriesgas, más ganas o pierdes." : "¡Rápido, en el móvil! Quien acierta antes gana más."} No se sabrá hasta que voten todos.</p></section>`;
  if (v.phase === "vote") {
    const w = r.voters.filter((k) => !P(k).voted);
    return `<section class="wide">${flow(1)}<h1>¡A votar en el móvil!</h1><p>${question()}</p>${podium()}<p class="pts">${w.length > 5 ? `Han votado ${r.votes} de ${r.voters.length}` : w.length ? `Falta: ${esc(names(w))}` : "¡Todos han votado!"}</p></section>`;
  }
  if (v.phase === "reveal") return `<section>${isTale() ? flow(2) : ""}${revealBox()}</section><section>${v.last ? hush : `<div class="card"><h2>Clasificación</h2>${rank(14)}</div>`}${v.left ? "" : `<p class="pts">Era la última de este juego.</p>`}</section>`;
  if (v.phase === "battle") {
    const b = v.battle;
    if (!b) return `<section class="wide"><p class="when">${GAMES.batalla.t}</p><h1>Los equipos</h1><div class="squads">${v.teams.map((t, i) => `<div class="card"><h2 class="pts">${TEAMS[i]}</h2>${pic(t.cap, "l")}<h3>${esc(nameOf(t.cap))}, portavoz</h3><div class="names">${v.players.filter((p) => p.team === i && p.k !== t.cap).map((p) => `<span>${pic(p.k, "s")}${esc(p.name)}</span>`).join("")}</div></div>`).join("")}</div></section>`;
    const who = b.buzz !== null ? esc(nameOf(captain(b.buzz))) : "";
    const head = b.won !== null ? `<h1>${wonText()}</h1>${songCard({ ...b.song, art: tracks[b.track]?.art })}`
      : b.buzz === null ? `<p class="when">${ERAS[b.era] || ""}</p><h1>¿Os la sabéis?</h1><div class="wave" aria-hidden="true">${"<i></i>".repeat(24)}</div>${clock(31)}`
      : b.step === "sing" ? `<p class="when">${TEAMS[b.buzz]}</p><h1>¡Canta lo que sigue, ${who}!</h1>${clock(12)}`
      : `<p class="when">Así seguía la canción</p><h1>¿Lo ha dicho bien?</h1><div class="wave" aria-hidden="true">${"<i></i>".repeat(24)}</div>`;
    return `<section class="wide">${head}<div class="squads caps">${v.teams.map((t, i) => `<div class="card ${b.buzz === null ? "" : b.buzz === i ? "hot" : "off"}">${pic(t.cap, "l")}<div><h2>${esc(nameOf(t.cap))}</h2><p class="pts">${TEAMS[i]}</p></div><b class="big">${String(t.score).replace("-", "−")}</b></div>`).join("")}</div>${b.won === null && b.buzz === null ? `<p>Portavoces: no pulséis hasta que os la sepáis. Se para en seco y hay que cantar lo que sigue. Bien, +3 para cada uno. Mal, −1.</p>` : ""}</section>`;
  }
  if (v.phase === "end") {
    const s = sorted(), e = v.end, low = losers(), d = e.dance;
    if (e.page) return `<section class="wide"><p class="when">${PARTY.when}</p><h1>La noche de los Vega</h1><div class="recap">${recap() || "<p>Aún no hay nada que contar.</p>"}</div></section>`;
    if (d) return `<section class="wide"><p class="when">${esc(names([d.by]))} manda</p><h1>${low.length > 1 ? "¡A bailar!" : `¡A bailar, ${esc(low[0]?.name || "")}!`}</h1><div class="trio">${low.map((p) => `<div>${pic(p.k, "l")}<h3>${esc(p.name)}</h3></div>`).join("")}</div>${songCard(d)}</section>`;
    return `${confetti()}<section class="crowned"><p class="when">${PARTY.crown}</p><div class="row">${e.winners.slice(0, 3).map(royal).join("")}</div><h1>${esc(names(e.winners))}</h1><p class="pts">con ${pl(s[0]?.score ?? 0, "punto", "puntos")}</p>${low.length ? `<p>${esc(names(low.map((p) => p.k)))} ${low.length > 1 ? "tienen" : "tiene"} que bailar lo que elija quien ha ganado.</p>` : ""}</section><section><div class="card"><h2>Clasificación final</h2>${rank(14)}</div></section>`;
  }
  const crew = v.players.filter((p) => p.phone);
  return `<div class="lights" aria-hidden="true">${"<i></i>".repeat(25)}</div><section><p class="when">${PARTY.when}</p><h1>${PARTY.title}</h1><p>${v.rounds ? "¿Llegas ahora? Escanea y entra." : "Escanea con la cámara del móvil: un selfie, dos canciones y dos confesiones. ¡Que nadie vea lo que pones!"}</p>
    <p class="by">${hostPic()}<span><b>¡Feliz Navidad!</b> Os invita ${PARTY.host}</span></p>
    ${crew.length ? `<p class="pts">${pl(v.readyCount, "persona lista", "personas listas")} de ${crew.length}</p><div class="names">${crew.map((p) => `<span class="${p.ready ? "on" : ""}">${pic(p.k, "s")}${esc(p.name)}</span>`).join("")}</div>` : ""}${jumpers().length ? `<div class="jumptv"><b>¡Salta! Récords</b>${jumpers().slice(0, 3).map((p, i) => `<span>${i + 1}. ${pic(p.k, "s")}${esc(p.name)} <b class="pts">${p.jump}</b></span>`).join("")}</div>` : ""}</section>
    <section>${qr()}<p class="url">${esc(link().replace(/^https?:\/\/|\/$/g, ""))}</p></section>`;
}
// La tele pone la música: la canción al salir los tres y al descubrir de quién
// era, y música de fondo todo el resto del rato.
const audio = new Audio();
let nowKey = "", fade, cdt, counting = false;
/** Qué tiene que sonar ahora: { key, srcs, start, ramp, hold, resume, back } o null si solo va el fondo. */
function cueNow() {
  const r = v.round, b = v.battle, n = v.rounds;
  if (v.phase === "battle") {
    if (!b) return null;
    // Al pulsar se para en seco, para que nadie pulse sin sabérsela. Luego suena
    // desde un poco antes, para oír la frase entera.
    const src = tracks[b.track]?.src, track = b.track;
    if (b.won === null && b.step === "sing") return { key: `${n}-canta`, srcs: src ? [src] : [], hold: true };
    if (b.won === null && b.step === "check") return { key: `${n}-sigue`, srcs: src ? [src] : [], resume: true, back: 2.5 };
    if (b.buzz !== null) return { key: `${n}-${b.good ? "bien" : "mal"}`, srcs: src ? [src] : [], resume: true, end: b.good, sad: !b.good };
    if (b.won !== null) return { key: `${n}-nadie`, srcs: [] };
    return { key: `${n}-${b.play}`, track, srcs: src ? [src] : [], start: b.play === 1, ramp: 400 };
  }
  if (v.phase === "end") {
    const d = v.end.dance;
    return d ? { key: `baile-${d.title}${d.artist}`, srcs: d.preview && !v.end.page ? [d.preview] : [], ramp: 800 } : { key: `${n}-corona`, srcs: [], end: true };
  }
  if (v.phase === "intro") return { key: `intro-${v.intro.game}`, srcs: [], end: true };
  if (!r) return null;
  const mine = v.music === "tele" && r.preview;
  if (v.phase === "stage") return { key: `${n}-stage`, srcs: [], start: true };
  if (v.phase === "vote" && isYear()) return { key: `${n}-${r.play}`, track: r.tune.track, srcs: tracks[r.tune.track] ? [tracks[r.tune.track].src] : [], start: r.play === 1, ramp: 2500 };
  if (v.phase === "vote" && !isTale()) return { key: `${n}-${r.play}`, srcs: mine ? [r.preview] : [], start: r.play === 1, ramp: 3500 };
  if (v.phase === "reveal") return { key: `${n}-reveal`, srcs: mine ? [r.preview] : [], ramp: 1200, end: true };
  return null;
}
function music() {
  const c = ui.sound ? cueNow() : null, key = c?.key || "";
  if (key !== nowKey) {
    nowKey = key;
    clearInterval(fade);
    const song = c?.srcs[0];
    if (c?.sad && ac) [58, 53, 46].forEach((m, i) => note(ac.destination, hz(m), ac.currentTime + 0.1 + i * 0.22, 0.4, "sawtooth", 0.09));
    if (c?.end) fanfare();
    if (c?.hold) {
      audio.pause();
      if (ac) note(ac.destination, 150, ac.currentTime + 0.01, 0.35, "sawtooth", 0.12);
      return ambient();
    }
    if (c?.resume && audio.src === song) {
      if (c.back) seek(audio.currentTime - c.back);
      audio.volume = 1;
      if (audio.paused && !audio.ended) audio.play().catch(() => {});
      return ambient();
    }
    if (!song) fade = setInterval(() => { if (audio.volume > 0.03) audio.volume -= 0.03; else { audio.pause(); clearInterval(fade); ambient(); } }, 60);
    else { audio.pause(); audio.volume = 0; audio.src = song; audio.load(); }
    const play = () => {
      if (key !== nowKey) return;
      if (song) return enter(c.ramp || 400);
      if (!c?.track) return ambient();
      load(c.track).then((x) => {
        if (key !== nowKey) return;
        if (!x) { toast("Esta canción no se ha podido cargar"); return ambient(); }
        clearInterval(fade);
        audio.pause(); audio.volume = 0; audio.src = x.src; audio.load();
        enter(c.ramp || 400);
      });
    };
    // Al empezar cada ronda: 3, 2, 1 y entra la música.
    if (c?.start) countdown(key, play);
    else if (song || c?.track) play();
    if (c?.track) load(c.track);
  }
  ambient();
}
/** Salta a un punto, si el navegador ya puede: si no, saltar llevaría la canción al principio. */
const seek = (to) => { const s = audio.seekable; if (s.length && s.end(s.length - 1) > to) audio.currentTime = Math.max(0, to); };
function countdown(key, done) {
  const el = $("count");
  let n = 3;
  clearInterval(cdt);
  counting = true;
  const step = () => {
    if (!n || key !== nowKey) { clearInterval(cdt); counting = false; el.hidden = true; done(); return; }
    el.hidden = false;
    el.innerHTML = `<b>${n}</b>`;
    if (ac) note(ac.destination, n === 1 ? 880 : 587, ac.currentTime + 0.02, 0.35, "triangle", 0.3);
    n--;
  };
  step();
  cdt = setInterval(step, 1000);
}
function enter(ms) {
  const t0 = performance.now();
  clearInterval(fade);
  // Curva suave: el oído nota más los cambios a volumen bajo.
  fade = setInterval(() => { const x = Math.min(1, (performance.now() - t0) / ms); audio.volume = x * x; if (x === 1) clearInterval(fade); }, 50);
  audio.play().then(ambient).catch((e) => {
    if (e.name === "NotAllowedError") { ui.sound = false; paint(); }
    else if (e.name !== "AbortError") { toast("Esta canción no se ha podido cargar. Prueba «Repetir la música»"); ambient(); }
  });
}
// La canción se apaga en sus últimos segundos mientras vuelve el fondo.
const TAIL = 5;
const ending = () => audio.duration > 12 && audio.duration - audio.currentTime < TAIL;
if (MODE === "tele") audio.addEventListener("timeupdate", () => {
  // En la batalla no se apaga: ahí manda el corte.
  if (!nowKey || !ending() || audio.paused || (v.phase === "battle" && v.battle?.won === null)) return;
  clearInterval(fade);
  audio.volume = Math.min(audio.volume, Math.max(0, (audio.duration - audio.currentTime) / TAIL));
  ambient();
});
if (MODE === "tele") for (const e of ["ended", "error", "pause"]) audio.addEventListener(e, () => v && ambient());

// Fondo sintetizado: villancicos tradicionales en la espera, un ritmo tranquilo
// mientras hablan y otro más tenso al votar. Cada compás son 8 corcheas.
let ac, out, loop, mood = "";
function note(to, f, at, len, type, vol) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, at + len);
  o.connect(g).connect(to); o.start(at); o.stop(at + len + 0.03);
}
const turns = {};
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
// Melodías como [nota, corcheas] y un bajo por compás.
const HALLS = [[79,3],[77,1],[76,2],[74,2],[72,2],[74,2],[76,2],[72,2],[74,1],[76,1],[77,1],[74,1],[76,3],[74,1],[72,2],[71,2],[72,4]];
const TUNES = [
  // Noche de paz
  { e: 0.24, bar: 6, m: [[67,3],[69,1],[67,2],[64,6],[67,3],[69,1],[67,2],[64,6],[74,4],[74,2],[71,6],[72,4],[72,2],[67,6],[69,4],[69,2],[72,3],[71,1],[69,2],[67,3],[69,1],[67,2],[64,6],[69,4],[69,2],[72,3],[71,1],[69,2],[67,3],[69,1],[67,2],[64,6],[74,4],[74,2],[77,3],[74,1],[71,2],[72,6],[76,6],[72,2],[67,2],[64,2],[67,3],[65,1],[62,2],[60,12]],
    b: [48,48,48,48,43,43,48,48,53,53,48,48,53,53,48,48,43,43,48,48,48,43,48,48] },
  // Al mundo paz
  { m: [[72,4],[71,3],[69,1],[67,6],[65,2],[64,4],[62,4],[60,6],[67,2],[69,6],[69,2],[71,6],[71,2],[72,6],[72,2],[72,2],[71,2],[69,2],[67,2],[67,3],[65,1],[64,2],[72,2],[72,2],[71,2],[69,2],[67,2],[67,3],[65,1],[64,2],[64,2],[64,2],[64,2],[64,2],[64,1],[65,1],[67,6],[65,1],[64,1],[62,2],[62,2],[62,2],[62,1],[64,1],[65,6],[64,1],[62,1],[60,2],[72,4],[69,2],[67,3],[65,1],[64,2],[65,2],[64,4],[62,4],[60,8]],
    b: [48,43,48,48,53,43,48,48,48,48,48,48,48,43,43,48,48,43,48] },
  // We wish you a merry Christmas
  { e: 0.2, bar: 6, m: [[0,4],[67,2],[72,2],[72,1],[74,1],[72,1],[71,1],[69,2],[69,2],[69,2],[74,2],[74,1],[76,1],[74,1],[72,1],[71,2],[67,2],[67,2],[76,2],[76,1],[77,1],[76,1],[74,1],[72,2],[69,2],[67,1],[67,1],[69,2],[74,2],[71,2],[72,4],[67,2],[72,2],[72,2],[72,2],[71,4],[71,2],[72,2],[71,2],[69,2],[67,4],[74,2],[76,2],[74,2],[72,2],[79,2],[67,2],[67,1],[67,1],[69,2],[74,2],[71,2],[72,6]],
    b: [43,48,53,50,43,40,45,43,48,48,43,50,43,48,48,43,48] },
  // Himno de la alegría
  { e: 0.19, m: [...[0,1].flatMap((x) => [[76,2],[76,2],[77,2],[79,2],[79,2],[77,2],[76,2],[74,2],[72,2],[72,2],[74,2],[76,2],...(x ? [[74,3],[72,1],[72,4]] : [[76,3],[74,1],[74,4]])]),[74,2],[74,2],[76,2],[72,2],[74,2],[76,1],[77,1],[76,2],[72,2],[74,2],[76,1],[77,1],[76,2],[74,2],[72,2],[74,2],[67,4],[76,2],[76,2],[77,2],[79,2],[79,2],[77,2],[76,2],[74,2],[72,2],[72,2],[74,2],[76,2],[74,3],[72,1],[72,4]],
    b: [48,43,48,43,48,43,48,48,43,43,43,43,48,43,48,48] },
  // Jingle bells y Deck the halls
  { m: [[76,2],[76,2],[76,4],[76,2],[76,2],[76,4],[76,2],[79,2],[72,3],[74,1],[76,8],[77,2],[77,2],[77,3],[77,1],[77,2],[76,2],[76,2],[76,1],[76,1],[76,2],[74,2],[74,2],[76,2],[74,4],[79,4],
      [76,2],[76,2],[76,4],[76,2],[76,2],[76,4],[76,2],[79,2],[72,3],[74,1],[76,8],[77,2],[77,2],[77,3],[77,1],[77,2],[76,2],[76,2],[76,1],[76,1],[79,2],[79,2],[77,2],[74,2],[72,8]],
    b: [48,48,48,48,53,48,50,43,48,48,48,48,53,48,43,48] },
  { m: [...HALLS, ...HALLS, [74,3],[76,1],[77,2],[74,2],[76,3],[77,1],[79,2],[74,2],[76,1],[78,1],[79,2],[81,1],[83,1],[84,2],[83,2],[81,2],[79,4],[79,3],[77,1],[76,2],[74,2],[72,2],[74,2],[76,2],[72,2],[81,1],[81,1],[81,1],[81,1],[79,3],[77,1],[76,2],[74,2],[72,4]],
    b: [48,48,43,48,48,48,43,48,43,48,50,43,48,48,53,43] },
];
/** Acordes tranquilos y ritmos de votar. Cada vez suena uno distinto. */
const CALMS = [
  { e: 0.29, c: [[45, 60, 64, 67], [50, 60, 66, 69], [43, 59, 62, 66], [40, 59, 62, 67]] },
  { e: 0.27, c: [[48, 64, 67, 72], [45, 60, 64, 69], [41, 60, 65, 69], [43, 59, 62, 67]] },
  { e: 0.25, c: [[50, 60, 65, 69], [43, 59, 65, 69], [48, 59, 64, 67], [45, 61, 64, 67]] },
  { e: 0.31, c: [[41, 60, 64, 69], [43, 59, 62, 67], [40, 59, 64, 67], [45, 60, 64, 67]] },
];
// Bajo y tercera (menor 3, mayor 4) de cada compás, y el dibujo de notas del acorde.
const VOTES = [
  { e: 0.2, r: [[45, 3], [41, 4], [38, 3], [40, 4]], p: [0, 1, 2, 3, 2, 1, 0, 1] },
  { e: 0.19, r: [[38, 3], [46, 4], [43, 3], [45, 4]], p: [0, 2, 1, 2, 3, 2, 1, 2] },
  { e: 0.21, r: [[40, 3], [36, 4], [43, 4], [47, 4]], p: [3, 2, 1, 0, 1, 2, 3, 2] },
];
/** Cada fondo programa una vuelta desde `t` y devuelve cuánto dura. */
const BEDS = {
  lobby(to, t, turn) {
    const { m, b, e = 0.17, bar = 8 } = TUNES[turn % TUNES.length], all = m.reduce((n, [, d]) => n + d, 0);
    let at = t;
    for (const [n, d] of m) { if (n) { note(to, hz(n), at, d * e * 0.95 + 0.15, "triangle", 0.15); note(to, hz(n + 12), at, 0.25, "sine", 0.055); } at += d * e; }
    b.forEach((n, i) => { for (const [k, up] of [[0, 0], [bar / 2, 7]]) note(to, hz(n + up), t + (i * bar + k) * e, 0.5, "sine", 0.18); });
    for (let i = 2; i < all; i += bar / 2) note(to, 3200, t + i * e, 0.05, "square", 0.01);
    return (all + 1) * e;
  },
  calm(to, t, turn) {
    const { e, c: chords } = CALMS[turn % CALMS.length];
    // Cada fondo da dos vueltas antes de cambiar al siguiente.
    [...chords, ...chords].forEach(([b, ...c], i) => {
      const s = t + i * 8 * e;
      for (const [k, up] of [[0, 0], [3, 7], [6, 12]]) note(to, hz(b + up), s + k * e, 0.6, "sine", 0.13);
      for (const k of [2, 5]) for (const n of c) note(to, hz(n), s + k * e, 0.42, "triangle", 0.03);
      (i < 4 ? [0, 1, 2, 1] : [2, 1, 0, 1]).forEach((n, k) => note(to, hz(c[n] + 12), s + (k * 2 + 1) * e, 0.5, "sine", 0.03));
      for (let k = 0; k < 8; k++) note(to, 5200, s + k * e, 0.03, "square", k % 2 ? 0.006 : 0.003);
    });
    return 64 * e;
  },
  vote(to, t, turn) {
    const { e, r, p } = VOTES[turn % VOTES.length];
    r.forEach(([b, third], i) => {
      const s = t + i * 8 * e, tones = [0, third, 7, 12];
      for (let k = 0; k < 8; k++) note(to, hz(b + (k % 4 === 3 ? 12 : 0)), s + k * e, 0.17, "triangle", 0.15);
      p.forEach((n, k) => note(to, hz(b + 24 + tones[n]), s + k * e, 0.16, "square", 0.02));
      for (const k of [0, 2, 4, 6]) note(to, k % 4 ? 740 : 988, s + k * e, 0.06, "square", 0.025);
    });
    return 32 * e;
  },
};
function fanfare() {
  if (!ac) return;
  const t = ac.currentTime + 0.1;
  [[60, 0], [64, 0.13], [67, 0.26], [72, 0.4]].forEach(([m, d]) => { for (const [up, type] of [[0, "sawtooth"], [7, "triangle"]]) note(ac.destination, hz(m + up), t + d, d === 0.4 ? 1.1 : 0.22, type, 0.09); });
}
/**
 * Mientras entra la gente y entre juegos suenan éxitos de verdad: casi un minuto de
 * cada uno (el trozo dura 30 segundos y suena dos veces), en orden al azar y sin repetir hasta que salgan todos. Fichas de Apple Music.
 */
const PARTY_MIX = [734819808, 1620245427, 872478306, 602283738, 1441165136, 266602664, 1440820267, 1422648821, 1445668462, 1443339597, 504994461, 1456446747, 1442990560, 6781079518, 294731789, 1837962046, 1503131354, 654758721, 1559885440, 284093050, 726347452, 131366934, 1559885446, 422022735, 380907765, 273048789, 1794889306, 795192833, 193084947, 840431935, 1624945512, 254685026, 726298588, 192821659, 158401743, 1437353056, 1731384547, 120152901, 187429633, 283567164, 1387976211, 1691073574, 1440785264, 1786000124, 509169228, 1122773680, 162308851, 699851704, 283078356, 1440781761, 674461056, 668743167, 1565492209, 1634604169, 1234665881, 956024318, 863835363, 636968288, 1551179407, 1601265805, 1594923437, 1595612157, 1838217152, 1401320567, 289543922, 926439932, 903645968, 6762646012, 323475992, 260142321, 1656850060, 6819148076, 288169162, 255678856, 697151377, 202442123, 1559885344, 1559526120, 1488362136, 1374247170, 101000141, 80813774, 101205303, 273954341, 101291872, 101016666, 131369142, 257172163, 257172530, 281437144, 1393046142, 691914623, 315257711, 697020550, 255020973, 726124491, 725493636, 1512944637, 526876503, 1443566614, 287519136, 287519138, 383840422, 256628167, 1211372938, 1211372937, 79354207, 101374818, 1308735507, 368267858, 1443746027, 1543991935, 1315218782, 1543817535, 110738206, 1471529701, 280875718, 280875669, 1093269387, 1499970975, 1443918679, 1559526116, 452830544, 339614691, 101015677, 700194361, 1498912565, 1515725989, 106188183, 279780125, 155661081, 1503131465, 154804952, 1401316884, 1442768867, 192822691, 699851562, 726341812, 699841069, 341772242, 1308879419, 275687042, 306349246, 1817217220, 1690769137, 186822880, 747497172, 1585690495, 1299332777, 1412993945, 1014994767, 1440270169, 888878378, 1624563284, 1561274161, 1523698843, 1682573335, 979321016, 1440801008, 1772148919, 1237089418, 283126850, 600955777, 598957502, 274146665, 1492138460, 188261849, 211280101, 1377817652, 1534111696, 1444327839, 1440793112, 1193701392, 1440756789, 1686152955, 1619425410, 1720728884, 1590072813, 1674691586, 1538003635, 1744253558];
const tape = new Audio();
let mixing = 0, mixOn = false, mixOff = false, misses = 0, queue = [], gliding, nextMix;
function glide(to, ms, then) {
  clearInterval(gliding);
  const from = tape.volume, t0 = Date.now();
  gliding = setInterval(() => {
    const k = Math.min(1, (Date.now() - t0) / ms);
    tape.volume = from + (to - from) * k;
    if (k === 1) { clearInterval(gliding); then?.(); }
  }, 40);
}
function mix() {
  const me = ++mixing;
  mixOn = true;
  const fail = () => {
    if (++misses < 3) return turn();
    // Sin internet o sin catálogo: vuelven los villancicos de la propia app.
    mixOff = true; mood = null; stopMix(); ambient();
  };
  const turn = async () => {
    if (!queue.length) queue = shuffle(PARTY_MIX);
    const x = await load(queue.shift());
    if (me !== mixing) return;
    if (!x) return fail();
    tape.src = x.src;
    tape.volume = 0;
    try { await tape.play(); } catch { return me === mixing ? fail() : undefined; }
    if (me !== mixing) { if (!mixOn) tape.pause(); return; }
    misses = 0;
    glide(0.55, 1500);
    if (queue.length) load(queue[0]);
    const len = Math.max(10, Math.min(30, tape.duration || 30)) * 1000;
    // Al acabar el trozo baja, vuelve a empezar y sube; a la segunda, pasa a otra canción.
    nextMix = setTimeout(() => glide(0, 900, () => {
      if (me !== mixing) return;
      tape.currentTime = 0;
      tape.play().catch(() => {});
      glide(0.55, 900);
      nextMix = setTimeout(() => glide(0, 1200, turn), len - 1700);
    }), len - 1300);
  };
  turn();
}
function stopMix() {
  if (!mixOn) return;
  mixing++;
  mixOn = false;
  clearTimeout(nextMix);
  glide(0, 1800, () => tape.pause());
}
/** Volumen actual de un fondo, también si aún estaba subiendo. */
const level = (g) => Math.min(1, (ac.currentTime - g.from) / g.rise);
function ambient() {
  const song = counting || (nowKey && audio.src.startsWith("https") && !audio.paused && !audio.ended && !ending());
  const own = v.music === "dj" && v.round && !isTale() && ["vote", "reveal"].includes(v.phase);
  const b = v.phase === "battle" ? v.battle : null;
  const want = !ui.sound || song || own || (b && b.won === null) ? "" : v.phase === "vote" ? "vote" : b || v.phase === "stage" || v.phase === "reveal" ? "calm" : "lobby";
  if (want === mood || !ac) return;
  mood = want;
  clearInterval(loop);
  // Cada fondo tiene su salida y nunca corta de golpe: el que se va baja durante
  // la cuenta atrás y el que llega sube poco a poco.
  const old = out, now = ac.currentTime, down = counting ? 2.8 : 2;
  if (old) {
    old.gain.cancelScheduledValues(now);
    old.gain.setValueAtTime(level(old), now);
    old.gain.linearRampToValueAtTime(0, now + down);
    setTimeout(() => old.disconnect(), (down + 0.2) * 1000);
  }
  if (want !== "lobby") stopMix();
  if (!want) { out = null; return; }
  if (want === "lobby" && !mixOff) { out = null; return mix(); }
  const to = (out = ac.createGain()), rise = want === "vote" ? 2 : 5;
  Object.assign(to, { from: now, rise });
  to.gain.setValueAtTime(0, now);
  to.gain.linearRampToValueAtTime(1, now + rise);
  to.connect(ac.destination);
  let t = ac.currentTime + 0.1;
  // El turno no vuelve a cero: al regresar a un fondo suena el siguiente de la lista.
  const mine = (turns[want] = (turns[want] ?? rand(12)) + 1);
  const pass = () => { t += BEDS[want](to, t, want === "vote" ? mine : turns[want]++); };
  pass();
  loop = setInterval(() => { if (t - ac.currentTime < 3) pass(); }, 800);
}

// Tras una mejora, las pantallas que siguen abiertas con la versión vieja se recargan solas.
const code = async () => { try { return (await (await fetch("/client.js", { cache: "no-cache" })).text()); } catch { return null; } };
let mine;
code().then((c) => (mine = c));
async function refresh() {
  if (!mine || typing() || $("crop").open || (MODE === "tele" && v && v.phase !== "lobby")) return;
  const c = await code();
  if (c && c !== mine && c.includes("function paint")) location.reload();
}
setInterval(refresh, 60000);
document.addEventListener("visibilitychange", () => document.hidden || refresh());

// ── acciones ──
const rand = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
const shuffle = (l) => { l = [...l]; const o = []; while (l.length) o.push(l.splice(rand(l.length), 1)[0]); return o; };
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-a]");
  if (!b) return;
  const { a, k } = b.dataset;
  if (b.dataset.sure && ui.confirm !== a + k) {
    ui.confirm = a + k; paint();
    setTimeout(() => { if (ui.confirm === a + k) { ui.confirm = null; paint(); } }, 3500);
    return;
  }
  ui.confirm = null;
  const top = () => scrollTo({ top: 0 });
  if (a === "vote") act({ t: "vote", who: k, bet: ui.bet });
  else if (a === "bet") {
    ui.bet = +k;
    if (v.round?.mine) act({ t: "vote", who: v.round.mine, bet: ui.bet });
    paint();
  }
  else if (a === "pick") {
    const kind = $("q").dataset.kind, s = k === "mano" ? { title: found.q, artist: "" } : found.list[k];
    if (act(kind === "dance" ? { t: "dance", ...s } : { t: "song", kind, ...s })) { audio.pause(); ui.hear = null; $("q").value = ""; $("q").blur(); found = { q: "", list: null }; ui.edit = null; showResults(); toast(kind === "dance" ? "¡Suena en la tele!" : "Guardada en secreto"); paint(); top(); }
  } else if (a === "edit") { ui.edit = k; paint(); top(); }
  else if (a === "keep") keepShot();
  else if (a === "noedit") { ui.edit = null; paint(); }
  else if (a === "ideas") { const el = document.querySelector("#app textarea"), t = el?.value; ui.ideas = (ui.ideas || 0) + 1; paint(); if (t) document.querySelector("#app textarea").value = t; }
  else if (a === "idea") {
    const el = document.querySelector("#app textarea");
    el.value = k.replace(/…$/, " ");
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }
  else if (a === "hear") {
    const u = found.list[k].preview, stop = ui.hear === u;
    ui.hear = stop ? null : u;
    if (stop) audio.pause();
    else { audio.src = u; audio.onended = () => { ui.hear = null; showResults(); }; audio.play().catch(() => toast("No se puede escuchar ahora")); }
    showResults();
  } else if (a === "jump") hopStart();
  else if (a === "start") { ui.start = true; paint(); top(); }
  else if (a === "fold") { ui.fold = ui.fold === k ? null : k; paint(); }
  else if (a === "person") { ui.person = ui.person === k ? null : k; paint(); document.querySelector(".sheet")?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
  else if (a === "player") { ui.player = true; paint(); }
  else if (a === "sound") {
    // Un silencio dentro del toque deja desbloqueado este reproductor (Safari lo exige).
    audio.src = "data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQIAAACAgA==";
    try { await audio.play(); } catch {}
    try { await document.documentElement.requestFullscreen?.(); } catch {}
    ac ??= new (window.AudioContext || window.webkitAudioContext)();
    ac.resume();
    ui.sound = true; nowKey = ""; mood = ""; paint();
  } else if (a === "plus" || a === "minus") act({ t: "points", k, d: a === "plus" ? 1 : -1 });
  else if (a === "photo" || a === "selfie") choosePhoto(k, a === "selfie");
  else if (a === "code") { ui.code = k; act({ t: "code", k, code: String(1000 + rand(9000)) }); }
  else if (a === "copy") {
    try { await navigator.clipboard.writeText(`¡Este año jugamos a La Canción Secreta! Entra, hazte un selfie y rellena lo que te pide. No le cuentes a nadie lo que pones: ${link()}`); toast("Copiado"); }
    catch { toast("No se ha podido copiar"); }
  } else if (["kick", "claim", "cap"].includes(a)) act({ t: a, k });
  else if (a === "buzz") { navigator.vibrate?.(80); act({ t: a }); }
  else if (a === "game") act({ t: a, game: k });
  else if (a === "size") act({ t: a, n: +k });
  else if (a === "yes" || a === "no") act({ t: "judge", good: a === "yes" });
  else if (a === "teams") { act({ t: a, n: +k }); top();
  } else { act({ t: a }); if (["next", "tovote", "end"].includes(a)) top(); }
});
/** Sin los puntos finales ni el «porque»: un ejemplo a medias no vale. */
const bare = (s) => s.toLowerCase().replace(/[\s.…,]+$/, "").replace(/,? porque$/, "").trim();
$("app").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target.dataset.f, val = (id) => $(id).value.trim();
  if (f === "name") { if (!val("name")) return toast("Escribe tu nombre"); act({ t: "name", name: val("name") }); }
  if (f === "text") {
    const k = e.target.dataset.k, [g, nth] = editText(k), id = `t-${k}`;
    if (TEXTS[g].ideas.some((s) => bare(s) === bare(val(id)))) return toast("Te falta terminar la frase");
    if (val(id).length < TEXTS[g].min) return toast("Cuéntalo con un poco más de detalle");
    if (act({ t: "text", kind: g, nth, text: val(id) })) { $(id).blur(); ui.edit = null; toast("Guardado en secreto"); scrollTo(0, 0); }
  }
  if (f === "born") {
    if (!/^\d{4}$/.test(val("born"))) return toast("Escribe el año con cuatro cifras");
    if (act({ t: "born", year: +val("born") })) { $("born").blur(); ui.edit = null; scrollTo(0, 0); }
  }
  if (f === "take") act({ t: "take", code: val("code") });
  if (f === "host") act({ t: "host", pin: val("pin") });
  if (f === "add") {
    const l = val("gname").split(",").map((n) => n.trim()).filter(Boolean);
    if (l.length && l.every((name) => act({ t: "add", name }))) { $("gname").value = ""; $("gname").blur(); }
  }
});

// ── foto: elegir, encuadrar y mandar en pequeño ──
const file = $("file"), dlg = $("crop"), cv = $("cv"), zoom = $("zoom"), SIZE = 320;
let shot = null;
function choosePhoto(k, selfie) {
  shot = { k, selfie };
  // En el móvil, "capture" abre directamente la cámara frontal.
  if (selfie) file.setAttribute("capture", "user"); else file.removeAttribute("capture");
  file.value = "";
  file.click();
}
file.addEventListener("change", () => {
  const f = file.files[0];
  if (!f || !shot) return;
  // Hay móviles que dejan escoger de la galería: solo vale una foto recién hecha.
  if (shot.selfie && f.lastModified && Date.now() - f.lastModified > 10 * 60e3) return toast("Esa foto ya la tenías. ¡Hazte un selfie ahora!");
  const img = new Image(), url = URL.createObjectURL(f);
  img.onload = () => { Object.assign(shot, { img, url, x: 0.5, y: 0.5 }); zoom.value = 1; $("cropname").textContent = nameOf(shot.k); draw(); dlg.showModal(); };
  img.onerror = () => { URL.revokeObjectURL(url); toast("No puedo abrir esa foto. Prueba con un selfie o una captura"); };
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

// ── ¡Salta!: para quien ya ha terminado y está esperando ──
// Todo se mide en un mundo de 360 de ancho; el lienzo lo escala a la pantalla.
// Cada pocos segundos cambia la prueba; todas se juegan con un solo toque.
let run = null;
const RUN = { w: 360, h: 420, floor: 350, roof: 44, x: 74, r: 24, g: 2300, up: 760, turn: 13, calm: 1.7 };
const TRIALS = {
  salta: { t: "¡Salta!", d: "Toca para saltar. Dos toques, doble salto", sky: ["#1b1147", "#7a1f5c", "#e2524a"], land: "#fff4e6", under: "#cfe0f5" },
  vuela: { t: "¡Vuela!", d: "Toca para subir. No choques con los bastones", sky: ["#0c4a7a", "#2f8fc4", "#bfe6f2"], land: "#eef7ff", under: "#c4dcef" },
  gira: { t: "¡Del revés!", d: "Toca para cambiar de suelo a techo", sky: ["#1a0533", "#4b0f6b", "#a01a7d"], land: "#ff4fa3", under: "#2a0a45" },
  dispara: { t: "¡Marcianitos!", d: "Toca para disparar. Que no te toquen", sky: ["#04051a", "#0d1240", "#2b1a66"], land: "#5b4bb5", under: "#1a1450" },
};
const hopRank = () => { const html = jumpRank(99); if ($("hoprank").innerHTML !== html) $("hoprank").innerHTML = html; };
function hopStart() {
  if (!hop.open) hop.showModal();
  hopRank();
  $("hopover").hidden = false;
  $("hopmsg").textContent = "Saltar, volar, ir del revés y matar marcianitos. Todo con un toque. Coge el corazón: te salva una vez.";
  $("hopgo").textContent = "¡Vamos!";
  const face = new Image();
  face.src = `/foto/${encodeURIComponent(room)}/${v.me.k}?${v.me.photo}`;
  run = { face, on: false };
  hopReset(); hopDraw();
  face.onload = () => run && !run.on && hopDraw();
}
function hopReset() {
  Object.assign(run, { mode: "salta", trial: 1, left: RUN.turn, sign: 0, queue: [], y: RUN.floor - RUN.r, vy: 0, dir: 1, jumps: 0, d: 0, bonus: 0, t: 0, next: 420, star: 700, things: [], shots: [], bits: [], pops: [], spin: 0, shield: false, safe: 0, shake: 0, dead: 0, last: 0 });
}
const hopScore = () => Math.floor(run.d / 24) + run.bonus;
function hopGo() {
  hopReset(); run.on = true; run.sign = RUN.calm;
  $("hopover").hidden = true;
  let was = performance.now();
  const id = (run.id = Math.random());
  const frame = (now) => {
    if (!run || run.id !== id || !run.on) return;
    // A pasos cortos: que un móvil lento no atraviese las cosas.
    let left = Math.min(0.1, (now - was) / 1000);
    hopBits(left);
    was = now;
    while (left > 0 && !run.dead) { hopStep(Math.min(left, 1 / 120)); left -= 1 / 120; }
    if (run.dead && now - run.dead > 650) run.on = false;
    hopDraw();
    if (run.on) requestAnimationFrame(frame); else hopEnd();
  };
  requestAnimationFrame(frame);
}
/** Chispas, estela y numeritos: solo adorno. */
function hopBits(dt) {
  const g = run;
  for (const b of g.bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += b.g * dt; b.l -= dt; }
  for (const p of g.pops) { p.y -= 46 * dt; p.l -= dt; }
  g.bits = g.bits.filter((b) => b.l > 0).slice(-140);
  g.pops = g.pops.filter((p) => p.l > 0);
  g.shake = Math.max(0, g.shake - dt * 26);
}
function burst(x, y, n, colors, force = 210) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 7, f = force * (0.3 + Math.random() * 0.7), l = 0.35 + Math.random() * 0.45;
    run.bits.push({ x, y, vx: Math.cos(a) * f, vy: Math.sin(a) * f, g: 420, l, m: l, s: 2 + Math.random() * 3.5, c: colors[i % colors.length] });
  }
}
const gain = (n, x, y) => { run.bonus += n; run.pops.push({ x, y, t: `+${n}`, l: 0.8 }); };
const PARTY_COLORS = ["#ffc93c", "#fff4e6", "#ff4fa3", "#7de0ff"];
function hopHit() {
  const g = run;
  if (g.safe > 0) return;
  if (g.shield) {
    g.shield = false; g.safe = 1.5; g.shake = 7;
    burst(RUN.x, g.y, 24, ["#ff5d7a", "#fff4e6"]); navigator.vibrate?.(40);
    return;
  }
  g.dead = performance.now(); g.shake = 14;
  burst(RUN.x, g.y, 60, PARTY_COLORS, 340); navigator.vibrate?.(80);
}
function hopNext() {
  const g = run;
  gain(25, RUN.x + 60, g.y - 20);
  burst(RUN.w / 2, 120, 50, PARTY_COLORS, 300);
  if (!g.queue.length) g.queue = ["salta", "vuela", "gira", "dispara"].sort(() => Math.random() - 0.5);
  if (g.queue[0] === g.mode) g.queue.push(g.queue.shift());
  // Las tres primeras veces, siempre una nueva.
  const fresh = { 1: "vuela", 2: "dispara", 3: "gira" }[g.trial];
  g.mode = fresh || g.queue.shift();
  g.trial++; g.left = RUN.turn; g.sign = RUN.calm; g.dir = 1; g.vy = 0; g.jumps = 0; g.from = g.y; g.wave = 0; g.shots = [];
  g.next = g.d; g.star = g.d + 700;
  if (!g.shield) g.heart = 3 + Math.random() * 5; else g.heart = 0;
}
function hopStep(dt) {
  const g = run, R = RUN, fast = Math.min(680, 225 + g.t * 8), hard = Math.min(1, g.t / 45);
  const speed = g.mode === "salta" ? fast : g.mode === "gira" ? Math.min(430, fast) : Math.min(300, fast * 0.8);
  g.t += dt; g.d += speed * dt; g.left -= dt; g.safe -= dt; g.sign -= dt; g.speed = speed;
  g.spin += ((speed * dt) / R.r) * (g.dir < 0 ? -1 : 1);
  const low = R.floor - R.r, high = R.roof + R.r;
  if (g.mode === "dispara") {
    g.wave += dt * 2.3;
    const to = (low + high) / 2 + 6 + Math.sin(g.wave) * 108;
    g.y += (to - g.y) * Math.min(1, dt * 9);
  } else if (g.mode === "gira") {
    g.vy += 3100 * g.dir * dt; g.y += g.vy * dt;
  } else {
    // Al anunciar «¡Vuela!», flota solo un momento para que dé tiempo a leer.
    if (g.mode === "vuela" && g.sign > 0.5) { g.vy = 0; g.y += (190 - g.y) * Math.min(1, dt * 5); }
    else { g.vy += (g.mode === "vuela" ? 1150 : R.g) * dt; g.y += g.vy * dt; }
  }
  if (g.y > low) { if (g.vy > 300) burst(R.x, R.floor - 2, 5, [TRIALS[g.mode].land], 90); g.y = low; g.vy = 0; g.jumps = 0; }
  if (g.y < high && g.mode !== "salta") { g.y = high; g.vy = Math.max(0, g.vy); if (g.mode === "gira") g.vy = 0; }
  if (Math.random() < dt * 40) g.bits.push({ x: R.x - 14, y: g.y + (Math.random() - 0.5) * 22, vx: -speed * 0.5, vy: 0, g: 0, l: 0.4, m: 0.4, s: 3 + Math.random() * 3, c: Math.random() < 0.5 ? "#ffc93c" : "#fff4e6" });

  // Al final de cada prueba deja de salir nada, para cambiar con la pista limpia.
  if (g.left <= 0) { if (!g.things.some((o) => o.x > R.x - 40 && o.k !== "star" && o.k !== "heart")) { hopNext(); return; } }
  else if (g.sign <= 0.6 && g.d > g.next && g.left > 0.9) {
    const kind = Math.random(), x = R.w + 34;
    let gap = 0.85 + Math.random() * (1.05 - 0.45 * hard);
    if (g.mode === "salta") {
      // Más adelante cuelgan bolas de discoteca: por debajo se pasa sin saltar.
      if (g.t > 12 && kind < 0.22) g.things.push({ k: "ball", x, y: R.floor - 96, r: 20 });
      else g.things.push({ k: "bar", x, w: 24 * (kind > 0.8 && hard > 0.25 ? 2 : 1) + 4, h: 26 + Math.random() * (18 + 26 * hard) });
    } else if (g.mode === "vuela") {
      const size = 158 - 30 * hard;
      g.last = Math.max(R.roof + size / 2 + 14, Math.min(R.floor - size / 2 - 14, (g.last || 190) + (Math.random() - 0.5) * 190));
      g.things.push({ k: "gate", x, w: 30, y: g.last, s: size });
      gap = 1.35 - 0.2 * hard;
    } else if (g.mode === "gira") {
      g.things.push({ k: "bar", x, w: 28, h: 46 + Math.random() * 60, top: kind < 0.5 });
      gap = 0.85 + Math.random() * 0.4 - 0.15 * hard;
    } else {
      g.things.push({ k: "alien", x, y: high + 14 + Math.random() * (low - high - 28), r: 18, c: ["#7be08a", "#ff8ac4", "#ffd45e"][Math.floor(kind * 3)], q: Math.random() * 7 });
      gap = 1.05 - 0.25 * hard;
    }
    g.next = g.d + speed * gap;
  }
  if (g.d > g.star && g.sign <= 0 && g.left > 1) {
    const y = g.mode === "vuela" ? (g.last || 190) : g.mode === "gira" ? (Math.random() < 0.5 ? low : high) : R.floor - 70 - Math.random() * 90;
    if (g.mode !== "dispara") g.things.push({ k: "star", x: R.w + 34 + (g.mode === "vuela" ? 15 : 0), y, r: 13 });
    g.star = g.d + 500 + Math.random() * 700;
  }
  if (g.heart > 0 && (g.heart -= dt) <= 0) g.things.push({ k: "heart", x: R.w + 90, y: g.mode === "gira" ? low : 200 + Math.random() * 90, r: 15 });

  for (const s of g.shots) s.x += 560 * dt;
  for (const o of g.things) {
    o.x -= speed * dt;
    if (o.k === "alien") {
      o.y += Math.sin(g.t * 3 + o.q) * 26 * dt;
      const s = g.shots.find((q) => Math.abs(q.x - o.x) < 24 && Math.abs(q.y - o.y) < 32);
      if (s) { s.x = 999; o.gone = true; gain(8, o.x, o.y); burst(o.x, o.y, 18, [o.c, "#fff4e6"]); navigator.vibrate?.(12); continue; }
    }
    if (o.k === "bar" || o.k === "gate") {
      const boxes = o.k === "gate" ? [[0, o.y - o.s / 2], [o.y + o.s / 2, R.floor]] : o.top ? [[0, R.roof + o.h]] : [[R.floor - o.h, R.floor]];
      for (const [a, b] of boxes) {
        const nx = Math.max(o.x, Math.min(R.x, o.x + o.w)), ny = Math.max(a, Math.min(g.y, b));
        if (Math.hypot(R.x - nx, g.y - ny) < R.r - 5) hopHit();
      }
      continue;
    }
    const gift = o.k === "star" || o.k === "heart";
    if (Math.hypot(R.x - o.x, g.y - o.y) >= R.r + o.r - (gift ? -5 : 6)) continue;
    if (!gift) { hopHit(); if (o.k === "alien" && !g.dead) o.gone = true; continue; }
    o.gone = true; navigator.vibrate?.(15);
    if (o.k === "star") { gain(15, o.x, o.y); burst(o.x, o.y, 14, ["#ffc93c", "#fff4e6"]); }
    else { g.shield = true; g.pops.push({ x: o.x, y: o.y, t: "¡Vida!", l: 1 }); burst(o.x, o.y, 18, ["#ff5d7a", "#fff4e6"]); }
  }
  g.things = g.things.filter((o) => !o.gone && o.x > -70);
  g.shots = g.shots.filter((s) => s.x < R.w + 20);
}
function hopJump() {
  const g = run;
  if (!g?.on || g.dead) return;
  if (g.mode === "vuela") { g.vy = -355; g.sign = Math.min(g.sign, 0.5); burst(RUN.x - 8, g.y + 18, 4, ["#fff4e6"], 80); }
  else if (g.mode === "gira") { g.dir = -g.dir; burst(RUN.x, g.y, 6, ["#ff4fa3", "#fff4e6"], 110); }
  else if (g.mode === "dispara") { if (g.shots.length < 5) g.shots.push({ x: RUN.x + 26, y: g.y }); }
  else if (g.jumps < 2) {
    g.vy = -RUN.up * (g.jumps ? 0.86 : 1);
    burst(RUN.x, g.y + 18, g.jumps ? 10 : 5, ["#ffc93c", "#fff4e6"], 120);
    g.jumps++;
  }
}
/** Número fijo entre 0 y 1 para cada casa, estrella o copo: el decorado no parpadea. */
const fixed = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
function hopScene(x, g, disc) {
  const R = RUN, T = TRIALS[g.mode], sky = x.createLinearGradient(0, 0, 0, R.floor);
  T.sky.forEach((c, i) => sky.addColorStop(i / 2, c));
  x.fillStyle = sky; x.fillRect(-20, -20, R.w + 40, R.h + 40);
  const glow = (cx, cy, rr, c) => { const q = x.createRadialGradient(cx, cy, 0, cx, cy, rr); q.addColorStop(0, c); q.addColorStop(1, "#0000"); x.fillStyle = q; x.fillRect(cx - rr, cy - rr, 2 * rr, 2 * rr); };
  const loop = (n, step, f, off = 0) => { const m = g.d * n + off, a = Math.floor(m / step); for (let i = a - 1; i < a + R.w / step + 2; i++) f(i * step - m, i); };
  if (g.mode === "salta") {
    for (let i = 0; i < 34; i++) { x.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(g.t * 2 + i)); disc(fixed(i) * R.w, fixed(i + 50) * 190, 0.8 + fixed(i + 9), "#fff"); }
    x.globalAlpha = 1; glow(286, 92, 90, "#fff4c455"); disc(286, 92, 27, "#fff1c9"); disc(276, 85, 5, "#ecdca6"); disc(294, 101, 7, "#ecdca6");
    x.fillStyle = "#4a1650"; loop(0.08, 150, (a, i) => { x.beginPath(); x.moveTo(a - 30, R.floor); x.lineTo(a + 75, 190 + fixed(i) * 50); x.lineTo(a + 190, R.floor); x.fill(); });
    loop(0.28, 74, (a, i) => {
      const h = 56 + fixed(i) * 62, y = R.floor - h;
      x.fillStyle = "#2b0f38"; x.fillRect(a, y, 60, h);
      x.beginPath(); x.moveTo(a - 5, y); x.lineTo(a + 30, y - 28); x.lineTo(a + 65, y); x.fill();
      x.strokeStyle = "#fff4e6"; x.lineWidth = 5; x.lineCap = "round"; x.beginPath(); x.moveTo(a - 4, y); x.lineTo(a + 30, y - 28); x.lineTo(a + 64, y); x.stroke();
      for (let k = 0; k < 4; k++) { x.fillStyle = fixed(i * 7 + k) > 0.35 ? "#ffd45e" : "#55244f"; x.fillRect(a + 12 + (k & 1) * 24, y + 12 + (k >> 1) * 24, 12, 14); }
    });
  } else if (g.mode === "vuela") {
    glow(290, 80, 130, "#fff8d8aa"); disc(290, 80, 24, "#fffbe8");
    x.fillStyle = "#ffffffb0"; loop(0.12, 130, (a, i) => { const y = 70 + fixed(i) * 170; for (const [p, q, s] of [[0, 0, 17], [20, -9, 22], [44, 0, 17], [22, 6, 20]]) disc(a + p, y + q, s, "#ffffffb0"); });
    loop(0.3, 62, (a, i) => { const h = 50 + fixed(i) * 45; for (let k = 0; k < 3; k++) { x.fillStyle = k & 1 ? "#1f7a5c" : "#17684d"; x.beginPath(); x.moveTo(a + 26, R.floor - h + k * h * 0.2 - 14); x.lineTo(a + 6 - k * 5, R.floor - h * 0.62 + k * h * 0.31); x.lineTo(a + 46 + k * 5, R.floor - h * 0.62 + k * h * 0.31); x.fill(); } });
  } else if (g.mode === "gira") {
    for (let i = 0; i < 5; i++) { const a = Math.sin(g.t * 0.9 + i * 1.4) * 0.7; x.save(); x.translate(40 + i * 72, 0); x.rotate(a); const q = x.createLinearGradient(0, 0, 0, 330); q.addColorStop(0, ["#ff4fa388", "#7de0ff88", "#ffc93c88"][i % 3]); q.addColorStop(1, "#0000"); x.fillStyle = q; x.beginPath(); x.moveTo(-3, 0); x.lineTo(-38, 340); x.lineTo(38, 340); x.lineTo(3, 0); x.fill(); x.restore(); }
    loop(0.3, 26, (a, i) => { const h = 16 + 62 * Math.abs(Math.sin(g.t * 4 + i * 1.7)) * (0.4 + fixed(i)); x.fillStyle = ["#ff4fa355", "#7de0ff55", "#ffc93c55"][((i % 3) + 3) % 3]; x.fillRect(a, R.floor - h, 18, h); });
  } else {
    glow(90, 130, 150, "#8a3bd644"); glow(300, 240, 130, "#2fa7d633");
    for (const [n, c] of [[0.05, 26], [0.16, 34]]) loop(n, c, (a, i) => disc(a, fixed(i + c) * 335, 0.7 + n * 7 * fixed(i + 3), "#fff"));
    const px = 420 - ((g.d * 0.06) % 520); glow(px, 110, 80, "#ffb14a44"); disc(px, 110, 30, "#f08a4b"); x.fillStyle = "#d86b3a"; x.fillRect(px - 29, 104, 58, 7); x.strokeStyle = "#ffd9a0"; x.lineWidth = 4; x.beginPath(); x.ellipse(px, 112, 50, 11, -0.25, 0, 7); x.stroke();
  }
  // Suelo (y techo, cuando se puede caminar por él).
  x.fillStyle = T.under; x.fillRect(-20, R.floor, R.w + 40, R.h);
  x.fillStyle = T.land; x.fillRect(-20, R.floor, R.w + 40, 9);
  if (g.mode === "salta" || g.mode === "vuela") loop(1, 58, (a, i) => { disc(a, R.floor + 7, 13 + fixed(i) * 9, T.land); });
  x.globalAlpha = 0.28; x.fillStyle = "#1a0a2a"; loop(1, 46, (a) => x.fillRect(a, R.floor + 34, 24, 4)); x.globalAlpha = 1;
  if (g.mode === "gira") { x.fillStyle = T.under; x.fillRect(-20, -20, R.w + 40, R.roof + 20); x.fillStyle = T.land; x.fillRect(-20, R.roof - 7, R.w + 40, 7); }
}
function hopThing(x, g, o, disc) {
  const R = RUN;
  if (o.k === "bar") {
    // Turrón de almendras; en el techo cuelga.
    const y = o.top ? R.roof : R.floor - o.h, q = x.createLinearGradient(o.x, 0, o.x + o.w, 0);
    q.addColorStop(0, "#ffe2ad"); q.addColorStop(0.55, "#eec27e"); q.addColorStop(1, "#c98d4b");
    x.fillStyle = "#0003"; x.fillRect(o.x + 5, y + (o.top ? 5 : 0), o.w, o.h);
    x.fillStyle = q; x.beginPath(); x.roundRect(o.x, y, o.w, o.h, 5); x.fill();
    for (let i = 0; i * 14 < o.h - 16; i++) for (let j = 0; j * 13 < o.w - 10; j++) { x.fillStyle = "#94522a"; x.beginPath(); x.ellipse(o.x + 9 + j * 13 + (i & 1) * 4, y + 13 + i * 14, 4.2, 2.8, fixed(i * 5 + j) * 3, 0, 7); x.fill(); disc(o.x + 8 + j * 13 + (i & 1) * 4, y + 12 + i * 14, 1.1, "#e0a873"); }
    x.fillStyle = "#fffaf0"; x.beginPath(); x.roundRect(o.x - 2, o.top ? y + o.h - 6 : y - 2, o.w + 4, 8, 4); x.fill();
  } else if (o.k === "gate") {
    for (const [a, b] of [[-20, o.y - o.s / 2], [o.y + o.s / 2, R.floor]]) {
      x.save(); x.beginPath(); x.roundRect(o.x, a, o.w, b - a, 9); x.clip();
      x.fillStyle = "#fff"; x.fillRect(o.x, a, o.w, b - a);
      x.fillStyle = "#e0263f"; for (let y = a - 40; y < b + 40; y += 30) { x.beginPath(); x.moveTo(o.x, y + 24); x.lineTo(o.x + o.w, y); x.lineTo(o.x + o.w, y + 15); x.lineTo(o.x, y + 39); x.fill(); }
      const q = x.createLinearGradient(o.x, 0, o.x + o.w, 0); q.addColorStop(0, "#fff9"); q.addColorStop(0.35, "#fff0"); q.addColorStop(1, "#0004"); x.fillStyle = q; x.fillRect(o.x, a, o.w, b - a);
      x.restore();
      const e = a < 0 ? b : a; x.fillStyle = "#ffc93c"; x.beginPath(); x.roundRect(o.x - 5, e - 6, o.w + 10, 12, 6); x.fill();
    }
  } else if (o.k === "ball") {
    x.strokeStyle = "#fff4e6"; x.lineWidth = 1.5; x.beginPath(); x.moveTo(o.x, 0); x.lineTo(o.x, o.y - o.r); x.stroke();
    const q = x.createRadialGradient(o.x - 7, o.y - 8, 2, o.x, o.y, o.r); q.addColorStop(0, "#fff"); q.addColorStop(0.5, "#b9c6e8"); q.addColorStop(1, "#5a6697");
    disc(o.x, o.y, o.r, q);
    x.strokeStyle = "#39436e88"; x.lineWidth = 1; for (const p of [-0.6, -0.2, 0.2, 0.6]) { x.beginPath(); x.ellipse(o.x, o.y, Math.abs(p) * o.r, o.r, 0, 0, 7); x.moveTo(o.x - o.r * Math.sqrt(1 - p * p), o.y + p * o.r); x.lineTo(o.x + o.r * Math.sqrt(1 - p * p), o.y + p * o.r); x.stroke(); }
  } else if (o.k === "alien") {
    const b = Math.sin(g.t * 9 + o.q) * 3;
    x.strokeStyle = o.c; x.lineWidth = 3; x.lineCap = "round"; x.beginPath(); for (const s of [-1, 1]) { x.moveTo(o.x + s * 6, o.y - 12); x.lineTo(o.x + s * 11, o.y - 22 + b * 0.5); } for (const s of [-10, 0, 10]) { x.moveTo(o.x + s, o.y + 10); x.lineTo(o.x + s + b * 0.7, o.y + 21); } x.stroke();
    disc(o.x - 11, o.y - 23 + b * 0.5, 3, "#fff4e6"); disc(o.x + 11, o.y - 23 + b * 0.5, 3, "#fff4e6");
    x.fillStyle = o.c; x.beginPath(); x.ellipse(o.x, o.y, 20, 15, 0, 0, 7); x.fill();
    x.fillStyle = "#fff5"; x.beginPath(); x.ellipse(o.x - 5, o.y - 7, 9, 4, -0.3, 0, 7); x.fill();
    for (const s of [-7, 7]) { disc(o.x + s, o.y - 1, 5, "#fff"); disc(o.x + s - 2, o.y - 1, 2.4, "#1a0a2a"); }
    x.strokeStyle = "#1a0a2a"; x.lineWidth = 1.6; x.beginPath(); x.arc(o.x, o.y + 6, 4, 0.2, 2.9); x.stroke();
  } else if (o.k === "heart") {
    const s = (1 + Math.sin(g.t * 7) * 0.08) * o.r / 15;
    x.save(); x.translate(o.x, o.y); x.scale(s, s); x.fillStyle = "#ff4766"; x.strokeStyle = "#fff4e6"; x.lineWidth = 2.5;
    x.beginPath(); x.moveTo(0, 14); x.bezierCurveTo(-24, -2, -12, -18, 0, -7); x.bezierCurveTo(12, -18, 24, -2, 0, 14); x.stroke(); x.fill(); x.restore();
  } else {
    x.save(); x.translate(o.x, o.y); x.rotate(Math.sin(g.t * 4) * 0.3); x.fillStyle = "#ffc93c"; x.strokeStyle = "#fff4e6"; x.lineWidth = 2; x.lineJoin = "round"; x.beginPath();
    for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, q = i & 1 ? o.r * 0.48 : o.r; x.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
    x.closePath(); x.stroke(); x.fill(); x.restore();
  }
}
function hopDraw() {
  const c = $("hopcv"), g = run, R = RUN, k = Math.min(2, devicePixelRatio || 1) * (c.clientWidth || 360) / R.w, x = c.getContext("2d");
  const w = Math.round(R.w * k), h = Math.round(R.h * k), T = TRIALS[g.mode];
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  x.setTransform(k, 0, 0, k, 0, 0);
  const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
  if (g.shake && !calm) x.translate((Math.random() - 0.5) * g.shake, (Math.random() - 0.5) * g.shake);
  const disc = (cx, cy, rr, fill) => { x.fillStyle = fill; x.beginPath(); x.arc(cx, cy, rr, 0, 7); x.fill(); };
  hopScene(x, g, disc);
  for (const o of g.things) hopThing(x, g, o, disc);
  for (const s of g.shots) { x.fillStyle = "#ffc93c55"; x.fillRect(s.x - 20, s.y - 3, 20, 6); disc(s.x, s.y, 6, "#ffc93c"); disc(s.x, s.y, 3, "#fff"); }
  for (const b of g.bits) { x.globalAlpha = b.l / b.m; disc(b.x, b.y, b.s, b.c); }
  x.globalAlpha = 1;
  // El corredor es un disco que rueda, con la cara de quien juega.
  if (!g.dead) {
    if (g.mode === "salta") { x.fillStyle = "#1a0a2a33"; x.beginPath(); const q = 1 - (R.floor - R.r - g.y) / 420; x.ellipse(R.x, R.floor + 3, R.r * Math.max(0.3, q), 5, 0, 0, 7); x.fill(); }
    x.save(); x.translate(R.x, g.y);
    if (g.safe > 0 && Math.sin(g.t * 40) > 0) x.globalAlpha = 0.35;
    if (g.shield) { x.strokeStyle = "#ff5d7a"; x.lineWidth = 3; x.beginPath(); x.arc(0, 0, R.r + 6 + Math.sin(g.t * 6), 0, 7); x.stroke(); }
    if (g.mode === "vuela") { const f = g.vy < 0 ? -0.5 : 0.25; for (const s of [-1, 1]) { x.save(); x.scale(s, 1); x.rotate(f); x.fillStyle = "#fffdf6"; x.beginPath(); x.ellipse(R.r + 8, -2, 15, 7, -0.3, 0, 7); x.fill(); x.restore(); } }
    if (g.mode === "dispara") { x.fillStyle = "#cfd6e6"; x.beginPath(); x.roundRect(R.r - 6, -6, 18, 12, 4); x.fill(); }
    x.rotate(g.mode === "salta" || g.mode === "gira" ? g.spin : Math.max(-0.4, Math.min(0.5, g.vy / 900)));
    disc(0, 0, R.r, "#240410"); disc(0, 0, R.r - 1.5, "#ffc93c");
    if (g.face.complete && g.face.naturalWidth) { x.beginPath(); x.arc(0, 0, R.r - 4, 0, 7); x.clip(); x.drawImage(g.face, -R.r + 4, -R.r + 4, 2 * R.r - 8, 2 * R.r - 8); }
    x.restore();
  }
  // Marcador, prueba y anuncio.
  const font = (n) => (x.font = `${n}px Shrikhand,Georgia,serif`), ink = (s, a, b, fill = "#fff4e6", l = 5) => { x.lineJoin = "round"; x.lineWidth = l; x.strokeStyle = "#240410"; x.strokeText(s, a, b); x.fillStyle = fill; x.fillText(s, a, b); };
  x.textAlign = "center"; font(17); for (const p of g.pops) { x.globalAlpha = Math.min(1, p.l * 2); ink(p.t, p.x, p.y, "#ffc93c", 4); } x.globalAlpha = 1;
  x.textAlign = "right"; font(30); ink(String(hopScore()), R.w - 14, R.h - 18);
  x.textAlign = "left"; font(16); ink(`Prueba ${g.trial}`, 14, R.h - 28, "#fff4e6", 4);
  x.fillStyle = "#24041066"; x.fillRect(14, R.h - 20, 96, 6); x.fillStyle = "#ffc93c"; x.fillRect(14, R.h - 20, 96 * Math.max(0, Math.min(1, 1 - g.left / R.turn)), 6);
  if (g.on && g.sign > 0) {
    const s = calm ? 1 : Math.min(1, (R.calm - g.sign) * 6);
    x.save(); x.translate(R.w / 2, 120); x.scale(s, s); x.textAlign = "center"; font(40); ink(T.t, 0, 0, "#ffc93c", 8);
    x.font = "600 14.5px Outfit,system-ui,sans-serif"; ink(T.d, 0, 28, "#fff4e6", 5); x.restore();
  }
}
function hopEnd() {
  const n = hopScore(), best = P(v.me?.k)?.jump || 0, top = jumpers()[0], far = `Has llegado a la prueba ${run.trial}.`;
  if (n > best) act({ t: "jump", n });
  $("hopmsg").textContent = (n > best && (!top || n > top.jump) ? `¡${n}! Récord de la noche. ` : n > best ? `¡${n}! Es tu mejor marca. ` : `${n}. Tu mejor marca es ${best}. `) + far;
  $("hopgo").textContent = "Otra vez";
  $("hopover").hidden = false;
}
$("hopcv").addEventListener("pointerdown", (e) => { e.preventDefault(); hopJump(); });
addEventListener("keydown", (e) => { if (run?.on && (e.key === " " || e.key === "ArrowUp")) { e.preventDefault(); if (!e.repeat) hopJump(); } });
$("hopgo").addEventListener("click", hopGo);
$("hopno").addEventListener("click", () => hop.close());
hop.addEventListener("close", () => { run = null; last = null; paint(); });

if (MODE === "tele") {
  const wake = () => navigator.wakeLock?.request("screen").catch(() => {});
  wake(); document.addEventListener("visibilitychange", () => document.hidden || wake()); addEventListener("click", wake);
}
connect();
