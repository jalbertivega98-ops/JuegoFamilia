# La Canción Secreta

Juego musical para fiestas familiares. Cada persona entra con un QR, pone su
nombre, se hace un selfie y elige dos canciones en secreto: una que tendrá que
defender como suya y otra que tendrá que negar.

El juego elige canción, la pone en la tele (30 segundos, catálogo de iTunes) y
saca a tres personas:

- **Tres dicen que es suya.** Solo una dice la verdad.
- **Una dice que es suya y dos que no.** Puede que mienta y el dueño esté disimulando.

Cada móvil le dice en secreto a su dueño qué le toca; la tele no lo enseña.

Los demás votan en el móvil. Acertar son 2 puntos; engañar o convencer, 1 por
persona, hasta 3. Quien organiza juega como los demás y avanza con un botón.
El segundo juego usa la anécdota que escribe cada uno: tres personas la cuentan
como suya. Quien saca más votos gana 2 puntos si es suya y 3 si ha colado.
Aparte hay una batalla de generaciones por equipos, con pulsador.

## Pantallas

| Dirección | Para quién |
| --- | --- |
| `/` | Móvil de cada jugador |
| `/?dj` | Ajustes de quien organiza (pide un PIN la primera vez) |
| `/?tele` | Pantalla grande, con el QR y la música |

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
