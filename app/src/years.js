/** Qué pasó cada año, para «¿Quién nació ese año?», repartido por décadas. */
import { Y1930 } from "./years/1930.js";
import { Y1940 } from "./years/1940.js";
import { Y1950 } from "./years/1950.js";
import { Y1960 } from "./years/1960.js";
import { Y1970 } from "./years/1970.js";
import { Y1980 } from "./years/1980.js";
import { Y1990 } from "./years/1990.js";
import { Y2000 } from "./years/2000.js";
import { Y2010 } from "./years/2010.js";
import { Y2020 } from "./years/2020.js";

export const YEARS = { ...Y1930, ...Y1940, ...Y1950, ...Y1960, ...Y1970, ...Y1980, ...Y1990, ...Y2000, ...Y2010, ...Y2020 };
