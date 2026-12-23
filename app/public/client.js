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

const VER = 12;
// Al rellenar no se explica para qué es nada: forma parte de la gracia.
const KINDS = {
  verdad: { t: "Una canción muy tuya", d: "La que te define o te trae un buen recuerdo." },
  oculta: { t: "Una que nadie se espere", d: "Te encanta, pero si se enteraran se quedarían de piedra." },
};
const GAMES = {
  canciones: { t: "¿De quién es la canción?", d: "Suena una canción y salen tres. Unos la defienden, otros la niegan." },
  anecdotas: { t: "¿A quién le pasó?", d: "Sale algo curioso y tres personas lo cuentan como suyo." },
  odios: { t: "¿Quién lo odia a muerte?", d: "Sale algo odiado y tres personas defienden por qué no lo soportan." },
  mezcla: { t: "Un poco de todo", d: "La app va alternando los tres juegos hasta que se acabe todo." },
};
// Lo que escribe cada uno: cómo se pide y cómo se juega.
const TEXTS = {
  anecdotas: {
    t: "Algo curioso que te haya pasado", d: "En dos o tres frases y en primera persona. Sin nombres ni pistas de quién eres.", ph: "Una vez me quedé encerrado en…", min: 20,
    q: "¿A quién le pasó esto?", rule: "Los tres dirán que les pasó a ellos. Solo a uno le pasó de verdad.", how: "Por turnos, cada uno cuenta cómo fue. Los demás, preguntad todo lo que queráis.",
    by: "Le pasó a…", mine: "Es lo tuyo: cuéntalo con detalles para que te crean.", fake: "No te pasó a ti, pero di que sí e invéntate los detalles.",
  },
  odios: {
    t: "Algo que odies a muerte", d: "Una manía, una comida, una costumbre… y por qué te pone de los nervios. Que no sea nadie de la familia.", ph: "Que mastiquen con la boca abierta, porque…", min: 6,
    q: "¿Quién odia esto a muerte?", rule: "Los tres dirán que lo odian. Solo uno lo ha escrito.", how: "Por turnos, cada uno explica por qué no lo soporta. Los demás, preguntad todo lo que queráis.",
    by: "Lo odia…", mine: "Es lo tuyo: explica por qué lo odias tanto para que te crean.", fake: "No es tuyo, pero di que lo odias e invéntate por qué.",
  },
};
const TEAMS = ["Los Turrones", "Los Polvorones", "Los Mazapanes"];
const TESTS = {
  tres: { t: "Tres segundos", pts: 3, buzz: 1, d: "Suenan solo tres segundos. El primero que pulse dice canción y artista.", dj: "Pon 3 segundos y corta." },
  mezcla: { t: "Dos en una", pts: 3, buzz: 1, d: "Suenan dos canciones mezcladas. El primero que pulse tiene que decir las dos.", dj: "Mezcla una de ahora con una de antes." },
  letra: { t: "Sigue la letra", pts: 2, d: "Cuando se corte la música, el equipo tiene que seguir cantando.", dj: "Un equipo cada vez. Corta justo antes del estribillo." },
  baile: { t: "Bailar como entonces", pts: 2, d: "Una persona joven y una mayor de cada equipo bailan la canción como en su época. Deciden los aplausos.", dj: "Pon algo que los mayores bailaran de jóvenes." },
};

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
    if (m.type === "state" && m.view) { v = m.view; if (v.ver && v.ver !== VER && stale()) return; paint(); }
  };
  s.onclose = () => {
    if (s !== ws) return;
    if (retry > 1) toast("Sin conexión, reintentando…");
    timer = setTimeout(connect, Math.min(5000, 400 * 2 ** retry++));
  };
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
const ui = { confirm: null, edit: null, sound: false, start: false, fold: null, person: null, hear: null };
let last = "", lastBar = "", lastSig = "", lastPhase = "";
const typing = () => document.activeElement?.matches?.("#app input,#app textarea");
function paint() {
  if (!v) return;
  document.body.classList.toggle("spin", v.phase === "stage");
  const full = (!v.me && !ui.start) || v.me && (!v.me.photo || (v.me.ready && (v.phase === "vote" || v.phase === "stage")));
  $("app").className = MODE === "tele" ? "tv" : MODE === "movil" ? `phone${full ? " full" : ""}${!v.me && !ui.start ? " hello" : ""}` : "";
  document.body.classList.toggle("istv", MODE === "tele");
  document.body.classList.toggle("welcome", MODE === "movil" && !v.me && !ui.start);
  const bar = MODE === "movil" ? hostBar() : "";
  if (bar !== lastBar) { $("bar").innerHTML = lastBar = bar; document.body.classList.toggle("hasbar", !!bar); document.body.style.setProperty("--bar", `${$("bar").offsetHeight}px`); }
  if (MODE === "tele") { $("gate").hidden = ui.sound; music(); }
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
  let f = Math.min(innerWidth / 58, innerHeight / 31);
  const over = () => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1;
  for (let i = 0; i < 30; i++) { el.style.setProperty("--f", `${f}px`); if (!over()) break; f *= 0.95; }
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
const songCard = (s) => `<div class="song">${s.art ? `<img alt="" src="${esc(s.art)}">` : `<i class="disc"></i>`}<div><b>${esc(s.title)}</b><span>${esc(s.artist)}</span></div></div>`;
const sorted = () => [...v.players].filter((p) => p.ready || p.score).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, "es"));
const rank = (n = 99) => `<ol class="rank ${MODE === "tele" && Math.min(n, sorted().length) > 7 ? "two" : ""}">${sorted().slice(0, n).map((p) => {
  const g = v.round?.reveal?.gains?.[p.k];
  return `<li>${pic(p.k, "s")}<span>${esc(p.name)}</span>${g ? `<span class="pts">+${g}</span>` : ""}<b>${p.score}</b></li>`;
}).join("")}</ol>`;
const teamBoard = () => `<ol class="rank">${v.teams.map((t, i) => ({ ...t, i })).sort((a, b) => b.score - a.score).map((t) => `<li><span>${TEAMS[t.i]}</span><b>${t.score}</b></li>`).join("")}</ol>`;
const teamList = () => v.teams.map((_, i) => `<div><h3 class="pts">${TEAMS[i]}</h3><p>${esc(names(v.players.filter((p) => p.team === i).map((p) => p.k)))}</p></div>`).join("");
const buzzer = () => P(v.battle?.buzz);
const wonText = () => (v.battle.won < 0 ? "Nadie se lo lleva" : `¡Punto para ${TEAMS[v.battle.won]}!`);
const missing = () => v.players.filter((p) => !p.ready);

/** Las tres personas que salen. Lo que dice cada una no se enseña: lo cuentan ellas. */
const trio = (size) => `<div class="trio">${v.round.cands.map((k) => `<div>${pic(k, size)}<h3>${esc(nameOf(k))}</h3></div>`).join("")}</div>`;
const isTale = () => TEXTS[v.round.game];
const question = () => isTale()?.q || "¿De quién es esta canción?";
const rule = () => (isTale() ? isTale().rule : "Es de uno de los tres. Alguno puede mentir para quedársela, o para esconderse.");
const quote = () => (isTale() ? `<blockquote>${esc(v.round.text)}</blockquote>` : "");
/** Las tres personas con las caras de quienes les van votando. */
const podium = () => `<div class="trio">${v.round.cands.map((k) => {
  const got = (v.round.tally || []).filter((x) => x.who === k);
  return `<div class="${v.round.reveal ? (k === v.round.reveal.by ? "yes" : "no") : ""}">${pic(k, "l")}<h3>${esc(nameOf(k))}</h3><p class="got" aria-label="${pl(got.length, "voto", "votos")}">${got.map((x) => pic(x.k, "s")).join("")}</p></div>`;
}).join("")}</div>`;
function story() {
  const { reveal: x, cands, tally = [] } = v.round;
  if (isTale()) {
    const n = cands.map((k) => tally.filter((y) => y.who === k).length), top = Math.max(...n);
    const best = cands.filter((_, i) => top && n[i] === top);
    if (!best.length) return "Nadie ha votado.";
    return best.includes(x.by) ? `Le habéis creído: ${pl(top, "voto", "votos")}.` : `Os la ha colado ${esc(names(best))}, con ${pl(top, "voto", "votos")}.`;
  }
  const liars = cands.filter((k) => k !== x.by && x.claim.includes(k));
  if (!x.claim.includes(x.by)) return `Estaba disimulando, y ${esc(names(liars))} se lo inventaba.`;
  return liars.length ? `Decía la verdad. ${esc(names(liars))} mentían.` : "Decía la verdad.";
}
const revealBox = () => {
  const x = v.round.reveal;
  return `<div class="card rev"><p class="muted">${isTale()?.by || "Era de…"}</p>${pic(x.by, "l")}<p class="big who">${esc(nameOf(x.by))}</p><p>${story()}</p>${x.song ? songCard(x.song) : quote()}
  <p class="muted">${x.right.length ? `Acertó: ${esc(names(x.right))}`.replace("Acertó", x.right.length > 1 ? "Acertaron" : "Acertó") : "¡No lo ha acertado nadie!"}</p></div>`;
};
// Botón que pide un segundo toque para lo que no tiene vuelta atrás.
const sure = (a, k, t, ask = "¿Seguro? Toca otra vez") =>
  `<button class="sm" data-a="${a}" data-k="${esc(k)}" data-sure="1">${ui.confirm === a + k ? ask : t}</button>`;

/** Tocadiscos de la bienvenida. */
const deck = `<svg class="deck" viewBox="0 0 320 236" role="img" aria-label="Un tocadiscos girando"><rect x="8" y="22" width="304" height="206" rx="26" fill="#240410"/><rect x="8" y="22" width="304" height="194" rx="26" fill="#4a1226"/><circle cx="132" cy="120" r="88" fill="#240410"/><g class="disk"><circle cx="132" cy="120" r="83" fill="#16020a"/>${[74, 66, 58, 50, 42].map((n) => `<circle cx="132" cy="120" r="${n}" fill="none" stroke="#3a0a1c" stroke-width="2.5"/>`).join("")}<path d="M132 120 78 57a83 83 0 0 1 30-16zM132 120l54 63a83 83 0 0 1-30 16z" fill="#fff4e6" opacity=".1"/><circle cx="132" cy="120" r="33" fill="#ffc93c"/><text x="132" y="112" text-anchor="middle" font-family="Shrikhand,Georgia,serif" font-size="34" fill="#240410" dy="21">?</text></g><circle cx="132" cy="120" r="3" fill="#fff4e6"/><g class="arm"><path d="M268 62v70l-62 42" fill="none" stroke="#fff4e6" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><rect x="190" y="164" width="26" height="15" rx="4" fill="#ffc93c" transform="rotate(-34 203 171)"/><circle cx="268" cy="60" r="17" fill="#fff4e6"/><circle cx="268" cy="60" r="7" fill="#b4132b"/></g><g class="eq" fill="#ffc93c">${[0, 1, 2, 3].map((n) => `<rect x="${244 + n * 14}" y="168" width="9" height="34" rx="3" style="animation-delay:-${n * 0.37}s"/>`).join("")}</g></svg>`;

// ── móvil: siempre una sola cosa que hacer ──
const steps = (n) => `<div class="steps"><p>Paso ${n} de 6</p><div aria-hidden="true">${"<i></i>".repeat(6).replace(/<i>/g, (m, at) => (at / 7 < n ? '<i class="on">' : m))}</div></div>`;
/** Pantalla para escribir un texto (nuevo o cambiando el que había). */
const writer = (g, n) => {
  const x = TEXTS[g], old = v.me.texts[g];
  return `${n ? steps(n) : ""}<h1>${x.t}</h1><p>${x.d}</p>
    <form data-f="text" data-k="${g}" class="card"><label>Escríbelo aquí<textarea id="t-${g}" rows="5" maxlength="300" placeholder="${x.ph}">${esc(old?.text || "")}</textarea></label><button class="go">Guardar en secreto</button></form>${old ? `<button data-a="noedit">Dejar lo que tenía</button>` : ""}`;
};
const picker = (kind) => `<h1>${KINDS[kind].t}</h1><p>${KINDS[kind].d}</p>
  <div class="card"><label>Busca la canción<input id="q" data-kind="${kind}" maxlength="100" autocomplete="off" autocorrect="off" enterkeyhint="search" placeholder="Título y artista"></label><div id="res"></div></div>`;

function movil() {
  // En un ordenador, el enlace normal pregunta si esa pantalla es la tele.
  if (!v.me && !ui.player && matchMedia("(min-width:900px) and (pointer:fine)").matches) return `<div class="ask" style="display:grid;gap:22px"><h1>La Canción Secreta</h1><p>¿Qué va a ser esta pantalla?</p><div class="grid"><a class="btn go" href="${esc(link("tele"))}">La tele del juego</a><button class="btn" data-a="player">Un jugador</button></div><p class="muted">Para jugar es mejor el móvil: escanea el QR que sale en la tele.</p></div>`;
  if (!v.me) {
    if (!ui.start) {
      const crew = v.players.filter((p) => p.photo);
      return `<div class="lights" aria-hidden="true">${"<i></i>".repeat(11)}</div>${deck}<h1>La Canción Secreta</h1>
        <p class="lead">Un selfie, dos canciones y dos confesiones. Lo demás, ya lo verás.</p>
        ${crew.length ? `<div class="crew">${crew.slice(-6).map((p) => pic(p.k, "s")).join("")}<span>${esc(list(crew.length > 3 ? [...crew.slice(-2).map((p) => p.name), `${crew.length - 2} más`] : crew.map((p) => p.name)))} ya ${crew.length > 1 ? "están" : "está"} dentro</span></div>` : ""}
        <button class="go" data-a="start">¡Quiero jugar!</button>`;
    }
    const free = v.players.filter((p) => !p.phone);
    return `${steps(1)}<h1>${free.length ? "¿Quién eres?" : "¿Cómo te llamas?"}</h1>
    ${free.length ? `<div class="card"><p>Toca tu nombre</p><div class="grid">${free.map((p) => `<button class="${ui.confirm === "claim" + p.k ? "on" : ""}" data-a="claim" data-k="${p.k}" data-sure="1">${pic(p.k, "m")}${ui.confirm === "claim" + p.k ? `¿Eres ${esc(p.name)}? Toca otra vez` : esc(p.name)}</button>`).join("")}</div></div>` : ""}
    <form data-f="name" class="card">${free.length ? "<h2>¿No estás en la lista?</h2>" : ""}<label>Tu nombre<input id="name" maxlength="20" autocomplete="given-name"></label><button class="go">Entrar</button></form>
    ${v.players.length ? `<details><summary>He cambiado de móvil</summary><form data-f="take" class="card"><label>Pide un código a quien organiza<input id="code" maxlength="4" inputmode="numeric" autocomplete="off"></label><button>Recuperar mi sitio</button></form></details>` : ""}`;
  }
  const me = v.me, r = v.round;
  if (!me.photo) return `${steps(2)}<h1>Ponte cara, ${esc(me.name)}</h1><p>Saldrá en la tele y cuando los demás voten.</p>
    <button class="go" data-a="selfie" data-k="${me.k}">Hacerme un selfie</button><button data-a="photo" data-k="${me.k}">Usar una foto que ya tengo</button>`;
  if (!v.mySongs.verdad) return steps(3) + picker("verdad");
  if (!v.mySongs.oculta) return steps(4) + picker("oculta");

  if (!["stage", "vote"].includes(v.phase)) {
    if (!me.texts.anecdotas) return writer("anecdotas", 5);
    if (!me.texts.odios) return writer("odios", 6);
    if (TEXTS[ui.edit] && !me.texts[ui.edit].locked) return writer(ui.edit);
  }
  if (v.phase === "stage" || v.phase === "vote") {
    if (r.role && isTale()) return `<h1>${r.role.owner ? "¡Es lo tuyo!" : "Te toca mentir"}</h1><p class="note">${r.role.owner ? isTale().mine : isTale().fake} Si eres quien más votos saca, ganas 2 puntos.</p>${quote()}<p>${v.phase === "vote" ? "Los demás están votando. Aguanta la cara hasta el final." : `Hablad por turnos: ${esc(names(r.cands))}.`}</p><p class="muted">Que nadie te vea la pantalla.</p>`;
    if (r.role) {
      const { owner, claim } = r.role;
      const [t, d] = owner
        ? claim ? ["Es tuya: defiéndela", "Di que es tuya y cuenta por qué. Si eres quien más votos saca, ganas 2 puntos."] : ["Es tuya: ¡niégalo!", "Haz ver que no es tuya. Si el más votado es otro, ganas 2 puntos."]
        : claim ? ["Te toca mentir", "No es tuya, pero di que sí e invéntate por qué. Si eres quien más votos saca, ganas 2 puntos."] : ["No es tuya", "Di la verdad: no es tuya. Pero ponte nervioso: si eres quien más votos saca, ganas 2 puntos."];
      return `<h1>${t}</h1><p class="note">${d}</p>${songCard(r.role.song)}<p>${v.phase === "vote" ? "Los demás están votando. Aguanta la cara hasta el final." : `Cuando acabe la canción, hablad por turnos: ${esc(names(r.cands))}.`}</p><p class="muted">Que nadie te vea la pantalla.</p>`;
    }
    if (v.phase === "stage") return `<h1>Escucha y fíjate bien</h1><p>${rule()}</p>${quote()}${trio("m")}<p class="muted">Hazles preguntas a los tres: enseguida votas.</p>`;
    return `<h1>${question()}</h1><p>${isTale() ? "Vota a quien te haya convencido." : "Vota a quien creas que la eligió, diga lo que diga."}</p><div class="picks">${r.cands.map((k) => `<button data-a="vote" data-k="${k}" class="${r.mine === k ? "on" : ""}" aria-pressed="${r.mine === k}">${pic(k, "m")}${esc(nameOf(k))}</button>`).join("")}</div>
      <p class="muted">${r.mine ? "Votado. Puedes cambiarlo hasta que voten todos." : "Acertar es 1 punto."}</p>`;
  }
  if (v.phase === "reveal") {
    const g = r.reveal.gains[me.k] || 0;
    return `<h1>${g ? `+${pl(g, "punto", "puntos")}` : "Esta vez, nada"}</h1>${revealBox()}<div class="card"><h2>Clasificación</h2>${rank()}</div>`;
  }
  if (v.phase === "battle") {
    const b = v.battle, team = TEAMS[me.team] || "Sin equipo", w = buzzer();
    if (!b) return `<h1>${team}</h1><p>Este es tu equipo para la batalla de generaciones.</p><div class="card">${teamList()}</div>`;
    const T = TESTS[b.test], out = b.out.includes(me.team);
    return `<h1>${b.won !== null ? wonText() : T.t}</h1>${b.won === null ? `<p>${T.d}</p>` : ""}
      ${T.buzz && b.won === null ? `<button class="buzz" data-a="buzz" ${w || out ? "disabled" : ""}>${w ? (w.k === me.k ? "¡Tú! Responde" : `Ha pulsado ${esc(w.name)}`) : out ? "Tu equipo ya ha fallado" : "¡Me la sé!"}</button>` : ""}
      <div class="card"><h2>${team}</h2>${teamBoard()}</div>`;
  }
  if (v.phase === "end") return `<h1>${sorted()[0]?.k === me.k ? "¡Has ganado!" : "Se acabó"}</h1><div class="card"><h2>Clasificación final</h2>${rank()}</div>${v.teams.length ? `<div class="card"><h2>Batalla de generaciones</h2>${teamBoard()}</div>` : ""}`;

  if (KINDS[ui.edit] && !v.mySongs[ui.edit]?.locked) return `${picker(ui.edit)}<button data-a="noedit">Dejar la que tenía</button>`;
  return `<div class="row">${pic(me.k, "m")}<h1 class="sp">¡Listo, ${esc(me.name)}!</h1></div>
    <p>${v.rounds ? "Espera a la siguiente ronda." : "Ya está todo. No le cuentes a nadie lo que has puesto: luego sabrás por qué."}</p>
    ${Object.entries(KINDS).map(([kind, K]) => `<div class="card"><h2>${K.t}</h2>${songCard(v.mySongs[kind])}${v.mySongs[kind].locked ? `<p class="muted">Ya ha sonado</p>` : `<button class="sm" data-a="edit" data-k="${kind}">Cambiarla</button>`}</div>`).join("")}
    ${Object.entries(TEXTS).map(([g, x]) => `<div class="card"><h2>${x.t}</h2><p>${esc(me.texts[g].text)}</p>${me.texts[g].locked ? `<p class="muted">Ya ha salido</p>` : `<button class="sm" data-a="edit" data-k="${g}">Cambiarlo</button>`}</div>`).join("")}
    <button class="sm" data-a="selfie" data-k="${me.k}">Hacerme otra foto</button>
    ${v.rounds ? `<div class="card"><h2>Clasificación</h2>${rank()}</div>` : ""}`;
}

/** Quien organiza juega como todos; solo tiene, además, el botón que avanza. */
function hostBar() {
  if (!v.isHost || !v.me?.ready) return "";
  if (v.phase === "battle") return `<a class="btn go" href="${esc(link("dj"))}">Llevar la batalla</a>`;
  const c = control();
  return `${c.cue}${c.text ? `<p>${c.text}</p>` : ""}${c.main}<div class="row">${c.more}<a href="${esc(link("dj"))}">Panel</a></div>`;
}
/** Lo único que hay que tocar en cada momento, con su explicación. */
function control() {
  const r = v.round, m = missing();
  const go = (a, t, off) => `<button class="go" data-a="${a}" ${off ? "disabled" : ""}>${t}</button>`;
  const cue = r?.cue && v.phase === "stage" ? `<p class="cue">Pon tú la música: <b>${esc(r.cue.title)}</b>, ${esc(r.cue.artist)}</p>` : "";
  const next = { cue, main: v.left > 0 ? go("next", `Siguiente ronda (quedan ${v.left})`) : go("end", "Ver quién ha ganado"), more: v.left > 0 ? sure("end", "", "Acabar ya") : "" };
  if (v.phase === "stage") return { cue, title: "Están hablando", text: "Cuando los tres hayan contado su historia, abre la votación.", main: go("tovote", "Ya han hablado: a votar"), more: `${isTale() ? "" : `<button class="sm" data-a="replay">Repetir la música</button>`}${sure("skip", "", "Saltar ronda")}` };
  if (v.phase === "vote") {
    const w = r.voters.filter((k) => !P(k).voted);
    return { cue, title: "Están votando", text: `Han votado ${r.votes} de ${r.voters.length}. Se cierra solo cuando voten todos.`, main: "", more: sure("reveal", "", w.length && w.length < 4 ? `Cerrar sin ${esc(names(w))}` : "Cerrar ya") };
  }
  if (v.phase === "reveal") return { ...next, title: `Era de ${esc(nameOf(r.reveal.by))}`, text: "Comentadlo, y cuando queráis, seguid." };
  if (v.phase === "end") return { cue, title: "Partida terminada", text: "", main: "", more: `<button class="sm" data-a="lobby">Seguir jugando</button>` };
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
const status = (p) => (p.ready ? "Listo" : !p.phone ? "No ha entrado" : !p.photo ? "Le falta la foto" : p.done ? (p.texts ? "Le falta 1 texto" : "Le faltan 2 textos") : p.songs ? "Le falta 1 canción" : "Le faltan 2 canciones");
const fold = (id, title, hint, body) => `<div class="card fold"><button class="head" data-a="fold" data-k="${id}" aria-expanded="${ui.fold === id}"><span><b>${title}</b><small>${hint}</small></span><i aria-hidden="true">${ui.fold === id ? "−" : "+"}</i></button>${ui.fold === id ? body : ""}</div>`;
function person() {
  const p = P(ui.person);
  if (!p) return "";
  return `<div class="card sheet"><div class="row">${pic(p.k, "m")}<div class="sp"><h2>${esc(p.name)}</h2><p class="muted">${status(p)} · ${pl(p.score, "punto", "puntos")}</p></div><button class="sm" data-a="person" data-k="">Cerrar</button></div>
    ${p.code ? `<p class="note">Código para su móvil nuevo: ${esc(p.code)}</p>` : ""}
    <div class="grid"><button data-a="photo" data-k="${p.k}">${p.photo ? "Cambiarle la foto" : "Ponerle foto"}</button>${p.phone ? `<button data-a="code" data-k="${p.k}">Ha cambiado de móvil</button>` : ""}<button data-a="plus" data-k="${p.k}">Dar 1 punto</button><button data-a="minus" data-k="${p.k}">Quitar 1 punto</button></div>
    ${v.phase === "lobby" || v.phase === "end" ? sure("kick", p.k, "Sacar del juego", `¿Sacar a ${esc(p.name)} y sus canciones? Toca otra vez`) : ""}</div>`;
}
function ajustes() {
  if (!v.isHost) return `<h1>Panel del organizador</h1><p>${v.hasHost ? "Ya hay alguien organizando. Si eres tú, escribe tu PIN." : "Elige un PIN para que solo tú puedas llevar el juego. Apúntalo por si cambias de móvil."}</p>
    <form data-f="host" class="card"><label>PIN (mínimo 4 cifras)<input id="pin" maxlength="12" inputmode="numeric" autocomplete="off"></label><button class="go">Entrar</button></form>`;
  const c = control(), busy = v.phase === "stage" || v.phase === "vote";
  const first = v.phase === "lobby" && !v.rounds;
  return `<h1>Panel</h1>
  ${busy || v.phase === "battle" ? "" : `<div class="card"><h2>¿A qué jugáis?</h2><div class="games">${Object.entries(GAMES).map(([k, g]) => `<button class="${v.game === k ? "on" : ""}" data-a="game" data-k="${k}" aria-pressed="${v.game === k}"><b>${g.t}</b><span>${g.d}</span></button>`).join("")}</div><p class="muted">Solo lo ves tú. Puedes cambiar de juego entre ronda y ronda: los puntos se suman.</p></div>`}
  ${v.phase === "battle" ? battleDj() : `<div class="card now"><p class="muted">Ahora</p><h2>${c.title}</h2>${c.cue}${c.text ? `<p>${c.text}</p>` : ""}${c.main}${c.more ? `<div class="row">${c.more}</div>` : ""}</div>`}
  <a class="btn" style="background:var(--deep)" href="${esc(link())}">${v.me?.ready ? "Ir a mi pantalla de jugador" : v.me ? "Terminar mi foto y mis canciones" : "Apuntarme yo también"}</a>
  ${first ? `<div class="card"><h2>Para empezar</h2><ol class="todo">
    <li><b>Abre la tele</b><span>En el ordenador del comedor: <a target="_blank" href="${esc(link("tele"))}">${esc(link("tele").replace(/^https?:\/\//, ""))}</a>. Toca la pantalla para encender el sonido: tiene que oírse un villancico.</span></li>
    <li><b>Que entren todos</b><span>Escanean el QR de la tele. A quien no esté, mándale el enlace.</span><button class="sm" data-a="copy">Copiar mensaje para WhatsApp</button></li>
    <li><b>Dale a «Empezar el juego»</b><span>Desde ahí, tele y móviles van diciendo qué hacer.</span></li></ol></div>` : ""}
  <div class="card"><h2>Gente</h2><p class="muted">${v.players.length ? `${v.readyCount} de ${v.players.length} listos. Toca a alguien para ver sus opciones.` : "Todavía no ha entrado nadie."}</p>
    <div class="faces">${v.players.map((p) => `<button class="${p.ready ? "ok" : ""}" data-a="person" data-k="${p.k}" aria-pressed="${ui.person === p.k}">${pic(p.k, "m")}<b>${esc(p.name)}</b><small>${status(p)}</small></button>`).join("")}</div>${person()}</div>
  <h2>Más opciones</h2>
  ${fold("add", "Preparar la lista de nombres", "Cada persona tocará el suyo al entrar", `<form data-f="add"><label>Nombres separados por comas<input id="gname" maxlength="400" autocomplete="off" placeholder="Carmen, Paco, Lucía"></label><button class="go">Añadir a la lista</button></form>`)}
  ${fold("music", "Quién pone la música", v.music === "tele" ? "Ahora: la tele, sola" : "Ahora: tú, en la mesa", `<p>${v.music === "tele" ? "La tele pone 30 segundos de cada canción. No tienes que hacer nada." : "En cada ronda te sale el título aquí y en tu móvil, y la pinchas tú."}</p><button data-a="music">${v.music === "tele" ? "Prefiero pincharla yo" : "Que la ponga la tele"}</button>`)}
  ${busy || v.phase === "battle" ? "" : fold("battle", "Batalla de generaciones", "Equipos mezclados, pruebas y pulsador", `<p>Marca quién es de los mayores y la app reparte. Aquí la música la pones tú.</p><div class="names">${v.players.map((p) => `<button class="sm ${p.gen === "mayor" ? "on" : ""}" data-a="gen" data-k="${p.k}" aria-pressed="${p.gen === "mayor"}">${esc(p.name)}</button>`).join("")}</div><div class="grid"><button class="go" data-a="teams" data-k="2">Hacer 2 equipos</button><button data-a="teams" data-k="3">Hacer 3 equipos</button></div>`)}
  ${busy || v.phase === "battle" ? "" : fold("night", "Partida nueva o borrar", "Para jugar otra noche", `<p>Partida nueva: se quedan las personas y sus fotos, con puntos a cero y canciones por elegir.</p>${sure("again", "", "Preparar partida nueva", "Se borran canciones y puntos. Toca otra vez")}<p>Borrarlo todo: también personas y fotos.</p>${sure("wipe", "", "Borrarlo todo", "Se borra todo. Toca otra vez")}`)}`;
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
const flow = (n) => `<p class="flow">${[isTale() ? "Contar" : "Escuchar y hablar", "Votar", "Descubrir"].map((t, i) => `<span class="${i === n ? "on" : ""}">${t}</span>`).join("")}</p>`;
function tele() {
  const r = v.round;
  if (v.phase === "stage") return `<section class="wide">${flow(0)}<h1>${question()}</h1>${quote() || `<p>${rule()}</p>`}${trio("l")}<p class="pts">${isTale() ? isTale().how : "Escuchad la canción. Después, por turnos, cada uno dice si es suya o no, y los demás preguntáis."}</p></section>`;
  if (v.phase === "vote") {
    const w = r.voters.filter((k) => !P(k).voted);
    return `<section class="wide">${flow(1)}<h1>¡A votar en el móvil!</h1><p>${question()}</p>${podium()}<p class="pts">${w.length > 5 ? `Han votado ${r.votes} de ${r.voters.length}` : w.length ? `Falta: ${esc(names(w))}` : "¡Todos han votado!"}</p></section>`;
  }
  if (v.phase === "reveal") return `<section>${flow(2)}${revealBox()}</section><section><div class="card"><h2>Clasificación</h2>${rank(14)}</div>${v.left ? "" : `<p class="pts">Era la última.</p>`}</section>`;
  if (v.phase === "battle") {
    const b = v.battle, w = buzzer(), board = `<section><div class="card"><h2>Marcador</h2>${teamBoard()}</div></section>`;
    if (!b) return `<section><h1>Batalla de generaciones</h1>${teamList()}</section>${board}`;
    if (b.won !== null) return `<section><h1>${wonText()}</h1></section>${board}`;
    return `<section>${w ? `<p>Ha pulsado</p>${pic(w.k, "l")}<h1>${esc(w.name)}</h1><h2 class="pts">${TEAMS[w.team]}</h2>` : `<h1>${TESTS[b.test].t}</h1><p>${TESTS[b.test].d}</p>${b.out.length ? `<p class="pts">Ya han fallado: ${b.out.map((i) => TEAMS[i]).join(", ")}</p>` : ""}`}</section>${board}`;
  }
  if (v.phase === "end") {
    const s = sorted(), win = s.filter((p) => p.score === s[0].score), low = s.filter((p) => p.score === s.at(-1).score);
    return `<section><p>${win.length > 1 ? "Empate entre" : "Gana la noche"}</p><div class="row">${win.slice(0, 3).map((p) => pic(p.k, "l")).join("")}</div><h1>${esc(list(win.map((p) => p.name)))}</h1><p class="pts">con ${pl(s[0]?.score ?? 0, "punto", "puntos")}</p>${low.length < 4 && low[0]?.score < s[0]?.score ? `<p>${esc(list(low.map((p) => p.name)))} ${low.length > 1 ? "tienen" : "tiene"} que bailar la canción que elija quien ha ganado.</p>` : ""}</section><section><div class="card"><h2>Clasificación final</h2>${rank(14)}</div>${v.teams.length ? `<div class="card"><h2>Batalla de generaciones</h2>${teamBoard()}</div>` : ""}</section>`;
  }
  const crew = v.players.filter((p) => p.phone);
  return `<section><h1>La Canción Secreta</h1><p>${v.rounds ? "¿Llegas ahora? Escanea y entra." : "Escanea con la cámara del móvil: un selfie, dos canciones y dos confesiones. ¡Que nadie vea lo que pones!"}</p>
    ${crew.length ? `<p class="pts">${pl(v.readyCount, "persona lista", "personas listas")} de ${crew.length}</p><div class="names">${crew.map((p) => `<span class="${p.ready ? "on" : ""}">${pic(p.k, "s")}${esc(p.name)}</span>`).join("")}</div>` : ""}</section>
    <section>${qr()}<p class="url">${esc(link().replace(/^https?:\/\/|\/$/g, ""))}</p></section>`;
}
// La tele pone la música: la canción al salir los tres y al descubrir de quién
// era, y música de fondo todo el resto del rato.
const audio = new Audio();
let nowKey = "", fade, cdt, counting = false;
function music() {
  const r = v.round, act = v.phase === "stage" || v.phase === "reveal";
  const key = ui.sound && r && act ? `${v.rounds}-${v.phase}-${r.play}` : "";
  if (key !== nowKey) {
    nowKey = key;
    clearInterval(fade);
    const song = key && v.music === "tele" ? r.preview : "";
    if (!song) fade = setInterval(() => { if (audio.volume > 0.03) audio.volume -= 0.03; else { audio.pause(); clearInterval(fade); ambient(); } }, 60);
    else { audio.pause(); audio.volume = 0; audio.src = song; audio.load(); }
    // Al salir los tres: 3, 2, 1 y la canción entra poco a poco.
    if (key && v.phase === "stage" && r.play === 1) countdown(() => { if (key === nowKey && song) enter(4500); else ambient(); });
    else if (song) enter(1200);
    if (key && v.phase === "reveal") fanfare();
  }
  ambient();
}
function countdown(done) {
  const el = $("count");
  let n = 3;
  clearInterval(cdt);
  counting = true;
  const step = () => {
    if (!n || v.phase !== "stage") { clearInterval(cdt); counting = false; el.hidden = true; done(); return; }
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
  if (!nowKey || !ending() || audio.paused) return;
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
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
// Melodías como [nota, corcheas] y un bajo por compás.
const HALLS = [[79,3],[77,1],[76,2],[74,2],[72,2],[74,2],[76,2],[72,2],[74,1],[76,1],[77,1],[74,1],[76,3],[74,1],[72,2],[71,2],[72,4]];
const TUNES = [
  { m: [[76,2],[76,2],[76,4],[76,2],[76,2],[76,4],[76,2],[79,2],[72,3],[74,1],[76,8],[77,2],[77,2],[77,3],[77,1],[77,2],[76,2],[76,2],[76,1],[76,1],[76,2],[74,2],[74,2],[76,2],[74,4],[79,4],
      [76,2],[76,2],[76,4],[76,2],[76,2],[76,4],[76,2],[79,2],[72,3],[74,1],[76,8],[77,2],[77,2],[77,3],[77,1],[77,2],[76,2],[76,2],[76,1],[76,1],[79,2],[79,2],[77,2],[74,2],[72,8]],
    b: [48,48,48,48,53,48,50,43,48,48,48,48,53,48,43,48] },
  { m: [...HALLS, ...HALLS, [74,3],[76,1],[77,2],[74,2],[76,3],[77,1],[79,2],[74,2],[76,1],[78,1],[79,2],[81,1],[83,1],[84,2],[83,2],[81,2],[79,4],[79,3],[77,1],[76,2],[74,2],[72,2],[74,2],[76,2],[72,2],[81,1],[81,1],[81,1],[81,1],[79,3],[77,1],[76,2],[74,2],[72,4]],
    b: [48,48,43,48,48,48,43,48,43,48,50,43,48,48,53,43] },
];
/** Cada fondo programa una vuelta desde `t` y devuelve cuánto dura. */
const BEDS = {
  lobby(to, t, turn) {
    const e = 0.17, { m, b } = TUNES[turn % TUNES.length];
    let at = t;
    for (const [n, d] of m) { note(to, hz(n), at, d * e * 0.95 + 0.15, "triangle", 0.15); note(to, hz(n + 12), at, 0.25, "sine", 0.055); at += d * e; }
    b.forEach((n, i) => { for (const [k, up] of [[0, 0], [4, 7]]) note(to, hz(n + up), t + (i * 8 + k) * e, 0.5, "sine", 0.18); });
    for (let i = 2; i < 128; i += 4) note(to, 3200, t + i * e, 0.05, "square", 0.01);
    return 129 * e;
  },
  calm(to, t) {
    const e = 0.29, chords = [[45, 60, 64, 67], [50, 60, 66, 69], [43, 59, 62, 66], [40, 59, 62, 67]];
    chords.forEach(([b, ...c], i) => {
      const s = t + i * 8 * e;
      for (const [k, up] of [[0, 0], [3, 7], [6, 12]]) note(to, hz(b + up), s + k * e, 0.6, "sine", 0.13);
      for (const k of [2, 5]) for (const n of c) note(to, hz(n), s + k * e, 0.42, "triangle", 0.03);
      [0, 1, 2, 1].forEach((n, k) => note(to, hz(c[n] + 12), s + (k * 2 + 1) * e, 0.5, "sine", 0.03));
      for (let k = 0; k < 8; k++) note(to, 5200, s + k * e, 0.03, "square", k % 2 ? 0.006 : 0.003);
    });
    return 32 * e;
  },
  vote(to, t) {
    const e = 0.2;
    [45, 41, 38, 40].forEach((b, i) => {
      const s = t + i * 8 * e;
      for (let k = 0; k < 8; k++) note(to, hz(b + (k % 4 === 3 ? 12 : 0)), s + k * e, 0.17, "triangle", 0.15);
      [0, 3, 7, 12, 7, 3, 0, 3].forEach((n, k) => note(to, hz(b + 24 + (i === 3 && n === 3 ? 4 : i === 1 && n === 3 ? 4 : n)), s + k * e, 0.16, "square", 0.02));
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
/** Volumen actual de un fondo, también si aún estaba subiendo. */
const level = (g) => Math.min(1, (ac.currentTime - g.from) / g.rise);
function ambient() {
  const song = counting || (nowKey && audio.src.startsWith("https") && !audio.paused && !audio.ended && !ending());
  const own = v.music === "dj" && (v.phase === "stage" || v.phase === "reveal") && !TEXTS[v.round?.game];
  const want = !ui.sound || song || own || v.phase === "battle" ? "" : v.phase === "vote" ? "vote" : v.phase === "stage" || v.phase === "reveal" ? "calm" : "lobby";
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
  if (!want) { out = null; return; }
  const to = (out = ac.createGain()), rise = want === "vote" ? 2 : 5;
  Object.assign(to, { from: now, rise });
  to.gain.setValueAtTime(0, now);
  to.gain.linearRampToValueAtTime(1, now + rise);
  to.connect(ac.destination);
  let t = ac.currentTime + 0.1, turn = 0;
  const pass = () => { t += BEDS[want](to, t, turn++); };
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
  if (a === "vote") act({ t: "vote", who: k });
  else if (a === "pick") {
    const kind = $("q").dataset.kind, s = k === "mano" ? { title: found.q, artist: "" } : found.list[k];
    if (act({ t: "song", kind, ...s })) { audio.pause(); ui.hear = null; $("q").value = ""; $("q").blur(); found = { q: "", list: null }; ui.edit = null; showResults(); toast("Guardada en secreto"); paint(); top(); }
  } else if (a === "edit") { ui.edit = k; paint(); top(); }
  else if (a === "noedit") { ui.edit = null; paint(); }
  else if (a === "hear") {
    const u = found.list[k].preview, stop = ui.hear === u;
    ui.hear = stop ? null : u;
    if (stop) audio.pause();
    else { audio.src = u; audio.onended = () => { ui.hear = null; showResults(); }; audio.play().catch(() => toast("No se puede escuchar ahora")); }
    showResults();
  } else if (a === "start") { ui.start = true; paint(); top(); }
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
  else if (a === "code") act({ t: "code", k, code: String(1000 + rand(9000)) });
  else if (a === "copy") {
    try { await navigator.clipboard.writeText(`¡Este año jugamos a La Canción Secreta! Entra, hazte un selfie y rellena lo que te pide. No le cuentes a nadie lo que pones: ${link()}`); toast("Copiado"); }
    catch { toast("No se ha podido copiar"); }
  } else if (["kick", "claim", "gen"].includes(a)) act({ t: a, k });
  else if (a === "buzz") { navigator.vibrate?.(80); act({ t: a }); }
  else if (a === "game") act({ t: a, game: k });
  else if (a === "test") { act({ t: a, test: k }); top(); }
  else if (a === "win") act({ t: a, team: +k });
  else if (a === "teams") {
    const n = +k, start = rand(n);
    // Mayores primero y jóvenes después, en rueda: cada equipo queda mezclado y parejo.
    const o = [...shuffle(v.players.filter((p) => p.gen === "mayor")), ...shuffle(v.players.filter((p) => p.gen !== "mayor"))];
    act({ t: "teams", n, of: o.map((p, i) => ({ k: p.k, team: (i + start) % n })) }); top();
  } else { act({ t: a }); if (["next", "tovote", "end"].includes(a)) top(); }
});
$("app").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target.dataset.f, val = (id) => $(id).value.trim();
  if (f === "name") { if (!val("name")) return toast("Escribe tu nombre"); act({ t: "name", name: val("name") }); }
  if (f === "text") {
    const g = e.target.dataset.k, id = `t-${g}`;
    if (val(id).length < TEXTS[g].min) return toast("Cuéntalo con un poco más de detalle");
    if (act({ t: "text", kind: g, text: val(id) })) { $(id).blur(); ui.edit = null; toast("Guardado en secreto"); scrollTo(0, 0); }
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
  shot = { k };
  // En el móvil, "capture" abre directamente la cámara frontal.
  if (selfie) file.setAttribute("capture", "user"); else file.removeAttribute("capture");
  file.value = "";
  file.click();
}
file.addEventListener("change", () => {
  const f = file.files[0];
  if (!f || !shot) return;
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

if (MODE === "tele") {
  const wake = () => navigator.wakeLock?.request("screen").catch(() => {});
  wake(); document.addEventListener("visibilitychange", () => document.hidden || wake()); addEventListener("click", wake);
}
connect();
