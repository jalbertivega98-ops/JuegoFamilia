# La Canción Secreta

Juego para fiestas familiares. Cada persona entra con un QR, se hace un selfie,
elige dos canciones, escribe algo curioso que le pasó y algo que odia a muerte, y pone
su año de nacimiento.
Nadie sabe para qué es. La noche son seis juegos seguidos, cada uno presentado en
la tele, con un solo marcador. Quien gana no se sabe hasta el final.

| Juego | Rondas (n personas) | Puntos |
| --- | --- | --- |
| ¿Quién la ha elegido? | n | +3, +2 o +1 por rapidez; +2 si es tuya y no te pillan |
| ¿A quién le pasó? | n | +2 acertar; +3 el más votado |
| ¿Quién nació ese año? | una por año | +3, +2 y +1 a los que más se acercan; +1 a los demás que acierten; +2 si es el tuyo y no te pillan |
| Me la juego | n | +1/0, +2/−1 o +3/−2; +2 si es tuya y no te pillan |
| ¿Quién lo odia a muerte? | n | +2 acertar; +3 el más votado |
| Páralo y canta | 12 canciones | +3 o −1 a cada miembro del equipo |

En «Páralo y canta», el primer portavoz que pulsa se queda la canción, que se corta a
media frase y él la sigue. Suena cómo era y quien organiza decide.

Todos empiezan con 10 puntos. La música la pone la pantalla grande con trozos de
30 segundos que pide a la API pública de Apple en el momento; la app no guarda audio,
carátulas ni enlaces.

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
