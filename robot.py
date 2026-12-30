"""
Robot de análisis deportivo diario.
1) Busca en internet todos los partidos de HOY (hora de Chile) en muchas ligas.
2) Para cada partido descarga lesionados, forma reciente, récord, cuotas y probabilidades.
3) Le pide a una IA gratuita (Gemini) que escriba el análisis.
4) Guarda todo en data.json para que la app lo muestre.

Corre solo todos los días en GitHub Actions. Costo: $0.
"""
import math
import json
import os
import re
import sys
import time
import urllib.request
import experto
import urllib.error
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

TZ = ZoneInfo("America/Santiago")
ESPN = "https://site.api.espn.com/apis/site/v2/sports"
GEMINI_KEY = os.environ.get("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = (os.environ.get("GEMINI_MODEL") or "gemini-3.1-flash-lite").strip()
MAX_IA = int(os.environ.get("MAX_IA") or 60)  # máximo de análisis con IA por pasada (2 pasadas al día; límite gratis)
PAUSA_IA = float(os.environ.get("PAUSA_IA") or 4)  # segundos entre llamadas a la IA

# (deporte_app, ruta_espn, nombre visible). Agrega o quita ligas aquí.
LIGAS = [
    # ---- Fútbol ---- (el orden es la prioridad para los análisis de IA cuando hay muchos partidos)
    # Copas internacionales de clubes
    ("futbol", "soccer/uefa.champions", "Champions League"),
    ("futbol", "soccer/uefa.europa", "Europa League"),
    ("futbol", "soccer/uefa.europa.conf", "Conference League"),
    ("futbol", "soccer/conmebol.libertadores", "Copa Libertadores"),
    ("futbol", "soccer/conmebol.sudamericana", "Copa Sudamericana"),
    ("futbol", "soccer/concacaf.champions", "Concacaf Champions Cup"),
    ("futbol", "soccer/fifa.intercontinental_cup", "Copa Intercontinental"),
    ("futbol", "soccer/fifa.cwc", "Mundial de Clubes"),
    # Selecciones
    ("futbol", "soccer/fifa.world", "Mundial"),
    ("futbol", "soccer/uefa.nations", "Liga de Naciones UEFA"),
    ("futbol", "soccer/fifa.worldq.conmebol", "Eliminatorias Sudamericanas"),
    ("futbol", "soccer/fifa.worldq.uefa", "Eliminatorias Europa"),
    ("futbol", "soccer/fifa.worldq.concacaf", "Eliminatorias Concacaf"),
    ("futbol", "soccer/conmebol.america", "Copa América"),
    ("futbol", "soccer/uefa.euro", "Eurocopa"),
    ("futbol", "soccer/fifa.friendly", "Amistosos internacionales"),
    # Las 5 grandes de Europa y sus copas
    ("futbol", "soccer/eng.1", "Premier League"),
    ("futbol", "soccer/esp.1", "La Liga"),
    ("futbol", "soccer/ita.1", "Serie A"),
    ("futbol", "soccer/ger.1", "Bundesliga"),
    ("futbol", "soccer/fra.1", "Ligue 1"),
    ("futbol", "soccer/esp.copa_del_rey", "Copa del Rey"),
    ("futbol", "soccer/eng.fa", "FA Cup (Inglaterra)"),
    ("futbol", "soccer/eng.league_cup", "Copa de la Liga (Inglaterra)"),
    ("futbol", "soccer/ita.coppa_italia", "Copa Italia"),
    ("futbol", "soccer/ger.dfb_pokal", "Copa de Alemania"),
    ("futbol", "soccer/fra.coupe_de_france", "Copa de Francia"),
    # Latinoamérica y Norteamérica
    ("futbol", "soccer/mex.1", "Liga MX"),
    ("futbol", "soccer/arg.1", "Liga Argentina"),
    ("futbol", "soccer/bra.1", "Brasileirão"),
    ("futbol", "soccer/chi.1", "Primera División de Chile"),
    ("futbol", "soccer/col.1", "Liga Colombiana"),
    ("futbol", "soccer/uru.1", "Liga Uruguaya"),
    ("futbol", "soccer/per.1", "Liga Peruana"),
    ("futbol", "soccer/ecu.1", "Liga Ecuatoriana"),
    ("futbol", "soccer/par.1", "Liga Paraguaya"),
    ("futbol", "soccer/ven.1", "Liga Venezolana"),
    ("futbol", "soccer/bol.1", "Liga Boliviana"),
    ("futbol", "soccer/usa.1", "MLS"),
    ("futbol", "soccer/bra.2", "Brasileirão Serie B"),
    ("futbol", "soccer/arg.copa", "Copa Argentina"),
    ("futbol", "soccer/bra.copa_do_brazil", "Copa de Brasil"),
    # Resto de Europa
    ("futbol", "soccer/por.1", "Liga de Portugal"),
    ("futbol", "soccer/ned.1", "Eredivisie"),
    ("futbol", "soccer/bel.1", "Liga de Bélgica"),
    ("futbol", "soccer/tur.1", "Superliga de Turquía"),
    ("futbol", "soccer/sco.1", "Premiership de Escocia"),
    ("futbol", "soccer/gre.1", "Superliga de Grecia"),
    ("futbol", "soccer/aut.1", "Bundesliga de Austria"),
    ("futbol", "soccer/sui.1", "Superliga de Suiza"),
    ("futbol", "soccer/den.1", "Superliga de Dinamarca"),
    ("futbol", "soccer/nor.1", "Eliteserien (Noruega)"),
    ("futbol", "soccer/swe.1", "Allsvenskan (Suecia)"),
    ("futbol", "soccer/eng.2", "Championship (Inglaterra)"),
    ("futbol", "soccer/esp.2", "Segunda División de España"),
    ("futbol", "soccer/ita.2", "Serie B de Italia"),
    ("futbol", "soccer/ger.2", "2. Bundesliga"),
    ("futbol", "soccer/fra.2", "Ligue 2"),
    ("futbol", "soccer/eng.3", "League One (Inglaterra)"),
    # Asia y Oceanía
    ("futbol", "soccer/ksa.1", "Liga de Arabia Saudita"),
    ("futbol", "soccer/jpn.1", "J1 League (Japón)"),
    ("futbol", "soccer/aus.1", "A-League (Australia)"),
    ("futbol", "soccer/afc.champions", "Champions de Asia"),
    # Femenino
    ("futbol", "soccer/uefa.wchampions", "Champions Femenina"),
    ("futbol", "soccer/eng.w.1", "Superliga Femenina (Inglaterra)"),
    ("futbol", "soccer/usa.nwsl", "NWSL (Femenino EE.UU.)"),
    # ---- Básquet ----
    ("basquet", "basketball/nba", "NBA"),
    ("basquet", "basketball/wnba", "WNBA"),
    ("basquet", "basketball/nba-development", "NBA G League"),
    ("basquet", "basketball/fiba", "FIBA (selecciones)"),
    ("basquet", "basketball/nbl", "NBL Australia"),
    # ("basquet", "basketball/mens-college-basketball", "NCAA"),  # muchos partidos al día: quita el # si la quieres
    # ---- Fútbol americano ----
    ("americano", "football/nfl", "NFL"),
    ("americano", "football/college-football", "NCAA Football"),
    # ---- Hockey ----
    ("hockey", "hockey/nhl", "NHL"),
    # ---- Béisbol ----
    ("beisbol", "baseball/mlb", "MLB"),
]

# Béisbol de invierno, Japón y México: API oficial de MLB (gratis). (sportId, filtro de liga)
MLBAPI = "https://statsapi.mlb.com/api/v1"
LIGAS_MLBAPI = [
    ("17", None),       # Ligas de invierno: LVBP Venezuela, LIDOM, Liga Mexicana del Pacífico, Puerto Rico, Serie del Caribe
    ("31", None),       # NPB Japón (temporada marzo-octubre)
    ("23", "mexic"),    # Liga Mexicana de Béisbol (LMB, verano)
]


def nombre_liga_mlb(n):
    t = (n or "").lower()
    for clave, bonito in (("venez", "LVBP Venezuela"), ("domin", "LIDOM República Dominicana"),
                          ("pac", "Liga Mexicana del Pacífico"), ("clemente", "LBPRC Puerto Rico"),
                          ("puerto", "LBPRC Puerto Rico"), ("caribe", "Serie del Caribe"), ("carib", "Serie del Caribe"),
                          ("nippon", "NPB Japón"), ("central league", "NPB Japón"), ("pacific league", "NPB Japón"),
                          ("mexic", "LMB México")):
        if clave in t:
            return bonito
    return n or "Béisbol"


# Ligas que no están en ESPN: se buscan en TheSportsDB (gratis). (deporte, id de liga, nombre)
TSDB_KEY = os.environ.get("TSDB_KEY") or "123"
LIGAS_TSDB = [
    ("basquet", "4546", "EuroLiga"),
    ("basquet", "4408", "Liga ACB España"),
    ("basquet", "4734", "Liga Nacional Argentina"),
]


def get_json(url, intentos=3):
    for i in range(intentos):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 scoremind"})
            with urllib.request.urlopen(req, timeout=25) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:  # noqa: BLE001
            if getattr(e, "code", None) in (400, 404):  # liga sin datos: no insistir
                return None
            if i == intentos - 1:
                print(f"  ! no se pudo leer {url}: {e}")
                return None
            time.sleep(2 * (i + 1))


def ml_a_prob(ml):
    """Convierte cuota americana (moneyline) a probabilidad implícita."""
    try:
        ml = float(ml)
    except (TypeError, ValueError):
        return None
    if ml == 0:
        return None
    return 100 / (ml + 100) if ml > 0 else -ml / (-ml + 100)


def _ml(odds, lado):
    """Cuota americana de quién gana. ESPN la entrega en dos formatos: el antiguo (homeTeamOdds.moneyLine)
    y el nuevo (moneyline.home.close.odds). Se leen los dos."""
    viejo = {"home": "homeTeamOdds", "away": "awayTeamOdds", "draw": "drawOdds"}[lado]
    v = (odds.get(viejo) or {}).get("moneyLine")
    if v is None:
        m = (odds.get("moneyline") or {}).get(lado) or {}
        v = ((m.get("close") or {}).get("odds")) or ((m.get("current") or {}).get("odds")) or ((m.get("open") or {}).get("odds"))
    try:
        return float(str(v).replace("+", "")) if v not in (None, "", "OFF", "EVEN") else (100.0 if v == "EVEN" else None)
    except ValueError:
        return None


def sin_margen(q):
    """Quita la ganancia de la casa. 2 resultados: proporcional. 3 resultados (fútbol): método de potencia,
    que corrige que la casa le cobra más margen al que no es favorito (sesgo favorito-sorpresa)."""
    q = {k: v for k, v in q.items() if v}
    if len(q) == 3:
        lo, hi = 1.0, 3.0
        for _ in range(60):
            k = (lo + hi) / 2
            if sum(v ** k for v in q.values()) > 1:
                lo = k
            else:
                hi = k
        p = {x: v ** k for x, v in q.items()}
    else:
        p = dict(q)
    t = sum(p.values())
    return {x: round(100 * v / t, 1) for x, v in p.items()}


def probs_desde_cuotas(comp):
    odds = (comp.get("odds") or [None])[0]
    if not odds:
        return None
    h = ml_a_prob(_ml(odds, "home"))
    a = ml_a_prob(_ml(odds, "away"))
    d = ml_a_prob(_ml(odds, "draw"))
    if h is None or a is None:
        return None
    out = sin_margen({"h": h, "a": a, "d": d})
    return {k: out[k] for k in ("h", "d", "a") if k in out}


def _detalle_casa(odds):
    """ESPN pone en "details" el hándicap (ej. 'BOS -12.5') en básquet/fútbol americano, pero la cuota americana
    del favorito (ej. 'PSG -1000') en fútbol, hockey y béisbol. Devuelve (sigla, número) o None."""
    m = re.match(r"^\s*(\S+)\s+([+-]?\d+(?:\.\d+)?)\s*$", str(odds.get("details") or ""))
    return (m.group(1), float(m.group(2))) if m else None


def casa_lineas(comp):
    """Líneas reales de la casa de apuestas: quién da hándicap y cuánto, y el total. Para mostrar lo mismo que la casa."""
    odds = (comp.get("odds") or [None])[0]
    if not odds:
        return None
    out = {}
    d = _detalle_casa(odds)
    if d and abs(d[1]) < 60 and d[1] != 0:  # es un hándicap de verdad, no una cuota
        sig = {c["homeAway"]: (c.get("team") or {}).get("abbreviation") for c in comp.get("competitors", [])}
        lado = "h" if d[0] == sig.get("home") else "a" if d[0] == sig.get("away") else None
        if lado:
            out["fav"] = lado if d[1] < 0 else ("a" if lado == "h" else "h")
            out["linea"] = abs(d[1])
    try:
        out["total"] = float(odds["overUnder"])
    except (KeyError, TypeError, ValueError):
        pass
    return out or None


def linea_cuotas(comp):
    odds = (comp.get("odds") or [None])[0]
    if not odds:
        return None
    partes = []
    if odds.get("details"):
        d = _detalle_casa(odds)
        if d and abs(d[1]) >= 60:
            partes.append(f"Cuota del favorito (americana, NO es hándicap): {odds['details']}")
        else:
            partes.append(f"Hándicap: {odds['details']} (el favorito da puntos con signo menos)")
    if odds.get("overUnder") is not None:
        partes.append(f"Total: {odds['overUnder']}")
    prov = (odds.get("provider") or {}).get("name")
    return " · ".join(partes) + (f" ({prov})" if prov and partes else "") if partes else None


CORE = "https://sports.core.api.espn.com/v2/sports"
# Mercados de la casa (DraftKings, vía ESPN) que usamos para saber qué líneas existen de verdad
TIPOS_CASA_EQUIPO = ("Team Total Points", "Team Total Goals", "Team Total Goals (Excl OT)", "Team Total Runs")


def _num_casa(x):
    try:
        return float(str(x).replace("+", ""))
    except (TypeError, ValueError):
        return None


def mercados_casa(g):
    """Antes de analizar: qué ofrece la casa de apuestas en este partido (además del hándicap y total principal).
    Totales por equipo, córners, ambos marcan, doble oportunidad... Así el motor solo recomienda cosas que existen."""
    dep, liga = (g.get("ruta") or "/").split("/", 1)
    base = f"{CORE}/{dep}/leagues/{liga}/events/{g['eid']}/competitions/{g['eid']}/odds?limit=50"
    od = get_json(base, intentos=2)
    pc = None  # probabilidades de la casa (respaldo si el marcador de ESPN no trae las cuotas)
    for i in (od or {}).get("items") or []:
        h, a, d = (ml_a_prob(_ml(i, x)) for x in ("home", "away", "draw"))
        if h and a and "Live" not in str((i.get("provider") or {}).get("name")):
            pc = sin_margen({"h": h, "a": a, "d": d})
            break
    prov = next((i for i in (od or {}).get("items") or [] if (i.get("propBets") or {}).get("$ref")), None)
    if not prov:
        return {"p": pc} if pc else None
    items, pag = [], 1
    while pag <= 6:
        u = prov["propBets"]["$ref"].replace("http://", "https://")
        r = get_json(u + ("&" if "?" in u else "?") + f"limit=1000&page={pag}", intentos=2)
        items += [x for x in (r or {}).get("items") or [] if not x.get("athlete")]  # solo mercados del partido/equipo
        if not r or pag >= int(r.get("pageCount") or 1):
            break
        pag += 1
    if not items:
        return {"p": pc} if pc else None
    tid = {str(v): k for k, v in (g.get("tid") or {}).items()}
    out = {"tipos": sorted({(x.get("type") or {}).get("name", "") for x in items} - {""})}
    for x in items:
        nombre = (x.get("type") or {}).get("name", "")
        lin = _num_casa(((x.get("current") or {}).get("target") or {}).get("value"))
        if lin is None:
            lin = _num_casa(((x.get("odds") or {}).get("total") or {}).get("value"))
        eq = tid.get(re.sub(r".*/teams/(\d+).*", r"\1", ((x.get("team") or {}).get("$ref") or "")))
        if nombre in TIPOS_CASA_EQUIPO and eq and lin is not None and lin > 0:
            out.setdefault("eq_total", {}).setdefault(eq, set()).add(lin)
        elif nombre == "Total Corners" and lin:
            out.setdefault("corners", set()).add(lin)
    if "eq_total" in out:
        out["eq_total"] = {k: sorted(v) for k, v in out["eq_total"].items()}
    if "corners" in out:
        out["corners"] = sorted(out["corners"])
    out["ambos"] = "Both Teams To Score" in out.pop("tipos")
    if pc:
        out["p"] = pc
    return out


def texto_casa(g):
    """Las opciones de la casa en palabras, para que la IA use solo lo que existe."""
    mc, partes = g.get("casa_extra") or {}, []
    for k in ("h", "a"):
        ls = (mc.get("eq_total") or {}).get(k)
        if ls:
            txt = ", ".join(f"{x:g}" for x in ls) if len(ls) <= 4 else f"de {ls[0]:g} a {ls[-1]:g}"
            partes.append(f"total de {g['home'] if k == 'h' else g['away']}: {txt}")
    if mc.get("corners"):
        partes.append("córners: " + ", ".join(f"{x:g}" for x in mc["corners"]))
    return ("Otras líneas de la casa → " + " · ".join(partes)) if partes else None


def lesionados(summary, lideres):
    out = {}
    for t in summary.get("injuries") or []:
        nombre_eq = (t.get("team") or {}).get("displayName", "")
        lista = []
        for inj in t.get("injuries") or []:
            atl = (inj.get("athlete") or {}).get("displayName", "?")
            estado = inj.get("status", "")
            tipo = (inj.get("details") or {}).get("type") or ""
            clave = " (JUGADOR CLAVE)" if atl in lideres else ""
            lista.append(f"{atl}: {estado}{' - ' + tipo if tipo else ''}{clave}")
        if lista:
            out[nombre_eq] = lista
    return out


def lideres_por_equipo(summary):
    """Jugadores que lideran estadísticas de su equipo (sirve para saber si un lesionado es importante)."""
    nombres = set()
    for t in summary.get("leaders") or []:
        for cat in t.get("leaders") or []:
            for l in (cat.get("leaders") or [])[:1]:
                n = (l.get("athlete") or {}).get("displayName")
                if n:
                    nombres.add(n)
    return nombres


def forma(summary):
    out = {}
    for t in summary.get("lastFiveGames") or []:
        nombre = (t.get("team") or {}).get("displayName", "")
        res = [e.get("gameResult", "") for e in (t.get("events") or [])]
        res = "".join({"W": "G", "L": "P", "D": "E"}.get(r, r) for r in res)
        if res:
            out[nombre] = res
    return out


def probs_predictor(summary):
    p = summary.get("predictor") or {}
    try:
        h = float((p.get("homeTeam") or {}).get("gameProjection"))
        a = float((p.get("awayTeam") or {}).get("gameProjection"))
    except (TypeError, ValueError):
        return None
    return {"h": round(h, 1), "a": round(a, 1)}


def partidos_de_hoy():
    hoy = datetime.now(TZ).date()
    fechas = [(hoy + timedelta(days=d)).strftime("%Y%m%d") for d in (0, 1)]
    juegos, vistos = [], set()
    for deporte, ruta, nombre_liga in LIGAS:
        print(f"Buscando {nombre_liga}…")
        for f in fechas:
            sb = get_json(f"{ESPN}/{ruta}/scoreboard?dates={f}")
            if not sb:
                continue
            for ev in sb.get("events") or []:
                if ev["id"] in vistos:
                    continue
                inicio = datetime.fromisoformat(ev["date"].replace("Z", "+00:00")).astimezone(TZ)
                # día deportivo: de 06:00 de hoy a 05:59 de mañana (incluye partidos de madrugada)
                if not (datetime.combine(hoy, datetime.min.time(), TZ) + timedelta(hours=6)
                        <= inicio < datetime.combine(hoy, datetime.min.time(), TZ) + timedelta(hours=30)):
                    continue
                vistos.add(ev["id"])
                comp = ev["competitions"][0]
                eq = {c["homeAway"]: c for c in comp["competitors"]}
                if "home" not in eq or "away" not in eq:
                    continue
                rec = lambda c: ((c.get("records") or [{}])[0]).get("summary")  # noqa: E731
                juegos.append({
                    "eid": ev["id"], "sport": deporte, "league": nombre_liga, "ruta": ruta,
                    "inicio": inicio.isoformat(), "time": inicio.strftime("%H:%M"),
                    "home": eq["home"]["team"]["displayName"], "away": eq["away"]["team"]["displayName"],
                    "logo": {"h": eq["home"]["team"].get("logo"), "a": eq["away"]["team"].get("logo")},
                    "tid": {"h": eq["home"]["team"].get("id"), "a": eq["away"]["team"].get("id")},
                    "rec": {"h": rec(eq["home"]), "a": rec(eq["away"])},
                    "estado": ((ev.get("status") or {}).get("type") or {}).get("description", ""),
                    "p": probs_desde_cuotas(comp), "cuotas": linea_cuotas(comp), "casa": casa_lineas(comp),
                })
    for sid, filtro in LIGAS_MLBAPI:
        print(f"Buscando béisbol (MLB API, sportId {sid})…")
        r = get_json(f"{MLBAPI}/schedule?sportId={sid}&startDate={hoy.isoformat()}"
                     f"&endDate={(hoy + timedelta(days=1)).isoformat()}&hydrate=team(league),probablePitcher")
        for d in (r or {}).get("dates") or []:
            for gm in d.get("games") or []:
                eid = f"mlb-{gm.get('gamePk')}"
                if eid in vistos or not gm.get("gameDate"):
                    continue
                inicio = datetime.fromisoformat(gm["gameDate"].replace("Z", "+00:00")).astimezone(TZ)
                base = datetime.combine(hoy, datetime.min.time(), TZ)
                if not (base + timedelta(hours=6) <= inicio < base + timedelta(hours=30)):
                    continue
                if any(x in ((gm.get("status") or {}).get("detailedState") or "") for x in ("Postponed", "Cancelled")):
                    continue  # juego pospuesto o cancelado
                th, ta = gm["teams"]["home"], gm["teams"]["away"]
                liga = ((th.get("team") or {}).get("league") or {}).get("name", "")
                if filtro and filtro not in liga.lower():
                    continue
                vistos.add(eid)
                nota = None
                if gm.get("doubleHeader") in ("Y", "S") and gm.get("gameNumber"):  # doble cartelera: dos juegos el mismo día
                    nota = f"Doble cartelera · Juego {gm['gameNumber']}" + (" (empieza al terminar el juego 1)" if int(gm["gameNumber"]) >= 2 else "")
                rec = lambda t: (f"{t['leagueRecord']['wins']}-{t['leagueRecord']['losses']}"  # noqa: E731
                                 if t.get("leagueRecord") else None)
                juegos.append({
                    "eid": eid, "sport": "beisbol", "league": nombre_liga_mlb(liga), "nota": nota, "ruta": "mlbapi", "fuente": "mlbapi",
                    "inicio": inicio.isoformat(), "time": inicio.strftime("%H:%M"),
                    "home": th["team"]["name"], "away": ta["team"]["name"],
                    "logo": {"h": f"https://www.mlbstatic.com/team-logos/{th['team']['id']}.svg",
                             "a": f"https://www.mlbstatic.com/team-logos/{ta['team']['id']}.svg"},
                    "rec": {"h": rec(th), "a": rec(ta)}, "estado": (gm.get("status") or {}).get("detailedState", ""),
                    "abridores": {"h": (th.get("probablePitcher") or {}).get("fullName"), "a": (ta.get("probablePitcher") or {}).get("fullName")},
                    "abridores_id": {"h": (th.get("probablePitcher") or {}).get("id"), "a": (ta.get("probablePitcher") or {}).get("id")},
                    "temporada": gm.get("season"), "mlb_sid": int(sid), "venue_id": (gm.get("venue") or {}).get("id"),
                    "p": None, "cuotas": None,
                })
    for deporte, lid, nombre_liga in LIGAS_TSDB:
        print(f"Buscando {nombre_liga}…")
        for d in (hoy, hoy + timedelta(days=1)):
            r = get_json(f"https://www.thesportsdb.com/api/v1/json/{TSDB_KEY}/eventsday.php?d={d.isoformat()}&l={lid}")
            for ev in (r or {}).get("events") or []:
                eid = "tsdb-" + str(ev.get("idEvent"))
                ts = ev.get("strTimestamp")
                if eid in vistos or not ts:
                    continue
                inicio = datetime.fromisoformat(ts.replace("Z", "")).replace(tzinfo=ZoneInfo("UTC")).astimezone(TZ)
                base = datetime.combine(hoy, datetime.min.time(), TZ)
                if not (base + timedelta(hours=6) <= inicio < base + timedelta(hours=30)):
                    continue
                vistos.add(eid)
                juegos.append({
                    "eid": eid, "sport": deporte, "league": nombre_liga, "ruta": "tsdb", "fuente": "tsdb",
                    "inicio": inicio.isoformat(), "time": inicio.strftime("%H:%M"),
                    "home": ev.get("strHomeTeam"), "away": ev.get("strAwayTeam"),
                    "logo": {"h": ev.get("strHomeTeamBadge"), "a": ev.get("strAwayTeamBadge")},
                    "rec": {}, "estado": ev.get("strStatus") or "", "p": None, "cuotas": None,
                })
    juegos.sort(key=lambda g: g["inicio"])
    return juegos


_DT = {}


def tecnico(ruta, tid):
    """Director técnico desde la ficha del equipo (si la fuente lo publica)."""
    if not tid or ruta in ("tsdb", "mlbapi"):
        return None
    clave = f"{ruta}/{tid}"
    if clave not in _DT:
        j = get_json(f"{ESPN}/{ruta}/teams/{tid}/roster") or {}
        c = j.get("coach") or (j.get("team") or {}).get("coach")
        if isinstance(c, list):
            c = c[0] if c else None
        nombre = None
        if isinstance(c, dict):
            nombre = c.get("displayName") or " ".join(x for x in (c.get("firstName"), c.get("lastName")) if x) or None
        _DT[clave] = nombre
    return _DT[clave]


def nombre_de(x):
    """Nombre de un jugador venga como venga (objeto, atleta o texto)."""
    if not x:
        return None
    if isinstance(x, str):
        return x
    if isinstance(x, list):
        x = x[0] if x else {}
    at = x.get("athlete") if isinstance(x.get("athlete"), dict) else x
    return at.get("displayName") or at.get("fullName")


TIPOS_EV = {"goal": "gol", "penalty - scored": "gol de penal", "own goal": "autogol", "yellow card": "amarilla",
            "red card": "roja", "second yellow card": "roja", "substitution": "cambio", "penalty - missed": "penal fallado",
            "penalty - saved": "penal atajado", "halftime": "entretiempo", "end regular time": "final"}


def eventos(summary, g):
    """Relato del partido: goles, tarjetas y cambios con su minuto."""
    out = []
    nombres = {g["home"]: "h", g["away"]: "a"}
    for e in summary.get("keyEvents") or []:
        t = ((e.get("type") or {}).get("text") or "").lower()
        tipo = TIPOS_EV.get(t) or ("gol" if "goal" in t and "own" not in t else None)
        if not tipo:
            continue
        eq = nombres.get((e.get("team") or {}).get("displayName"), "")
        part = [nombre_de(p) for p in e.get("participants") or []]
        txt = e.get("text") or e.get("shortText") or ""
        j1, j2 = (part + [None, None])[:2]
        if tipo == "cambio":
            import re
            m = re.search(r"\.\s*(.+?) replaces (.+?)(?:\.|$)", txt)
            if m:
                j1, j2 = m.group(1).strip(), m.group(2).strip()
        out.append({"min": (e.get("clock") or {}).get("displayValue", ""), "tipo": tipo, "eq": eq, "j": j1, "j2": j2})
    return out


def alineaciones(summary):
    """Titulares, suplentes y formación de cada equipo (fútbol), cuando ya fueron publicadas."""
    out = {}
    for t in summary.get("rosters") or []:
        lado = {"home": "h", "away": "a"}.get(t.get("homeAway"))
        lista = t.get("roster") or []
        if not lado or not lista:
            continue
        def jug(p):
            at = p.get("athlete") or {}
            foto = (at.get("headshot") or {}).get("href") or (
                f"https://a.espncdn.com/i/headshots/soccer/players/full/{at['id']}.png" if at.get("id") else None)
            return {"n": at.get("displayName", "?"), "corto": at.get("shortName") or at.get("lastName") or "",
                    "foto": foto, "num": p.get("jersey") or "",
                    "pos": (p.get("position") or {}).get("abbreviation", ""),
                    "sale": bool(p.get("subbedOut")), "entra": bool(p.get("subbedIn"))}
        tit = sorted([p for p in lista if p.get("starter")], key=lambda p: int(p.get("formationPlace") or 99))
        sup = [p for p in lista if not p.get("starter")]
        cancha = [jug(p) for p in tit]
        # cambios: el que entra ocupa la posición del que salió
        for _ in range(5):
            hubo = False
            for p in sup:
                if not p.get("subbedIn"):
                    continue
                por = nombre_de(p.get("subbedInFor"))
                nuevo = jug(p)
                if any(x["n"] == nuevo["n"] for x in cancha):
                    continue
                for i, x in enumerate(cancha):
                    if por and x["n"] == por:
                        nuevo["por"] = por
                        cancha[i] = nuevo
                        hubo = True
                        break
            if not hubo:
                break
        en_cancha = {x["n"] for x in cancha}
        out[lado] = {"formacion": t.get("formation") or "", "titulares": cancha,
                     "inicial": [jug(p) for p in tit],
                     "suplentes": [dict(jug(p), en_cancha=jug(p)["n"] in en_cancha) for p in sup]}
    return out if len(out) == 2 and out["h"]["titulares"] and out["a"]["titulares"] else None


def completar(g):
    if g.get("fuente") in ("tsdb", "mlbapi"):  # sin lesionados ni cuotas: la IA usa su conocimiento
        g["injuries"], g["form"] = [], {}
        return
    try:
        mc = mercados_casa(g)  # siempre revisa qué ofrece la casa antes de analizar
    except Exception as e:  # noqa: BLE001
        mc = None
        print(f"  ! no se pudieron leer las opciones de la casa: {e}")
    if mc and mc.get("p") and not g.get("p"):
        g["p"] = mc.pop("p")  # cuotas reales de la casa para quién gana
    elif mc:
        mc.pop("p", None)
    if mc:
        g["casa_extra"] = mc
        t = texto_casa(g)
        if t:
            g["cuotas"] = (g.get("cuotas") + " · " if g.get("cuotas") else "") + t
    s = get_json(f"{ESPN}/{g['ruta']}/summary?event={g['eid']}")
    if not s:
        return
    pred = probs_predictor(s)
    if pred and not g["p"]:
        g["p"] = pred
    g["injuries_by_team"] = lesionados(s, lideres_por_equipo(s))
    ven = (s.get("gameInfo") or {}).get("venue") or {}
    if ven:
        g["sede"] = {"estadio": ven.get("fullName"), "ciudad": (ven.get("address") or {}).get("city"),
                     "pais": (ven.get("address") or {}).get("country"), "interior": bool(ven.get("indoor"))}
    g["form"] = forma(s)
    g["injuries"] = [f"{eq}: {x}" for eq, xs in g["injuries_by_team"].items() for x in xs]
    al = alineaciones(s)
    if al:
        g["alin"] = al
    dts = {k: tecnico(g["ruta"], (g.get("tid") or {}).get(k)) for k in ("h", "a")}
    if any(dts.values()):
        g["dt"] = dts


TIPOS_F = ["goles_mas", "goles_menos", "ambos_marcan_si", "ambos_marcan_no", "corners_mas", "corners_menos",
           "tarjetas_mas", "tarjetas_menos", "handicap"]
TIPOS_O = ["puntos_mas", "puntos_menos", "handicap"]


def num(x):
    return f"{x:g}".replace(".", ",")


def nombre_mercado(m, g):
    t, l = m["tipo"], m["linea"]
    if t == "handicap":
        eq = g["home"] if m.get("equipo") == "h" else g["away"]
        return f"{eq} hándicap {'+' if l > 0 else ''}{num(l)}"
    if t == "ambos_marcan_si":
        return "Ambos marcan: sí"
    if t == "ambos_marcan_no":
        return "Ambos marcan: no"
    que = {"goles": "goles", "corners": "corners", "tarjetas": "amarillas", "puntos": "puntos"}[t.split("_")[0]]
    if g.get("sport") == "hockey" and que == "puntos":
        que = "goles"
    if g.get("sport") == "beisbol" and que == "puntos":
        que = "carreras"
    return f"{'Más' if t.endswith('_mas') else 'Menos'} de {num(l)} {que}"


def calificar(g):
    """Marca cada predicción de la IA: True (acertó), False (falló) o None (todavía no se sabe)."""
    r, ia = g.get("res"), g.get("ia")
    if not r or not ia or r.get("estado") not in ("in", "post"):
        return  # sin empezar, suspendido o pospuesto: no se califica
    h, a, fin = r["h"], r["a"], r["estado"] == "post"
    tot = h + a

    def linea_total(valor, linea, mas):
        if valor is None:
            return None
        if mas:
            return True if valor > linea else (False if fin else None)
        return False if valor > linea else (True if fin else None)

    out = {"ganador": None, "marcador": None, "mercados": []}
    if fin:
        real = "h" if h > a else "a" if a > h else "d"
        out["ganador"] = ia["ganador"] == real
        try:
            ph, pa = [int(x) for x in ia.get("marcador", "").replace(" ", "").split("-")[:2]]
            out["marcador"] = (ph, pa) == (h, a)
        except ValueError:
            out["marcador"] = None
    for m in ia.get("mercados") or []:
        t, l = m["tipo"], m["linea"]
        mas = t.endswith("_mas")
        if t.startswith(("goles", "puntos")):
            v = linea_total(tot, l, mas)
        elif t.startswith("corners"):
            v = linea_total(r.get("corners"), l, mas)
        elif t.startswith("tarjetas"):
            v = linea_total(r.get("tarjetas"), l, mas)
        elif t == "ambos_marcan_si":
            v = True if (h > 0 and a > 0) else (False if fin else None)
        elif t == "ambos_marcan_no":
            v = False if (h > 0 and a > 0) else (True if fin else None)
        elif t == "handicap" and fin:
            mio, otro = (h, a) if m.get("equipo") == "h" else (a, h)
            v = mio + l > otro if mio + l != otro else None
        else:
            v = None
        out["mercados"].append(v)
    pk = ia.get("pick")
    if pk:
        out["pick"] = evaluar(pk, h, a, fin, r)
    if ia.get("opciones"):
        out["opciones"] = [evaluar(o, h, a, fin, r) for o in ia["opciones"]]
    g["check"] = out


def estadistica(box, nombre):
    total, hay = 0, False
    for t in box.get("teams") or []:
        for st in t.get("statistics") or []:
            if st.get("name") == nombre:
                try:
                    total += int(float(st.get("displayValue")))
                    hay = True
                except (TypeError, ValueError):
                    pass
    return total if hay else None


def actualizar_resultados(juegos):
    ahora = datetime.now(TZ)
    for g in juegos:
        if (g.get("res") or {}).get("estado") == "post" and "check" in g:
            continue
        falta = datetime.fromisoformat(g["inicio"]) - ahora
        if falta > timedelta(0):
            # alineaciones: se publican ~1 hora antes; las buscamos desde 90 minutos antes
            if g.get("sport") == "futbol" and g.get("fuente") is None and not g.get("alin") and falta < timedelta(minutes=90):
                s0 = get_json(f"{ESPN}/{g['ruta']}/summary?event={g['eid']}")
                al = alineaciones(s0 or {})
                if al:
                    g["alin"] = al
            continue
        if g.get("fuente") == "mlbapi":
            r = get_json(f"{MLBAPI}/schedule?gamePk={g['eid'][4:]}&hydrate=linescore")
            gm = (((r or {}).get("dates") or [{}])[0].get("games") or [None])[0]
            if not gm:
                continue
            ab = (gm.get("status") or {}).get("abstractGameState", "Preview")
            det = (gm.get("status") or {}).get("detailedState", "")
            if any(x in det for x in ("Postponed", "Cancelled", "Suspended")):
                g["res"] = {"h": 0, "a": 0, "estado": "susp", "detalle": "Suspendido" if "Suspended" in det else "Pospuesto",
                            "corners": None, "tarjetas": None}
                g.pop("check", None)
                continue
            ls = gm.get("linescore") or {}
            lado = {"Top": "Alta", "Bottom": "Baja", "Middle": "Mitad", "End": "Final"}.get(ls.get("inningState"), "")
            g["res"] = {"h": int((ls.get("teams") or {}).get("home", {}).get("runs") or 0),
                        "a": int((ls.get("teams") or {}).get("away", {}).get("runs") or 0),
                        "estado": {"Live": "in", "Final": "post"}.get(ab, "pre"),
                        "detalle": "Final" if ab == "Final" else (f"{lado} {ls.get('currentInning', '')}ª".strip() if ab == "Live" else ""),
                        "corners": None, "tarjetas": None, "entrada": ls.get("currentInning"), "outs": ls.get("outs"),
                        "bases": "".join(c if (ls.get("offense") or {}).get(k) else "_" for k, c in (("first", "1"), ("second", "2"), ("third", "3")))}
            calificar(g)
            continue
        if g.get("fuente") == "tsdb":
            r = get_json(f"https://www.thesportsdb.com/api/v1/json/{TSDB_KEY}/lookupevent.php?id={g['eid'][5:]}")
            ev = ((r or {}).get("events") or [None])[0]
            if not ev or ev.get("intHomeScore") in (None, ""):
                continue
            stt = (ev.get("strStatus") or "").lower()
            fin = stt in ("ft", "aot", "aet", "match finished", "finished", "ended", "final") or "fin" in stt
            g["res"] = {"h": int(ev["intHomeScore"]), "a": int(ev["intAwayScore"] or 0),
                        "estado": "post" if fin else "in", "detalle": ev.get("strStatus") or "",
                        "corners": None, "tarjetas": None}
            calificar(g)
            continue
        s = get_json(f"{ESPN}/{g['ruta']}/summary?event={g['eid']}")
        if not s:
            continue
        comp = ((s.get("header") or {}).get("competitions") or [{}])[0]
        st = (comp.get("status") or {}).get("type") or {}
        sc = {c.get("homeAway"): c.get("score") for c in comp.get("competitors") or []}
        try:
            h, a = int(float(sc.get("home") or 0)), int(float(sc.get("away") or 0))
        except (TypeError, ValueError):
            continue
        if g.get("sport") == "futbol":
            al = alineaciones(s)
            if al:
                g["alin"] = al
            ev = eventos(s, g)
            if ev:
                g["eventos"] = ev
        box = s.get("boxscore") or {}
        wp = None
        try:
            wp = float((s.get("winprobability") or [])[-1]["homeWinPercentage"])
        except (IndexError, KeyError, TypeError, ValueError):
            pass
        g["res"] = {"h": h, "a": a, "estado": st.get("state", "pre"), "detalle": st.get("shortDetail", ""),
                    "reloj": (comp.get("status") or {}).get("displayClock", ""),
                    "periodo": (comp.get("status") or {}).get("period"), "wp": wp,
                    "corners": estadistica(box, "wonCorners") if g["sport"] == "futbol" else None,
                    "tarjetas": estadistica(box, "yellowCards") if g["sport"] == "futbol" else None,
                    "stats": __import__("vivo").stats_vivo(box) if g["sport"] == "futbol" else __import__("vivo").stats_generales(box)}
        if g["sport"] in ("beisbol", "americano") and st.get("state") == "in":
            g["res"].update(__import__("vivo").situacion(s, g["sport"]))
            if g["sport"] == "beisbol":
                g["res"]["entrada"] = (comp.get("status") or {}).get("period")
        calificar(g)


LIMITE_VIVO = float(os.environ.get("LIMITE_VIVO") or 6)    # minutos máximos de IA en la pasada en vivo
LIMITE_DIARIO = float(os.environ.get("LIMITE_DIARIO") or 20)  # minutos máximos de IA en la pasada diaria (el límite de GitHub es 30)
MAX_VIVO = int(os.environ.get("MAX_VIVO") or 12)  # comentarios de IA en vivo por día (cuota gratis)


MODELOS_IA = [m for m in dict.fromkeys([GEMINI_MODEL, "gemini-flash-lite-latest", "gemini-3.5-flash", "gemini-flash-latest", "gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-flash-lite-latest"]) if m]
_modelo_ok = None


_agotados = set()   # modelos sin cuota hoy: no se vuelven a llamar en esta pasada
INICIO = time.time()


def minutos():
    return (time.time() - INICIO) / 60


def ia_disponible():
    return bool(GEMINI_KEY) and any(m not in _agotados for m in MODELOS_IA)


def gemini(prompt, temperatura=0.4):
    """Llama a Gemini y devuelve el texto. Si un modelo se quedó sin cuota, pasa al siguiente sin esperar;
    si todos están sin cuota, devuelve None al instante (así el robot nunca se queda pegado)."""
    global _modelo_ok
    body = json.dumps({"contents": [{"parts": [{"text": prompt}]}],
                       "generationConfig": {"responseMimeType": "application/json", "temperature": temperatura}}).encode("utf-8")
    modelos = ([_modelo_ok] if _modelo_ok and _modelo_ok not in _agotados else []) + [m for m in MODELOS_IA if m != _modelo_ok]
    for m in modelos:
        if m in _agotados:
            continue
        for i in range(2):  # máximo 2 intentos por modelo
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{m}:generateContent"
            req = urllib.request.Request(url, data=body, headers={"Content-Type": "application/json", "x-goog-api-key": GEMINI_KEY})
            try:
                with urllib.request.urlopen(req, timeout=45) as r:
                    res = json.loads(r.read().decode("utf-8"))
                _modelo_ok = m
                return res["candidates"][0]["content"]["parts"][0]["text"]
            except urllib.error.HTTPError as e:
                detalle = e.read().decode("utf-8", "ignore")[:400]
                print(f"  ! IA ({m}) respondió {e.code}: {detalle[:200]}")
                if e.code == 429 and ("PerDay" in detalle or "per day" in detalle.lower() or "quota" in detalle.lower() and i == 1):
                    _agotados.add(m)  # sin cuota por hoy: siguiente modelo
                    print(f"  ! {m} sin cuota por hoy, se prueba otro modelo")
                    break
                if e.code in (429, 500, 503) and i == 0:
                    time.sleep(8)
                    continue
                if e.code in (400, 403, 404):
                    _agotados.add(m)  # modelo que no existe o no está permitido
                break
            except Exception as e:  # noqa: BLE001
                print(f"  ! error IA ({m}): {e}")
                if i == 0:
                    time.sleep(3)
    return None


# Lo que miran los analistas profesionales en vivo, por deporte (investigación dic 2026)
REGLAS_VIVO = {
    "futbol": "En los últimos minutos lo más probable suele ser que NO caiga otro gol: no inventes goles. El que va "
              "ganando suele replegarse y el que pierde ataca más. Un equipo con un expulsado marca ~30% menos. Corrige el "
              "modelo con remates al arco o expulsiones.",
    "basquet": "En básquet una ventaja de 10 puntos con 8 minutos o de 18 al entretiempo es muy segura, pero menos de 6 "
               "puntos en el 4to cuarto sigue abierto. El ritmo (posesiones) vuelve a lo normal: un 1er tiempo con muchos "
               "puntos no significa que el 2do también. En los últimos 2 minutos de un partido cerrado el que pierde hace "
               "faltas a propósito y caen más puntos. Mira faltas personales de las figuras y rachas de tiros (vuelven a su "
               "promedio). No hables de \"próximo punto\": habla de quién gana y del total.",
    "americano": "En fútbol americano los márgenes más comunes son 3 y 7 puntos: ir ganando por 3 o menos en el 4to "
                 "cuarto es frágil. Importan la posesión, el down, la yarda (zona roja) y los tiempos muertos. "
                 "La probabilidad de ESPN ya considera la posición en el campo. No hables de \"próximo punto\".",
    "hockey": "En hockey el que pierde en el 3er período tira mucho más al arco, pero el que gana suele aguantar. "
              "Cuando el que pierde saca al arquero en los últimos 2-3 minutos, es más probable un gol al arco vacío del "
              "que gana que el empate. Un empate al final va a alargue 3 contra 3 y penales (casi 50/50). Mira tiros al "
              "arco y power plays.",
    "beisbol": "En béisbol la mayoría de las entradas terminan sin carreras (~72%). Importan los outs y los corredores "
               "en base: con 0 outs y corredor en 3ra se anota ~84% de las veces; con bases vacías y 2 outs, ~7%. "
               "Desde la 6ª-7ª entrada entra el bullpen, y la 3ra vuelta del abridor por el lineup suele ser peor. "
               "Si el local va ganando, no batea en la baja de la 9ª.",
}


def comentario_vivo(g, data):
    """Cada 30 min como máximo, la IA comenta un partido en juego y dice qué es más probable que pase."""
    r, ia = g.get("res") or {}, g.get("ia")
    if not ia_disponible() or r.get("estado") != "in" or not ia or minutos() > LIMITE_VIVO:
        return
    if data.get("vivo_usados", 0) >= MAX_VIVO:
        return
    ahora = datetime.now(TZ)
    ult = (g.get("vivo") or {}).get("ts")
    if ult and ahora - datetime.fromisoformat(ult) < timedelta(minutes=30):
        return
    modelo = None
    import vivo
    if g.get("sport") == "futbol":
        try:
            import lab
            modelo = vivo.modelo_vivo(g, lab.goles_esperados(dict(g, p=g.get("p") or ia.get("prob"))))
        except Exception as e:  # noqa: BLE001
            print(f"  ! modelo en vivo: {e}")
    else:
        modelo = vivo.modelo_deporte(g, ia)
    datos = {"liga": g["league"], "local": g["home"], "visita": g["away"], "marcador": f"{r['h']}-{r['a']}",
             "momento": r.get("detalle"), "corners": r.get("corners"), "amarillas": r.get("tarjetas"),
             "situacion": {k: r.get(k) for k in ("outs", "bases", "situacion", "zona_roja") if r.get(k) is not None} or None,
             "estadisticas": r.get("stats"), "modelo_estadistico_desde_ahora": modelo,
             "prob_local_en_vivo": r.get("wp"), "prediccion_previa": {k: ia.get(k) for k in ("prob", "marcador", "mercados")},
             "formaciones": {k: (g.get("alin") or {}).get(k, {}).get("formacion") for k in ("h", "a")}}
    prompt = ("Eres un comentarista y analista deportivo. Este partido se está jugando AHORA. Datos en vivo:\n"
              + json.dumps(datos, ensure_ascii=False) +
              "\nReglas generales: \"modelo_estadistico_desde_ahora\" es un cálculo matemático de lo que queda del partido "
              "(probabilidad de ganar, puntos/goles/carreras esperados). Úsalo como base y corrígelo solo con datos claros. "
              "No exageres: si el modelo da 55%, el partido está abierto; dilo así. " + REGLAS_VIVO.get(g.get("sport"), "") +
              " Responde SOLO con JSON: {\"texto\": \"máximo 70 palabras en español latino, sin markdown: qué está "
              "pasando y qué es más probable que pase de aquí al final (ganador, próximo gol/carrera, total de "
              "goles/puntos/carreras)\", \"ganador\": \"h\" | \"a\" (quién es más probable que gane), "
              "\"proximo\": \"h\" | \"a\" | \"nadie\" (quién anota primero desde ahora; en básquet y americano "
              "pon el que probablemente gane)}")
    try:
        t = gemini(prompt, 0.4)
        if not t:
            return
        j = json.loads(t[t.find("{"): t.rfind("}") + 1])
        prox = j.get("proximo") if j.get("proximo") in ("h", "a", "nadie") else None
        gan = j.get("ganador") if j.get("ganador") in ("h", "a", "empate") else None
        if modelo:
            gan = vivo.elegir_ganador(modelo, gan)
            clave = next((k for k in ("proximo_gol", "proxima_carrera") if k in modelo), None)
            if clave:
                prox = vivo.elegir_proximo({"proximo_gol": modelo[clave]}, prox)
            elif gan in ("h", "a"):
                prox = gan
        g["vivo"] = {"ts": ahora.isoformat(), "hora": ahora.strftime("%H:%M"), "momento": r.get("detalle", ""),
                     "marcador": f"{r['h']}-{r['a']}", "texto": str(j.get("texto", "")).replace("*", "")[:600],
                     "proximo": prox, "ganador": gan, "modelo": (modelo or {}).get("proximo_gol") or (modelo or {}).get("proxima_carrera"),
                     "modelo_final": (modelo or {}).get("final")}
        g.setdefault("vivo_hist", []).append({"momento": r.get("detalle", ""), "marcador": f"{r['h']}-{r['a']}", "proximo": prox,
                                               "ganador": gan, "modelo_final": (modelo or {}).get("final"),
                                               "modelo": (modelo or {}).get("proximo_gol") or (modelo or {}).get("proxima_carrera")})
        data["vivo_usados"] = data.get("vivo_usados", 0) + 1
        time.sleep(PAUSA_IA)
    except Exception as e:  # noqa: BLE001
        print(f"  ! comentario en vivo falló: {e}")


def resumen_dia(data):
    """Cuenta aciertos de la IA de un día terminado."""
    c = {"ganador": [0, 0], "marcador": [0, 0], "mercados": [0, 0], "alta": [0, 0], "pick": [0, 0]}
    for g in data.get("games") or []:
        ch = g.get("check")
        if not ch or (g.get("res") or {}).get("estado") != "post":
            continue
        for k in ("ganador", "marcador"):
            if ch[k] is not None:
                c[k][0] += ch[k]
                c[k][1] += 1
        if g["ia"]["confianza"] == "alta" and ch["ganador"] is not None:
            c["alta"][0] += ch["ganador"]
            c["alta"][1] += 1
        for v in ch["mercados"]:
            if v is not None:
                c["mercados"][0] += v
                c["mercados"][1] += 1
        if ch.get("pick") is not None:
            c["pick"][0] += ch["pick"]
            c["pick"][1] += 1
    return {"date": data.get("date"), **c}


# ---------- Contenido VIP cifrado (AES-GCM) ----------
VIP_KEY = os.environ.get("VIP_KEY", "").strip()
CAMPOS_VIP = ("ia", "analysis", "vivo")


def _aes():
    if not VIP_KEY:
        return None
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    import base64
    return AESGCM(base64.b64decode(VIP_KEY)), base64


def regalos_del_dia(juegos):
    """Regalos para el plan básico: el pick más seguro (solo quién gana) y, de OTRO deporte, un análisis con 2 mercados."""
    con = [g for g in juegos if g.get("ia")]
    con.sort(key=lambda g: (g["ia"]["confianza"] != "alta", -g["ia"]["prob"][g["ia"]["ganador"]]))
    if not con:
        return {"pick": None, "analisis": None}
    pick = con[0]
    otro = next((g for g in con[1:] if g.get("sport") != pick.get("sport") and g["ia"].get("mercados")), None) \
        or next((g for g in con[1:] if g.get("sport") != pick.get("sport")), None) or (con[1] if len(con) > 1 else None)
    return {"pick": pick.get("eid"), "analisis": otro.get("eid") if otro else None}


def dos_mercados(ia):
    """Los 2 mercados más probables, de tipos distintos (ej. fútbol: goles y córners; básquet: total y hándicap)."""
    out, tipos = [], set()
    for m in sorted(ia.get("mercados") or [], key=lambda m: -m.get("prob", 0)):
        base = str(m.get("tipo", "")).split("_")[0]
        if base in tipos:
            continue
        tipos.add(base)
        out.append(m)
        if len(out) == 2:
            break
    return out


def cifrar_vip(data):
    a = _aes()
    if not a:
        return data
    aes, base64 = a
    reg = regalos_del_dia(data.get("games") or [])
    for g in data.get("games") or []:
        g.pop("regalo", None)
        g["libre"] = g.get("eid") in (reg["pick"], reg["analisis"])
        visible_analisis = g.get("analysis") if g.get("eid") == reg["analisis"] else None
        paquete = {k: g.pop(k) for k in CAMPOS_VIP if k in g}
        if not paquete:
            continue
        if g.get("eid") == reg["analisis"] and "ia" in paquete:   # regalo: análisis + 2 mercados (el resto queda para VIP)
            g["ia"] = dict(paquete["ia"], mercados=dos_mercados(paquete["ia"]))
            g["ia"].pop("opciones", None)   # el pick seguro sí va (para la combinada gratis)
            g["analysis"] = visible_analisis
            g["regalo"] = "analisis"
        if g.get("eid") == reg["pick"] and "ia" in paquete:   # regalo: solo quién gana (lo demás queda para VIP)
            ia = paquete["ia"]
            g["ia"] = {"prob": ia.get("prob"), "ganador": ia.get("ganador"), "confianza": ia.get("confianza"), "mercados": [], "marcador": "", "razon": "", "pick": ia.get("pick")}
            g["regalo"] = "pick"
        g["tiene_ia"] = "ia" in paquete
        if "ia" in paquete and not g.get("p"):
            g["pb"] = paquete["ia"].get("prob")  # probabilidades visibles en el plan básico
        nonce = os.urandom(12)
        g["vip"] = base64.b64encode(nonce + aes.encrypt(nonce, json.dumps(paquete, ensure_ascii=False).encode(), None)).decode()
    return data


def descifrar_vip(data):
    a = _aes()
    for g in data.get("games") or []:
        if not g.get("vip") or not a:
            continue
        aes, base64 = a
        try:
            crudo = base64.b64decode(g["vip"])
            g.update(json.loads(aes.decrypt(crudo[:12], crudo[12:], None)))
            g.pop("vip", None)
        except Exception as e:  # noqa: BLE001
            print(f"  ! no se pudo descifrar un partido: {e}")
    return data


def leer(ruta, defecto):
    try:
        with open(ruta, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return defecto


def guardar(ruta, obj):
    if os.path.dirname(ruta):
        os.makedirs(os.path.dirname(ruta), exist_ok=True)
    with open(ruta, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)


def record(hist):
    tot = {"ganador": [0, 0], "marcador": [0, 0], "mercados": [0, 0], "alta": [0, 0], "pick": [0, 0]}
    for d in hist[-30:]:
        for k in tot:
            tot[k][0] += d.get(k, [0, 0])[0]
            tot[k][1] += d.get(k, [0, 0])[1]
    return {"dias": len(hist[-30:]), **tot}


# Rango normal de la línea de total (goles / carreras / puntos) por deporte
ESCALA = {"futbol": (0.5, 6.5), "beisbol": (4.5, 16.5), "hockey": (3.5, 8.5), "basquet": (120.5, 260.5), "americano": (25.5, 70.5)}


# ---------- Muchas formas de jugar un partido (como en las casas de apuestas), calculadas con matemáticas ----------
def _nd(x):
    import math
    return 0.5 * (1 + math.erf(x / math.sqrt(2)))


def _matriz_goles(lh, la, n=11, rho=0.0, disp=1.0):
    import math

    def pois(k, l):
        if disp <= 1.0 or l <= 0:
            return math.exp(-l) * l ** k / math.factorial(k)
        # binomial negativa: en béisbol las carreras varían el doble que su promedio (Poisson se queda corto)
        r = l / (disp - 1)
        p = r / (r + l)
        return math.exp(math.lgamma(k + r) - math.lgamma(r) - math.lgamma(k + 1) + r * math.log(p) + k * math.log(1 - p))
    m = [[pois(i, lh) * pois(j, la) for j in range(n)] for i in range(n)]
    if rho:
        m[0][0] *= 1 - lh * la * rho; m[0][1] *= 1 + lh * rho; m[1][0] *= 1 + la * rho; m[1][1] *= 1 - rho
    t = sum(map(sum, m))
    return [[v / t for v in f] for f in m]


def _estimar_goles(dep, pr, total=None):
    """Cuando no hay modelo de goles: busca los goles esperados de cada equipo que reproducen la probabilidad de
    ganar de la IA, usando el total de la casa de apuestas (o uno típico del deporte)."""
    try:
        T = float(total) - 0.2 if total else {"futbol": 2.7, "hockey": 6.0, "beisbol": 8.5}[dep]
        ph = pr["h"] / 100
        n = 21 if dep == "beisbol" else 11
        mejor = None
        for k in range(5, 96):
            s = k / 100
            m = _matriz_goles(T * s, T * (1 - s), n, -0.10 if dep == "futbol" else 0.0, 2.0 if dep == "beisbol" else 1.0)
            gh = sum(m[i][j] for i in range(n) for j in range(n) if i > j)
            ga = sum(m[i][j] for i in range(n) for j in range(n) if i < j)
            obj = gh if "d" in pr else gh / (gh + ga)
            err = abs(obj - ph)
            if mejor is None or err < mejor[0]:
                mejor = (err, s)
        s = mejor[1]
        return {"h": round(T * s, 2), "a": round(T * (1 - s), 2)}
    except Exception:  # noqa: BLE001
        return {}


def _linea_casa(x):
    """La línea principal que pondría una casa de apuestas para un valor esperado: la media (x,5) más cercana."""
    return math.floor(float(x)) + 0.5


# Cuánto se puede alejar una línea de total del total de la casa (o del esperado) para que sea una línea que de verdad ofrecen
MARGEN_TOTAL = {"beisbol": 2.0, "hockey": 1.0, "basquet": 3.0, "americano": 3.0}
# Cuánto se puede alejar un hándicap de la línea principal de la casa (las casas dan alternativas solo cerca de su línea)
MARGEN_HANDICAP = {"basquet": 3.0, "americano": 3.0}


# Líneas que las casas de apuestas dan siempre, por mercado (si la casa no dice otra cosa)
RANGO_LINEA = {"goles": (0.5, 4.5), "corners": (6.5, 12.5), "tarjetas": (1.5, 6.5)}


def linea_existe(tipo, linea, eq, g):
    """¿Esta línea la ofrecen de verdad las casas de apuestas? Revisa las líneas de la casa antes de cada mercado."""
    dep, base = g.get("sport"), tipo.split("_")[0]
    if base in RANGO_LINEA:
        lo, hi = RANGO_LINEA[base]
        if not (lo <= linea <= hi) or (linea * 2) % 2 != 1:
            return False  # ej. "más de 15,5 córners" o "más de 3 goles" no existen como línea normal
    if base == "corners":
        cc = (g.get("casa_extra") or {}).get("corners")
        if cc and min(abs(linea - c) for c in cc) > 2:
            return False  # muy lejos de los córners que da la casa
    if tipo == "handicap":
        a = abs(linea)
        if dep == "futbol" and a not in (0.5, 1.5, 2.5):
            return False
        if dep in ("hockey", "beisbol") and a not in (1.5, 2.5):
            return False  # puck line / run line: 1,5 (y 2,5 alternativo)
    return True


def opciones(g, ia):
    """Calcula la probabilidad de muchos mercados distintos: doble oportunidad, empate no apuesta, goles por equipo,
    gana y más de X, hándicap, totales... Con el modelo matemático (Poisson / normal) ajustado a la probabilidad final."""
    dep, mo, pr = g.get("sport"), g.get("modelo") or {}, ia["prob"]
    H, A = g.get("home"), g.get("away")
    nom = {"h": H, "a": A}
    out = []

    def add(tipo, nombre, prob, **extra):
        if prob is None:
            return
        p = round(100 * prob, 1) if prob <= 1 else round(prob, 1)
        extra = {k: v for k, v in extra.items() if v is not None}
        if 55 <= p <= 97 or (extra.get("casa") and 40 <= p <= 97):  # la línea de la casa se muestra siempre
            out.append(dict(tipo=tipo, nombre=nombre, prob=p, **extra))

    if "d" in pr:  # resultado con empate (fútbol)
        ph, pd, pa = pr["h"] / 100, pr["d"] / 100, pr["a"] / 100
        add("doble_1x", f"{H} o empate", ph + pd)
        add("doble_x2", f"{A} o empate", pa + pd)
        add("doble_12", "No hay empate (gana cualquiera)", ph + pa)
        if ph + pa > 0:
            add("dnb", f"{H} (empate no apuesta)", ph / (ph + pa), equipo="h")
            add("dnb", f"{A} (empate no apuesta)", pa / (ph + pa), equipo="a")
    esp = mo.get("esperado") or {}
    if dep in ("futbol", "hockey", "beisbol") and not (esp.get("h") and esp.get("a")):
        esp = _estimar_goles(dep, pr, (g.get("casa") or {}).get("total"))  # sin modelo: se estima con la prob. y el total de la casa
    if dep in ("futbol", "hockey", "beisbol") and esp.get("h") and esp.get("a"):
        lh, la = float(esp["h"]), float(esp["a"])
        tc0 = (g.get("casa") or {}).get("total")
        if dep in ("hockey", "beisbol") and tc0 and lh + la > 0:  # la casa sabe el total: se reparte entre los dos equipos
            k0 = (float(tc0) - 0.2) / (lh + la)
            lh, la = lh * k0, la * k0
        n = 21 if dep == "beisbol" else 11
        m = _matriz_goles(lh, la, n, -0.10 if dep == "futbol" else 0.0, 2.0 if dep == "beisbol" else 1.0)
        rng = range(n)
        P = lambda f: sum(m[i][j] for i in rng for j in rng if f(i, j))
        # ajuste: que quién gana coincida con la probabilidad final de la IA
        mh, ma = P(lambda i, j: i > j), P(lambda i, j: i < j)
        fh = (pr["h"] / 100) / mh if mh > 0 and "d" in pr else 1
        fa = (pr["a"] / 100) / ma if ma > 0 and "d" in pr else 1
        u = {"futbol": "goles", "hockey": "goles", "beisbol": "carreras"}[dep]
        if dep == "futbol":
            for l in (0.5, 1.5, 2.5, 3.5):
                add("goles_mas", f"Más de {num(l)} goles", P(lambda i, j, l=l: i + j > l), linea=l)
            for l in (1.5, 2.5, 3.5, 4.5):
                add("goles_menos", f"Menos de {num(l)} goles", P(lambda i, j, l=l: i + j < l), linea=l)
            add("ambos_marcan_si", "Ambos marcan: sí", P(lambda i, j: i > 0 and j > 0), linea=0)
            add("ambos_marcan_no", "Ambos marcan: no", P(lambda i, j: i == 0 or j == 0), linea=0)
            for k, f in (("h", fh), ("a", fa)):
                gana = (lambda i, j: i > j) if k == "h" else (lambda i, j: j > i)
                for l in (1.5, 2.5):
                    add("gana_y_mas", f"Gana {nom[k]} y más de {num(l)} goles", min(0.99, f * P(lambda i, j, l=l, gana=gana: gana(i, j) and i + j > l)), equipo=k, linea=l)
        else:
            # como en las casas de apuestas: la línea de total es la de la casa (o la más cercana a lo esperado) y ±1
            tc = (g.get("casa") or {}).get("total")
            centro = float(tc) if tc else _linea_casa(lh + la)
            for l in sorted({centro - 1, centro, centro + 1}):
                if l > 0:
                    ec = (l == tc) or None
                    marca = " (línea de la casa)" if ec else ""
                    add("puntos_mas", f"Más de {num(l)} {u}{marca}", P(lambda i, j, l=l: i + j > l), linea=l, casa=ec)
                    add("puntos_menos", f"Menos de {num(l)} {u}{marca}", P(lambda i, j, l=l: i + j < l), linea=l, casa=ec)
            # línea de 1,5 (run line / puck line)
            dog = "a" if pr["h"] >= pr["a"] else "h"
            add("handicap", f"{nom[dog]} hándicap +1,5", P(lambda i, j: (j + 1.5 > i) if dog == "a" else (i + 1.5 > j)), equipo=dog, linea=1.5)
            add("handicap", f"{nom['a' if dog == 'h' else 'h']} hándicap -1,5", P(lambda i, j: (i - 1.5 > j) if dog == "a" else (j - 1.5 > i)), equipo="a" if dog == "h" else "h", linea=-1.5)
        for k, idx in (("h", 0), ("a", 1)):
            if dep == "futbol":
                lineas = (0.5, 1.5)
            else:
                # béisbol y hockey: total por equipo como lo dan las casas (ej. 4,5 o 5,5 carreras), nunca líneas
                # bajísimas que no existen en las casas (ej. "anota más de 1,5 carreras")
                c = _linea_casa(lh if k == "h" else la)
                lineas = tuple(x for x in (c - 1, c) if x >= (2.5 if dep == "beisbol" else 1.5))
                lc_eq = ((g.get("casa_extra") or {}).get("eq_total") or {}).get(k)
                if lc_eq:  # la casa dice qué totales por equipo da: solo esos (o a 1 de distancia)
                    lineas = tuple(sorted({x for x in lc_eq} | {x - 1 for x in lc_eq if x - 1 >= 0.5}))
            for l in lineas:
                f = (lambda i, j, l=l: i > l) if k == "h" else (lambda i, j, l=l: j > l)
                add("equipo_mas", f"{nom[k]} anota más de {num(l)} {u}", P(f), equipo=k, linea=l)
        if dep == "futbol":
            fav = "h" if pr["h"] >= pr["a"] else "a"
            dog = "a" if fav == "h" else "h"
            add("handicap", f"{nom[dog]} hándicap +1,5", P(lambda i, j: (j + 1.5 > i) if dog == "a" else (i + 1.5 > j)), equipo=dog, linea=1.5)
    elif dep in ("basquet", "americano") and mo.get("margen_local") is not None:
        sd_m, sd_t = (12.0, 18.0) if dep == "basquet" else (13.5, 10.0)
        mg = float(mo["margen_local"])
        # como en las casas de apuestas: el favorito DA puntos (-X) y el otro RECIBE puntos (+X)
        fav = "h" if mg >= 0 else "a"
        dog = "a" if fav == "h" else "h"
        am = abs(mg)
        lf, ld = ((1.5, 3.5, 5.5, 7.5, 9.5), (2.5, 5.5, 9.5, 13.5)) if dep == "basquet" else ((1.5, 3.5, 6.5), (3.5, 6.5, 10.5, 13.5))
        casa = g.get("casa") or {}
        lc = casa.get("linea") if casa.get("fav") in ("h", "a") else None  # la línea principal de la casa de apuestas
        if lc:  # hay línea de la casa: el favorito es el de la casa y solo líneas a ±3 de la suya (las alternativas que dan)
            fav = casa["fav"]
            dog = "a" if fav == "h" else "h"
            am = mg if fav == "h" else -mg  # margen esperado a favor del favorito de la casa (puede ser negativo)
            mx = MARGEN_HANDICAP.get(dep, 3.0)
            lf = tuple(sorted(x for x in (lc - mx, lc - 1, lc, lc + 1) if x > 0))
            ld = tuple(sorted(x for x in (lc, lc + 1, lc + 2, lc + mx) if x > 0))
        for l in lf:
            add("handicap", f"{nom[fav]} hándicap -{num(l)}" + (" (línea de la casa)" if l == lc else ""), _nd((am - l) / sd_m), equipo=fav, linea=-l, casa=(l == lc) or None)
        for l in ld:
            add("handicap", f"{nom[dog]} hándicap +{num(l)}" + (" (línea de la casa)" if l == lc else ""), _nd((l - am) / sd_m), equipo=dog, linea=l, casa=(l == lc) or None)
        te = mo.get("total_esperado")
        if te:
            base = round(te) + 0.5
            tc = (g.get("casa") or {}).get("total")  # total de la casa de apuestas
            centro = float(tc) if tc else base  # como en las casas: alrededor del total de la casa
            mx = MARGEN_TOTAL.get(dep, 3.0) if tc else (10 if dep == "basquet" else 7)  # con línea de la casa: solo ±3 (lo que dan)
            for l in sorted({centro + d for d in (-mx, -2, 0, 2, mx)}):
                ec = (l == tc) or None
                marca = " (línea de la casa)" if ec else ""
                add("puntos_mas", f"Más de {num(l)} puntos{marca}", 1 - _nd((l - te) / sd_t), linea=l, casa=ec)
                add("puntos_menos", f"Menos de {num(l)} puntos{marca}", _nd((l - te) / sd_t), linea=l, casa=ec)
    out.sort(key=lambda o: -o["prob"])
    vistos, res = set(), []
    for o in out:
        k = (o["tipo"], o.get("equipo"), o.get("linea"))
        if k not in vistos:
            vistos.add(k)
            res.append(o)
    return res[:14]


def evaluar(m, h, a, fin, r):
    """¿Se cumplió este mercado? True, False o None (todavía no se sabe / devuelto)."""
    t, l, eq = m.get("tipo", ""), m.get("linea") or 0, m.get("equipo")
    tot = h + a
    def total(v, mas):
        if v is None:
            return None
        if mas:
            return True if v > l else (False if fin else None)
        return False if v > l else (True if fin else None)
    mio, otro = (h, a) if eq != "a" else (a, h)
    if t in ("goles_mas", "puntos_mas"): return total(tot, True)
    if t in ("goles_menos", "puntos_menos"): return total(tot, False)
    if t == "corners_mas": return total(r.get("corners"), True)
    if t == "corners_menos": return total(r.get("corners"), False)
    if t == "tarjetas_mas": return total(r.get("tarjetas"), True)
    if t == "tarjetas_menos": return total(r.get("tarjetas"), False)
    if t == "ambos_marcan_si": return True if (h > 0 and a > 0) else (False if fin else None)
    if t == "ambos_marcan_no": return False if (h > 0 and a > 0) else (True if fin else None)
    if t == "equipo_mas": return True if mio > l else (False if fin else None)
    if not fin:
        return None
    if t == "ganador": return ("h" if h > a else "a" if a > h else "d") == m.get("lado")
    if t == "doble": return (h >= a) if m.get("lado") == "h" else (a >= h)
    if t == "doble_1x": return h >= a
    if t == "doble_x2": return a >= h
    if t == "doble_12": return h != a
    if t == "dnb": return None if h == a else mio > otro
    if t == "gana_y_mas": return mio > otro and tot > l
    if t == "handicap": return None if mio + l == otro else mio + l > otro
    return None


def elegir_pick(ia, g):
    """El pick recomendado: si el favorito es claro (70%+), quién gana. Si el partido es parejo,
    la opción más segura: doble oportunidad o el mercado con más probabilidad (ej. más de 1,5 goles)."""
    pr, gan = ia["prob"], ia["ganador"]
    nom = {"h": g.get("home"), "a": g.get("away")}
    cand = [{"tipo": "ganador", "lado": gan, "prob": pr[gan], "nombre": ("Empate" if gan == "d" else f"Gana {nom[gan]}")}]
    if "d" in pr:
        lado = "h" if pr["h"] >= pr["a"] else "a"
        cand.append({"tipo": "doble", "lado": lado, "prob": round(pr[lado] + pr["d"], 1),
                     "nombre": f"{nom[lado]} o empate (doble oportunidad)"})
    for m in (ia.get("mercados") or []) + (ia.get("opciones") or []):
        c = {k: m[k] for k in ("tipo", "linea", "equipo", "nombre", "prob") if k in m}
        cand.append(c)
    empate_alto = pr.get("d", 0) >= 28   # partido de mucho empate: mejor doble oportunidad o goles que "gana X"
    if pr[gan] >= 70 and not empate_alto:
        return cand[0]
    buenos = [c for c in cand if c["prob"] <= 92 and not (empate_alto and c is cand[0])]
    mejor = max(buenos, key=lambda c: c["prob"]) if buenos else cand[0]
    if not empate_alto and mejor is not cand[0] and cand[0]["prob"] >= mejor["prob"] - 3:
        return cand[0]
    return mejor


def reparar_lineas(g, ia):
    """Predicción ya hecha hoy y partido sin empezar: recalcula las opciones con las líneas de la casa y
    quita los hándicaps con el signo al revés (el favorito siempre con -, el otro con +). No llama a la IA."""
    pr = ia.get("prob") or {}
    fav = "h" if pr.get("h", 0) >= pr.get("a", 0) else "a"
    merc = []
    for m in ia.get("mercados") or []:
        if m.get("tipo") == "handicap":
            if (m.get("equipo") == fav) != (float(m.get("linea") or 0) < 0):
                continue
            m["nombre"] = nombre_mercado(m, g)
        merc.append(m)
    ia["mercados"] = merc
    try:
        ia["opciones"] = opciones(g, ia)
    except Exception as e:  # noqa: BLE001
        print(f"  ! opciones: {e}")
    ia["pick"] = elegir_pick(ia, g)


def validar(texto, g):
    """Revisa la respuesta de la IA y la deja ordenada. Si viene mal, devuelve None."""
    t = texto.strip()
    if t.startswith("```"):
        t = t.strip("`").split("\n", 1)[-1]
    try:
        r = json.loads(t[t.find("{"): t.rfind("}") + 1])
    except ValueError:
        print("  ! la IA no devolvió JSON válido")
        return None
    claves = ["h", "d", "a"] if g.get("sport") == "futbol" else ["h", "a"]
    try:
        pr = {k: max(0.0, float((r.get("prob") or {}).get(k, 0))) for k in claves}
    except (TypeError, ValueError):
        return None
    tot = sum(pr.values())
    if tot <= 0:
        return None
    pr = {k: round(100 * v / tot, 1) for k, v in pr.items()}
    base = (g.get("modelo") or {}).get("prob") or {}
    if all(k in base for k in pr):  # como los profesionales: la IA no se aleja más de 6 puntos del modelo (que ya incluye la casa)
        pr = {k: min(max(v, base[k] - 6), base[k] + 6) for k, v in pr.items()}  # medido: con ±10 se confiaba de más (65-75% acertaba 57%)
        t2 = sum(pr.values())
        pr = {k: round(100 * v / t2, 1) for k, v in pr.items()}
    if "d" in pr:  # fútbol: modelos y casas subestiman el empate (sobre todo con favorito claro y en partidos parejos)
        objetivo = min(40.0, max(pr["d"], 22.0) + (4.0 if abs(pr["h"] - pr["a"]) < 10 else 0.0))
        if objetivo > pr["d"]:
            resto, falta = pr["h"] + pr["a"], objetivo - pr["d"]
            pr = {"h": round(pr["h"] - falta * pr["h"] / resto, 1), "d": round(objetivo, 1), "a": round(pr["a"] - falta * pr["a"] / resto, 1)}
    gan = max(pr, key=pr.get)  # el ganador siempre es el de mayor probabilidad
    conf = r.get("confianza") if r.get("confianza") in ("alta", "media", "baja") else "media"
    if conf == "alta" and pr[gan] < 65:
        conf = "media"
    if conf == "alta" and pr.get("d", 0) >= 28:
        conf = "media"  # mucho empate posible: el ganador no es una jugada segura
    merc = []
    validos = TIPOS_F if g.get("sport") == "futbol" else TIPOS_O
    for m in (r.get("mercados") or [])[:5]:
        try:
            tipo = str(m["tipo"])
            if tipo not in validos:
                continue
            linea = float(m.get("linea") or 0)
            if tipo.startswith("ambos"):
                linea = 0
            elif tipo != "handicap" and linea == int(linea):
                linea += 0.5  # evita empates en la línea (8 -> 8.5)
            eq = m.get("equipo") if m.get("equipo") in ("h", "a") else "h"
            if tipo.startswith("puntos") and not (ESCALA.get(g.get("sport"), (0, 9999))[0] <= linea <= ESCALA.get(g.get("sport"), (0, 9999))[1]):
                continue  # línea absurda para este deporte (ej. 168,5 carreras en béisbol)
            ref = (g.get("casa") or {}).get("total") or ((g.get("modelo") or {}).get("total_esperado"))
            if tipo.startswith("puntos") and ref and abs(linea - float(ref)) > MARGEN_TOTAL.get(g.get("sport"), 9999):
                continue  # línea que la casa de apuestas no ofrece (muy lejos de su total)
            if not linea_existe(tipo, linea, eq, g):
                continue  # línea que las casas no ofrecen
            mm = {"tipo": tipo, "linea": linea, "prob": max(0.0, min(100.0, float(m["prob"])))}
            if tipo == "handicap":
                # como en las casas de apuestas: el favorito siempre con línea negativa (-5.5) y el otro con positiva (+5.5)
                fav = "h" if pr.get("h", 0) >= pr.get("a", 0) else "a"
                cs = g.get("casa") or {}
                if cs.get("linea") and cs.get("fav") in ("h", "a") and g.get("sport") in MARGEN_HANDICAP:
                    fav = cs["fav"]  # el favorito es el que dice la casa
                    if abs(abs(linea) - float(cs["linea"])) > MARGEN_HANDICAP[g["sport"]]:
                        continue  # hándicap que la casa no ofrece (muy lejos de su línea)
                if (eq == fav) != (linea < 0):
                    continue
                mm["equipo"] = eq
            mm["nombre"] = nombre_mercado(mm, g)
            merc.append(mm)
        except (KeyError, TypeError, ValueError):
            pass
    marc = str(r.get("marcador") or "")[:20]
    try:
        x, y = [int(v) for v in marc.replace(" ", "").split("-")[:2]]
        if x + y > ESCALA.get(g.get("sport"), (0, 9999))[1] * 1.6:
            marc = ""  # marcador fuera de escala para este deporte
    except ValueError:
        pass
    out = {
        "prob": pr, "ganador": gan, "confianza": conf,
        "marcador": marc, "mercados": merc,
        "razon": str(r.get("razon") or "")[:240],
        "analisis": str(r.get("analisis") or "").replace("*", "").strip(),
    }
    try:
        out["opciones"] = opciones(g, out)
    except Exception as e:  # noqa: BLE001
        print(f"  ! opciones falló en {g.get('home')}: {e}")
        out["opciones"] = []
    out["pick"] = elegir_pick(out, g)
    return out


# Ejemplos de "pick con mejor pago" con líneas que sí existen en las casas, según el deporte
EJ_VALOR = {
    "futbol": "hándicap -1.5, gana y más de 1.5 goles, o el favorito anota más de 1.5 goles",
    "beisbol": "run line -1.5, o el favorito anota más de 4.5 carreras (total por equipo cerca de lo que da la casa)",
    "hockey": "puck line -1.5, o el favorito anota más de 2.5 goles",
    "basquet": "hándicap cercano a la línea de la casa, ej. si la casa da -6.5, entonces -4.5 o -6.5 (nunca a más de 3 puntos de la línea de la casa)",
    "americano": "hándicap cercano a la línea de la casa, ej. si la casa da -7.5, entonces -3.5 o -7.5",
}


def pedir_ia(g, fecha_txt):
    if not GEMINI_KEY:
        return None
    datos = {k: g.get(k) for k in ("league", "time", "home", "away", "rec", "p", "cuotas", "form", "injuries_by_team", "contexto", "modelo")}
    datos["deporte"] = {"futbol": "fútbol", "basquet": "básquetbol", "beisbol": "béisbol (el marcador son carreras, normalmente entre 0 y 12 por equipo)",
                        "americano": "fútbol americano (NFL)", "hockey": "hockey sobre hielo (el marcador son goles, normalmente entre 0 y 7)"}.get(g.get("sport"), g.get("sport"))
    empate = "futbol" == g.get("sport")
    prompt = (
        "Eres un analista deportivo de élite. Trabajas con el mismo método que los mejores analistas y modelos "
        "del mundo (Dixon-Coles, SPI de FiveThirtyEight, modelos profesionales de béisbol y NBA, mercados eficientes). "
        f"Analiza este partido que se juega hoy {fecha_txt} (hora de Chile).\n\n"
        + experto.instrucciones(g.get("sport")) + (experto.INSTRUCCION_MODELO if g.get("modelo") else "") + "\n\n"
        "DATOS REALES DE HOY:\n" + json.dumps(datos, ensure_ascii=False) + "\n\n"
        "Significado: rec = récord de temporada; p = probabilidad base de ganar en % según las casas de apuestas "
        "(h local, a visita, d empate); form = últimos 5 partidos (G gana, P pierde, E empata, el más reciente al "
        "final); injuries_by_team = bajas (JUGADOR CLAVE = lidera estadísticas de su equipo). "
        + experto.SIGNIFICADO_CONTEXTO + "\n"
        "Si un dato no está, no lo inventes: usa lo que sepas de los equipos con prudencia y baja la confianza.\n\n"
        "TAREA: sigue el método paso a paso. Decide la probabilidad de cada resultado, quién es más probable que "
        "gane, el marcador más probable y los mercados con más probabilidad. En el análisis explica con números "
        "concretos de los datos (no frases genéricas) por qué.\n\n"
        "Responde SOLO con un JSON válido con estas claves:\n"
        '{"prob": {"h": número, ' + ('"d": número, ' if empate else '') + '"a": número} (suman 100),\n'
        ' "ganador": "local" | "visita"' + (' | "empate"' if empate else '') + ',\n'
        ' "confianza": "alta" | "media" | "baja",\n'
        ' "marcador": "marcador o puntaje estimado, ej 2-1 o 112-105",\n'
        ' "mercados": [{"tipo": uno de ' + json.dumps(TIPOS_F if empate else TIPOS_O) + ', "linea": número '
        '(ej 2.5 goles, 8.5 corners, 4.5 tarjetas amarillas, 215.5 puntos, -5.5 hándicap), "equipo": "h" o "a" '
        '(solo para handicap; como en las casas de apuestas, el favorito SIEMPRE con línea negativa, ej. -5.5, y el otro equipo '
        'con línea positiva, ej. +5.5), "prob": número 0-100}] (3 a 5 mercados con mayor probabilidad. Incluye SIEMPRE al '
        'menos uno seguro de línea baja con probabilidad alta (ej. más de 1.5 o 0.5 goles, más de 7.5 corners, '
        'más de 2.5 tarjetas, o un total bajo en otros deportes). Usa corners o tarjetas solo si conoces bien el '
        'estilo de los equipos),\n'
        ' "razon": "una frase de por qué gana ese equipo",\n'
        ' "analisis": "texto en español latino, sin markdown ni asteriscos, con estos títulos en líneas propias: '
        'Cómo llegan / Bajas y descanso / Claves del partido / Predicción. Usa los números de los datos. En Predicción, si el '
        'favorito no supera 60% (partido parejo), NO recomiendes el ganador como apuesta principal: recomienda la opción '
        'más segura (doble oportunidad o un mercado de alta probabilidad como más de 1.5 goles o corners) y explica por qué; '
        'y en la línea siguiente escribe siempre "Posible ganador: (equipo) (porcentaje)". Si el favorito es claro, recomienda que gana y en la línea siguiente escribe "Pick con mejor pago: (jugada) (porcentaje)" '
        'con una jugada del favorito que pague más que ganar directo (ej. ' + EJ_VALOR.get(g.get("sport"), "hándicap del favorito con signo menos") + '; '
        'en hándicap el favorito SIEMPRE con signo menos). '
        'Máximo 230 palabras."}\n'
        "Confianza alta solo si el favorito supera 65% y la información lo respalda.\n"
        "LÍNEAS REALES: usa SOLO líneas que de verdad ofrecen las casas de apuestas. Si en los datos viene la línea de la casa "
        "(cuotas: hándicap y total), tus totales y hándicaps deben estar en esa línea o muy cerca (béisbol ±1 carrera, hockey ±1 gol, "
        "básquet ±3 puntos del total y del hándicap de la casa, fútbol americano ±3; con la casa, el favorito del hándicap es el de la casa). "
        "Si vienen \"Otras líneas de la casa\" (totales por equipo, córners), usa esas líneas o una de distancia. Fútbol: hándicap solo ±0,5, ±1,5 o ±2,5; "
        "hockey y béisbol: hándicap ±1,5. Córners entre 6,5 y 12,5 y tarjetas entre 1,5 y 6,5. En béisbol, el total de carreras de un equipo en las casas suele estar entre 3,5 y 5,5: "
        "NUNCA recomiendes líneas que no existen como \"anota más de 1.5 carreras\" o \"más de 2.5 carreras\" en el partido. "
    )
    t = gemini(prompt, 0.4)
    if not t:
        return None
    try:
        return validar(t, g)
    except Exception as e:  # noqa: BLE001
        print(f"  ! respuesta IA no válida: {e}")
    return None


def main():
    ahora = datetime.now(TZ)
    hoy = ahora.strftime("%Y-%m-%d")
    previo = descifrar_vip(leer("data.json", {}))
    hist = leer("historial.json", [])

    if "--resultados" in sys.argv and previo.get("date") and previo["date"] != hoy:
        if ahora.hour < 6:  # de madrugada: termina los partidos de ayer que seguían en vivo
            if previo.get("games"):
                actualizar_resultados(previo["games"])
                previo["live_updated"] = ahora.strftime("%H:%M")
                guardar("data.json", cifrar_vip(previo))
            print("Resultados de ayer actualizados.")
            return
        print("Día nuevo: se cargan los partidos de hoy (los análisis los hace la pasada diaria).")
        sys.argv.remove("--resultados")
        global MAX_IA
        MAX_IA = 0  # rápido: sin IA, solo los partidos de hoy

    if "--resultados" in sys.argv:  # modo en vivo: solo actualiza marcadores y aciertos
        if previo.get("games") and previo.get("date") == hoy:
            actualizar_resultados(previo["games"])
            vivos = [g for g in previo["games"] if (g.get("res") or {}).get("estado") == "in" and g.get("ia")]
            vivos.sort(key=lambda g: g["ia"]["confianza"] != "alta")
            for g in vivos:
                comentario_vivo(g, previo)
            previo["live_updated"] = ahora.strftime("%H:%M")
            guardar("data.json", cifrar_vip(previo))
        print("Resultados actualizados.")
        return

    # Cierra el día anterior: resultados finales y conteo de aciertos al historial.
    if previo.get("date") and previo["date"] != hoy and previo.get("games"):
        actualizar_resultados(previo["games"])
        hist = [d for d in hist if d.get("date") != previo["date"]] + [resumen_dia(previo)]
        guardar("historial.json", hist[-120:])
        guardar(f"dias/{previo['date']}.json", previo)

    dias = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"]
    meses = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
             "septiembre", "octubre", "noviembre", "diciembre"]
    fecha_txt = f"{dias[ahora.weekday()]} {ahora.day} de {meses[ahora.month - 1]}"

    juegos = partidos_de_hoy()
    print(f"\n{len(juegos)} partidos hoy. Descargando detalles…")
    for g in juegos:
        completar(g)

    # Las predicciones ya hechas hoy NO se cambian (sobre todo si el partido ya empezó).
    antes = {x.get("eid"): x for x in previo.get("games") or []} if previo.get("date") == hoy else {}
    for g in juegos:
        v = antes.get(g["eid"])
        if v and v.get("ia"):
            g["ia"], g["analysis"] = v["ia"], v.get("analysis")
            if v.get("vivo"):
                g["vivo"] = v["vivo"]
            if datetime.fromisoformat(g["inicio"]) > ahora:  # aún no empieza: corrige las líneas de hándicap
                g["modelo"] = v.get("modelo") or g.get("modelo")
                try:
                    reparar_lineas(g, g["ia"])
                except Exception as e:  # noqa: BLE001
                    print(f"  ! no se pudieron revisar las líneas de {g['home']} vs {g['away']}: {e}")

    pendientes = [g for g in juegos if not g.get("ia") and datetime.fromisoformat(g["inicio"]) > ahora]
    orden_liga = {nombre: i for i, (_, _, nombre) in enumerate(LIGAS)}
    pendientes.sort(key=lambda g: (g["p"] is None, orden_liga.get(g.get("league"), 50), -len(g.get("injuries") or [])))
    hechos = fallos = seguidos = 0
    for g in pendientes if GEMINI_KEY else []:
        if hechos >= MAX_IA:
            break
        if not ia_disponible():
            print("  ! La IA no tiene cuota por hoy. Se guardan los partidos sin análisis.")
            break
        if seguidos >= 4:
            print("  ! La IA falló 4 veces seguidas. Se guardan los partidos y se reintenta en la próxima pasada.")
            break
        if minutos() > LIMITE_DIARIO:
            print(f"  ! Se acabó el tiempo ({LIMITE_DIARIO:g} min). Se guarda lo hecho; el resto en la próxima pasada.")
            break
        print(f"IA analizando {g['home']} vs {g['away']}…")
        experto.contexto(g, get_json)
        g["modelo"] = experto.modelo(g)
        ia = pedir_ia(g, fecha_txt)
        if ia:
            g["analysis"] = ia.pop("analisis")
            g["ia"] = ia
            hechos += 1
            seguidos = 0
        else:
            fallos += 1
            seguidos += 1
        time.sleep(PAUSA_IA)

    for g in juegos:
        g.pop("injuries_by_team", None)
        g.pop("contexto", None)
    actualizar_resultados(juegos)

    # Laboratorio privado de cuotas altas (solo administrador; cifrado con LAB_KEY). Nunca rompe el robot.
    try:
        import lab
        lab.correr(juegos, hoy, ahora, gemini if GEMINI_KEY else None, leer, MAX_IA > 0)
    except Exception as e:  # noqa: BLE001
        print(f"  ! Laboratorio: {e}")

    salida = {
        "date": hoy, "label": fecha_txt, "updated": ahora.strftime("%H:%M"),
        "source": f"Datos de ESPN y análisis de IA ({_modelo_ok or GEMINI_MODEL}), actualizados hoy a las {ahora.strftime('%H:%M')}. Horario de Chile.",
        "record": record(hist), "vivo_usados": previo.get("vivo_usados", 0) if previo.get("date") == hoy else 0,
        "games": juegos,
    }
    guardar("data.json", cifrar_vip(salida))
    print(f"\nListo: {len(juegos)} partidos, {hechos} análisis nuevos de IA.")


if __name__ == "__main__":
    main()
