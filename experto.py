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
NHLAPI = "https://api-web.nhle.com/v1"
SV_LIGA = 0.900  # porcentaje de atajadas promedio de la NHL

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
    previos, jugados = [], []
    for ev in j.get("events") or []:
        try:
            f = datetime.fromisoformat(ev["date"].replace("Z", "+00:00"))
        except (KeyError, ValueError):
            continue
        if f >= inicio - timedelta(hours=3):
            continue
        previos.append(f)
        comp = (ev.get("competitions") or [{}])[0]
        yo = next((x for x in comp.get("competitors") or [] if str((x.get("team") or {}).get("id")) == str(tid)), None)
        otro = next((x for x in comp.get("competitors") or [] if x is not yo), None)
        if yo and otro and ((comp.get("status") or {}).get("type") or {}).get("completed"):
            pts = lambda x: _f((x.get("score") or {}).get("value") if isinstance(x.get("score"), dict) else x.get("score"))
            if pts(yo) is not None and pts(otro) is not None:
                jugados.append((f, yo.get("homeAway"), pts(yo) - pts(otro), pts(yo), pts(otro)))
    if not previos:
        return None
    ult = max(previos)
    horas = (inicio - ult).total_seconds() / 3600
    out = {
        "dias_de_descanso": max(0, round(horas / 24 - 0.5)),
        "jugo_ayer": horas < 36,
        "partidos_ultimos_7_dias": sum(1 for f in previos if f > inicio - timedelta(days=7)),
        "tercer_partido_en_4_noches": sum(1 for f in previos if f > inicio - timedelta(hours=84)) >= 2,
    }
    jugados.sort()
    if jugados:
        gira = 0
        for _, lado, *_x in reversed(jugados):  # partidos seguidos de visita antes de hoy
            if lado != "away":
                break
            gira += 1
        out["partidos_seguidos_de_visita"] = gira
        u10 = jugados[-10:]
        out["ultimos10"] = {"ganados": sum(1 for x in u10 if x[2] > 0), "perdidos": sum(1 for x in u10 if x[2] < 0),
                            "dif_por_partido": _r(sum(x[2] for x in u10) / len(u10), 1)}
        u6 = jugados[-6:]
        out["ultimos6"] = {"a_favor_por_partido": _r(sum(x[3] for x in u6) / len(u6)), "en_contra_por_partido": _r(sum(x[4] for x in u6) / len(u6)),
                           "partidos": len(u6), "forma": "".join("G" if x[2] > 0 else "E" if x[2] == 0 else "P" for x in u6)}
    return out


_eficiencia = {}


def _eficiencia_espn(get_json, ruta, tid, pts_contra):
    """Lo que miden los analistas de NBA: posesiones (pace), rating ofensivo y defensivo (puntos cada 100 posesiones),
    net rating y los Cuatro Factores de Dean Oliver (eFG%, pérdidas, rebote ofensivo y tiros libres)."""
    clave = f"{ruta}-{tid}"
    if clave in _eficiencia:
        return _eficiencia[clave]
    j = get_json(f"{ESPN_SITE}/{ruta}/teams/{tid}/statistics", intentos=2) or {}
    st = {}
    for c in ((j.get("results") or {}).get("stats") or {}).get("categories") or []:
        for x in c.get("stats") or []:
            st[x.get("name")] = _f(x.get("value"))
    fga, fgm, fta = st.get("avgFieldGoalsAttempted"), st.get("avgFieldGoalsMade"), st.get("avgFreeThrowsAttempted")
    ftm, orb, tov, pts = st.get("avgFreeThrowsMade"), st.get("avgOffensiveRebounds"), st.get("avgTurnovers"), st.get("avgPoints")
    tres = None
    if st.get("threePointFieldGoalsMade") and st.get("fieldGoalsMade") and fgm:
        tres = st["threePointFieldGoalsMade"] / st["fieldGoalsMade"] * fgm  # triples por partido
    if not all(v for v in (fga, fgm, fta, orb, tov, pts)):
        _eficiencia[clave] = None
        return None
    pos = fga + 0.44 * fta - orb + tov  # posesiones por partido
    out = {"pace": _r(pos, 1), "rating_ofensivo": _r(100 * pts / pos, 1)}
    if pts_contra:
        out["rating_defensivo"] = _r(100 * pts_contra / pos, 1)
        out["net_rating"] = _r(out["rating_ofensivo"] - out["rating_defensivo"], 1)
    out["cuatro_factores"] = {"efg_pct": _r(100 * (fgm + 0.5 * (tres or 0)) / fga, 1), "perdidas_pct": _r(100 * tov / pos, 1),
                              "rebote_ofensivo_pct": _r(100 * orb / max(1.0, fga - fgm), 1), "tiros_libres_por_tiro": _r((ftm or 0) / fga, 3)}
    _eficiencia[clave] = out
    return out


# ------------------------------------------------------------------ NFL (estadísticas de ESPN)
_nfl = {}


def _eficiencia_nfl(get_json, ruta, tid):
    """Lo que miran los analistas de NFL: eficiencia por jugada (yardas por jugada a favor y en contra, que es la base
    de EPA/DVOA), pase y carrera, tercer down, zona roja, pérdidas de balón (mucha suerte) y capturas."""
    clave = f"{ruta}-{tid}"
    if clave in _nfl:
        return _nfl[clave]
    j = (get_json(f"{ESPN_SITE}/{ruta}/teams/{tid}/statistics", intentos=2) or {}).get("results") or {}
    def plano(lado):
        cats = lado.get("categories") if isinstance(lado, dict) else lado
        d = {}
        for c in cats or []:
            for x in c.get("stats") or []:
                d.setdefault(c.get("name"), {})[x.get("name")] = _f(x.get("value"))
        return d
    yo, rival = plano(j.get("stats")), plano(j.get("opponent"))
    def ypp(d):
        ry = (d.get("rushing") or {})
        ty, pl = ry.get("totalYards"), ry.get("totalOffensivePlays")
        if not ty or not pl:
            pa = d.get("passing") or {}
            ty, pl = pa.get("totalYards") or ty, pa.get("totalOffensivePlays") or pl
        return _r(ty / pl, 2) if ty and pl else None
    of, de = ypp(yo), ypp(rival)
    if of is None:
        _nfl[clave] = None
        return None
    mi = yo.get("miscellaneous") or {}
    out = {"yardas_por_jugada": of, "yardas_por_jugada_permitidas": de,
           "neto_yardas_por_jugada": _r(of - de, 2) if de is not None else None,
           "yardas_por_pase": (yo.get("passing") or {}).get("yardsPerPassAttempt"),
           "yardas_por_pase_permitidas": (rival.get("passing") or {}).get("yardsPerPassAttempt"),
           "yardas_por_carrera": (yo.get("rushing") or {}).get("yardsPerRushAttempt"),
           "yardas_por_carrera_permitidas": (rival.get("rushing") or {}).get("yardsPerRushAttempt"),
           "tercer_down_pct": mi.get("thirdDownConvPct"), "tercer_down_pct_permitido": (rival.get("miscellaneous") or {}).get("thirdDownConvPct"),
           "zona_roja_td_pct": mi.get("redzoneTouchdownPct"), "diferencial_perdidas": mi.get("turnOverDifferential"),
           "capturas_hechas": (yo.get("defensive") or {}).get("sacks"), "capturas_recibidas": (yo.get("passing") or {}).get("sacks"),
           "rating_qb": (yo.get("passing") or {}).get("QBRating")}
    out = {k: v for k, v in out.items() if v is not None}
    _nfl[clave] = out
    return out


# ------------------------------------------------------------------ NHL (api oficial, gratis)
_nhl = {}


def _nhl_partido(get_json, g, inicio):
    """Busca el partido de ESPN en la API oficial de la NHL por fecha y nombre de los equipos."""
    dia = (inicio - timedelta(hours=5)).strftime("%Y-%m-%d")
    clave = "sched-" + dia
    if clave not in _nhl:
        j = get_json(f"{NHLAPI}/schedule/{dia}", intentos=2) or {}
        _nhl[clave] = [x for d in j.get("gameWeek") or [] if d.get("date") == dia for x in d.get("games") or []]
    def igual(t, nombre):
        cn = _norm(((t or {}).get("commonName") or {}).get("default"))
        return bool(cn) and cn in _norm(nombre)
    for x in _nhl[clave]:
        if igual(x.get("homeTeam"), g.get("home")) and igual(x.get("awayTeam"), g.get("away")):
            return x
    return None


def _equipo_nhl(get_json, abrev, jugo_ayer):
    """Lo que miran los analistas de NHL: tiros a favor y en contra (dominio del juego, como Corsi), PDO (suerte:
    % de gol + % de atajadas; 100 es lo normal y tiende a volver a 100) y el arquero probable con sus atajadas sobre lo esperado."""
    clave = "club-" + str(abrev)
    if clave not in _nhl:
        _nhl[clave] = get_json(f"{NHLAPI}/club-stats/{abrev}/now", intentos=2) or {}
    j = _nhl[clave]
    sk, go = j.get("skaters") or [], j.get("goalies") or []
    pj = sum(x.get("gamesStarted") or 0 for x in go)
    tiros = sum(x.get("shots") or 0 for x in sk)
    goles = sum(x.get("goals") or 0 for x in sk)
    ta = sum(x.get("shotsAgainst") or 0 for x in go)
    gc = sum(x.get("goalsAgainst") or 0 for x in go)
    if not pj or not tiros or not ta:
        return None
    sh, sv = goles / tiros, 1 - gc / ta
    out = {"partidos": pj, "tiros_a_favor_por_partido": _r(tiros / pj, 1), "tiros_en_contra_por_partido": _r(ta / pj, 1),
           "porcentaje_de_tiros": _r(100 * tiros / (tiros + ta), 1), "pct_gol": _r(100 * sh, 1), "pct_atajadas": _r(100 * sv, 1),
           "pdo": _r(100 * (sh + sv), 1)}
    arq = []
    for x in sorted(go, key=lambda x: -(x.get("gamesStarted") or 0)):
        sa = x.get("shotsAgainst") or 0
        if not sa:
            continue
        nombre = f"{(x.get('firstName') or {}).get('default', '')} {(x.get('lastName') or {}).get('default', '')}".strip()
        arq.append({"nombre": nombre, "titularidades": x.get("gamesStarted"), "pct_atajadas": _r(100 * (x.get("savePercentage") or 0), 1),
                    "goles_en_contra_promedio": _r(x.get("goalsAgainstAverage")), "tiros_recibidos": sa,
                    "goles_ahorrados_sobre_promedio": _r(sa * (x.get("savePercentage") or 0) - sa * SV_LIGA, 1)})
    if arq:
        prob = arq[0]
        if jugo_ayer and len(arq) > 1 and (arq[1].get("titularidades") or 0) >= 3:
            prob = arq[1]  # en back-to-back el suplente suele atajar uno de los dos partidos
        out["arqueros"] = arq[:3]
        out["arquero_probable"] = {**prob, "confirmado": False,
                                   "nota": "estimado (back-to-back: suele jugar el suplente)" if prob is not arq[0] else "estimado: el que más partidos inicia"}
    return out


# ------------------------------------------------------------------ béisbol: abridores, equipos, bullpen y estadio (MLB Stats API)
def _entradas(txt):
    ent, _, ter = str(txt or "0").partition(".")
    return (_f(ent) or 0) + (_f(ter) or 0) / 3


def _metricas_pitcheo(st):
    """Las métricas que usan los analistas profesionales, calculadas con los datos básicos:
    FIP y xFIP (quitan la suerte de la defensa y de los jonrones), K%, BB% y K-BB% (el mejor predictor simple)."""
    ip = _entradas(st.get("inningsPitched"))
    k, bb, hr = _f(st.get("strikeOuts")) or 0, _f(st.get("baseOnBalls")) or 0, _f(st.get("homeRuns")) or 0
    hbp = _f(st.get("hitByPitch")) or 0
    bf = _f(st.get("battersFaced")) or 0
    fb = (_f(st.get("airOuts")) or 0) + hr  # elevados aprox. = outs al aire + jonrones
    out = {"entradas": _r(ip, 1), "efectividad": st.get("era"), "whip": st.get("whip")}
    if ip >= 5:
        out["fip"] = _r((13 * hr + 3 * (bb + hbp) - 2 * k) / ip + 3.1)
        out["xfip"] = _r((13 * fb * 0.11 + 3 * (bb + hbp) - 2 * k) / ip + 3.1) if fb else None  # 11% de elevados son jonrones en promedio
        out["ponches_por_9"] = _r(9 * k / ip, 1)
        out["boletos_por_9"] = _r(9 * bb / ip, 1)
        out["jonrones_por_9"] = _r(9 * hr / ip, 2)
    if bf >= 20:
        out["k_pct"] = _r(100 * k / bf, 1)
        out["bb_pct"] = _r(100 * bb / bf, 1)
        out["k_menos_bb_pct"] = _r(100 * (k - bb) / bf, 1)
    return out


def _abridor(get_json, pid, temporada, sid):
    if not pid:
        return None
    j = get_json(f"{MLBAPI}/people/{pid}/stats?stats=season&group=pitching&season={temporada}&sportId={sid}", intentos=2) or {}
    try:
        st = j["stats"][0]["splits"][0]["stat"]
    except (KeyError, IndexError, TypeError):
        return {"datos": "sin estadísticas esta temporada (posible debutante o recién llegado)"}
    out = {"aperturas": st.get("gamesStarted"), "record": f"{st.get('wins', 0)}-{st.get('losses', 0)}", **_metricas_pitcheo(st)}
    # forma reciente: sus últimas 3 salidas
    gl = get_json(f"{MLBAPI}/people/{pid}/stats?stats=gameLog&group=pitching&season={temporada}&sportId={sid}", intentos=1) or {}
    try:
        sal = [x["stat"] for x in gl["stats"][0]["splits"]][-3:]
        ip3 = sum(_entradas(x.get("inningsPitched")) for x in sal)
        er3 = sum(_f(x.get("earnedRuns")) or 0 for x in sal)
        if ip3:
            out["ultimas_3_salidas"] = {"entradas": _r(ip3, 1), "efectividad": _r(9 * er3 / ip3),
                                        "lanzamientos_ultima": sal[-1].get("numberOfPitches")}
    except (KeyError, IndexError, TypeError):
        pass
    return out


_equipos = {}


def _equipo_mlb(get_json, team_id, temporada, sid):
    """Pitcheo (incluye bullpen) y bateo del equipo en la temporada."""
    clave = f"{team_id}-{temporada}-{sid}"
    if clave in _equipos:
        return _equipos[clave]
    out = {}
    for grupo in ("pitching", "hitting"):
        j = get_json(f"{MLBAPI}/teams/{team_id}/stats?stats=season&group={grupo}&season={temporada}&sportId={sid}", intentos=2) or {}
        try:
            st = j["stats"][0]["splits"][0]["stat"]
        except (KeyError, IndexError, TypeError):
            continue
        pj = _f(st.get("gamesPlayed")) or 0
        if grupo == "pitching":
            out["pitcheo"] = _metricas_pitcheo(st)
        else:
            pa = (_f(st.get("atBats")) or 0) + (_f(st.get("baseOnBalls")) or 0) + (_f(st.get("hitByPitch")) or 0)
            out["bateo"] = {"ops": st.get("ops"), "obp": st.get("obp"), "slg": st.get("slg"), "avg": st.get("avg"),
                            "carreras_por_juego": _r((_f(st.get("runs")) or 0) / pj) if pj else None,
                            "jonrones_por_juego": _r((_f(st.get("homeRuns")) or 0) / pj) if pj else None,
                            "k_pct": _r(100 * (_f(st.get("strikeOuts")) or 0) / pa, 1) if pa else None,
                            "bb_pct": _r(100 * (_f(st.get("baseOnBalls")) or 0) / pa, 1) if pa else None}
    _equipos[clave] = out
    return out


_boxes = {}


def _bullpen(get_json, team_id, sid, inicio):
    """Cansancio del bullpen: entradas y lanzamientos de los relevistas en los últimos 3 días (como hacen los apostadores profesionales)."""
    hoy = inicio.astimezone(timezone(timedelta(hours=-4))).date()
    j = get_json(f"{MLBAPI}/schedule?sportId={sid}&teamId={team_id}&startDate={(hoy - timedelta(days=3)).isoformat()}"
                 f"&endDate={(hoy - timedelta(days=1)).isoformat()}", intentos=2) or {}
    ip3 = lanz3 = lanz_ayer = 0.0
    usados_ayer, juegos = 0, 0
    for d in j.get("dates") or []:
        for gm in d.get("games") or []:
            if (gm.get("status") or {}).get("abstractGameState") != "Final":
                continue
            pk = gm["gamePk"]
            if pk not in _boxes:
                _boxes[pk] = get_json(f"{MLBAPI}/game/{pk}/boxscore", intentos=2) or {}
            b = _boxes[pk].get("teams") or {}
            lado = next((b[x] for x in ("home", "away") if ((b.get(x) or {}).get("team") or {}).get("id") == int(team_id)), None)
            if not lado:
                continue
            juegos += 1
            ayer = d.get("date") == (hoy - timedelta(days=1)).isoformat()
            for pid in (lado.get("pitchers") or [])[1:]:  # el primero es el abridor
                st = ((lado.get("players") or {}).get(f"ID{pid}") or {}).get("stats", {}).get("pitching") or {}
                ip = _entradas(st.get("inningsPitched"))
                n = _f(st.get("numberOfPitches") or st.get("pitchesThrown")) or 0
                ip3 += ip
                lanz3 += n
                if ayer:
                    lanz_ayer += n
                    usados_ayer += 1
    if not juegos:
        return {"juegos_ultimos_3_dias": 0, "estado": "descansado"}
    estado = "cansado" if ip3 >= 11 or lanz_ayer >= 90 else ("descansado" if ip3 <= 4 else "normal")
    return {"juegos_ultimos_3_dias": juegos, "entradas_relevo_3_dias": _r(ip3, 1), "lanzamientos_relevo_3_dias": int(lanz3),
            "lanzamientos_relevo_ayer": int(lanz_ayer), "relevistas_usados_ayer": usados_ayer, "estado": estado}


# Factor de carreras aproximado de los estadios de MLB (promedio de varias temporadas; 1,00 = neutral)
FACTOR_ESTADIO = {
    "coors field": 1.13, "great american ball park": 1.07, "fenway park": 1.05, "citizens bank park": 1.03,
    "kauffman stadium": 1.03, "globe life field": 1.00, "truist park": 1.01, "rogers centre": 1.01, "wrigley field": 1.01,
    "yankee stadium": 1.01, "chase field": 1.01, "angel stadium": 1.00, "target field": 1.00, "nationals park": 1.00,
    "oriole park at camden yards": 0.99, "progressive field": 0.99, "daikin park": 1.00, "minute maid park": 1.00,
    "american family field": 1.00, "pnc park": 0.98, "busch stadium": 0.97, "comerica park": 0.97, "rate field": 0.99,
    "guaranteed rate field": 0.99, "dodger stadium": 0.98, "citi field": 0.96, "loandepot park": 0.96,
    "oracle park": 0.95, "petco park": 0.95, "t-mobile park": 0.92, "george m. steinbrenner field": 1.04,
    "tropicana field": 0.96, "sutter health park": 1.03,
}
TECHADOS = {"tropicana field", "rogers centre", "chase field", "daikin park", "minute maid park", "loandepot park",
            "t-mobile park", "american family field", "globe life field"}


def _mlb_desde_espn(get_json, g, inicio):
    """Partidos de MLB que vienen de ESPN: busca el mismo juego en la API oficial de MLB para tener abridores, equipos y estadio."""
    fecha = inicio.astimezone(timezone(timedelta(hours=-4))).date().isoformat()
    j = get_json(f"{MLBAPI}/schedule?sportId=1&date={fecha}&hydrate=probablePitcher,venue(location)", intentos=2) or {}
    n = lambda x: _norm(x).replace(" ", "")
    for d in j.get("dates") or []:
        for gm in d.get("games") or []:
            th, ta = gm["teams"]["home"], gm["teams"]["away"]
            if n(th["team"]["name"]) == n(g.get("home")) and n(ta["team"]["name"]) == n(g.get("away")):
                return {"ids": {"h": th["team"]["id"], "a": ta["team"]["id"]}, "temporada": gm.get("season"), "sid": 1,
                        "abridores": {"h": (th.get("probablePitcher") or {}).get("fullName"), "a": (ta.get("probablePitcher") or {}).get("fullName")},
                        "abridores_id": {"h": (th.get("probablePitcher") or {}).get("id"), "a": (ta.get("probablePitcher") or {}).get("id")},
                        "venue": gm.get("venue") or {}}
    return None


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
        if g.get("ruta") == "mlbapi" or (g.get("sport") == "beisbol" and g.get("ruta") == "baseball/mlb"):
            if g.get("ruta") == "mlbapi":
                ids = {k: (re.search(r"team-logos/(\d+)", (g.get("logo") or {}).get(k) or "") or [None, None])[1] for k in ("h", "a")}
                temporada, sid = g.get("temporada"), g.get("mlb_sid") or 1
                nombres, pid = g.get("abridores") or {}, g.get("abridores_id") or {}
                venue = None
                v = g.get("venue_id")
                if v:
                    venue = ((get_json(f"{MLBAPI}/venues/{v}?hydrate=location", intentos=2) or {}).get("venues") or [{}])[0]
            else:
                m = _mlb_desde_espn(get_json, g, inicio) or {}
                ids, temporada, sid = m.get("ids") or {}, m.get("temporada"), 1
                nombres, pid, venue = m.get("abridores") or {}, m.get("abridores_id") or {}, m.get("venue")
            if ids.get("h"):
                tab = _tabla_mlb(get_json, ids["h"])
                c["tabla"] = {k: tab.get(str(ids[k])) for k in ("h", "a")}
            if any(pid.values()):
                c["abridores"] = {k: {"nombre": nombres.get(k), **(_abridor(get_json, pid.get(k), temporada, sid) or {})}
                                  for k in ("h", "a") if pid.get(k)}
            else:
                c["abridores"] = {"aviso": "la liga no publicó los abridores probables: analiza con el pitcheo del equipo"}
            if ids.get("h") and ids.get("a") and temporada:
                c["equipos"] = {k: _equipo_mlb(get_json, ids[k], temporada, sid) for k in ("h", "a")}
                c["bullpen"] = {k: _bullpen(get_json, ids[k], sid, inicio) for k in ("h", "a")}
            if venue:
                nom = _norm(venue.get("name"))
                loc = venue.get("location") or {}
                fac = {_norm(k): v for k, v in FACTOR_ESTADIO.items()}
                techo = {_norm(k) for k in TECHADOS}
                if nom in fac:
                    c["estadio"] = {"nombre": venue.get("name"), "factor_carreras": fac[nom], "techado": nom in techo}
                if nom not in techo:
                    co = loc.get("defaultCoordinates") or {}
                    lat, lon = co.get("latitude"), co.get("longitude")
                    if lat is None and loc.get("city"):
                        lat, lon = _coords_ciudad(get_json, loc["city"], loc.get("country"))
                    cl = _clima(get_json, lat, lon, inicio)
                    if cl:
                        c["clima"] = cl
        elif g.get("ruta") and g.get("ruta") != "tsdb":
            tab = _tabla_espn(get_json, g["ruta"])
            tid = g.get("tid") or {}
            c["tabla"] = {k: tab.get(str(tid.get(k))) for k in ("h", "a")}
            if g.get("sport") in ("basquet", "hockey", "futbol", "americano"):
                c["descanso"] = {k: _descanso_espn(get_json, g["ruta"], tid.get(k), inicio) for k in ("h", "a") if tid.get(k)}
            if g.get("sport") == "americano":
                c["eficiencia_nfl"] = {k: _eficiencia_nfl(get_json, g["ruta"], tid.get(k)) for k in ("h", "a") if tid.get(k)}
            if g.get("ruta") == "hockey/nhl":
                x = _nhl_partido(get_json, g, inicio)
                if x:
                    des = c.get("descanso") or {}
                    c["equipos_nhl"] = {k: _equipo_nhl(get_json, (x.get(n) or {}).get("abbrev"), bool((des.get(k) or {}).get("jugo_ayer")))
                                        for k, n in (("h", "homeTeam"), ("a", "awayTeam"))}
            if g.get("sport") == "basquet":
                c["eficiencia"] = {k: _eficiencia_espn(get_json, g["ruta"], tid.get(k), (c["tabla"].get(k) or {}).get("en_contra_por_partido"))
                                   for k in ("h", "a") if tid.get(k)}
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
- Un titular clave fuera (goleador, arquero, eje del medio) pesa entre 2 y 6 puntos de probabilidad; varias bajas en la misma línea (dos centrales, dos laterales) pesan más. Revisa suspendidos y si el técnico podría rotar por un partido de copa o europeo cercano.
- CALENDARIO: con 3 días o menos de descanso, o 3 partidos en 7 días, el equipo rinde 1 a 3 puntos menos y se cae al final del partido; más aún si viajó lejos. Los equipos con plantel profundo lo sufren menos.
- FORMA: contexto.descanso.ultimos6 trae los goles a favor y en contra de los últimos 6 y la racha (G/E/P). Pesa más que la tabla de hace meses, pero no la sobrevalores: 6 partidos tienen mucha suerte.
- LOCAL Y VISITA POR SEPARADO: compara el récord de local del dueño de casa con el de visita del rival (contexto.tabla local/visita), no solo la tabla general.
- MOTIVACIÓN: pelea por el título, clasificación a copas o descenso cambia la intensidad; un equipo ya salvado o eliminado puede relajarse.
- EMPATES (nuestro mayor error medido): los modelos y las casas subestiman el empate. En partidos parejos (menos de 10 puntos entre local y visita) el empate sale cerca de 1 de cada 3 veces, y en ligas de mucha paridad (Championship, League One, Bélgica, Serie B de Italia, Segunda de España, Francia, Escocia) es frecuente aunque haya favorito. En esos casos NO pongas confianza alta en el ganador: considera el empate en las probabilidades y prefiere doble oportunidad, empate no apuesta o un mercado de goles como jugada segura.
- GOLES ESPERADOS (xG): son mejor predictor que los goles reales. Si un equipo marca mucho más que su xG, tuvo suerte y suele bajar; si marca menos, suele subir. Usa el xG de los últimos 6 para ver la tendencia.
- ELO (clubelo.com): mide la fuerza histórica reciente del club. "expectativa_local" ya incluye la localía y cuenta el empate como medio punto; úsala para comparar con el mercado. 100 puntos de Elo de diferencia son mucha ventaja.
- Marcadores más comunes: 1-0, 1-1, 2-1, 0-0, 2-0. Totales típicos: línea 2,5 goles; corners 8,5 a 10,5; amarillas 3,5 a 5,5.""",
    "basquet": """BÁSQUET (como los mejores analistas de NBA: eficiencia por posesión, ritmo, Cuatro Factores, cansancio y bajas):
- LA FUERZA SE MIDE POR NET RATING (rating ofensivo menos defensivo, puntos cada 100 posesiones), no por puntos por partido ni por el récord. Cada punto de net rating de diferencia vale aprox. 1 punto de marcador. Da más peso a la forma de los últimos 10 que a la de hace meses.
- RITMO (pace): define el total. Dos equipos rápidos = total alto; dos lentos = bajo. El total esperado sale de ritmo × eficiencia de cada ataque contra la defensa rival.
- CUATRO FACTORES (en orden de importancia): tiro efectivo eFG% (el más importante, casi el doble que los demás), pérdidas, rebote ofensivo y tiros libres. Úsalos para explicar por qué un equipo es mejor y qué duelo decide el partido.
- CANSANCIO (la ventaja más confiable): segunda noche de back-to-back resta 2 a 3 puntos; tercer partido en 4 noches resta otro punto; giras largas de visita (4 o más seguidos) cansan al visitante. Un equipo descansado contra uno en back-to-back es una ventaja clara.
- La localía vale aprox. +2 a +3 puntos.
- LAS BAJAS DE ESTRELLAS SON LO QUE MÁS MUEVE: un jugador top fuera puede valer 4 a 8 puntos de marcador; un titular normal, 1 a 2. En back-to-back las estrellas a veces descansan: si hay duda, bájale la confianza.
- Totales típicos NBA 215 a 240. Si el mercado tiene línea, quédate cerca de ella.""",
    "beisbol": """BÉISBOL (como los mejores analistas: abridor con FIP/xFIP, K-BB%, bullpen, estadio y clima):
- EL LANZADOR ABRIDOR ES EL FACTOR MÁS IMPORTANTE. No te guíes por la efectividad (ERA) ni por el récord: usa FIP y xFIP (quitan la suerte de la defensa y de los jonrones; más bajo = mejor) y K-BB% (ponches menos boletos por bateador enfrentado; más alto = mejor, 15% o más es muy bueno). Si la efectividad es mucho mejor que su FIP, tuvo suerte y suele empeorar; si es peor, suele mejorar. Mira también sus últimas 3 salidas. Un abridor con pocas entradas es una incógnita: no le des mucho peso.
- Si la liga no publicó los abridores (pasa en las ligas de invierno), analiza con el pitcheo del equipo (contexto.equipos.pitcheo: FIP, xFIP, K-BB%) y dilo en el análisis.
- OFENSIVA: OPS del equipo (.750 es promedio en MLB; las ligas de invierno suelen batear más), carreras por juego y jonrones por juego.
- BULLPEN: si está "cansado" (muchas entradas o lanzamientos de relevo en los últimos 3 días o ayer), ese equipo permite más carreras al final del juego: favorece el over y al rival. Si el bullpen está cansado y el abridor es bueno, el mercado de las primeras 5 entradas es más seguro.
- ESTADIO Y CLIMA: factor_carreras mayor a 1 = estadio de muchas carreras (Coors 1,13), menor a 1 = de pocas (T-Mobile 0,92). Con calor (más de 27 °C) la pelota viaja más; con frío o viento fuerte en contra, menos. Lluvia probable puede suspender o acortar el juego.
- La localía en béisbol vale poco: aprox. 53-54% para el local en igualdad.
- El béisbol es el deporte más impredecible: un favorito claro rara vez pasa de 62-65%. Usa confianza alta muy pocas veces.
- LAS CARRERAS VARÍAN EL DOBLE DE LO QUE PARECE: un equipo que promedia 5 carreras se queda en 3 o menos muy seguido. No des más de 65% a "equipo anota más de X" salvo que la línea quede 2 carreras o más por debajo de lo esperado, y evítalo con el equipo NO favorito o sin abridores confirmados (medimos: 82% de acierto con el favorito, 63% con el otro). Sin abridores, prefiere líneas bajas o el total del partido.
- Totales típicos: MLB 7,5 a 9,5 carreras; ligas de invierno 7,5 a 10,5. Hándicap usual -1,5 / +1,5.""",
    "hockey": """HOCKEY (modelos con goles esperados y arquero):
- EL ARQUERO ES EL FACTOR QUE MÁS MUEVE UN PARTIDO: titular vs suplente vale 3 a 7 puntos de probabilidad. contexto.equipos_nhl trae el arquero probable (ESTIMADO, no confirmado) y sus goles ahorrados sobre el promedio (positivo = mejor que la media). Si es el suplente o uno flojo, favorece al rival y al over; dilo y baja la confianza porque se confirma recién horas antes.
- DOMINIO DEL JUEGO: porcentaje_de_tiros (como Corsi; más de 52% = controla el partido) predice mejor que los goles. Un equipo que tira mucho más que el rival suele ganar a la larga.
- SUERTE (PDO = % de gol + % de atajadas): 100 es lo normal. Por encima de 101,5 el equipo tuvo suerte y suele bajar; por debajo de 98,5 tuvo mala suerte y suele subir. No te fíes de rachas con PDO extremo.
- Back-to-back resta 3 a 5 puntos de probabilidad (más si viajó), y además suele jugar el arquero suplente.
- La localía vale poco (aprox. 54% en igualdad) y los partidos son muy parejos; muchos se definen en prórroga. Totales típicos 5,5 a 6,5 goles. El mercado de NHL es menos eficiente que NBA o NFL: hay más valor, sobre todo cuando juega un arquero suplente.""",
    "americano": """FÚTBOL AMERICANO (NFL, como los analistas profesionales: eficiencia por jugada, quarterback, descanso y suerte):
- EFICIENCIA, NO MARCADOR: juzga a cada equipo por yardas por jugada a favor y permitidas (contexto.eficiencia_nfl; base de EPA y DVOA), tercer down y yardas por pase. Son más estables que los puntos. 1 yarda neta por jugada de diferencia vale aprox. 6 a 7 puntos por partido.
- SUERTE: las pérdidas de balón (diferencial_perdidas) y la zona roja cambian mucho de semana a semana. Un equipo con récord mejor que su eficiencia, ganando por pérdidas a favor, suele bajar; uno con buena eficiencia y mal récord suele subir.
- QUARTERBACK: es el único jugador que mueve mucho la línea. Un QB de élite vale 6 a 7,5 puntos sobre su suplente; uno promedio, 2 a 4. Revisa lesionados: si el QB titular no juega, ajusta fuerte y baja la confianza. Otros jugadores casi nunca valen más de 1 a 2 puntos.
- DUELOS: pase contra defensa de pase (yardas por pase vs permitidas), presión (capturas hechas vs recibidas) y carrera contra defensa de carrera. Ofensivas eficientes contra defensas flojas = over.
- DESCANSO: viniendo de semana libre (bye) suma 1 a 2 puntos; semana corta (jueves) resta aprox. 1. Localía aprox. +1,5 puntos.
- NÚMEROS CLAVE: muchos partidos terminan por 3 o 7 puntos; un hándicap de -2,5 vale mucho más que uno de -3,5. Totales típicos 38 a 50. Clima: viento fuerte baja el pase y el total.""",
}


def instrucciones(sport):
    return METODO_GENERAL + "\n\n" + METODO_DEPORTE.get(sport, "")


SIGNIFICADO_CONTEXTO = (
    "contexto.tabla = posición, récord (ganados-empatados-perdidos), puntos, diferencia por partido, anotado y recibido por partido, "
    "récord de local y de visita, últimos 10 y racha; contexto.descanso = días de descanso, si jugó ayer y partidos en los últimos 7 días; "
    "contexto.abridores = estadísticas del lanzador abridor de cada equipo (béisbol: efectividad, WHIP, FIP, xFIP, K%, BB%, K-BB%, últimas 3 salidas); contexto.equipos = pitcheo (FIP, xFIP, K-BB%) y bateo (OPS, carreras y jonrones por juego) de cada equipo; contexto.bullpen = entradas y lanzamientos de los relevistas en los últimos 3 días y si está cansado, normal o descansado; contexto.estadio = factor de carreras del estadio (1 = neutral) y si es techado; "
    "contexto.eficiencia_nfl = yardas por jugada a favor y permitidas, pase, carrera, tercer down, zona roja, pérdidas, capturas y rating del QB de cada equipo de NFL; "
    "contexto.equipos_nhl = tiros por partido, porcentaje de tiros, PDO y arqueros (con el probable estimado) de cada equipo de NHL; "
    "contexto.eficiencia = ritmo (posesiones por partido), rating ofensivo y defensivo, net rating y Cuatro Factores de cada equipo (básquet); en contexto.descanso también: tercer partido en 4 noches, partidos seguidos de visita y últimos 10 (ganados, perdidos y diferencia por partido); "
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
            def _mezcla(base, k, campo):
                u = (des.get(k) or {}).get("ultimos6") or {}
                if base is None or u.get(campo) is None or (u.get("partidos") or 0) < 4:
                    return base
                return 0.75 * base + 0.25 * u[campo]  # forma de los últimos 6 pesa 25%
            def ataque(t, x, k):
                gf = (x or {}).get("xg_a_favor_por_partido") or _mezcla(t.get("a_favor_por_partido"), k, "a_favor_por_partido")
                return (gf or prom) / prom
            def defensa(t, x, k):
                gc = (x or {}).get("xg_en_contra_por_partido") or _mezcla(t.get("en_contra_por_partido"), k, "en_contra_por_partido")
                return (gc or prom) / prom
            xg = c.get("xg") or {}
            if th.get("a_favor_por_partido") is None and not xg.get("h"):
                return None
            lh = prom * ataque(th, xg.get("h"), "h") * defensa(ta, xg.get("a"), "a") * 1.12   # localía ≈ +0,3 goles
            la = prom * ataque(ta, xg.get("a"), "a") * defensa(th, xg.get("h"), "h") * 0.90
            def fatiga(k):  # calendario apretado: 3 días o menos de descanso, o 3+ partidos en 7 días
                d = des.get(k) or {}
                f = 1.0
                if d.get("dias_de_descanso") is not None and d["dias_de_descanso"] <= 2:
                    f *= 0.96
                if (d.get("partidos_ultimos_7_dias") or 0) >= 2:
                    f *= 0.97
                return f
            fh, fa = fatiga("h"), fatiga("a")
            lh *= fh / max(fa, 0.01) ** 0.5   # el cansado ataca peor y defiende peor
            la *= fa / max(fh, 0.01) ** 0.5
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
        elif dep == "basquet" and all(((c.get("eficiencia") or {}).get(k) or {}).get("net_rating") is not None for k in ("h", "a")):
            # Como los analistas de NBA: eficiencia por posesión (net rating de la temporada y de los últimos 10), ritmo y cansancio
            ef = c["eficiencia"]
            pace = (ef["h"]["pace"] + ef["a"]["pace"]) / 2
            def net(k):
                n = ef[k]["net_rating"]
                u = (des.get(k) or {}).get("ultimos10") or {}
                if u.get("dif_por_partido") is not None:
                    n = 0.7 * n + 0.3 * (100 * u["dif_por_partido"] / ef[k]["pace"])  # forma reciente pesa 30%
                return n
            margen = pace / 100 * (net("h") - net("a")) / 2 + 2.5  # localía +2,5
            for k, sg in (("h", -1), ("a", 1)):
                d = des.get(k) or {}
                if d.get("jugo_ayer"):
                    margen += sg * 2.5  # segunda noche de back-to-back
                if d.get("tercer_partido_en_4_noches"):
                    margen += sg * 1.0
            if ((des.get("a") or {}).get("partidos_seguidos_de_visita") or 0) >= 4:
                margen += 1.0  # gira larga del visitante
            ph = _ncdf(margen / 12.0)
            liga = (ef["h"]["rating_ofensivo"] + ef["a"]["rating_ofensivo"] + ef["h"]["rating_defensivo"] + ef["a"]["rating_defensivo"]) / 4
            pts_h = pace / 100 * (ef["h"]["rating_ofensivo"] + ef["a"]["rating_defensivo"] - liga)
            pts_a = pace / 100 * (ef["a"]["rating_ofensivo"] + ef["h"]["rating_defensivo"] - liga)
            out = {"prob": {"h": ph, "a": 1 - ph}, "margen_local": round(margen, 1), "total_esperado": round(pts_h + pts_a, 1),
                   "ritmo_esperado": round(pace, 1)}
        elif dep == "americano" and all(((c.get("eficiencia_nfl") or {}).get(k) or {}).get("neto_yardas_por_jugada") is not None for k in ("h", "a")) \
                and th.get("dif_por_partido") is not None and ta.get("dif_por_partido") is not None:
            # Como los analistas de NFL: eficiencia por jugada (más estable que el marcador) + diferencia de puntos, descanso y localía
            ef = c["eficiencia_nfl"]
            def fuerza(t, e):
                perd = (e.get("diferencial_perdidas") or 0) / max(1, t.get("partidos") or 1)
                puntos = t["dif_por_partido"] - 2.0 * perd  # las pérdidas de balón tienen mucha suerte: se descuentan
                return 0.5 * puntos + 0.5 * 6.5 * e["neto_yardas_por_jugada"]  # 1 yarda neta por jugada ≈ 6,5 puntos por partido
            margen = (fuerza(th, ef["h"]) - fuerza(ta, ef["a"])) / 2 + 1.5
            for k, sg in (("h", 1), ("a", -1)):
                d = des.get(k) or {}
                if (d.get("dias_de_descanso") or 0) >= 10:
                    margen += sg * 1.5  # viene de semana libre (bye)
                elif d.get("dias_de_descanso") is not None and d["dias_de_descanso"] <= 4:
                    margen -= sg * 1.0  # semana corta (jueves)
            ph = _ncdf(margen / 13.5)
            total = None
            if all(x.get(k) is not None for x in (th, ta) for k in ("a_favor_por_partido", "en_contra_por_partido")):
                total = round((th["a_favor_por_partido"] + ta["en_contra_por_partido"]) / 2 + (ta["a_favor_por_partido"] + th["en_contra_por_partido"]) / 2, 1)
            out = {"prob": {"h": ph, "a": 1 - ph}, "margen_local": round(margen, 1), "total_esperado": total}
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
            nhl = c.get("equipos_nhl") or {}
            if nhl.get("h") and nhl.get("a"):
                # Como los analistas de NHL: tiros (dominio) + definición regresada a la media (PDO) + arquero probable
                def goles(k, r):
                    me, ot = nhl[k], nhl[r]
                    tiros = (me["tiros_a_favor_por_partido"] + ot["tiros_en_contra_por_partido"]) / 2
                    fin = 0.4 * me["pct_gol"] / 100 + 0.6 * (1 - SV_LIGA)  # el % de gol tiene mucha suerte
                    a = ot.get("arquero_probable") or {}
                    sa = a.get("tiros_recibidos") or 0
                    w = sa / (sa + 1500)  # el % de atajadas necesita muchos tiros para ser confiable
                    sv = w * (a.get("pct_atajadas") or 100 * SV_LIGA) / 100 + (1 - w) * SV_LIGA
                    return tiros * max(0.04, fin - (sv - SV_LIGA))
                lh, la = goles("h", "a") * 1.04, goles("a", "h") * 0.96
            elif th.get("a_favor_por_partido") is None:
                return None
            else:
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
            eqs = c.get("equipos") or {}
            bp = c.get("bullpen") or {}
            # FIP promedio de los dos equipos = referencia de la liga (las ligas de invierno anotan distinto que MLB)
            fips = [((eqs.get(k) or {}).get("pitcheo") or {}).get("fip") for k in ("h", "a")]
            fip_liga = sum(fips) / 2 if all(fips) else 4.3
            def calidad(x):  # como los analistas: FIP y xFIP juntos (más estables que la efectividad)
                f, xf = (x or {}).get("fip"), (x or {}).get("xfip")
                return (f + xf) / 2 if f and xf else f
            def pitcheo(lado, permitidas):
                # el bullpen cansado permite más carreras; el descansado, un poco menos
                est = (bp.get(lado) or {}).get("estado")
                rel = permitidas * (1.06 if est == "cansado" else 0.97 if est == "descansado" else 1.0)
                a1 = ab.get(lado) or {}
                q, ent = calidad(a1), a1.get("entradas") or 0
                if q and ent >= 10:  # el abridor lanza ~60% del juego; el resto es el bullpen
                    peso = 0.6 * min(1.0, ent / 30)  # con pocas entradas, su número pesa menos
                    return peso * (q / fip_liga) * liga + (1 - peso) * rel
                return rel
            lh = (th["carreras_anotadas_por_juego"] + pitcheo("a", ta["carreras_permitidas_por_juego"])) / 2 * 1.03
            la = (ta["carreras_anotadas_por_juego"] + pitcheo("h", th["carreras_permitidas_por_juego"])) / 2 * 0.97
            amb = (c.get("estadio") or {}).get("factor_carreras") or 1.0  # Coors anota más, Seattle menos
            temp = (c.get("clima") or {}).get("temperatura_c")
            if temp is not None and not (c.get("estadio") or {}).get("techado"):
                amb *= min(1.05, max(0.95, 1 + 0.004 * (temp - 21)))  # con calor la pelota viaja más
            lh, la = lh * amb, la * amb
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
    # Total y hándicap: la línea de la casa le atina igual o mejor que el modelo (medido: NBA error 14 vs 14 puntos,
    # NFL 19,5 vs 8). Se mezclan como hacen los profesionales: la casa pesa más.
    casa = g.get("casa") or {}
    if dep in ("basquet", "americano"):
        wt, wm = {"basquet": (0.7, 0.65), "americano": (0.9, 0.65)}[dep]
        if casa.get("total") and out.get("total_esperado"):
            out["total_modelo_puro"] = out["total_esperado"]
            out["total_esperado"] = round(wt * float(casa["total"]) + (1 - wt) * float(out["total_esperado"]), 1)
        if casa.get("linea") and casa.get("fav") in ("h", "a") and out.get("margen_local") is not None:
            cm = float(casa["linea"]) if casa["fav"] == "h" else -float(casa["linea"])
            out["margen_modelo_puro"] = out["margen_local"]
            out["margen_local"] = round(wm * cm + (1 - wm) * float(out["margen_local"]), 1)
    return out


INSTRUCCION_MODELO = (
    "\n\nMODELO MATEMÁTICO (ya calculado para ti con los métodos de los profesionales: Poisson/Dixon-Coles y Elo en fútbol, "
    "margen esperado con distribución normal en básquet y NFL, Poisson en hockey, carreras esperadas con FIP del abridor en béisbol; "
    "y mezclado con el mercado si hay cuotas). Úsalo como tu punto de partida: tu probabilidad final debe quedar cerca de "
    "modelo.prob (normalmente a menos de 5 puntos) y solo alejarte hasta 10 puntos si tienes información concreta que el "
    "modelo no ve (bajas de estrellas, motivación, noticias). Los goles/carreras esperados te dicen el marcador y los totales."
)
