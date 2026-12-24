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
