import { describe, expect, it } from "vitest";
import * as logic from "../src/logic.js";

const room = (songs: any[] = []) => ({
  host: "h", pin: "1", n: 9, phase: "lobby", teams: [], round: null, battle: null, songs,
  players: [
    { k: "p1", pid: "viejo", name: "Uno", score: 7, code: "1234", team: null },
    { k: "p2", pid: "nuevo", name: "Otro", score: 0, code: null, team: null },
  ],
});

describe("volver a enlazar un móvil", () => {
  it("quien se apuntó otra vez de cero recupera su sitio", () => {
    const out: any = logic.applyAction(room() as any, "nuevo", { t: "take", code: "1234" } as any);
    const s = out.state ?? out;
    expect(s.players.map((p: any) => [p.k, p.pid, p.code])).toEqual([["p1", "nuevo", null]]);
  });
  it("no pisa a alguien que ya tiene canciones", () => {
    const r = logic.validateAction(room([{ id: "s1", by: "p2" }]) as any, "nuevo", { t: "take", code: "1234" } as any);
    expect(r.ok).toBe(false);
  });
});

describe("juego de saltar", () => {
  it("solo quien ya lo ha rellenado todo, y se queda la mejor marca", () => {
    let s: any = logic.setup([]);
    const go = (a: any) => { const x = logic.validateAction(s, "a", a); if (x.ok) s = logic.applyAction(s, "a", a); return x.ok; };
    go({ t: "name", name: "Ana" });
    expect(go({ t: "jump", n: 50 })).toBe(false);
    go({ t: "photo", k: s.players[0].k });
    for (const kind of ["verdad", "oculta"]) go({ t: "song", kind, title: kind });
    for (const x of ["Una", "Otra"]) { go({ t: "text", kind: "anecdotas", text: x + " cosa bien larga que paso" }); go({ t: "text", kind: "odios", text: x + " mania" }); }
    go({ t: "born", year: 1990 });
    expect([go({ t: "jump", n: 50 }), go({ t: "jump", n: 20 }), go({ t: "jump", n: 1e9 })]).toEqual([true, true, false]);
    expect([s.players[0].jump, s.players[0].score]).toEqual([50, 10]);
  });
});
