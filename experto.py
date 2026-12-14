"""ScoreMind · Método de los mejores analistas deportivos.

Aquí está lo que la IA "aprende" de los profesionales:
  1. CONTEXTO: datos que usan los analistas (fuerza del equipo, tabla, localía, descanso, abridores en béisbol).
  2. INSTRUCCIONES: el método paso a paso que siguen los modelos serios (Dixon-Coles, SPI de FiveThirtyEight,
     modelos de béisbol con FIP, modelos de NBA con descanso y net rating, mercados eficientes como Pinnacle).
"""
import json
import re
import unicodedata
import urllib.request
from datetime import datetime, timedelta, timezone

ESPN_SITE = "https://site.api.espn.com/apis/site/v2/sports"
ESPN_V2 = "https://site.api.espn.com/apis/v2/sports"
MLBAPI = "https://statsapi.mlb.com/api/v1"

_tablas = {}  # caché de tablas por liga (una consulta por liga y día)


# ------------------------------------------------------------------ utilidades
def _f(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return None


def _r(x, n=2):
    return None if x is None else round(x, n)


# ------------------------------------------------------------------ tabla / fuerza (ESPN)
def _tabla_espn(get_json, ruta):
    if ruta in _tablas:
        return _tablas[ruta]
    j = get_json(f"{ESPN_V2}/{ruta}/standings", intentos=2) or {}
    equipos = {}

    def walk(n, grupo):
        st = (n.get("standings") or {}).get("entries") or []
        filas = []
        for e in st:
            s, d = {}, {}
            for x in e.get("stats") or []:
                if x.get("value") is not None:
                    s[x.get("name")] = x["value"]
                d[x.get("name")] = x.get("displayValue") or x.get("summary")
            filas.append((e.get("team") or {}, s, d, (e.get("note") or {}).get("description")))
        def clave(f):
            s = f[1]
            k = s.get("rank") if s.get("rank") is not None else s.get("playoffSeed")
            return (0, k) if k is not None else (1, -(s.get("points") or 0), -(s.get("winPercent") or 0))
        filas.sort(key=clave)
        for i, (t, s, d, nota) in enumerate(filas, 1):
            pj = s.get("gamesPlayed") or ((s.get("wins") or 0) + (s.get("losses") or 0) + (s.get("ties") or 0)) or None
            dif = s.get("pointDifferential", s.get("differential"))
            equipos[str(t.get("id"))] = {
                "posicion": f"{i}º de {len(filas)}" + (f" ({n.get('name')})" if grupo else ""),
                "record": "-".join(str(int(s[k])) for k in ("wins", "ties", "losses") if s.get(k) is not None),
                "puntos": s.get("points"), "partidos": pj,
                "dif_por_partido": _r(dif / pj) if dif is not None and pj else None,
                "a_favor_por_partido": _r(s["pointsFor"] / pj) if s.get("pointsFor") is not None and pj else None,
                "en_contra_por_partido": _r(s["pointsAgainst"] / pj) if s.get("pointsAgainst") is not None and pj else None,
                "local": d.get("Home") or d.get("home"), "visita": d.get("Road") or d.get("road") or d.get("Away"),
                "ultimos10": d.get("Last Ten Games"), "racha": d.get("streak"), "objetivo": nota,
            }
        for c in n.get("children") or []:
            walk(c, True)

    walk(j, False)
    _tablas[ruta] = equipos
    return equipos


# ------------------------------------------------------------------ descanso y calendario (ESPN)
def _descanso_espn(get_json, ruta, tid, inicio):
    j = get_json(f"{ESPN_SITE}/{ruta}/teams/{tid}/schedule", intentos=2) or {}
    previos = []
    for ev in j.get("events") or []:
        try:
            f = datetime.fromisoformat(ev["date"].replace("Z", "+00:00"))
        except (KeyError, ValueError):
            continue
        if f < inicio - timedelta(hours=3):
            previos.append(f)
    if not previos:
        return None
    ult = max(previos)
    horas = (inicio - ult).total_seconds() / 3600
    return {
        "dias_de_descanso": max(0, round(horas / 24 - 0.5)),
        "jugo_ayer": horas < 36,
        "partidos_ultimos_7_dias": sum(1 for f in previos if f > inicio - timedelta(days=7)),
    }


# ------------------------------------------------------------------ béisbol: abridores y tabla (MLB Stats API)
def _abridor(get_json, pid, temporada, sid):
    if not pid:
        return None
    j = get_json(f"{MLBAPI}/people/{pid}/stats?stats=season&group=pitching&season={temporada}&sportId={sid}", intentos=2) or {}
    try:
        st = j["stats"][0]["splits"][0]["stat"]
    except (KeyError, IndexError, TypeError):
        return {"datos": "sin estadísticas esta temporada (posible debutante o recién llegado)"}
    ip_txt = str(st.get("inningsPitched") or "0")
    ent, _, ter = ip_txt.partition(".")
    ip = (_f(ent) or 0) + (_f(ter) or 0) / 3
    k, bb, hr = _f(st.get("strikeOuts")) or 0, _f(st.get("baseOnBalls")) or 0, _f(st.get("homeRuns")) or 0
    fip = _r((13 * hr + 3 * bb - 2 * k) / ip + 3.1) if ip >= 5 else None
    return {
        "efectividad": st.get("era"), "whip": st.get("whip"), "entradas": _r(ip, 1), "aperturas": st.get("gamesStarted"),
        "record": f"{st.get('wins', 0)}-{st.get('losses', 0)}", "ponches_por_9": _r(9 * k / ip, 1) if ip else None,
        "boletos_por_9": _r(9 * bb / ip, 1) if ip else None, "fip": fip,
    }


def _tabla_mlb(get_json, team_id):
    t = (get_json(f"{MLBAPI}/teams/{team_id}", intentos=2) or {}).get("teams") or []
    if not t:
        return {}
    lid, temp = (t[0].get("league") or {}).get("id"), t[0].get("season")
    clave = f"mlb-{lid}-{temp}"
    if clave not in _tablas:
        j = get_json(f"{MLBAPI}/standings?leagueId={lid}&season={temp}", intentos=2) or {}
        eq = {}
        for rec in j.get("records") or []:
            filas = sorted(rec.get("teamRecords") or [], key=lambda r: int(r.get("leagueRank") or 99))
            for i, r in enumerate(filas, 1):
                pj = r.get("gamesPlayed") or ((r.get("wins") or 0) + (r.get("losses") or 0))
                sp = {x.get("type"): f"{x.get('wins')}-{x.get('losses')}" for x in (r.get("records") or {}).get("splitRecords") or []}
                eq[str(r["team"]["id"])] = {
                    "posicion": f"{i}º de {len(filas)}", "record": f"{r.get('wins')}-{r.get('losses')}",
                    "carreras_anotadas_por_juego": _r((r.get("runsScored") or 0) / pj) if pj else None,
                    "carreras_permitidas_por_juego": _r((r.get("runsAllowed") or 0) / pj) if pj else None,
                    "dif_por_juego": _r((r.get("runDifferential") or 0) / pj) if pj else None,
                    "local": sp.get("home"), "visita": sp.get("away"), "ultimos10": sp.get("lastTen"),
                    "racha": (r.get("streak") or {}).get("streakCode"),
                }
        _tablas[clave] = eq
    return _tablas[clave]


# ------------------------------------------------------------------ fuentes gratis extra
def _texto(url, timeout=25):
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (ScoreMind; analisis deportivo)"})
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.read().decode("utf-8", "ignore")
    except Exception as e:  # noqa: BLE001
        print(f"  ! no se pudo leer {url[:70]}: {e}")
        return ""


def _norm(n):
    n = unicodedata.normalize("NFD", str(n or "").lower())
    n = "".join(c for c in n if unicodedata.category(c) != "Mn")
    n = re.sub(r"\b(fc|cf|ac|as|ss|sc|afc|club|de|del|la|el|calcio|football|futbol|1907|1899|1909|1900|sporting)\b", " ", n)
    return re.sub(r"[^a-z0-9]+", " ", n).strip()


ALIAS_EQ = {
    "manchester city": "man city", "manchester united": "man united", "wolverhampton wanderers": "wolves",
    "tottenham hotspur": "tottenham", "newcastle united": "newcastle", "west ham united": "west ham",
    "brighton hove albion": "brighton", "nottingham forest": "forest", "internazionale": "inter",
    "atletico madrid": "atletico", "athletic club": "bilbao", "real betis": "betis", "bayern munich": "bayern",
    "borussia dortmund": "dortmund", "bayer leverkusen": "leverkusen", "borussia monchengladbach": "gladbach",
    "paris saint germain": "paris sg", "olympique marseille": "marseille", "olympique lyonnais": "lyon",
    "sporting cp": "sporting", "psv eindhoven": "psv", "rb leipzig": "rb leipzig", "ac milan": "milan", "as roma": "roma",
}


def _buscar_eq(nombre, tabla):
    """Encuentra un equipo por nombre parecido (los sitios escriben los nombres distinto)."""
    if not tabla:
        return None
    n0 = _norm(nombre)
    nombres = [n0] + ([ALIAS_EQ[n0]] if n0 in ALIAS_EQ else [])
    for n in nombres:
        if n in tabla:
            return tabla[n]
    mejor, pts = None, 0
    for n in nombres:
        pal = set(n.split())
        for k, v in tabla.items():
            kp = set(k.split())
            p = len(pal & kp) / max(1, len(pal | kp))
            if k.startswith(n) or n.startswith(k):
                p += 0.5
            if p > pts:
                mejor, pts = v, p
    return mejor if pts >= 0.5 else None


# Elo de clubes de Europa (clubelo.com, gratis)
_elo = None


def _elos():
    global _elo
    if _elo is None:
        _elo = {}
        txt = _texto(f"http://api.clubelo.com/{datetime.utcnow():%Y-%m-%d}")
        for linea in txt.splitlines()[1:]:
            p = linea.split(",")
            if len(p) >= 5:
                try:
                    _elo[_norm(p[1])] = {"elo": round(float(p[4])), "ranking_europa": p[0], "pais": p[2]}
                except ValueError:
                    pass
    return _elo


# Goles esperados (xG) de las 5 grandes ligas (understat.com, gratis)
UNDERSTAT = {"soccer/eng.1": "EPL", "soccer/esp.1": "La_liga", "soccer/ita.1": "Serie_A", "soccer/ger.1": "Bundesliga", "soccer/fra.1": "Ligue_1"}
_xg = {}


def _xg_liga(ruta, inicio):
    cod = UNDERSTAT.get(ruta)
    if not cod:
        return {}
    if ruta in _xg:
        return _xg[ruta]
    temp = inicio.year if inicio.month >= 7 else inicio.year - 1
    equipos = {}
    datos = None
    j = _texto(f"https://understat.com/getLeagueData/{cod}/{temp}")
    if j.strip().startswith("{"):
        try:
            datos = json.loads(j).get("teams")
        except ValueError:
            datos = None
    if datos is None:
        html = _texto(f"https://understat.com/league/{cod}/{temp}")
        m = re.search(r"teamsData\s*=\s*JSON\.parse\('(.*?)'\)", html)
        if m:
            try:
                datos = json.loads(m.group(1).encode().decode("unicode_escape"))
            except ValueError:
                datos = None
    for t in (datos or {}).values():
        h = t.get("history") or []
        if not h:
            continue
        def prom(lista, k):
            v = [float(x.get(k) or 0) for x in lista]
            return round(sum(v) / len(v), 2) if v else None
        u = h[-6:]
        equipos[_norm(t.get("title"))] = {
            "xg_a_favor_por_partido": prom(h, "xG"), "xg_en_contra_por_partido": prom(h, "xGA"),
            "goles_a_favor_por_partido": prom(h, "scored"), "goles_en_contra_por_partido": prom(h, "missed"),
            "xg_a_favor_ultimos6": prom(u, "xG"), "xg_en_contra_ultimos6": prom(u, "xGA"), "partidos": len(h),
        }
    _xg[ruta] = equipos
    return equipos


# Clima a la hora del partido (open-meteo.com, gratis, sin clave)
def _clima(get_json, lat, lon, inicio):
    if lat is None or lon is None:
        return None
    j = get_json(f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}"
                 f"&hourly=temperature_2m,precipitation_probability,precipitation,wind_speed_10m&timezone=UTC&forecast_days=3", intentos=2) or {}
    h = j.get("hourly") or {}
    horas = h.get("time") or []
    objetivo = inicio.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:00")
    if objetivo not in horas:
        return None
    i = horas.index(objetivo)
    return {"temperatura_c": h["temperature_2m"][i], "prob_lluvia_pct": h["precipitation_probability"][i],
            "lluvia_mm": h["precipitation"][i], "viento_kmh": h["wind_speed_10m"][i]}


def _coords_ciudad(get_json, ciudad, pais=None):
    if not ciudad:
        return None, None
    j = get_json(f"https://geocoding-api.open-meteo.com/v1/search?name={urllib.request.quote(ciudad)}&count=5&language=es", intentos=2) or {}
    res = j.get("results") or []
    if pais:
        res = [r for r in res if _norm(pais)[:4] in _norm(r.get("country"))] or res
    return (res[0]["latitude"], res[0]["longitude"]) if res else (None, None)


# ------------------------------------------------------------------ armar el contexto de un partido
def contexto(g, get_json):
    """Agrega g['contexto'] con los datos que miran los analistas profesionales. Nunca rompe el robot."""
    c = {}
    try:
        inicio = datetime.fromisoformat(g["inicio"])
        if g.get("ruta") == "mlbapi":
            import re
            ids = {k: (re.search(r"team-logos/(\d+)", (g.get("logo") or {}).get(k) or "") or [None, None])[1] for k in ("h", "a")}
            tab = _tabla_mlb(get_json, ids["h"]) if ids["h"] else {}
            c["tabla"] = {k: tab.get(str(ids[k])) for k in ("h", "a")}
            pid = g.get("abridores_id") or {}
            v = g.get("venue_id")
            if v:
                loc = ((get_json(f"{MLBAPI}/venues/{v}?hydrate=location", intentos=2) or {}).get("venues") or [{}])[0].get("location") or {}
                co = loc.get("defaultCoordinates") or {}
                cl = _clima(get_json, co.get("latitude"), co.get("longitude"), inicio)
                if cl:
                    c["clima"] = cl
            if any(pid.values()):
                c["abridores"] = {k: {"nombre": (g.get("abridores") or {}).get(k),
                                      **(_abridor(get_json, pid.get(k), g.get("temporada"), g.get("mlb_sid") or 1) or {})}
                                  for k in ("h", "a") if pid.get(k)}
        elif g.get("ruta") and g.get("ruta") != "tsdb":
            tab = _tabla_espn(get_json, g["ruta"])
            tid = g.get("tid") or {}
            c["tabla"] = {k: tab.get(str(tid.get(k))) for k in ("h", "a")}
            if g.get("sport") in ("basquet", "hockey", "futbol", "americano"):
                c["descanso"] = {k: _descanso_espn(get_json, g["ruta"], tid.get(k), inicio) for k in ("h", "a") if tid.get(k)}
            if g.get("sport") == "futbol":
                elo = {k: _buscar_eq(g[n], _elos()) for k, n in (("h", "home"), ("a", "away"))}
                if elo["h"] and elo["a"]:
                    dif = elo["h"]["elo"] + 65 - elo["a"]["elo"]  # +65 = ventaja de local aprox.
                    c["elo"] = {**elo, "expectativa_local": round(100 / (1 + 10 ** (-dif / 400)), 1)}
                xg = _xg_liga(g["ruta"], inicio)
                xgx = {k: _buscar_eq(g[n], xg) for k, n in (("h", "home"), ("a", "away"))}
                if any(xgx.values()):
                    c["xg"] = xgx
            sede = g.get("sede") or {}
            if g.get("sport") in ("futbol", "americano") and not sede.get("interior") and sede.get("ciudad"):
                cl = _clima(get_json, *_coords_ciudad(get_json, sede["ciudad"], sede.get("pais")), inicio)
                if cl:
                    c["clima"] = cl
    except Exception as e:  # noqa: BLE001
        print(f"  ! contexto incompleto para {g.get('home')} vs {g.get('away')}: {e}")
    c = {k: v for k, v in c.items() if v and any(v.values())}
    if c:
        g["contexto"] = c


# ------------------------------------------------------------------ el método de los profesionales
METODO_GENERAL = """MÉTODO DE LOS MEJORES ANALISTAS DEL MUNDO (síguelo paso a paso):
1. FUERZA REAL, NO NOMBRE: juzga a cada equipo por su rendimiento medible de esta temporada (diferencia de goles/puntos/carreras por partido, puntos o récord, posición), no por su fama ni su historia.
2. EL MERCADO ES EL PUNTO DE PARTIDA: si hay probabilidad base de las casas (p), es la referencia más precisa que existe (las cuotas de cierre de las casas serias incorporan lesiones, clima y dinero profesional). Muévete de ella SOLO con información concreta, normalmente 0 a 5 puntos; más de 8 solo por una baja estrella confirmada o un factor muy fuerte.
3. SIN CUOTAS: construye la probabilidad tú mismo con la fuerza de cada equipo (diferencia por partido de cada uno), la localía y los factores de abajo. Sé prudente: en ligas sin cuotas usa confianza baja o media.
4. FACTORES SITUACIONALES (pésalos con sus tamaños reales, no exageres): localía, descanso y cansancio, bajas de jugadores clave, forma reciente (pesa poco: 5 partidos es una muestra chica y mucho es suerte), motivación (pelea por título, clasificación o descenso vs. nada en juego).
5. CALIBRACIÓN HONESTA: tus porcentajes deben cumplirse. Si dices 70%, ese equipo debe ganar 70 de cada 100 veces así. Casi nunca pases de 80% salvo diferencias enormes. Los partidos parejos son parejos: dilo.
6. MERCADOS DESDE EL MARCADOR ESPERADO: primero estima cuánto anota cada equipo (según su ataque y la defensa rival), después saca los totales y hándicaps de ahí. Las líneas deben ser realistas para el deporte.
7. CONFIANZA = CALIDAD DE LA INFORMACIÓN + TAMAÑO DE LA VENTAJA. "alta" solo si el favorito supera 65% Y los datos lo respaldan claramente.
8. CLIMA: lluvia fuerte o viento fuerte (más de 30 km/h) bajan los goles y puntos en fútbol y fútbol americano; en béisbol el viento cambia los jonrones y el calor ayuda a la ofensiva. Si no hay datos de clima, ignóralo."""

METODO_DEPORTE = {
    "futbol": """FÚTBOL (modelo Dixon-Coles / SPI de FiveThirtyEight):
- Calcula goles esperados de cada equipo = su ataque (goles a favor por partido) combinado con la defensa rival (goles en contra por partido del rival), y la localía suma aprox. +0,25 a +0,35 goles al local.
- El empate es frecuente (25-30% en partidos parejos). En partidos cerrados y de pocos goles, el empate sube.
- Un titular clave fuera (goleador, arquero, eje del medio) pesa entre 2 y 6 puntos de probabilidad. Jugar 3 partidos en 7 días cansa: 1 a 3 puntos menos.
- GOLES ESPERADOS (xG): son mejor predictor que los goles reales. Si un equipo marca mucho más que su xG, tuvo suerte y suele bajar; si marca menos, suele subir. Usa el xG de los últimos 6 para ver la tendencia.
- ELO (clubelo.com): mide la fuerza histórica reciente del club. "expectativa_local" ya incluye la localía y cuenta el empate como medio punto; úsala para comparar con el mercado. 100 puntos de Elo de diferencia son mucha ventaja.
- Marcadores más comunes: 1-0, 1-1, 2-1, 0-0, 2-0. Totales típicos: línea 2,5 goles; corners 8,5 a 10,5; amarillas 3,5 a 5,5.""",
    "basquet": """BÁSQUET (modelos de NBA con net rating, descanso y viajes):
- La fuerza se mide por la diferencia de puntos por partido (o por 100 posesiones). Cada punto de diferencia esperada vale aprox. 3 puntos de probabilidad.
- La localía vale aprox. +2 a +3 puntos en el marcador.
- Segunda noche de back-to-back (jugó ayer): los equipos ganan cerca del 44% contra 51% con descanso normal; resta 2 a 3 puntos, pero no a todos les afecta igual.
- Las bajas de estrellas son lo que más mueve: un jugador top fuera puede valer 4 a 8 puntos de marcador.
- El total de puntos sale de sumar lo que anota cada equipo contra esa defensa. Líneas típicas NBA 215 a 240.""",
    "beisbol": """BÉISBOL (modelos con abridor, FIP, bullpen y estadio):
- EL LANZADOR ABRIDOR ES EL FACTOR MÁS IMPORTANTE. Compara la calidad de los dos abridores: efectividad, WHIP, ponches y boletos por 9 entradas y sobre todo FIP (FIP más bajo = mejor lanzador, quitando la suerte de la defensa). Un abridor con pocas entradas es una incógnita: no le des mucho peso.
- Después pesa la ofensiva (carreras anotadas por juego) y el pitcheo total (carreras permitidas por juego), que incluye el bullpen.
- La localía en béisbol vale poco: aprox. 53-54% para el local en igualdad.
- El béisbol es el deporte más impredecible: un favorito claro rara vez pasa de 62-65%. Usa confianza alta muy pocas veces.
- Totales típicos en ligas de invierno: 7,5 a 10,5 carreras. Hándicap usual -1,5 / +1,5.""",
    "hockey": """HOCKEY (modelos con goles esperados y arquero):
- La fuerza se mide por diferencia de goles por partido y puntos en la tabla. El arquero titular es clave: si juega el suplente, el equipo baja.
- La localía vale poco (aprox. 54% en igualdad) y los partidos son muy parejos; muchos se definen en prórroga.
- Back-to-back resta 2 a 4 puntos de probabilidad. Totales típicos 5,5 a 6,5 goles.""",
    "americano": """FÚTBOL AMERICANO (NFL):
- La fuerza se mide por diferencia de puntos por partido. Localía aprox. +1,5 a +2 puntos.
- El quarterback es el jugador más valioso: si el titular no juega, cambia todo (5 a 10 puntos de marcador).
- Totales típicos 38 a 50 puntos; diferencias clave en el marcador: 3 y 7 puntos.""",
}


def instrucciones(sport):
    return METODO_GENERAL + "\n\n" + METODO_DEPORTE.get(sport, "")


SIGNIFICADO_CONTEXTO = (
    "contexto.tabla = posición, récord (ganados-empatados-perdidos), puntos, diferencia por partido, anotado y recibido por partido, "
    "récord de local y de visita, últimos 10 y racha; contexto.descanso = días de descanso, si jugó ayer y partidos en los últimos 7 días; "
    "contexto.abridores = estadísticas de temporada del lanzador abridor de cada equipo (béisbol); "
    "contexto.elo = rating Elo europeo de cada club y expectativa del local según Elo; contexto.xg = goles esperados a favor y en contra "
    "por partido (temporada y últimos 6) comparados con los goles reales; contexto.clima = pronóstico a la hora del partido."
)


# ================================================================== MODELO MATEMÁTICO (como los profesionales)
# Fútbol: Poisson con corrección Dixon-Coles + Elo. Básquet/NFL: margen esperado con distribución normal.
# Hockey: Poisson. Béisbol: carreras esperadas con ajuste por abridor (FIP) y Poisson.
# Si hay cuotas de las casas, se mezclan (el mercado pesa más, como hacen los analistas serios).
import math


def _pois(k, lam):
    return math.exp(-lam) * lam ** k / math.factorial(k)


def _matriz(lh, la, rho=0.0, n=11):
    """Probabilidades de cada marcador. rho < 0 = corrección Dixon-Coles (más empates 0-0 y 1-1)."""
    m = [[_pois(i, lh) * _pois(j, la) for j in range(n)] for i in range(n)]
    if rho:
        m[0][0] *= 1 - lh * la * rho
        m[0][1] *= 1 + lh * rho
        m[1][0] *= 1 + la * rho
        m[1][1] *= 1 - rho
    s = sum(map(sum, m))
    return [[v / s for v in fila] for fila in m]


def _resumen(m):
    n = len(m)
    h = sum(m[i][j] for i in range(n) for j in range(n) if i > j)
    d = sum(m[i][i] for i in range(n))
    a = 1 - h - d
    i, j = max(((i, j) for i in range(n) for j in range(n)), key=lambda x: m[x[0]][x[1]])
    tot = [0.0] * (2 * n)
    for x in range(n):
        for y in range(n):
            tot[x + y] += m[x][y]
    return h, d, a, f"{i}-{j}", tot


def _ncdf(x):
    return 0.5 * (1 + math.erf(x / math.sqrt(2)))


def _promedio_liga(tabla, k):
    v = [t[k] for t in tabla.values() if t and t.get(k) is not None]
    return sum(v) / len(v) if v else None


def modelo(g):
    """Calcula probabilidades con matemáticas, sin IA. Devuelve dict o None si faltan datos."""
    c = g.get("contexto") or {}
    tab = c.get("tabla") or {}
    th, ta = tab.get("h") or {}, tab.get("a") or {}
    dep = g.get("sport")
    des = c.get("descanso") or {}
    cansado = {k: bool((des.get(k) or {}).get("jugo_ayer")) for k in ("h", "a")}
    out = None
    try:
        if dep == "futbol":
            liga = _tablas.get(g.get("ruta")) or {}
            prom = _promedio_liga(liga, "a_favor_por_partido") or 1.35
            def ataque(t, x):
                gf = (x or {}).get("xg_a_favor_por_partido") or t.get("a_favor_por_partido")
                return (gf or prom) / prom
            def defensa(t, x):
                gc = (x or {}).get("xg_en_contra_por_partido") or t.get("en_contra_por_partido")
                return (gc or prom) / prom
            xg = c.get("xg") or {}
            if th.get("a_favor_por_partido") is None and not xg.get("h"):
                return None
            lh = prom * ataque(th, xg.get("h")) * defensa(ta, xg.get("a")) * 1.12   # localía ≈ +0,3 goles
            la = prom * ataque(ta, xg.get("a")) * defensa(th, xg.get("h")) * 0.90
            lh *= 0.95 if cansado["h"] else 1
            la *= 0.95 if cansado["a"] else 1
            h, d, a, marc, tot = _resumen(_matriz(lh, la, rho=-0.10))
            elo = c.get("elo") or {}
            if elo.get("expectativa_local"):  # mezcla con Elo: reparte la expectativa en local/empate/visita
                e = elo["expectativa_local"] / 100
                eh, ea = max(0.0, e - d / 2), max(0.0, 1 - e - d / 2)
                h, a = 0.6 * h + 0.4 * eh, 0.6 * a + 0.4 * ea
                s = h + d + a
                h, d, a = h / s, d / s, a / s
            out = {"prob": {"h": h, "d": d, "a": a}, "esperado": {"h": round(lh, 2), "a": round(la, 2)}, "marcador": marc,
                   "mas_2_5": round(100 * (1 - sum(tot[:3])), 1), "ambos_marcan": None}
        elif dep in ("basquet", "americano"):
            if th.get("dif_por_partido") is None or ta.get("dif_por_partido") is None:
                return None
            loc, sd, b2b = {"basquet": (2.5, 12.0, 2.5), "americano": (1.8, 13.5, 0.0)}[dep]
            margen = (th["dif_por_partido"] - ta["dif_por_partido"]) / 2 + loc
            margen += (-b2b if cansado["h"] else 0) + (b2b if cansado["a"] else 0)
            ph = _ncdf(margen / sd)
            total = None
            if all(x.get(k) is not None for x in (th, ta) for k in ("a_favor_por_partido", "en_contra_por_partido")):
                total = round((th["a_favor_por_partido"] + ta["en_contra_por_partido"]) / 2 + (ta["a_favor_por_partido"] + th["en_contra_por_partido"]) / 2, 1)
            out = {"prob": {"h": ph, "a": 1 - ph}, "margen_local": round(margen, 1), "total_esperado": total}
        elif dep == "hockey":
            if th.get("a_favor_por_partido") is None:
                return None
            lh = (th["a_favor_por_partido"] + ta["en_contra_por_partido"]) / 2 * 1.04
            la = (ta["a_favor_por_partido"] + th["en_contra_por_partido"]) / 2 * 0.96
            lh *= 0.94 if cansado["h"] else 1
            la *= 0.94 if cansado["a"] else 1
            h, d, a, marc, tot = _resumen(_matriz(lh, la))
            ph = h + d * (lh / (lh + la))  # los empates se definen en prórroga/penales
            ph = 0.5 + (ph - 0.5) * 0.85  # el hockey tiene mucha suerte (arqueros, rebotes)
            out = {"prob": {"h": ph, "a": 1 - ph}, "esperado": {"h": round(lh, 2), "a": round(la, 2)}, "marcador": marc}
        elif dep == "beisbol":
            if th.get("carreras_anotadas_por_juego") is None or ta.get("carreras_anotadas_por_juego") is None:
                return None
            liga = 0.5 * (th["carreras_anotadas_por_juego"] + ta["carreras_anotadas_por_juego"] + th["carreras_permitidas_por_juego"] + ta["carreras_permitidas_por_juego"]) / 2
            ab = c.get("abridores") or {}
            def pitcheo(lado, permitidas):
                fip = (ab.get(lado) or {}).get("fip")
                ent = (ab.get(lado) or {}).get("entradas") or 0
                if fip and ent >= 15:  # el abridor lanza ~60% del juego; el resto es el bullpen del equipo
                    return 0.6 * (fip / 4.3) * liga + 0.4 * permitidas
                return permitidas
            lh = (th["carreras_anotadas_por_juego"] + pitcheo("a", ta["carreras_permitidas_por_juego"])) / 2 * 1.03
            la = (ta["carreras_anotadas_por_juego"] + pitcheo("h", th["carreras_permitidas_por_juego"])) / 2 * 0.97
            h, d, a, marc, tot = _resumen(_matriz(lh, la, n=21))
            ph = h + d * 0.53  # los empates van a extra innings (leve ventaja local)
            ph = 0.5 + (ph - 0.5) * 0.65  # el béisbol es muy aleatorio: Poisson exagera la ventaja (los favoritos rara vez pasan de 65%)
            out = {"prob": {"h": ph, "a": 1 - ph}, "esperado": {"h": round(lh, 2), "a": round(la, 2)}, "marcador": marc,
                   "total_esperado": round(lh + la, 1)}
    except Exception as e:  # noqa: BLE001
        print(f"  ! modelo matemático falló en {g.get('home')}: {e}")
        return None
    if not out:
        return None
    # Mezcla con el mercado: si hay cuotas, pesan 65% (son la referencia más precisa que existe)
    p = g.get("p") or {}
    pm = {k: v * 100 for k, v in out["prob"].items()}
    if p and all(p.get(k) is not None for k in pm):
        base = {k: 0.65 * float(p[k]) + 0.35 * pm[k] for k in pm}
        out["fuente"] = "mercado 65% + modelo 35%"
    else:
        base = pm
        out["fuente"] = "modelo matemático (sin cuotas)"
    s = sum(base.values())
    out["prob"] = {k: round(100 * v / s, 1) for k, v in base.items()}
    out["prob_modelo_puro"] = {k: round(v, 1) for k, v in pm.items()}
    return out


INSTRUCCION_MODELO = (
    "\n\nMODELO MATEMÁTICO (ya calculado para ti con los métodos de los profesionales: Poisson/Dixon-Coles y Elo en fútbol, "
    "margen esperado con distribución normal en básquet y NFL, Poisson en hockey, carreras esperadas con FIP del abridor en béisbol; "
    "y mezclado con el mercado si hay cuotas). Úsalo como tu punto de partida: tu probabilidad final debe quedar cerca de "
    "modelo.prob (normalmente a menos de 5 puntos) y solo alejarte hasta 10 puntos si tienes información concreta que el "
    "modelo no ve (bajas de estrellas, motivación, noticias). Los goles/carreras esperados te dicen el marcador y los totales."
)
