/**
 * La Canción Secreta — reglas puras.
 *
 * Cada persona pone su nombre, su foto, dos canciones, algo curioso que le haya
 * pasado y algo que odie a muerte. Al rellenar no se le explica para qué es.
 *
 * La noche son seis juegos seguidos con un solo marcador: los puntos se suman y
 * quien gana no se sabe hasta el final. Cada juego tiene sus rondas (`quota`) y se
 * presenta antes de empezar (fase "intro"). Quien organiza puede cambiar el orden.
 *   "canciones": suena una canción y todos a la vez dicen quién la eligió. Cobran
 *       más los rápidos.
 *   "anecdotas" y "odios": sale el texto y tres personas lo defienden como suyo.
 *   "epoca": salen tres cosas que pasaron un año y todos a la vez dicen quién nació
 *       entonces, con los votos a la vista. Cobran los tres que más se acercan al año
 *       (a igualdad, los más rápidos).
 *   "apuesta": como la primera, sin prisa y arriesgando 1, 2 o 3 puntos.
 *   "batalla": tres equipos al azar, cada uno con portavoz. Suena un éxito, el
 *       primer portavoz que pulsa la para en seco y
 *       canta lo que sigue. Suena cómo era y quien organiza decide. Lo que gana o pierde
 *       el equipo lo gana o pierde cada uno de sus miembros.
 *       Pasos (`step`): play → sing → check.
 *
 * Los puntos están ajustados simulando noches de 6 a 14 personas, para que todos
 * los juegos pesen parecido en el total.
 *
 * `reduce` es la única función que decide: devuelve un texto de error o el
 * estado nuevo. validateAction y applyAction son dos lecturas de lo mismo.
 * El servidor añade a cada acción lo que aquí no puede existir: `now` (la hora),
 * `rnd` (el sorteo), `hits` (éxitos barajados) y `years` (qué pasó cada año).
 */
export const meta = { game: "La Canción Secreta", minPlayers: 1, maxPlayers: 100 };

/** Batalla: lo que gana o pierde cada miembro del equipo que para la canción. */
const GOOD = 3;
const BAD = -1;
/** Tiempos en ms: cuenta atrás, votar (rápido y apuesta), pausa entre canciones y canción de la batalla. */
const T = { count: 3200, fast: 22000, clues: 32000, song: 40000, hit: 31000, sing: 12000 };
export const KINDS = ["verdad", "oculta"];
/** En el orden de la noche. */
export const GAMES = ["canciones", "anecdotas", "epoca", "odios", "apuesta", "batalla"];
/** Canciones que suenan en la batalla. */
const HITS = 16;
/** Entre cuántas canciones puede elegir quien organiza. */
const SIZE = [1, 40];
/** Juegos de texto: dónde está lo que escribió cada uno, si ya ha salido y su mínimo. */
export const TEXTS = { anecdotas: { field: "story", used: "told", min: 20 }, odios: { field: "hate", used: "hated", min: 6 } };
/** Textos de cada clase que escribe cada uno. Sale la mitad, al azar: por descarte no se saca nada. */
export const EACH = 2;
/** Cambia con cada versión de las pantallas: las que se queden viejas se recargan. */
export const VER = 37;
/** Años de nacimiento que admite el juego: los que tienen sucesos. */
export const BORN = [1930, 2023];
/** Textos: acertar, y ser quien más votos saca. */
const HIT = 2;
const WIN = 3;
/** Canciones: que el más votado no sea quien la eligió. */
const HIDE = 2;
/** Canción rápida: a partir del tercero en acertar. */
const LATE = 1;
/** Puntos con las que empieza cada uno, y lo que cobran los primeros en acertar una canción. */
const START = 10;
const FAST = [3, 2];
/** Años: los tres que más se acercan. Quien acierta de lleno siempre se lleva algo. */
const NEAR = [3, 2, 1];

export function setup() {
  return { host: null, hosts: [], pin: null, n: 0, players: [], songs: [], phase: "lobby", round: null, teams: [], battle: null, music: "tele", rounds: 0, game: GAMES[0], open: null, done: [], count: {}, due: null, size: HITS, heard: [], dance: null, page: 0, best: {} };
}

const text = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const norm = (s) => s.toLocaleLowerCase("es");
const url = (v, re) => (typeof v === "string" && v.length < 400 && re.test(v) ? v : "");
const PREVIEW = /^https:\/\/[a-z0-9-]+\.itunes\.apple\.com\/[\w\-./%]+$/i;
const ART = /^https:\/\/[a-z0-9-]+\.mzstatic\.com\/[\w\-./%]+$/i;

/** Pone al día partidas guardadas con una versión anterior del juego. */
function fresh(prev) {
  const s = { ...setup(), ...JSON.parse(JSON.stringify(prev)) };
  s.songs = s.songs.filter((x) => {
    if (KINDS.includes(x.kind)) return true;
    x.kind = KINDS.find((k) => !s.songs.some((y) => y.by === x.by && y.kind === k));
    return !!x.kind;
  });
  // Antes había un solo texto de cada clase, guardado suelto.
  for (const p of s.players) for (const x of Object.values(TEXTS)) {
    if (!Array.isArray(p[x.field])) p[x.field] = p[x.field] ? [{ t: p[x.field], used: !!p[x.used] }] : [];
  }
  if (s.battle && s.battle.step === "claimed") s.battle.step = "sing";
  if (s.round && !s.round.owner) s.round.owner = (s.songs.find((x) => x.id === s.round.song) || {}).by;
  if (s.round && !(s.round.claim && s.round.owner)) { s.round = null; s.phase = "lobby"; }
  // Las canciones ya no sacan a tres personas, y la batalla la lleva la app.
  if (s.round && !TEXTS[s.round.game] && !s.round.at) { s.round = null; s.phase = "lobby"; }
  if (s.battle && (!s.battle.step || s.battle.step === "vote" || !s.battle.song.track)) s.battle = null;
  if (s.teams.some((x) => !x.cap)) { s.teams = []; s.battle = null; if (s.phase === "battle") s.phase = "lobby"; }
  if (!GAMES.includes(s.game)) s.game = GAMES[0];
  if (!["lobby", "intro", "stage", "vote", "reveal", "battle", "end"].includes(s.phase)) s.phase = "lobby";
  return s;
}

/** Un texto que ya ha salido o está saliendo no se toca. */
const locked = (s, p, g, nth) => !!(p[TEXTS[g].field][nth] || {}).used || (!!s.round && s.round.game === g && s.round.owner === p.k && (s.round.nth || 0) === nth);

/** Se puede organizar desde varias pantallas a la vez (ordenador y móvil), con el mismo PIN. */
const hosting = (s, pid) => !!s.host && (s.host === pid || s.hosts.includes(pid));
const songOf = (s, k, kind) => s.songs.find((x) => x.by === k && x.kind === kind);
/** Listo = móvil, foto y sus dos canciones. */
const ready = (s, p) => !!p.pid && !!p.photo && KINDS.every((kind) => songOf(s, p.k, kind));
/** En las canciones votan todos, también el dueño (para disimular). */
const voters = (s) => s.players.filter((p) => ready(s, p) && (!TEXTS[s.round.game] || !s.round.cands.includes(p.k)));
const pending = (s) => s.songs.filter((x) => !x.played && s.players.some((p) => p.k === x.by && ready(s, p)));
/** Todo hecho, textos incluidos. */
const full = (s, p) => ready(s, p) && Object.values(TEXTS).every((x) => p[x.field].length >= EACH) && !!p.year;
/** Años por salir. Quienes nacieron el mismo comparten ronda. */
const births = (s) => {
  const l = s.players.filter((p) => ready(s, p) && p.year && !p.aged);
  return l.filter((p, i) => l.findIndex((x) => x.year === p.year) === i).map((p) => ({ by: p.k, kind: "verdad", song: null }));
};
/** Lo que queda por salir en un juego, como { by, kind, song }. */
const todo = (s, game) => (game === "epoca" ? births(s) : TEXTS[game]
  ? s.players.filter((p) => ready(s, p)).flatMap((p) => p[TEXTS[game].field].map((x, nth) => ({ by: p.k, nth, used: x.used, song: null }))).filter((x) => !x.used)
  : pending(s).map((x) => ({ by: x.by, kind: x.kind, song: x.id })));
const textOf = (s) => ((s.players.find((p) => p.k === s.round.owner) || {})[TEXTS[s.round.game].field] || [])[s.round.nth || 0];
const usedUp = (s) => (s.round.game === "epoca" ? !!(s.players.find((p) => p.k === s.round.owner) || {}).aged : TEXTS[s.round.game]
  ? !!(textOf(s) || {}).used
  : !!(s.songs.find((x) => x.id === s.round.song) || {}).played);

/** Rondas que tocan: tantas como personas (o años), y las canciones de la batalla. */
const quota = (s, g) => (g === "batalla" ? s.size || HITS : g === "epoca" ? new Set(s.players.filter((p) => ready(s, p) && p.year).map((p) => p.year)).size : s.players.filter((p) => ready(s, p)).length);
/** Los dos juegos de canciones gastan de las mismas. */
const stock = (g) => (g === "apuesta" ? "canciones" : g);
/** Rondas que le quedan a un juego, sin contar la que está en marcha. */
function leftIn(s, g) {
  const more = quota(s, g) - (s.count[g] || 0);
  if (g === "batalla") return Math.max(0, more);
  const now = s.round && !usedUp(s) && stock(s.round.game) === stock(g) ? 1 : 0;
  return Math.max(0, Math.min(more, todo(s, g).length - now));
}
/** El juego que viene después del actual, o undefined si era el último. */
const upNext = (s) => GAMES.find((g) => g !== s.game && !s.done.includes(g) && leftIn(s, g) > 0);
function intro(s) {
  if (s.players.filter((p) => ready(s, p)).length < 4) return "Hacen falta al menos 4 personas listas";
  s.round = null;
  s.battle = null;
  s.open = s.game;
  s.phase = "intro";
  return s;
}
/** Deja el juego actual y presenta el siguiente. */
function advance(s) {
  const g = upNext(s);
  if (!g) return "No quedan más juegos: toca ver quién ha ganado";
  s.done = [...s.done.filter((x) => x !== s.game), s.game];
  s.game = g;
  return intro(s);
}

/** Lo que ha hecho cada uno, para la foto de recuerdo. */
const statOf = (p) => (p.stat ??= { votes: 0, first: 0, burn: 0, bold: 0, good: 0, bad: 0, blamed: 0, who: {}, pts: {} });
function track(s, votes, isIt) {
  const r = s.round, by = (k) => s.players.find((x) => x.k === k);
  for (const v of votes) {
    const p = by(v.k), other = by(v.who);
    if (!p) continue;
    const m = statOf(p);
    m.votes++;
    m.who[v.who] = (m.who[v.who] || 0) + 1;
    if (r.game === "apuesta" && v.bet > 1) { if (isIt(v)) m.bold += v.bet; else m.burn += v.bet - 1; }
    if (other && !isIt(v)) statOf(other).blamed++;
  }
  const quick = ["canciones", "epoca"].includes(r.game) && votes.find(isIt);
  if (quick && by(quick.k)) statOf(by(quick.k)).first++;
  for (const p of s.players) if (r.gains[p.k]) { const m = statOf(p); m.pts[r.game] = (m.pts[r.game] || 0) + r.gains[p.k]; }
}
/**
 * Un título de broma para cada uno, sin repetir: por orden, cada premio se lo lleva
 * quien más lo merece de los que aún no tienen. El texto lo pone la pantalla.
 */
function titles(s) {
  const l = s.players.filter((p) => ready(s, p)).sort((a, b) => b.score - a.score), out = {}, st = (p) => p.stat || { who: {}, pts: {} };
  if (!l.length) return out;
  const top = Math.max(...l.map((p) => p.score)), low = Math.min(...l.map((p) => p.score));
  for (const p of l) if (p.score === top) out[p.k] = { id: "rey", n: p.score };
  const last = l.filter((p) => p.score === low && !out[p.k]);
  if (last.length) out[last.at(-1).k] = { id: "farol", n: low };
  const crush = (p) => Object.entries(st(p).who).sort((a, b) => b[1] - a[1])[0] || ["", 0];
  const prizes = [
    ["bien", (p) => st(p).good, 2], ["mal", (p) => st(p).bad, 2], ["casino", (p) => st(p).burn, 3], ["poker", (p) => p.fooled || 0, 4],
    ["turbo", (p) => st(p).first, 2], ["cni", (p) => p.hits || 0, 4], ["fijo", (p) => crush(p)[1], 3], ["culpa", (p) => st(p).blamed, 4],
    ["suerte", (p) => st(p).bold, 4], ["brujula", (p) => (st(p).votes || 0) - (p.hits || 0), 4],
  ];
  for (const [id, f, min] of prizes) {
    const w = l.filter((p) => !out[p.k]).sort((a, b) => f(b) - f(a))[0];
    if (w && f(w) >= min) out[w.k] = { id, n: f(w), who: id === "fijo" ? crush(w)[0] : null };
  }
  l.filter((p) => !out[p.k]).forEach((p, i) => { out[p.k] = { id: "resto" + (i % 6), n: 0 }; });
  return out;
}
/** Todo lo que necesita la foto de recuerdo de una persona. */
function keepsake(s, me) {
  const l = s.players.filter((p) => ready(s, p)), m = me.stat || {};
  const most = (o) => Object.entries(o || {}).sort((a, b) => b[1] - a[1])[0] || null;
  const fans = most(Object.fromEntries(l.filter((p) => p !== me).map((p) => [p.k, ((p.stat || {}).who || {})[me.k] || 0])));
  const { votes = 0, burn = 0, good = 0, bad = 0, pts = {} } = m;
  return { title: titles(s)[me.k] || null, place: 1 + l.filter((p) => p.score > me.score).length, of: l.length, score: me.score,
    hits: me.hits || 0, fooled: me.fooled || 0, votes, burn, good, bad, pts, crush: most(m.who), fan: fans && fans[1] ? fans : null };
}

/** Apunta lo que saldrá en el resumen de la noche. */
function remember(s, votes, got, top, best) {
  const r = s.round;
  if (r.game === "epoca") {
    for (const v of votes) if (r.owners.includes(v.who)) { const p = s.players.find((x) => x.k === v.k); if (p) p.hits = (p.hits || 0) + 1; }
    return;
  }
  const right = got(r.owner), wrong = votes.length - right;
  const plus = (k, key, n) => { const p = s.players.find((x) => x.k === k); if (p) p[key] = (p[key] || 0) + n; };
  for (const v of votes) if (v.who === r.owner) plus(v.k, "hits", 1);
  if (TEXTS[r.game]) {
    // Engañar: votos que se lleva quien no era.
    for (const k of r.cands) if (k !== r.owner) plus(k, "fooled", got(k));
    const said = textOf(s);
    if (top && said && top > ((s.best[r.game] || {}).n || 0)) s.best[r.game] = { n: top, by: r.owner, who: best[0], text: said.t };
  } else {
    plus(r.owner, "fooled", wrong);
    const song = s.songs.find((x) => x.id === r.song);
    if (song && wrong > ((s.best.song || {}).n || 0)) s.best.song = { n: wrong, of: votes.length, by: r.owner, title: song.title, artist: song.artist, art: song.art };
  }
}
/** Quienes van primeros. */
const leaders = (s) => { const l = s.players.filter((p) => ready(s, p)), m = Math.max(...l.map((p) => p.score)); return l.filter((p) => p.score === m).map((p) => p.k); };

function scoreRound(s) {
  const r = s.round;
  const owner = r.owner, owners = r.owners || [owner], isIt = (v) => owners.includes(v.who);
  const gains = {};
  const add = (k, n) => { if (n) gains[k] = (gains[k] || 0) + n; };
  // El voto del dueño es para disimular: ni cuenta ni puntúa.
  const votes = r.votes.filter((v) => !owners.includes(v.k));
  const got = (k) => votes.filter((v) => v.who === k).length;
  const top = Math.max(...r.cands.map(got));
  const best = r.cands.filter((k) => top && got(k) === top);
  if (TEXTS[r.game]) {
    for (const v of votes) if (v.who === owner) add(v.k, HIT);
    for (const k of best) add(k, WIN);
  } else {
    // Los votos van por orden de llegada: en el rápido cobra más quien acierta antes.
    if (r.game === "epoca") {
      // Los votos van por orden de llegada, y ordenar respeta ese orden en los empates.
      const far = (v) => Math.abs((s.players.find((p) => p.k === v.who) || {}).year - r.year);
      const near = votes.filter((v) => far(v) >= 0).sort((a, b) => far(a) - far(b));
      r.podium = near.slice(0, NEAR.length).map((v) => v.k);
      near.forEach((v, i) => add(v.k, NEAR[i] || (isIt(v) ? LATE : 0)));
    } else if (r.game === "apuesta") for (const v of votes) add(v.k, v.who === owner ? v.bet : 1 - v.bet);
    else votes.filter(isIt).forEach((v, i) => add(v.k, FAST[i] || LATE));
    if (top && !best.some((k) => owners.includes(k))) for (const k of owners) add(k, HIDE);
  }
  for (const p of s.players) {
    // Nadie baja de cero: solo se pierde lo que se tiene.
    if (gains[p.k] < 0) gains[p.k] = Math.max(gains[p.k], -p.score);
    p.score += gains[p.k] || 0;
  }
  remember(s, votes, got, top, best);
  r.gains = gains;
  track(s, votes, isIt);
  s.phase = "reveal";
}

function closeSong(s) {
  if (!s.round) return;
  if (s.round.game === "epoca") { for (const p of s.players) if (s.round.owners.includes(p.k)) p.aged = true; return; }
  if (TEXTS[s.round.game]) {
    const x = textOf(s);
    if (x) x.used = true;
    return;
  }
  const song = s.songs.find((x) => x.id === s.round.song);
  if (song) song.played = true;
}

const dice = (rnd) => { let i = 0; return () => (Array.isArray(rnd) && typeof rnd[i] === "number" ? rnd[i++] : 0); };
const shuffled = (list, roll) => list.map((x) => ({ x, w: roll() })).sort((a, b) => a.w - b.w).map((o) => o.x);

/** Siguiente ronda de canciones o textos. `rnd` y `now` los pone el servidor. */
function nextRound(s, rnd, now, years) {
  const roll = dice(rnd);
  const game = s.game;
  const items = todo(s, game);
  if (!items.length) return "No queda nada por salir en este juego";
  const people = s.players.filter((p) => ready(s, p));
  if (people.length < 4) return "Hacen falta al menos 4 personas listas";
  const notSame = items.filter((x) => !s.round || x.by !== s.round.owner);
  const from = notSame.length ? notSame : items;
  // Al azar entre todo lo que queda: si saliera uno por persona, los últimos se sabrían por descarte.
  const it = from[Math.floor(roll() * from.length)];
  s.battle = null;
  s.rounds++;
  s.count[game] = (s.count[game] || 0) + 1;
  if (game === "epoca") {
    const { year } = people.find((p) => p.k === it.by);
    const { facts: clues, song: tune } = (years || {})[year] || { facts: [], song: { title: "", artist: "", track: 0 } };
    const owners = people.filter((p) => p.year === year).map((p) => p.k);
    s.round = { game, owner: it.by, owners, year, clues, tune, song: null, cands: people.map((p) => p.k), claim: [], votes: [], gains: null, play: 1, at: now + T.count };
    s.phase = "vote";
    s.due = now + T.count + T.clues;
    return s;
  }
  if (!TEXTS[game]) {
    s.round = { game, owner: it.by, song: it.song, cands: people.map((p) => p.k), claim: [], votes: [], gains: null, play: 1, at: now + T.count };
    s.phase = "vote";
    s.due = now + T.count + (game === "apuesta" ? T.song : T.fast);
    return s;
  }
  const mates = people.filter((p) => p.k !== it.by)
    .map((p) => ({ k: p.k, w: (p.seen || 0) + roll() * 0.9 }))
    .sort((a, b) => a.w - b.w).slice(0, 2).map((x) => x.k);
  const cands = shuffled([it.by, ...mates], roll);
  for (const p of s.players) if (cands.includes(p.k)) p.seen = (p.seen || 0) + 1;
  s.round = { game, owner: it.by, nth: it.nth, song: null, cands, claim: cands, votes: [], gains: null, play: 1 };
  s.phase = "stage";
  return s;
}

// ── batalla ──
/** Equipos al azar con todos los que tienen móvil, y un portavoz por equipo. */
function makeTeams(s, n, roll) {
  const people = s.players.filter((p) => p.pid);
  if (people.length < 4) return "Hacen falta al menos 4 personas";
  for (const p of s.players) p.team = null;
  // Ya van barajados: el primero de cada equipo es su portavoz.
  const mixed = shuffled(people, roll);
  mixed.forEach((p, i) => { p.team = i % n; });
  s.teams = Array.from({ length: n }, (_, i) => ({ score: 0, cap: mixed[i].k }));
  s.battle = null;
  s.round = null;
  s.phase = "battle";
  return s;
}
function nextHit(s, a) {
  const l = Array.isArray(a.hits) ? a.hits : [];
  // Las que ya han sonado no vuelven, ni en otra partida, hasta que suenen todas; luego, la más antigua.
  const song = l.find((h) => !s.heard.includes(h.id)) || [...l].sort((x, y) => s.heard.lastIndexOf(x.id) - s.heard.lastIndexOf(y.id))[0];
  if (!song) return "No hay éxitos que poner";
  s.heard = [...s.heard.filter((x) => x !== song.id), song.id].slice(-600);
  s.battle = { song, step: "play", buzz: null, won: null, play: 1, at: a.now + T.count };
  s.due = s.battle.at + T.hit;
  s.phase = "battle";
  s.rounds++;
  s.count.batalla = (s.count.batalla || 0) + 1;
  return s;
}

function verdict(s, good) {
  const b = s.battle;
  b.good = good;
  b.won = b.buzz;
  const n = good ? GOOD : BAD;
  s.teams[b.buzz].score += n;
  for (const p of s.players) {
    if (p.team !== b.buzz) continue;
    p.score = Math.max(0, p.score + n);
    const m = statOf(p);
    m.pts.batalla = (m.pts.batalla || 0) + n;
    if (p.k === s.teams[b.buzz].cap) m[good ? "good" : "bad"]++;
  }
}
function step(s, name, now) {
  s.battle.step = name;
  s.due = name === "sing" ? now + T.sing : null;
}

/** Marcador y juegos, como al principio. */
function zero(s) {
  s.players.forEach((p) => { p.score = START; p.team = null; p.seen = 0; p.hits = p.fooled = 0; delete p.stat; });
  Object.assign(s, { teams: [], battle: null, round: null, rounds: 0, game: GAMES[0], open: null, done: [], count: {}, best: {}, dance: null, page: 0, phase: "lobby" });
}

function reduce(prev, pid, a) {
  const s = decide(prev, pid, a);
  if (typeof s === "string") return s;
  const now = typeof a.now === "number" ? a.now : 0;
  // El reloj solo corre mientras hay algo que contestar: pasar a la siguiente es cosa de quien organiza.
  const open = (s.phase === "vote" && !TEXTS[s.round.game]) || (s.phase === "battle" && s.battle && s.battle.won === null && s.battle.step !== "check");
  if (!open) s.due = null;
  return s;
}

function decide(prev, pid, a) {
  if (!a || typeof a !== "object") return "Acción no válida";
  const s = fresh(prev);
  const me = s.players.find((p) => p.pid === pid);
  const isHost = hosting(s, pid);
  const byK = (k) => s.players.find((p) => p.k === k);
  const now = typeof a.now === "number" ? a.now : 0;
  const testing = s.phase === "battle" && !!s.battle && s.battle.won === null;
  const live = s.phase === "stage" || s.phase === "vote" || testing;
  const newPlayer = (name, owner) => {
    const p = { k: "p" + ++s.n, pid: owner, name, score: START, code: null, photo: 0, gen: "joven", team: null, seen: 0 };
    // Quien llega tarde entra en el equipo con menos gente.
    if (s.teams.length) {
      const size = (i) => s.players.filter((x) => x.team === i).length;
      p.team = s.teams.reduce((best, _, i) => (size(i) < size(best) ? i : best), 0);
    }
    s.players.push(p);
  };
  const nameError = (name, self) => {
    if (!name) return "Escribe tu nombre";
    if (s.players.some((p) => p !== self && norm(p.name) === norm(name))) return "Ese nombre ya está cogido";
    return null;
  };

  switch (a.t) {
    // ── el reloj del servidor ──
    case "timeup": {
      if (a.server !== true || !s.due || now < s.due - 100) return "Aún no";
      if (s.phase === "vote") scoreRound(s);
      else if (s.battle.step === "play") s.battle.won = -1;
      else step(s, "check", now);
      return s;
    }
    // ── cualquiera ──
    case "host": {
      const pin = text(a.pin, 12);
      if (pin.length < 4) return "El PIN necesita al menos 4 cifras";
      if (s.host && pin !== s.pin) return "Ese PIN no es el del organizador";
      if (!s.host) s.host = pid;
      if (!hosting(s, pid)) s.hosts = [...s.hosts, pid].slice(-6);
      s.pin = pin;
      return s;
    }
    case "name": {
      const name = text(a.name, 20);
      const err = nameError(name, me);
      if (err) return err;
      if (me) me.name = name;
      else {
        if (s.players.length >= 60) return "Ya no cabe nadie más";
        newPlayer(name, pid);
      }
      return s;
    }
    case "claim": {
      const p = byK(a.k);
      if (!p) return "Ese nombre ya no está";
      if (me) return "Este móvil ya tiene jugador";
      if (p.pid) return "Ese nombre ya lo ha cogido otra persona";
      p.pid = pid;
      p.code = null;
      return s;
    }
    case "take": {
      const code = text(a.code, 8);
      const p = code && s.players.find((x) => x.code === code);
      if (!p) return "Ese código no vale";
      if (me && me !== p) {
        // Quien se perdió y se apuntó otra vez de cero: ese jugador vacío sobra.
        if (s.songs.some((x) => x.by === me.k)) return "Este móvil ya tiene jugador";
        if (s.round || s.battle) me.pid = null;
        else s.players = s.players.filter((x) => x !== me);
      }
      p.pid = pid;
      p.code = null;
      return s;
    }
    // ── jugadores ──
    case "photo": {
      const p = byK(a.k);
      if (!p || !(isHost || p === me)) return "Esa foto no es tuya";
      p.photo = ++s.n;
      return s;
    }
    case "song": {
      if (!me) return "Primero pon tu nombre";
      if (!KINDS.includes(a.kind)) return "No válido";
      const title = text(a.title, 100);
      if (!title) return "Escribe la canción";
      const old = songOf(s, me.k, a.kind);
      if (old && (old.played || (s.round && s.round.song === old.id))) return "Esa canción ya ha sonado";
      const artist = text(a.artist, 80);
      if (s.songs.some((x) => x.by === me.k && x !== old && norm(x.title + x.artist) === norm(title + artist))) return "Esa ya la has elegido. Pon otra distinta";
      s.songs = s.songs.filter((x) => x !== old);
      s.songs.push({ id: "s" + ++s.n, by: me.k, kind: a.kind, title, artist, preview: url(a.preview, PREVIEW), art: url(a.art, ART), played: false });
      return s;
    }
    case "text": {
      if (!me) return "Primero pon tu nombre";
      const x = Object.keys(TEXTS).includes(a.kind) ? TEXTS[a.kind] : null;
      if (!x) return "No válido";
      const nth = a.nth === undefined ? me[x.field].length : a.nth;
      if (!Number.isInteger(nth) || nth < 0 || nth >= EACH || nth > me[x.field].length) return "No válido";
      if (locked(s, me, a.kind, nth)) return "Eso ya ha salido";
      const said = text(a.text, 300);
      if (said.length < x.min) return "Cuéntalo con un poco más de detalle";
      if (me[x.field].some((o, i) => i !== nth && norm(o.t) === norm(said))) return "Ese ya lo has puesto: cuenta otro";
      me[x.field][nth] = { t: said, used: false };
      return s;
    }
    case "born": {
      if (!me) return "Primero pon tu nombre";
      if (!Number.isInteger(a.year) || a.year < BORN[0] || a.year > BORN[1]) return `Pon un año entre ${BORN[0]} y ${BORN[1]}`;
      if (me.aged || (s.round && s.round.game === "epoca")) return "Eso ya ha salido";
      me.year = a.year;
      return s;
    }
    // Juego de saltar mientras se espera: solo cuenta para su propio ranking.
    case "jump":
      if (!me || !full(s, me)) return "Antes termina de rellenar lo tuyo";
      if (!Number.isInteger(a.n) || a.n < 1 || a.n > 99999) return "No válido";
      if (a.n > (me.jump || 0)) me.jump = a.n;
      return s;
    case "vote": {
      if (!me || s.phase !== "vote") return "La votación está cerrada";
      const r = s.round;
      if (TEXTS[r.game] ? r.cands.includes(me.k) : a.who === me.k) return "No puedes votarte";
      if (r.at && now < r.at) return "Espera a que suene";
      if (!ready(s, me)) return "Termina antes tu foto y tus canciones";
      if (!r.cands.includes(a.who)) return "No puedes votar a esa persona";
      r.votes = r.votes.filter((v) => v.k !== me.k);
      const bet = r.game !== "apuesta" ? 0 : [1, 2, 3].includes(a.bet) ? a.bet : 1;
      r.votes.push({ k: me.k, who: a.who, bet });
      if (voters(s).every((p) => r.votes.some((v) => v.k === p.k))) scoreRound(s);
      return s;
    }
    case "dance": {
      // Quien gana elige lo que baila quien ha quedado último.
      if (s.phase !== "end" || !me || !leaders(s).includes(me.k)) return "Eso lo elige quien ha ganado";
      const title = text(a.title, 100);
      if (!title) return "Escribe la canción";
      s.dance = { title, artist: text(a.artist, 80), preview: url(a.preview, PREVIEW), art: url(a.art, ART), by: me.k };
      s.page = 0;
      return s;
    }
    case "buzz": {
      const b = s.battle;
      const team = me ? s.teams.findIndex((x) => x.cap === me.k) : -1;
      if (!testing || team < 0) return "Solo puede parar la canción un portavoz";
      if (now < b.at) return "Espera a que suene";
      if (b.buzz !== null) return "Se te han adelantado";
      b.buzz = team;
      step(s, "sing", now);
      return s;
    }
    case "sung": {
      const b = s.battle;
      if (!testing || b.step !== "sing") return "Aún no toca";
      if (!isHost && !(me && s.teams[b.buzz].cap === me.k)) return "Eso lo dice el portavoz";
      step(s, "check", now);
      return s;
    }
  }

  // ── solo quien organiza ──
  if (!isHost) return "Eso solo lo puede hacer quien organiza";
  switch (a.t) {
    case "next": {
      if (live) return "Termina antes lo que está en marcha";
      closeSong(s);
      if (s.phase === "intro") return s.game === "batalla" ? makeTeams(s, 3, dice(a.rnd)) : nextRound(s, a.rnd, now, a.years);
      // Cada juego se presenta antes de su primera ronda.
      if (s.open !== s.game || (s.phase === "lobby" && !s.count[s.game])) return leftIn(s, s.game) ? intro(s) : advance(s);
      if (!leftIn(s, s.game)) return advance(s);
      if (s.game !== "batalla") return nextRound(s, a.rnd, now, a.years);
      if (!s.teams.length) return makeTeams(s, 3, dice(a.rnd));
      if (s.phase !== "battle") { s.round = null; s.battle = null; s.phase = "battle"; return s; }
      return nextHit(s, a);
    }
    case "leave":
      if (live) return "Termina antes lo que está en marcha";
      closeSong(s);
      return advance(s);
    case "teams":
      if (live) return "Termina antes lo que está en marcha";
      if (![2, 3].includes(a.n)) return "No válido";
      closeSong(s);
      return makeTeams(s, a.n, dice(a.rnd));
    case "game":
      if (live) return "Termina antes la ronda que está en marcha";
      if (!GAMES.includes(a.game)) return "No válido";
      closeSong(s);
      // El que se deja a medias cuenta como jugado; volver a uno terminado le da rondas nuevas.
      if (a.game !== s.game && s.count[s.game]) s.done = [...s.done.filter((x) => x !== s.game), s.game];
      if (s.done.includes(a.game) || !leftIn(s, a.game)) s.count[a.game] = 0;
      if (!leftIn(s, a.game) && s.players.filter((p) => ready(s, p)).length >= 4) return "No queda nada por salir en ese juego";
      s.done = s.done.filter((x) => x !== a.game);
      s.game = a.game;
      s.open = null;
      if (s.phase !== "lobby") { s.round = null; s.battle = null; s.phase = "lobby"; }
      return s;
    case "tovote":
      if (s.phase !== "stage") return "Ahora no toca votar";
      s.phase = "vote";
      return s;
    case "reveal":
      if (s.phase !== "vote") return "No hay votación abierta";
      scoreRound(s);
      return s;
    case "replay":
      if (!live) return "No está sonando nada";
      if (testing) {
        if (s.battle.buzz !== null) return "Ya la han parado";
        s.battle.play++;
        s.battle.at = now;
        s.due = now + T.hit;
      }
      else s.round.play++;
      return s;
    case "skip":
      if (!live) return "No está sonando nada";
      if (testing) { s.battle.won = -1; return s; }
      closeSong(s);
      s.phase = "lobby";
      s.round = null;
      return s;
    // Cuántas canciones tiene la batalla. Se puede cambiar también a mitad.
    case "size":
      if (!Number.isInteger(a.n) || a.n < SIZE[0] || a.n > SIZE[1]) return `Elige entre ${SIZE[0]} y ${SIZE[1]} canciones`;
      s.size = a.n;
      return s;
    case "music":
      s.music = s.music === "tele" ? "dj" : "tele";
      return s;
    case "lobby":
      if (live) return "Termina antes la canción que está sonando";
      closeSong(s);
      s.round = null;
      s.battle = null;
      s.phase = "lobby";
      return s;
    case "end":
      if (live) return "Termina antes la canción que está sonando";
      closeSong(s);
      s.round = null;
      s.battle = null;
      s.phase = "end";
      s.dance = null;
      s.page = 0;
      return s;
    case "page":
      if (s.phase !== "end") return "La partida no ha terminado";
      s.page = s.page ? 0 : 1;
      return s;
    case "add": {
      const name = text(a.name, 20);
      const err = nameError(name);
      if (err) return err;
      if (s.players.length >= 60) return "Ya no cabe nadie más";
      newPlayer(name, null);
      return s;
    }
    case "points": {
      const p = byK(a.k);
      if (!p || (a.d !== 1 && a.d !== -1)) return "No válido";
      p.score = Math.max(0, p.score + a.d);
      return s;
    }
    case "code": {
      const p = byK(a.k);
      const code = text(a.code, 8);
      if (!p || !/^\d{4}$/.test(code)) return "No válido";
      if (s.players.some((x) => x !== p && x.code === code)) return "Prueba otra vez";
      p.code = code;
      return s;
    }
    case "kick": {
      const p = byK(a.k);
      if (!p) return "No válido";
      if (s.round || s.battle) return "Vuelve antes a la sala de espera";
      s.players = s.players.filter((x) => x !== p);
      s.songs = s.songs.filter((x) => x.by !== p.k);
      return s;
    }
    case "judge": {
      if (!testing || s.battle.buzz === null) return "Nadie ha parado la canción";
      verdict(s, a.good === true);
      return s;
    }
    case "cap": {
      const p = byK(a.k);
      if (!p || p.team === null || !s.teams[p.team]) return "No está en ningún equipo";
      if (testing) return "Espera a que acabe esta canción";
      s.teams[p.team].cap = p.k;
      return s;
    }
    // ── otra noche ──
    // Tras una prueba: todo a cero, pero sin perder lo que ha escrito cada uno.
    case "restart":
      if (live) return "Termina antes lo que está en marcha";
      zero(s);
      s.players.forEach((p) => { p.aged = false; for (const x of Object.values(TEXTS)) for (const o of p[x.field]) o.used = false; });
      s.songs.forEach((x) => { x.played = false; });
      return s;
    case "again":
      zero(s);
      s.players.forEach((p) => { p.story = []; p.hate = []; p.aged = false; p.jump = 0; });
      s.songs = [];
      return s;
    case "wipe":
      return { ...setup(), host: s.host, hosts: s.hosts, pin: s.pin, n: s.n, heard: s.heard };
  }
  return "Acción no válida";
}

export function validateAction(state, playerId, action) {
  const r = reduce(state, playerId, action);
  return typeof r === "string" ? { ok: false, error: r } : { ok: true };
}

export function applyAction(state, playerId, action) {
  const r = reduce(state, playerId, action);
  return typeof r === "string" ? state : r;
}

export function isGameOver() {
  return { over: false };
}

/** Quién se lleva un premio del resumen: { n, who } o null. */
function prize(s, key) {
  const n = Math.max(0, ...s.players.map((p) => p[key] || 0));
  return n ? { n, who: s.players.filter((p) => p[key] === n).map((p) => p.k) } : null;
}
/** El título no sale hasta el final, para que nadie lo busque. */
function battleView(s) {
  const b = s.battle;
  if (!b) return null;
  const done = b.won !== null, h = b.song;
  return {
    step: b.step, buzz: b.buzz, won: b.won, good: !!b.good, play: b.play, era: h.era, track: h.track,
    song: done ? { title: h.title, artist: h.artist, art: "" } : null,
  };
}

/**
 * Los secretos (dueño, título, votos ajenos) no salen hasta descubrirlos. Quien
 * organiza también juega, así que tampoco los recibe: solo el título, y solo si
 * ha elegido poner él la música o la canción no tiene audio.
 */
export function viewFor(prev, pid) {
  const s = fresh(prev);
  const me = s.players.find((p) => p.pid === pid);
  const isHost = hosting(s, pid);
  const r = s.round;
  const tale = r ? TEXTS[r.game] : null;
  const song = r && !tale ? s.songs.find((x) => x.id === r.song) : null;
  const owner = r && s.players.find((p) => p.k === r.owner);
  const epoch = !!r && r.game === "epoca", whose = r ? r.owners || [r.owner] : [];
  const alive = !!owner && (epoch || !!tale || !!song);
  const onStage = !!(tale && me && r.cands.includes(me.k));
  const open = s.phase === "reveal";
  const card = (x) => ({ title: x.title, artist: x.artist, art: x.art });
  return {
    phase: s.phase,
    hasHost: !!s.host,
    isHost,
    music: s.music,
    rounds: s.rounds,
    ver: VER,
    // Qué juegos vienen solo lo sabe quien organiza: al rellenar no se cuenta para qué es.
    ...(isHost ? { size: s.size || HITS, game: s.game, then: upNext(s) || null, plan: GAMES.map((g) => ({ g, n: Math.max(s.count[g] || 0, quota(s, g)), c: s.count[g] || 0, done: s.done.includes(g) || (!!s.count[g] && !leftIn(s, g)) })) } : {}),
    intro: s.phase === "intro" ? { game: s.game, at: s.done.length + 1, of: GAMES.length, rounds: leftIn(s, s.game) } : null,
    // En el último juego la clasificación se esconde hasta el final.
    last: !upNext(s) && s.phase !== "end",
    due: s.due,
    ...(s.phase === "end" ? { end: {
      page: s.page, dance: s.dance, winners: leaders(s), best: s.best,
      mine: me && ready(s, me) ? keepsake(s, me) : null,
      liar: prize(s, "fooled"), eye: prize(s, "hits"),
    } } : {}),
    left: leftIn(s, s.game),
    // Listo del todo; `canPlay` son quienes ya pueden jugar aunque les falte algún texto.
    readyCount: s.players.filter((p) => full(s, p)).length,
    canPlay: s.players.filter((p) => ready(s, p)).length,
    teams: s.teams,
    battle: battleView(s),
    me: me ? { k: me.k, year: me.year || null, aged: !!me.aged || (epoch && whose.includes(me.k)), name: me.name, score: me.score, team: me.team, photo: me.photo, ready: ready(s, me), texts: Object.fromEntries(Object.entries(TEXTS).map(([g, x]) => [g, me[x.field].map((o, i) => ({ text: o.t, locked: locked(s, me, g, i) }))])) } : null,
    mySongs: me
      ? Object.fromEntries(KINDS.map((kind) => {
          const x = songOf(s, me.k, kind);
          return [kind, x ? { ...card(x), locked: x.played || !!(song && song.id === x.id) } : null];
        }))
      : null,
    players: s.players.map((p) => ({
      k: p.k, name: p.name, score: p.score, photo: p.photo || 0, jump: p.jump || 0, phone: !!p.pid, gen: p.gen, team: p.team,
      songs: s.songs.filter((x) => x.by === p.k).length,
      ready: full(s, p),
      texts: Object.values(TEXTS).reduce((n, x) => n + p[x.field].length, 0),
      done: ready(s, p),
      born: !!p.year,
      voted: !!(r && r.votes.some((v) => v.k === p.k)),
      ...(isHost ? { code: p.code } : {}),
    })),
    round: r && alive
      ? {
          // Qué dirá cada uno (`claim`, `fmt`) no sale hasta el final: se enteran cuando hablan.
          game: r.game || "canciones",
          text: tale ? (textOf(s) || {}).t || "" : "",
          cands: r.cands, play: r.play,
          preview: song ? song.preview : "",
          voters: voters(s).map((p) => p.k),
          votes: r.votes.length,
          // En los textos las caras aparecen según votan; en las canciones, al descubrir.
          tally: s.phase === "reveal" || ((tale || epoch) && s.phase === "vote") ? r.votes : [],
          mine: (me && r.votes.find((v) => v.k === me.k) || {}).who || null,
          bet: (me && r.votes.find((v) => v.k === me.k) || {}).bet || 0,
          own: !!me && !tale && whose.includes(me.k),
          ...(epoch ? { clues: r.clues, tune: r.tune } : {}),
          role: onStage ? { owner: r.owner === me.k, claim: r.claim.includes(me.k), song: song ? card(song) : null } : null,
          cue: song && isHost && (s.music === "dj" || !song.preview) ? card(song) : null,
          reveal: open
            ? { by: r.owner, claim: r.claim, ...(epoch ? { all: whose, year: r.year, podium: r.podium || [] } : {}), song: song ? card(song) : null, gains: r.gains, right: r.votes.filter((v) => whose.includes(v.who) && !whose.includes(v.k)).map((v) => v.k) }
            : null,
        }
      : null,
  };
}
