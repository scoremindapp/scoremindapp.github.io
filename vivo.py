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
