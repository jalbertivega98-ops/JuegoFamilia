# La Canción Secreta

Juego musical para fiestas familiares. Cada persona entra con un QR, elige su
nombre y apunta canciones en secreto. El DJ las pincha y el resto vota desde el
móvil.

- **¿Quién miente?** Tres personas dicen que la canción es suya. Solo una dice la verdad.
- **¿De quién es?** Hay que adivinar quién la eligió y qué le recuerda.
- **Batalla de generaciones.** Equipos mezclados, pruebas rápidas y pulsador.

## Pantallas

| Dirección | Para quién |
| --- | --- |
| `/` | Móvil de cada jugador |
| `/?dj` | Panel del DJ (pide un PIN la primera vez) |
| `/?tele` | Pantalla grande, con el QR |

Con `?room=nombre` se abre una sala aparte, útil para hacer pruebas.

## Desarrollo

```sh
cd app
bun install
bun run build
bun run test
bun run dev
```

Las reglas están en `app/src/logic.js`, la sala en `app/src/room.ts` y las
pantallas en `app/public/`. Funciona como un Worker de Cloudflare con un Durable
Object por sala.

Los nombres, las canciones y las fotos se guardan en la sala, nunca en este
repositorio.
