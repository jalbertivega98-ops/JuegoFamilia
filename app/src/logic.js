/**
 * La Canción Secreta — reglas puras.
 * Cada persona apunta canciones en secreto; el DJ las pincha y los demás
 * adivinan de quién son y qué momento les recuerdan.
 *
 * `reduce` es la única función que decide: devuelve un texto de error o el
 * estado nuevo. validateAction y applyAction son dos lecturas de lo mismo.
 */
export const meta = { game: "La Canción Secreta", minPlayers: 1, maxPlayers: 100 };

export const MOMENTS = ["joven", "favorita", "alguien", "amor", "viaje", "tierra"];
/** Pruebas de la batalla: puntos y si se responde con el pulsador. */
export const TESTS = { tres: { pts: 3, buzz: true }, mezcla: { pts: 3, buzz: true }, letra: { pts: 2, buzz: false }, baile: { pts: 2, buzz: false } };
const MAX_SONGS = 3;
const MAX_FOOLED = 3;

export function setup() {
  return { host: null, pin: null, n: 0, players: [], songs: [], phase: "lobby", round: null, teams: [], battle: null };
}

const text = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const norm = (s) => s.toLocaleLowerCase("es");

function songFrom(a) {
  const title = text(a.title, 100);
  if (!title) return "Escribe la canción";
  if (!MOMENTS.includes(a.moment)) return "Elige qué momento te recuerda";
  return { title, moment: a.moment, story: text(a.story, 240) };
}

function scoreRound(s) {
  const r = s.round;
  const song = s.songs.find((x) => x.id === r.song);
  const gains = {};
  const add = (k, n) => { if (n) gains[k] = (gains[k] || 0) + n; };
  let fooled = 0;
  for (const v of r.votes) {
    if (v.k === song.by) continue;
    if (v.who === song.by) add(v.k, 2);
    else if (v.who) {
      fooled++;
      if (r.mode === "liar") add(v.who, 1);
    }
    if (r.mode === "normal" && v.moment === song.moment) add(v.k, 1);
  }
  if (r.mode === "normal") add(song.by, Math.min(MAX_FOOLED, fooled));
  for (const p of s.players) p.score += gains[p.k] || 0;
  song.played = true;
  r.gains = gains;
  s.phase = "reveal";
}

function reduce(prev, pid, a) {
  if (!a || typeof a !== "object") return "Acción no válida";
  const s = JSON.parse(JSON.stringify(prev));
  const me = s.players.find((p) => p.pid === pid);
  const isHost = s.host === pid;
  const byK = (k) => s.players.find((p) => p.k === k);
  const live = s.round && s.phase === "vote" ? s.round : null;
  const newPlayer = (name, owner) => {
    const p = { k: "p" + ++s.n, pid: owner, name, score: 0, code: null, photo: 0, gen: a.gen === "mayor" ? "mayor" : "joven", team: null };
    // Quien llega tarde entra en el equipo con menos gente.
    if (s.teams.length) {
      const size = (i) => s.players.filter((x) => x.team === i).length;
      p.team = s.teams.reduce((best, _, i) => (size(i) < size(best) ? i : best), 0);
    }
    s.players.push(p);
    return p;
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
      if (s.host && pin !== s.pin) return "Ese PIN no es el del DJ";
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
      // Elegir tu nombre de la lista que ha preparado el DJ.
      const p = byK(a.k);
      if (!p) return "Ese nombre ya no está";
      if (me) return "Este móvil ya tiene jugador";
      if (p.pid) return "Ese nombre ya lo ha cogido otra persona";
      p.pid = pid;
      p.code = null;
      return s;
    }
    case "photo":
    case "unphoto": {
      // Cada uno la suya; el DJ, la de cualquiera.
      const p = byK(a.k);
      if (!p || !(isHost || p === me)) return "Esa foto no es tuya";
      p.photo = a.t === "photo" ? ++s.n : 0;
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
    case "song": {
      const forK = isHost && a.k ? a.k : me && me.k;
      const p = byK(forK);
      if (!p) return "Primero pon tu nombre";
      const song = songFrom(a);
      if (typeof song === "string") return song;
      if (s.songs.filter((x) => x.by === p.k).length >= MAX_SONGS) return "Máximo " + MAX_SONGS + " canciones por persona";
      s.songs.push({ id: "s" + ++s.n, by: p.k, played: false, ...song });
      return s;
    }
    case "unsong": {
      const song = s.songs.find((x) => x.id === a.id);
      if (!song || !(isHost || (me && song.by === me.k))) return "Esa canción no es tuya";
      if (song.played || (s.round && s.round.song === song.id)) return "Esa canción ya ha sonado";
      s.songs = s.songs.filter((x) => x !== song);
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
    case "vote": {
      if (!me) return "Primero pon tu nombre";
      if (!live) return "La votación está cerrada";
      if (live.mode === "liar" && live.cands.includes(me.k)) return "En esta ronda te toca contar tu historia";
      let v = live.votes.find((x) => x.k === me.k);
      if (!v) live.votes.push((v = { k: me.k, who: null, moment: null }));
      if (a.who !== undefined) {
        if (a.who === me.k || !byK(a.who)) return "No puedes votar a esa persona";
        if (live.mode === "liar" && !live.cands.includes(a.who)) return "No puedes votar a esa persona";
        v.who = a.who;
      }
      if (a.moment !== undefined) {
        if (live.mode !== "normal" || !MOMENTS.includes(a.moment)) return "Momento no válido";
        v.moment = a.moment;
      }
      return s;
    }
  }

  // ── solo el DJ ──
  if (!isHost) return "Eso solo lo puede hacer el DJ";
  switch (a.t) {
    case "add": {
      const name = text(a.name, 20);
      const err = nameError(name);
      if (err) return err;
      newPlayer(name, null);
      return s;
    }
    case "gen": {
      const p = byK(a.k);
      if (!p) return "No válido";
      p.gen = p.gen === "mayor" ? "joven" : "mayor";
      return s;
    }
    case "teams": {
      if (live) return "Cierra antes la votación";
      const n = a.of && a.of.length;
      if (![2, 3].includes(a.n) || n !== s.players.length || n < a.n) return "No hay gente suficiente para esos equipos";
      for (const p of s.players) {
        const x = a.of.find((o) => o && o.k === p.k);
        if (!x || !Number.isInteger(x.team) || x.team < 0 || x.team >= a.n) return "No válido";
        p.team = x.team;
      }
      s.teams = Array.from({ length: a.n }, () => ({ score: 0 }));
      s.battle = null;
      s.round = null;
      s.phase = "battle";
      return s;
    }
    case "test": {
      if (live) return "Cierra antes la votación";
      if (!s.teams.length) return "Haz antes los equipos";
      if (!Object.keys(TESTS).includes(a.test)) return "No válido";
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
    case "play": {
      if (live) return "Cierra antes la votación";
      const song = s.songs.find((x) => x.id === a.id);
      if (!song || song.played) return "Esa canción ya ha sonado";
      let cands = null;
      if (a.mode === "liar") {
        cands = Array.isArray(a.cands) ? a.cands.filter((k, i, l) => byK(k) && l.indexOf(k) === i) : [];
        if (cands.length !== 3 || !cands.includes(song.by)) return "Hacen falta tres personas para esta ronda";
      } else if (s.players.length < 2) return "Hacen falta al menos dos personas";
      s.round = { song: song.id, mode: cands ? "liar" : "normal", cands, votes: [], gains: null };
      s.battle = null;
      s.phase = "vote";
      return s;
    }
    case "cancel":
      if (!live) return "No hay votación abierta";
      s.round = null;
      s.phase = "lobby";
      return s;
    case "reveal":
      if (!live) return "No hay votación abierta";
      scoreRound(s);
      return s;
    case "lobby":
      if (live) return "Cierra antes la votación";
      s.round = null;
      s.battle = null;
      s.phase = "lobby";
      return s;
    case "end":
      if (live) return "Cierra antes la votación";
      s.round = null;
      s.battle = null;
      s.phase = "end";
      return s;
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
      if (s.round || s.battle) return "Termina antes la canción que está sonando";
      s.players = s.players.filter((x) => x !== p);
      s.songs = s.songs.filter((x) => x.by !== p.k);
      return s;
    }
    case "again":
      s.players.forEach((p) => { p.score = 0; p.team = null; });
      s.teams = [];
      s.battle = null;
      s.songs.forEach((x) => { x.played = false; });
      s.round = null;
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

/** Los secretos (dueño, momento, historia, votos ajenos) no salen hasta revelar. */
export function viewFor(s, pid) {
  const me = s.players.find((p) => p.pid === pid);
  const isHost = s.host === pid;
  const r = s.round;
  const song = r && s.songs.find((x) => x.id === r.song);
  const open = s.phase === "reveal";
  const mine = r && me && r.votes.find((v) => v.k === me.k);
  const canVote = (p) => p.pid && !(r && r.cands && r.cands.includes(p.k));
  return {
    phase: s.phase,
    hasHost: !!s.host,
    isHost,
    me: me ? { k: me.k, name: me.name, score: me.score, team: me.team } : null,
    players: s.players.map((p) => ({
      k: p.k,
      name: p.name,
      score: p.score,
      songs: s.songs.filter((x) => x.by === p.k).length,
      phone: !!p.pid,
      gen: p.gen,
      photo: p.photo || 0,
      team: p.team,
      voted: !!(r && r.votes.some((v) => v.k === p.k && v.who)),
      ...(isHost ? { code: p.code } : {}),
    })),
    teams: s.teams,
    battle: s.battle,
    left: s.songs.filter((x) => !x.played).length,
    total: s.songs.length,
    mySongs: me ? s.songs.filter((x) => x.by === me.k).map((x) => ({ ...x, live: !!r && r.song === x.id })) : [],
    songs: isHost ? s.songs : null,
    round: r && song
      ? {
          mode: r.mode,
          cands: r.cands,
          voters: s.players.filter(canVote).length,
          votes: r.votes.filter((v) => v.who).length,
          mine: mine ? { who: mine.who, moment: mine.moment } : null,
          yours: !!me && song.by === me.k,
          liar: !!me && !!r.cands && r.cands.includes(me.k) && song.by !== me.k,
          songId: isHost ? song.id : null,
          reveal: open
            ? {
                by: song.by, title: song.title, moment: song.moment, story: song.story, gains: r.gains,
                right: r.votes.filter((v) => v.who === song.by && v.k !== song.by).map((v) => v.k),
              }
            : null,
        }
      : null,
  };
}
