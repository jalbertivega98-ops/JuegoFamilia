# La Canción Secreta

Juego para fiestas familiares. Cada persona entra con un QR, se hace un selfie,
elige dos canciones y escribe algo curioso que le pasó y algo que odia a muerte.
Nadie sabe para qué es. Quien organiza elige a qué se juega:

- **¿Quién la ha elegido?** Suena una canción y todos tocan una cara. Cobra más
  quien acierta antes, y la siguiente sale sola.
- **Me la juego.** Lo mismo, apostando 1, 2 o 3 fichas.
- **¿A quién le pasó?** y **¿Quién lo odia a muerte?** Tres personas defienden el
  texto como suyo y el resto vota.
- **Un poco de todo.** Alterna los anteriores.
- **Páralo y canta.** Tres equipos al azar con portavoz. Suena un éxito desde los 60
  hasta hoy; el primer portavoz que pulsa se lo queda, la canción se corta a media
  frase y él la sigue. Suena cómo era y los otros equipos votan. Bien, +2; mal, −1.

Todos empiezan con 10 fichas. La música la pone la pantalla grande con trozos de
30 segundos del catálogo de iTunes.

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
