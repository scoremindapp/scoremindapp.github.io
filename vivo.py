"""Modelo estadístico para los comentarios EN VIVO de fútbol.

Antes, la IA decía "quién anota el próximo gol" solo mirando el marcador y el minuto, y acertaba 58% en fútbol
(25 de 43, dic 2026). Sus fallos típicos: pronosticar un gol en los últimos minutos cuando lo normal es que no
caiga ninguno, y elegir un equipo al azar en los primeros minutos.

Este módulo calcula con números lo que queda del partido:
- goles esperados que faltan para cada equipo según la fuerza previa (cuotas/modelo), el minuto
  (en el 2do tiempo caen más goles), el marcador (el que gana se repliega y el que pierde ataca más)
  y las expulsiones (el equipo con un jugador menos marca ~30% menos);
- la probabilidad de que no caiga ningún gol más, de que el próximo sea de cada equipo, y del resultado final;
- las estadísticas del partido de ESPN (remates, remates al arco, posesión, rojas) para que la IA las use.
"""
import math
import re

PARTE_1T = 0.43
LIDER, PERDEDOR = 0.92, 1.12
ROJA_PROPIA, ROJA_RIVAL = 0.70, 1.15
NOMBRES = {"totalShots": "remates", "shotsOnTarget": "al_arco", "possessionPct": "posesion",
           "redCards": "rojas", "wonCorners": "corners"}


def stats_vivo(box):
    """Estadísticas por equipo desde el boxscore de ESPN: {'h': {...}, 'a': {...}}."""
    out = {}
    for t in (box or {}).get("teams") or []:
        lado = "h" if t.get("homeAway") == "home" else "a" if t.get("homeAway") == "away" else None
        if not lado:
            continue
        d = {}
        for st in t.get("statistics") or []:
            k = NOMBRES.get(st.get("name"))
            if not k:
                continue
            try:
                d[k] = float(str(st.get("displayValue")).replace("%", ""))
            except (TypeError, ValueError):
                pass
        if d:
            out[lado] = d
    return out or None


def minuto(detalle):
    """'65'' → 65; '45'+2'' → 47; 'HT' → 45; 'FT' → 90."""
    t = str(detalle or "")
    if t.upper().startswith("HT"):
        return 45
    m = re.match(r"\s*(\d+)'(?:\s*\+\s*(\d+))?", t)
    if not m:
        return None
    return int(m.group(1)) + int(m.group(2) or 0)


def _pois(k, l):
    return math.exp(-l) * l ** k / math.factorial(k) if l > 0 else (1.0 if k == 0 else 0.0)


def modelo_vivo(g, goles_previos):
    """Probabilidades desde ahora hasta el final para un partido de fútbol en juego."""
    r = g.get("res") or {}
    mn = minuto(r.get("detalle"))
    lh, la = goles_previos
    if mn is None or not lh or not la or mn >= 120:
        return None
    h, a = int(r.get("h") or 0), int(r.get("a") or 0)
    fin = 93.0 if mn < 90 else mn + 3.0           # ~3 minutos de descuento
    t1 = max(0.0, 45.0 - mn) if mn < 45 else 0.0  # minutos que quedan del 1er tiempo
    t2 = max(0.0, fin - max(mn, 45.0))            # minutos que quedan del 2do tiempo
    k1 = t1 * PARTE_1T / 45.0
    k2 = t2 * (1 - PARTE_1T) / 48.0
    eh, ea = lh * (k1 + k2), la * (k1 + k2)
    if h > a:
        eh *= LIDER; ea *= PERDEDOR
    elif a > h:
        eh *= PERDEDOR; ea *= LIDER
    st = r.get("stats") or {}
    rh = (st.get("h") or {}).get("rojas") or 0
    ra = (st.get("a") or {}).get("rojas") or 0
    if rh > ra:
        eh *= ROJA_PROPIA; ea *= ROJA_RIVAL
    elif ra > rh:
        ea *= ROJA_PROPIA; eh *= ROJA_RIVAL
    tot = eh + ea
    p0 = math.exp(-tot)
    ph = (eh / tot) * (1 - p0) if tot > 0 else 0.0
    pa = (ea / tot) * (1 - p0) if tot > 0 else 0.0
    gana_h = emp = gana_a = 0.0
    for i in range(8):
        for j in range(8):
            p = _pois(i, eh) * _pois(j, ea)
            fh, fa = h + i, a + j
            if fh > fa:
                gana_h += p
            elif fh < fa:
                gana_a += p
            else:
                emp += p
    pct = lambda x: round(100 * x, 1)
    return {"minuto": mn, "goles_que_faltan": {"h": round(eh, 2), "a": round(ea, 2)},
            "proximo_gol": {"h": pct(ph), "a": pct(pa), "nadie": pct(p0)},
            "final": {"h": pct(gana_h), "empate": pct(emp), "a": pct(gana_a)}}


def elegir_proximo(modelo, ia_proximo):
    """La IA puede corregir al modelo, pero si el modelo está claro (55% o más) manda el modelo."""
    if not modelo:
        return ia_proximo
    pr = modelo["proximo_gol"]
    mejor = max(pr, key=pr.get)
    if pr[mejor] >= 55 or ia_proximo not in pr:
        return mejor
    return ia_proximo


# =====================================================================================================
# Básquet, fútbol americano, hockey y béisbol (dic 2026)
#
# Lo que usan los analistas profesionales, deporte por deporte:
# - Básquet y fútbol americano: la diferencia de puntos avanza como una "caminata aleatoria" (Stern 1994,
#   Journal of the American Statistical Association). La ventaja final esperada = ventaja actual + lo que el
#   favorito suele sacar en el tiempo que queda (según el hándicap de la casa). La incertidumbre crece con la raíz
#   del tiempo que queda: desviación final ~12 puntos en la NBA y ~13,5 en la NFL (Pro-Football-Reference).
#   El ritmo (puntos por minuto) vuelve a lo normal: se mezcla el ritmo real con el total previo de la casa.
#   En el último par de minutos de un partido cerrado de básquet hay faltas intencionales: caen más puntos.
#   En la NFL ESPN calcula su probabilidad con el down, la yarda y la posesión: se mezcla con la nuestra.
# - Hockey: goles de Poisson por minuto. En el 3er período el que pierde ataca más y el que gana se mete atrás
#   ("score effects"). Arco vacío: con la red vacía el que va perdiendo marca ~1,97% cada 10 s y el rival ~4,30%
#   (frente a ~0,65% normal). Empate al final: alargue 3 contra 3 y penales.
# - Béisbol: carreras por entrada (la mayoría de las entradas terminan 0; distribución "de cola larga"),
#   expectativa de carreras según outs y corredores en base (tabla RE24 de Tom Tango), regla del corredor en
#   segunda en extra innings, y la baja de la 9ª no se juega si el local va ganando.
# =====================================================================================================
import random

def _phi(x):
    return 0.5 * (1 + math.erf(x / math.sqrt(2)))


def _phi_inv(p):
    p = min(max(p, 0.001), 0.999)
    lo, hi = -6.0, 6.0
    for _ in range(60):
        m = (lo + hi) / 2
        if _phi(m) < p:
            lo = m
        else:
            hi = m
    return (lo + hi) / 2


def _prob_previa(g, ia):
    """Probabilidad previa de que gane el local (0-1), de la casa o de la IA."""
    for p in (g.get("p"), (ia or {}).get("prob")):
        try:
            h, a = float(p["h"]), float(p["a"])
            if h + a > 0:
                return h / (h + a)
        except (TypeError, KeyError, ValueError):
            pass
    return 0.5


def _margen_casa(g):
    """Ventaja esperada del local según el hándicap de la casa (positivo = favorito el local), o None."""
    c = g.get("casa") or {}
    if c.get("linea") and c.get("fav") in ("h", "a"):
        return float(c["linea"]) * (1 if c["fav"] == "h" else -1)
    return None


def _reloj(txt):
    m = re.match(r"\s*(\d+):(\d+)", str(txt or ""))
    if m:
        return int(m.group(1)) + int(m.group(2)) / 60
    m = re.match(r"\s*(\d+(?:\.\d+)?)\s*$", str(txt or ""))
    return float(m.group(1)) / 60 if m else None


# Duración de cada período y cantidad de períodos por liga
# (minutos por período, períodos, desviación de la diferencia en un partido entero, total típico)
# La diferencia cambia ~2 puntos por minuto con desviación 2·√minutos en la NBA → ~14 en 48 minutos.
BASQUET = {"NBA": (12, 4, 14.0, 228), "NBA G League": (12, 4, 15.0, 232), "WNBA": (10, 4, 12.5, 164),
           "FIBA (selecciones)": (10, 4, 13.0, 160), "NBL Australia": (10, 4, 13.0, 176)}
AMERICANO = {"NFL": (15, 4, 13.45, 45.0), "NCAA Football": (15, 4, 16.0, 55.0)}


def _tiempo_restante(r, per_min, n_per):
    """Minutos que quedan del tiempo reglamentario (o del alargue en curso) y si ya hay alargue."""
    per = r.get("periodo")
    cl = _reloj(r.get("reloj"))
    det = str(r.get("detalle") or "").lower()
    try:
        per = int(per)
    except (TypeError, ValueError):
        return None, False
    if cl is None:
        cl = 0.0 if ("end" in det or "half" in det) else per_min
    if "halftime" in det or det.startswith("half"):
        return per_min * n_per / 2, False
    if per > n_per:
        return cl, True
    return (n_per - per) * per_min + min(cl, per_min), False


def modelo_puntos(g, ia, deporte):
    """Básquet y fútbol americano: probabilidad de ganar desde ahora, ventaja final y total de puntos esperados."""
    r = g.get("res") or {}
    tabla = BASQUET if deporte == "basquet" else AMERICANO
    per_min, n_per, sigma, total_tip = tabla.get(g.get("league"), (12, 4, 14.0, 220) if deporte == "basquet" else (15, 4, 14.0, 48.0))
    L = per_min * n_per
    t, alargue = _tiempo_restante(r, per_min, n_per)
    if t is None:
        return None
    h, a = int(r.get("h") or 0), int(r.get("a") or 0)
    ventaja = h - a
    if alargue:
        L_ref = L
        f = max(t, 0.05) / L_ref
    else:
        f = max(t, 0.02) / L
    mu = _margen_casa(g)
    p0 = _prob_previa(g, ia)
    if mu is None:
        mu = sigma * _phi_inv(p0)
    esperado = ventaja + mu * f
    sd = sigma * math.sqrt(f)
    if deporte == "americano":  # los puntos llegan de a 3 o 7: incluso con poco tiempo una anotación cambia todo
        sd = math.sqrt(sd ** 2 + (5.0 if g.get("league") == "NFL" else 6.0) ** 2)
    gana_h = _phi(esperado / sd) if sd > 0 else (1.0 if ventaja > 0 else 0.0 if ventaja < 0 else 0.5)
    # total de puntos: el ritmo real se mezcla con el total previo (el ritmo vuelve a lo normal)
    T = (g.get("casa") or {}).get("total") or total_tip
    hecho = h + a
    transcurrido = 1 - min(f, 1) if not alargue else 1.0
    peso_previo = 0.65 if deporte == "basquet" else 0.75
    if transcurrido >= 0.1 and not alargue:
        ritmo = hecho / transcurrido
        ritmo_mix = peso_previo * T + (1 - peso_previo) * ritmo
    else:
        ritmo_mix = T
    resto = ritmo_mix * f
    if deporte == "basquet" and t <= 2.0 and abs(ventaja) <= 8:
        resto += 4  # faltas intencionales al final de un partido cerrado
    total = hecho + resto
    sd_tot = (18.0 if deporte == "basquet" else 13.0) * math.sqrt(f)
    p_mas = 1 - _phi((T - total) / sd_tot) if sd_tot > 0 else float(total > T)
    # ESPN tiene su propia probabilidad en vivo (en la NFL usa down, yarda y posesión): se mezcla con la nuestra
    wp = r.get("wp")
    fuente = "modelo"
    if wp is not None:
        try:
            w = float(wp)
            w = w / 100 if w > 1 else w
            peso = 0.6 if deporte == "americano" else 0.5
            gana_h = peso * w + (1 - peso) * gana_h
            fuente = "modelo + ESPN"
        except (TypeError, ValueError):
            pass
    pct = lambda x: round(100 * x, 1)
    out = {"minutos_que_quedan": round(t, 1), "alargue": alargue,
           "final": {"h": pct(gana_h), "a": pct(1 - gana_h)},
           "ventaja_final_esperada_local": round(esperado, 1),
           "puntos_totales_esperados": round(total, 1), "linea_total": T,
           "prob_mas_que_linea": pct(p_mas), "fuente": fuente}
    if deporte == "americano":
        out["nota"] = "En la NFL los márgenes más comunes son 3 y 7 puntos (gol de campo y touchdown)."
    return out


def _fuerzas(T, p_local, n_iter=40):
    """Goles (o carreras) esperados de cada equipo para un total T que reproduzcan la prob. de ganar."""
    lo, hi = 0.05, 0.95
    for _ in range(n_iter):
        s = (lo + hi) / 2
        lh, la = T * s, T * (1 - s)
        gh = ga = 0.0
        for i in range(15):
            for j in range(15):
                p = _pois(i, lh) * _pois(j, la)
                if i > j:
                    gh += p
                elif i < j:
                    ga += p
        ph = gh + (1 - gh - ga) * (lh / (lh + la))
        if ph < p_local:
            lo = s
        else:
            hi = s
    s = (lo + hi) / 2
    return T * s, T * (1 - s)


def modelo_hockey(g, ia, n=6000):
    r = g.get("res") or {}
    t, alargue = _tiempo_restante(r, 20, 3)
    if t is None:
        return None
    h, a = int(r.get("h") or 0), int(r.get("a") or 0)
    T = (g.get("casa") or {}).get("total") or 6.0
    lh, la = _fuerzas(float(T) - 0.3, _prob_previa(g, ia))  # la línea x,5 suele estar un poco sobre lo esperado
    bh, ba = lh / 60, la / 60  # goles por minuto
    rnd = random.Random(7)
    gana_h = mas = 0
    prox = {"h": 0, "a": 0, "nadie": 0}
    tot_esp = 0.0
    minutos = int(math.ceil(t)) if not alargue else 0
    for _ in range(n):
        gh, ga, primero = h, a, None
        for m in range(minutos):
            restan = minutos - m
            dif = gh - ga
            rh, ra = bh, ba
            tercero = restan <= 20
            if tercero and dif != 0:
                if dif > 0:
                    rh *= 0.90; ra *= 1.15
                else:
                    rh *= 1.15; ra *= 0.90
            # arco vacío: en promedio se saca al arquero perdiendo por 1 en los últimos ~2 min y por 2 en los últimos ~3
            if (abs(dif) == 1 and restan <= 2) or (abs(dif) == 2 and restan <= 3):
                fuerza_atq = (bh if dif < 0 else ba) / (3.0 / 60)
                if dif < 0:
                    rh, ra = 0.112 * fuerza_atq, 0.232
                else:
                    ra, rh = 0.112 * fuerza_atq, 0.232
            if rnd.random() < rh:
                gh += 1
                primero = primero or "h"
            if rnd.random() < ra:
                ga += 1
                primero = primero or "a"
        if gh == ga:  # alargue 3 contra 3 (5 min) y luego penales
            if rnd.random() < 0.62:
                ganador_h = rnd.random() < lh / (lh + la)
                if ganador_h:
                    gh += 1
                else:
                    ga += 1
                primero = primero or ("h" if ganador_h else "a")
                ok = ganador_h
            else:
                ok = rnd.random() < 0.5 + 0.3 * (lh / (lh + la) - 0.5)
                if ok:
                    gh += 1
                else:
                    ga += 1
            gana_h += ok
        else:
            gana_h += gh > ga
        prox[primero or "nadie"] += 1
        tot_esp += gh + ga
        mas += (gh + ga) > float(T)
    pct = lambda x: round(100 * x / n, 1)
    return {"minutos_que_quedan": round(t, 1), "goles_esperados_previos": {"h": round(lh, 2), "a": round(la, 2)},
            "final": {"h": pct(gana_h), "a": pct(n - gana_h)},
            "proximo_gol": {k: pct(v) for k, v in prox.items()},
            "goles_totales_esperados": round(tot_esp / n, 2), "linea_total": T, "prob_mas_que_linea": pct(mas),
            "nota": "Incluye arco vacío al final, alargue 3 contra 3 y penales."}


# Expectativa de carreras (RE24) y probabilidad de anotar al menos una, según outs y corredores (Tango, 2010-15)
RE24 = {"___": (0.48, 0.25, 0.10), "1__": (0.86, 0.51, 0.22), "_2_": (1.10, 0.66, 0.32), "__3": (1.35, 0.95, 0.35),
        "12_": (1.44, 0.88, 0.43), "1_3": (1.75, 1.15, 0.48), "_23": (1.96, 1.38, 0.57), "123": (2.25, 1.55, 0.75)}
PANOTA = {"___": (0.27, 0.16, 0.07), "1__": (0.42, 0.27, 0.13), "_2_": (0.62, 0.41, 0.22), "__3": (0.84, 0.66, 0.27),
          "12_": (0.62, 0.42, 0.23), "1_3": (0.86, 0.65, 0.28), "_23": (0.85, 0.69, 0.27), "123": (0.86, 0.67, 0.33)}


def _carreras(rnd, media, p_anota):
    """Carreras de media entrada: 0 con prob. 1-p_anota; si anota, cola geométrica con la media correcta."""
    if rnd.random() >= p_anota:
        return 0
    q = max(0.0, min(0.85, 1 - p_anota / max(media, p_anota + 0.01)))
    k = 1
    while rnd.random() < q:
        k += 1
    return k


def estado_beisbol(r):
    """(entrada, mitad 'alta'|'baja', outs, bases 'xyz') desde lo que guarda el robot."""
    det = str(r.get("detalle") or "").lower()
    ent = r.get("entrada")
    m = re.search(r"(\d+)", det)
    if ent is None and m:
        ent = int(m.group(1))
    if ent is None:
        return None
    outs = int(r.get("outs") or 0)
    bases = r.get("bases") or "___"
    if det.startswith(("alta", "top")):
        return ent, "alta", outs, bases
    if det.startswith(("baja", "bot")):
        return ent, "baja", outs, bases
    if det.startswith(("mitad", "mid")):
        return ent, "baja", 0, "___"
    if det.startswith(("final", "end")):
        return ent + 1, "alta", 0, "___"
    return None


def modelo_beisbol(g, ia, n=8000):
    r = g.get("res") or {}
    est = estado_beisbol(r)
    if not est:
        return None
    ent, mitad, outs, bases = est
    h, a = int(r.get("h") or 0), int(r.get("a") or 0)
    T = float((g.get("casa") or {}).get("total") or 8.5)
    p0 = _prob_previa(g, ia)
    # ventaja por la fórmula pitagórica (exponente 1,83): Rh/Ra = (p/(1-p))^(1/1,83)
    ratio = (p0 / (1 - p0)) ** (1 / 1.83)
    Ra = T / (1 + ratio)
    Rh = T - Ra
    mh, ma = Rh / 9, Ra / 9  # carreras por entrada de cada equipo
    rnd = random.Random(11)
    gana_h = mas = 0
    prox = {"h": 0, "a": 0, "nadie": 0}
    tot = 0.0
    for _ in range(n):
        ch, ca = h, a
        e, mi, primero = ent, mitad, None
        primera = True
        while True:
            if mi == "baja" and e >= 9 and ch > ca:
                break  # el local ya gana: no se juega (o termina) la baja
            media_eq = mh if mi == "baja" else ma
            if primera:
                st = bases if bases in RE24 else "___"
                o = min(max(outs, 0), 2)
            else:
                st, o = ("_2_", 0) if e >= 10 else ("___", 0)  # extra innings: corredor en segunda
            esc = media_eq / 0.48
            media = RE24[st][o] * esc
            pa = 1 - (1 - PANOTA[st][o]) ** esc
            if e == 1 and not primera:
                media *= 1.1
            c = _carreras(rnd, media, pa)
            primera = False
            if mi == "baja":
                if e >= 9 and ch + c > ca:
                    c = min(c, ca - ch + 1)  # walk-off: el partido termina con la carrera de la ventaja
                ch += c
                if c and not primero:
                    primero = "h"
            else:
                ca += c
                if c and not primero:
                    primero = "a"
            if mi == "baja":
                if e >= 9 and ch != ca:
                    break
                e, mi = e + 1, "alta"
            else:
                if e >= 9 and ca < ch:
                    break
                mi = "baja"
            if e > 15:
                break
        gana_h += ch > ca or (ch == ca and rnd.random() < 0.5)
        prox[primero or "nadie"] += 1
        tot += ch + ca
        mas += (ch + ca) > T
    pct = lambda x: round(100 * x / n, 1)
    return {"entrada": ent, "mitad": mitad, "outs": outs, "bases": bases,
            "carreras_esperadas_previas": {"h": round(Rh, 2), "a": round(Ra, 2)},
            "final": {"h": pct(gana_h), "a": pct(n - gana_h)},
            "proxima_carrera": {k: pct(v) for k, v in prox.items()},
            "carreras_totales_esperadas": round(tot / n, 2), "linea_total": T, "prob_mas_que_linea": pct(mas)}


def modelo_deporte(g, ia):
    """Elige el modelo según el deporte. Devuelve None si no hay datos suficientes."""
    dep = g.get("sport")
    try:
        if dep in ("basquet", "americano"):
            return modelo_puntos(g, ia, dep)
        if dep == "hockey":
            return modelo_hockey(g, ia)
        if dep == "beisbol":
            return modelo_beisbol(g, ia)
    except Exception as e:  # noqa: BLE001
        print(f"  ! modelo en vivo ({dep}): {e}")
    return None


def stats_generales(box, maximo=14):
    """Estadísticas de cada equipo tal como las da ESPN (para la IA), en básquet, americano, hockey y béisbol."""
    out = {}
    for t in (box or {}).get("teams") or []:
        lado = "h" if t.get("homeAway") == "home" else "a" if t.get("homeAway") == "away" else None
        if not lado:
            continue
        d = {}
        for st in (t.get("statistics") or [])[:40]:
            k = st.get("label") or st.get("name")
            v = st.get("displayValue")
            if k and v not in (None, "", "-") and len(d) < maximo:
                d[str(k)[:30]] = str(v)[:12]
        if d:
            out[lado] = d
    return out or None


def situacion(s, deporte):
    """Situación del juego que da ESPN: en béisbol outs y corredores; en americano down, yardas y posesión."""
    si = (s or {}).get("situation") or {}
    if not si:
        return {}
    if deporte == "beisbol":
        b = ("1" if si.get("onFirst") else "_") + ("2" if si.get("onSecond") else "_") + ("3" if si.get("onThird") else "_")
        return {"outs": si.get("outs"), "bases": b}
    if deporte == "americano":
        return {"situacion": si.get("downDistanceText") or si.get("shortDownDistanceText"),
                "zona_roja": si.get("isRedZone")}
    return {}


def elegir_ganador(modelo, ia_ganador):
    """Quién gana desde aquí: si el modelo está claro (60% o más) manda el modelo; si no, puede elegir la IA."""
    if not modelo or "final" not in modelo:
        return ia_ganador
    fin = {k: v for k, v in modelo["final"].items() if k in ("h", "a", "empate")}
    mejor = max(fin, key=fin.get)
    if fin[mejor] >= 60 or ia_ganador not in fin:
        return mejor
    return ia_ganador
