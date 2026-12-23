/**
 * La Canción Secreta — reglas puras.
 *
 * Cada persona pone su nombre, su foto y dos canciones:
 *   "verdad": cuando suene tendrá que defender que es suya.
 *   "oculta": cuando suene tendrá que hacer ver que NO es suya.
 *
 * Además escribe una anécdota. Al rellenar no se le explica para qué es nada.
 *
 * Quien organiza elige el juego (`game`):
 *   "canciones": suena una canción y hay que saber de quién es.
 *   "anecdotas": se lee una anécdota y tres personas la cuentan como suya.
 *
 * En "canciones" se elige canción y tres personas. Dos formatos:
 *   "tres": las tres dicen que es suya; una dice la verdad.
 *   "uno":  una dice que es suya y dos que no. Puede mentir la primera
 *           (el dueño está escondido entre las otras) o decir la verdad.
 *
 * `reduce` es la única función que decide: devuelve un texto de error o el
 * estado nuevo. validateAction y applyAction son dos lecturas de lo mismo.
 */
export const meta = { game: "La Canción Secreta", minPlayers: 1, maxPlayers: 100 };

/** Pruebas de la batalla: puntos y si se responde con el pulsador. */
export const TESTS = { tres: { pts: 3, buzz: true }, mezcla: { pts: 3, buzz: true }, letra: { pts: 2, buzz: false }, baile: { pts: 2, buzz: false } };
export const KINDS = ["verdad", "oculta"];
export const GAMES = ["canciones", "anecdotas"];
/** Cambia con cada versión de las pantallas: las que se queden viejas se recargan. */
export const VER = 11;
const HIT = 2;
const MAX_FOOL = 3;

export function setup() {
  return { host: null, pin: null, n: 0, players: [], songs: [], phase: "lobby", round: null, teams: [], battle: null, music: "tele", rounds: 0, game: "canciones" };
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
  if (s.round && !s.round.owner) s.round.owner = (s.songs.find((x) => x.id === s.round.song) || {}).by;
  if (s.round && !(s.round.claim && s.round.owner)) { s.round = null; s.phase = "lobby"; }
  if (!["lobby", "stage", "vote", "reveal", "battle", "end"].includes(s.phase)) s.phase = "lobby";
  return s;
}

const songOf = (s, k, kind) => s.songs.find((x) => x.by === k && x.kind === kind);
/** Listo = móvil, foto y sus dos canciones. */
const ready = (s, p) => !!p.pid && !!p.photo && KINDS.every((kind) => songOf(s, p.k, kind));
const voters = (s) => s.players.filter((p) => ready(s, p) && !s.round.cands.includes(p.k));
const pending = (s) => s.songs.filter((x) => !x.played && s.players.some((p) => p.k === x.by && ready(s, p)));
const tales = (s) => s.players.filter((p) => ready(s, p) && p.story && !p.told);
const left = (s) => (s.game === "anecdotas" ? tales(s) : pending(s)).length;

function scoreRound(s) {
  const r = s.round;
  const owner = r.owner;
  const gains = {};
  const add = (k, n) => { if (n) gains[k] = (gains[k] || 0) + n; };
  const got = (k) => r.votes.filter((v) => v.who === k).length;
  const tale = r.game === "anecdotas";
  for (const v of r.votes) if (v.who === owner) add(v.k, tale ? 1 : HIT);
  if (tale) {
    // Gana quien más votos saca: 2 si la anécdota es suya, 3 si ha colado.
    const top = Math.max(...r.cands.map(got));
    for (const k of r.cands) if (top && got(k) === top) add(k, k === owner ? 2 : 3);
  } else for (const k of r.cands) {
    // El dueño que disimula gana cuando fallan; los demás, cuando les votan.
    const hiding = k === owner && !r.claim.includes(k);
    add(k, Math.min(MAX_FOOL, hiding ? r.votes.length - got(k) : got(k)));
  }
  for (const p of s.players) p.score += gains[p.k] || 0;
  r.gains = gains;
  s.phase = "reveal";
}

function closeSong(s) {
  if (!s.round) return;
  if (s.round.game === "anecdotas") {
    const p = s.players.find((x) => x.k === s.round.owner);
    if (p) p.told = true;
    return;
  }
  const song = s.songs.find((x) => x.id === s.round.song);
  if (song) song.played = true;
}

/** Elige canción, formato y las tres personas. `rnd` lo pone el servidor. */
function nextRound(s, rnd) {
  let i = 0;
  const roll = () => (Array.isArray(rnd) && typeof rnd[i] === "number" ? rnd[i++] : 0);
  const tale = s.game === "anecdotas";
  const todo = tale ? tales(s).map((p) => ({ by: p.k, kind: "verdad" })) : pending(s);
  if (!todo.length) return tale ? "No quedan anécdotas por contar" : "No quedan canciones por sonar";
  const people = s.players.filter((p) => ready(s, p));
  if (people.length < 4) return "Hacen falta al menos 4 personas listas";
  const notSame = todo.filter((x) => !s.round || x.by !== s.round.owner);
  const pool = notSame.length ? notSame : todo;
  const song = pool[Math.floor(roll() * pool.length)];
  // Salen antes quienes menos han salido, y a igualdad, por sorteo.
  const mates = people.filter((p) => p.k !== song.by)
    .map((p) => ({ k: p.k, w: (p.seen || 0) + roll() * 0.9 }))
    .sort((a, b) => a.w - b.w).slice(0, 2).map((x) => x.k);
  const fmt = tale || (song.kind === "verdad" && roll() < 0.5) ? "tres" : "uno";
  const cands = [song.by, ...mates].map((k) => ({ k, w: roll() })).sort((a, b) => a.w - b.w).map((x) => x.k);
  const claim = fmt === "tres" ? cands : [song.kind === "verdad" ? song.by : mates[0]];
  for (const p of s.players) if (cands.includes(p.k)) p.seen = (p.seen || 0) + 1;
  s.round = { game: s.game, owner: song.by, song: song.id || null, fmt, cands, claim, votes: [], gains: null, play: 1 };
  s.battle = null;
  s.phase = "stage";
  s.rounds++;
  return s;
}

function reduce(prev, pid, a) {
  if (!a || typeof a !== "object") return "Acción no válida";
  const s = fresh(prev);
  const me = s.players.find((p) => p.pid === pid);
  const isHost = s.host === pid;
  const byK = (k) => s.players.find((p) => p.k === k);
  const live = s.phase === "stage" || s.phase === "vote";
  const newPlayer = (name, owner) => {
    const p = { k: "p" + ++s.n, pid: owner, name, score: 0, code: null, photo: 0, gen: "joven", team: null, seen: 0 };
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
    // ── cualquiera ──
    case "host": {
      const pin = text(a.pin, 12);
      if (pin.length < 4) return "El PIN necesita al menos 4 cifras";
      if (s.host && pin !== s.pin) return "Ese PIN no es el del organizador";
      s.host = pid;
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
      if (me && me !== p) return "Este móvil ya tiene jugador";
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
    case "story": {
      if (!me) return "Primero pon tu nombre";
      if (me.told || (s.round && s.round.game === "anecdotas" && s.round.owner === me.k)) return "Tu anécdota ya ha salido";
      const story = text(a.text, 300);
      if (story.length < 20) return "Cuéntalo con un poco más de detalle";
      me.story = story;
      return s;
    }
    case "vote": {
      if (!me || s.phase !== "vote") return "La votación está cerrada";
      const r = s.round;
      if (r.cands.includes(me.k)) return "En esta ronda te toca salir";
      if (!ready(s, me)) return "Termina antes tu foto y tus canciones";
      if (!r.cands.includes(a.who)) return "No puedes votar a esa persona";
      r.votes = r.votes.filter((v) => v.k !== me.k);
      r.votes.push({ k: me.k, who: a.who });
      if (voters(s).every((p) => r.votes.some((v) => v.k === p.k))) scoreRound(s);
      return s;
    }
    case "buzz": {
      const b = s.battle;
      if (!me || s.phase !== "battle" || !b || !TESTS[b.test].buzz) return "Ahora no hay pulsador";
      if (b.won !== null || b.buzz) return "Se te han adelantado";
      if (me.team === null || b.out.includes(me.team)) return "Tu equipo ya ha fallado esta";
      b.buzz = me.k;
      return s;
    }
  }

  // ── solo quien organiza ──
  if (!isHost) return "Eso solo lo puede hacer quien organiza";
  switch (a.t) {
    case "next": {
      if (live) return "Termina antes la canción que está sonando";
      closeSong(s);
      return nextRound(s, a.rnd);
    }
    case "game":
      if (live) return "Termina antes la ronda que está en marcha";
      if (!GAMES.includes(a.game)) return "No válido";
      s.game = a.game;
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
      if (!live) return "No está sonando ninguna canción";
      s.round.play++;
      return s;
    case "skip":
      if (!live) return "No está sonando ninguna canción";
      closeSong(s);
      s.phase = "lobby";
      s.round = null;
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
      return s;
    case "add": {
      const name = text(a.name, 20);
      const err = nameError(name);
      if (err) return err;
      if (s.players.length >= 60) return "Ya no cabe nadie más";
      newPlayer(name, null);
      return s;
    }
    case "gen": {
      const p = byK(a.k);
      if (!p) return "No válido";
      p.gen = p.gen === "mayor" ? "joven" : "mayor";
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
    // ── batalla de generaciones ──
    case "teams": {
      if (live) return "Termina antes la canción que está sonando";
      const n = a.of && a.of.length;
      if (![2, 3].includes(a.n) || n !== s.players.length || n < a.n) return "No hay gente suficiente para esos equipos";
      for (const p of s.players) {
        const x = a.of.find((o) => o && o.k === p.k);
        if (!x || !Number.isInteger(x.team) || x.team < 0 || x.team >= a.n) return "No válido";
        p.team = x.team;
      }
      closeSong(s);
      s.teams = Array.from({ length: a.n }, () => ({ score: 0 }));
      s.battle = null;
      s.round = null;
      s.phase = "battle";
      return s;
    }
    case "test": {
      if (live) return "Termina antes la canción que está sonando";
      if (!s.teams.length) return "Haz antes los equipos";
      if (!Object.keys(TESTS).includes(a.test)) return "No válido";
      closeSong(s);
      s.battle = { test: a.test, buzz: null, out: [], won: null };
      s.round = null;
      s.phase = "battle";
      return s;
    }
    case "wrong": {
      const b = s.battle;
      const p = b && b.buzz && byK(b.buzz);
      if (!p || b.won !== null) return "Nadie ha pulsado";
      b.out.push(p.team);
      b.buzz = null;
      if (b.out.length >= s.teams.length) b.won = -1;
      return s;
    }
    case "win": {
      const b = s.battle;
      if (!b || b.won !== null || !Number.isInteger(a.team) || !s.teams[a.team]) return "No válido";
      s.teams[a.team].score += TESTS[b.test].pts;
      b.won = a.team;
      return s;
    }
    // ── otra noche ──
    case "again":
      s.players.forEach((p) => { p.score = 0; p.team = null; p.seen = 0; p.story = ""; p.told = false; });
      s.songs = [];
      s.teams = [];
      s.battle = null;
      s.round = null;
      s.rounds = 0;
      s.phase = "lobby";
      return s;
    case "wipe":
      return { ...setup(), host: s.host, pin: s.pin, n: s.n };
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

/**
 * Los secretos (dueño, título, votos ajenos) no salen hasta descubrirlos. Quien
 * organiza también juega, así que tampoco los recibe: solo el título, y solo si
 * ha elegido poner él la música o la canción no tiene audio.
 */
export function viewFor(prev, pid) {
  const s = fresh(prev);
  const me = s.players.find((p) => p.pid === pid);
  const isHost = s.host === pid;
  const r = s.round;
  const tale = !!r && r.game === "anecdotas";
  const song = r && !tale ? s.songs.find((x) => x.id === r.song) : null;
  const owner = r && s.players.find((p) => p.k === r.owner);
  const alive = !!owner && (tale || !!song);
  const onStage = !!(r && me && r.cands.includes(me.k));
  const open = s.phase === "reveal";
  const card = (x) => ({ title: x.title, artist: x.artist, art: x.art });
  return {
    phase: s.phase,
    hasHost: !!s.host,
    isHost,
    music: s.music,
    rounds: s.rounds,
    ver: VER,
    ...(isHost ? { game: s.game } : {}),
    left: left(s) - (r && r.game === s.game && (tale ? owner && !owner.told : song && !song.played) ? 1 : 0),
    // Listo del todo; `canPlay` son quienes ya pueden jugar aunque falte su anécdota.
    readyCount: s.players.filter((p) => ready(s, p) && p.story).length,
    canPlay: s.players.filter((p) => ready(s, p)).length,
    teams: s.teams,
    battle: s.battle,
    me: me ? { k: me.k, name: me.name, score: me.score, team: me.team, photo: me.photo, ready: ready(s, me), story: me.story ? { text: me.story, locked: !!me.told || (tale && r.owner === me.k) } : null } : null,
    mySongs: me
      ? Object.fromEntries(KINDS.map((kind) => {
          const x = songOf(s, me.k, kind);
          return [kind, x ? { ...card(x), locked: x.played || !!(song && song.id === x.id) } : null];
        }))
      : null,
    players: s.players.map((p) => ({
      k: p.k, name: p.name, score: p.score, photo: p.photo || 0, phone: !!p.pid, gen: p.gen, team: p.team,
      songs: s.songs.filter((x) => x.by === p.k).length,
      ready: ready(s, p) && !!p.story,
      done: ready(s, p),
      voted: !!(r && r.votes.some((v) => v.k === p.k)),
      ...(isHost ? { code: p.code } : {}),
    })),
    round: r && alive
      ? {
          // Qué dirá cada uno (`claim`, `fmt`) no sale hasta el final: se enteran cuando hablan.
          game: tale ? "anecdotas" : "canciones",
          text: tale ? owner.story : "",
          cands: r.cands, play: r.play,
          preview: song ? song.preview : "",
          voters: voters(s).map((p) => p.k),
          votes: r.votes.length,
          // Las caras van apareciendo en la tele debajo de quien han votado.
          tally: s.phase === "stage" ? [] : r.votes,
          mine: (me && r.votes.find((v) => v.k === me.k) || {}).who || null,
          role: onStage ? { owner: r.owner === me.k, claim: r.claim.includes(me.k), song: song ? card(song) : null } : null,
          cue: song && isHost && (s.music === "dj" || !song.preview) ? card(song) : null,
          reveal: open
            ? { by: r.owner, claim: r.claim, song: song ? card(song) : null, gains: r.gains, right: r.votes.filter((v) => v.who === r.owner).map((v) => v.k) }
            : null,
        }
      : null,
  };
}
