"""Laboratorio privado de cuotas altas (solo para el administrador).

Cada día elige de 3 a 5 jugadas de fútbol de cuota alta (1er tiempo, 2do tiempo, medio tiempo/final, marcador
al descanso...) con el modelo de goles + la IA, y al día siguiente las califica con los minutos de los goles.
Se guarda en lab.json. La app lo muestra solo en la cuenta de administrador (pedido de Sebastián: sin clave).
"""
import base64
import hashlib
import json
import os
import re
from datetime import datetime

LAB_KEY = os.environ.get("LAB_KEY", "").strip()
ARCHIVO = "lab.json"
PARTE_1T = 0.43          # medido en 337 partidos nuestros (dic 2026): 43% de los goles caen en el 1er tiempo
CUOTA_MIN = 3.0          # solo cuotas altas: 3,00 o más (probabilidad de 33% o menos)
CUOTA_MAX = 13.0         # y no más de 13 (probabilidad de 7,7% o más)
MAX_PICKS = 10           # pedido de Sebastián: entre 5 y 10 partidos al día, los mejores candidatos
MIN_PICKS = 5
MARGEN_MIN = 30          # solo partidos que empiezan al menos 30 minutos después del análisis (antes del partido)
LIDER = 0.92             # el que gana al descanso marca ~8% menos en el 2do tiempo
PERDEDOR = 1.12          # el que pierde al descanso marca ~12% más (busca el empate)
N = 9


def _aes():
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    return AESGCM(hashlib.sha256(LAB_KEY.encode("utf-8")).digest())


def leer():
    try:
        with open(ARCHIVO, encoding="utf-8") as f:
            caja = json.load(f)
        if "ct" not in caja:
            return caja
        # versión vieja cifrada (29 dic): se abre una vez con LAB_KEY y desde ahí queda sin clave
        crudo = _aes().decrypt(base64.b64decode(caja["iv"]), base64.b64decode(caja["ct"]), None)
        return json.loads(crudo.decode("utf-8"))
    except FileNotFoundError:
        return {"hoy": None, "pendientes": [], "hist": []}
    except Exception as e:  # noqa: BLE001
        print(f"  ! Laboratorio: no se pudo leer lab.json ({e}); se empieza de cero.")
        return {"hoy": None, "pendientes": [], "hist": []}


def guardar(lab):
    with open(ARCHIVO, "w", encoding="utf-8") as f:
        json.dump(lab, f, ensure_ascii=False)


# ---------- Modelo por mitades ----------
def _pois(k, l):
    import math
    return math.exp(-l) * l ** k / math.factorial(k) if l > 0 else (1.0 if k == 0 else 0.0)


def _matriz(lh, la, rho=0.0):
    m = [[_pois(i, lh) * _pois(j, la) for j in range(N)] for i in range(N)]
    if rho:
        m[0][0] *= 1 - lh * la * rho; m[0][1] *= 1 + lh * rho; m[1][0] *= 1 + la * rho; m[1][1] *= 1 - rho
    t = sum(map(sum, m))
    return [[v / t for v in f] for f in m]


def _signo(i, j):
    return "L" if i > j else ("V" if i < j else "E")


def goles_esperados(g):
    """Goles esperados de cada equipo: los del modelo de la app o, si no hay, los que reproducen las
    probabilidades de las casas de apuestas (1X2 sin margen)."""
    esp = (g.get("modelo") or {}).get("esperado") or {}
    if esp.get("h") and esp.get("a"):
        return esp["h"], esp["a"]
    p = g.get("p") or {}
    if not (p.get("h") and p.get("a") and p.get("d")):
        return None, None
    mejor = None
    for i in range(3, 36):
        for j in range(3, 36):
            lh, la = i / 10, j / 10
            m = _matriz(lh, la, -0.10)
            gh = sum(m[x][y] for x in range(N) for y in range(N) if x > y) * 100
            ga = sum(m[x][y] for x in range(N) for y in range(N) if x < y) * 100
            err = (gh - p["h"]) ** 2 + (ga - p["a"]) ** 2
            if mejor is None or err < mejor[0]:
                mejor = (err, lh, la)
    return mejor[1], mejor[2]


TEND = {"liga": {}, "equipo": {}}


def aprender(carpeta="dias"):
    """Aprende de los partidos ya jugados (archivos dias/*.json) qué parte de los goles cae en el 1er tiempo,
    por liga y por equipo (equipos que arrancan fuerte o se caen al final), y sus goles a favor/en contra por mitad."""
    liga, eq = {}, {}
    try:
        archivos = sorted(os.listdir(carpeta))[-120:]
    except FileNotFoundError:
        return
    for f in archivos:
        try:
            with open(os.path.join(carpeta, f), encoding="utf-8") as fh:
                dia = json.load(fh)
        except Exception:  # noqa: BLE001
            continue
        for g in dia.get("games") or []:
            if g.get("sport") != "futbol" or (g.get("res") or {}).get("estado") != "post":
                continue
            ht = marcador_descanso(g)
            if not ht:
                continue
            h1, a1 = ht
            hf, af = g["res"]["h"], g["res"]["a"]
            l = liga.setdefault(g.get("league"), [0, 0])
            l[0] += h1 + a1; l[1] += hf + af
            for nombre, f1, c1, ff, cf in ((g["home"], h1, a1, hf, af), (g["away"], a1, h1, af, hf)):
                e = eq.setdefault(nombre, {"pj": 0, "gf1": 0, "gc1": 0, "gf2": 0, "gc2": 0})
                e["pj"] += 1; e["gf1"] += f1; e["gc1"] += c1; e["gf2"] += ff - f1; e["gc2"] += cf - c1
    TEND["liga"], TEND["equipo"] = liga, eq


def parte_1t(g):
    """Parte de los goles del 1er tiempo para este partido: liga y equipos, con más peso a medida que hay más datos."""
    K = 20.0  # goles "de respaldo": con pocos datos manda el promedio general
    l = TEND["liga"].get(g.get("league")) or [0, 0]
    base = (l[0] + K * PARTE_1T) / (l[1] + K)
    partes = []
    for nombre in (g["home"], g["away"]):
        e = TEND["equipo"].get(nombre)
        if e:
            g1 = e["gf1"] + e["gc1"]; tot = g1 + e["gf2"] + e["gc2"]
            partes.append((g1 + K * base) / (tot + K))
    s = sum(partes) / len(partes) if partes else base
    return max(0.33, min(0.53, s))


def mercados(g):
    """Probabilidad de cada mercado por mitades, a partir de los goles esperados."""
    lh, la = goles_esperados(g)
    if not lh or not la:
        return []
    p1 = parte_1t(g)
    m1 = _matriz(lh * p1, la * p1)
    lh2, la2 = lh * (1 - p1), la * (1 - p1)
    # El 2do tiempo depende de cómo terminó el 1ro (Dixon y Robinson, 1998; Silva y Swartz, 2016):
    # el que va perdiendo ataca más y el que gana se repliega, así que se corrigen los goles esperados.
    m2 = {"E": _matriz(lh2, la2),
          "L": _matriz(lh2 * LIDER, la2 * PERDEDOR),
          "V": _matriz(lh2 * PERDEDOR, la2 * LIDER)}
    H, A = g["home"], g["away"]
    nom = {"L": H, "E": "Empate", "V": A}
    r1 = {"L": 0.0, "E": 0.0, "V": 0.0}
    r2 = {"L": 0.0, "E": 0.0, "V": 0.0}
    htft = {}
    ht_exacto = {}
    ambos_tiempos = {"L": 0.0, "V": 0.0}
    mas15_1t = ambos_1t = 0.0
    for i in range(N):
        for j in range(N):
            p1v = m1[i][j]
            s1 = _signo(i, j)
            r1[s1] += p1v
            if i + j >= 2:
                mas15_1t += p1v
            if i and j:
                ambos_1t += p1v
            if i <= 2 and j <= 2:
                ht_exacto[f"{i}-{j}"] = ht_exacto.get(f"{i}-{j}", 0) + p1v
            mm = m2[s1]
            for k in range(N):
                for l in range(N):
                    p = p1v * mm[k][l]
                    if p < 1e-8:
                        continue
                    s2 = _signo(k, l)
                    r2[s2] += p
                    if s1 == s2 and s1 in ambos_tiempos:
                        ambos_tiempos[s1] += p
                    clave = s1 + _signo(i + k, j + l)
                    htft[clave] = htft.get(clave, 0) + p

    out = []

    def add(mid, nombre, p):
        out.append({"id": mid, "mercado": nombre, "prob": round(p * 100, 1), "cuota": round(1 / p, 2) if p > 0 else None})
    for s in "LEV":
        add(f"1T_{s}", f"1er tiempo: {'gana ' + nom[s] if s != 'E' else 'empate'}", r1[s])
        add(f"2T_{s}", f"2do tiempo: {'gana ' + nom[s] if s != 'E' else 'empate'}", r2[s])
    for c, p in htft.items():
        a = "empate" if c[0] == "E" else "gana " + nom[c[0]]
        b = "empate" if c[1] == "E" else "gana " + nom[c[1]]
        add(f"HTFT_{c}", f"Medio tiempo / final: {a} / {b}", p)
    for c, p in ht_exacto.items():
        add(f"HT_{c}", f"Marcador al descanso {c} ({H} - {A})", p)
    for s in ("L", "V"):
        add(f"AMBOS_{s}", f"{nom[s]} gana los dos tiempos", ambos_tiempos[s])
    add("1T_MAS15", "Más de 1,5 goles en el 1er tiempo", mas15_1t)
    add("1T_AMBOS", "Ambos marcan en el 1er tiempo", ambos_1t)
    return out


def candidatos(g):
    c = [x for x in mercados(g) if x["cuota"] and CUOTA_MIN <= x["cuota"] <= CUOTA_MAX]
    c.sort(key=lambda x: -x["prob"])
    return c[:10]


# ---------- Calificación ----------
def _minuto(txt):
    m = re.match(r"\s*(\d+)", txt or "")
    return int(m.group(1)) if m else None


def marcador_descanso(g):
    """Goles al descanso con los minutos de los goles. None si los datos no cuadran con el resultado final."""
    res = g.get("res") or {}
    ev = g.get("eventos") or []
    if not ev:
        return None
    h1 = a1 = ht = at = 0
    descanso = False
    autogoles = []
    for e in ev:
        if e.get("tipo") == "entretiempo":
            descanso = True
            continue
        if e.get("tipo") not in ("gol", "gol de penal", "autogol"):
            continue
        mn = _minuto(e.get("min"))
        primer = (not descanso) and (mn is not None and mn <= 45)
        eq = e.get("eq")
        if e["tipo"] == "autogol":
            autogoles.append((eq, primer))
            continue
        if eq == "h":
            ht += 1; h1 += primer
        elif eq == "a":
            at += 1; a1 += primer
        else:
            return None
    # autogoles: ESPN a veces los marca con el equipo que lo hizo y a veces con el que se beneficia; probamos ambas
    for invertir in (False, True):
        hh, aa, h_1, a_1 = ht, at, h1, a1
        for eq, primer in autogoles:
            lado = eq if not invertir else ("a" if eq == "h" else "h")
            if lado == "h":
                hh += 1; h_1 += primer
            else:
                aa += 1; a_1 += primer
        if hh == res.get("h") and aa == res.get("a"):
            return h_1, a_1
    return None


def resultado(pick, g):
    """True / False / None (sin datos, se anula)."""
    res = g.get("res") or {}
    if res.get("estado") != "post":
        return "pendiente"
    ht = marcador_descanso(g)
    if ht is None:
        return None
    h1, a1 = ht
    hf, af = res["h"], res["a"]
    h2, a2 = hf - h1, af - a1
    mid = pick["id"]
    tipo, _, val = mid.partition("_")
    if tipo == "1T" and val in "LEV":
        return _signo(h1, a1) == val
    if tipo == "2T" and val in "LEV":
        return _signo(h2, a2) == val
    if tipo == "HTFT":
        return _signo(h1, a1) + _signo(hf, af) == val
    if tipo == "HT":
        return f"{h1}-{a1}" == val
    if tipo == "AMBOS":
        return _signo(h1, a1) == val and _signo(h2, a2) == val
    if mid == "1T_MAS15":
        return h1 + a1 >= 2
    if mid == "1T_AMBOS":
        return h1 > 0 and a1 > 0
    return None


def calificar_pendientes(lab, leer_json):
    quedan = []
    for p in lab.get("pendientes") or []:
        dia = leer_json(f"dias/{p['fecha']}.json", {}) or {}
        g = next((x for x in dia.get("games") or [] if x.get("eid") == p["eid"]), None)
        if g is None:
            # el día todavía no se cierra o el partido no está: se espera hasta 4 días
            if (datetime.now() - datetime.fromisoformat(p["fecha"])).days > 4:
                p["ok"] = None; p["nota"] = "Sin datos del partido"; lab["hist"].append(p)
            else:
                quedan.append(p)
            continue
        r = resultado(p, g)
        if r == "pendiente":
            if (g.get("res") or {}).get("estado") in ("susp",):
                p["ok"] = None; p["nota"] = "Partido suspendido"; lab["hist"].append(p)
            else:
                quedan.append(p)
            continue
        ht = marcador_descanso(g)
        p["ok"] = r
        p["final"] = f"{(g.get('res') or {}).get('h')}-{(g.get('res') or {}).get('a')}"
        p["descanso"] = f"{ht[0]}-{ht[1]}" if ht else None
        if r is None:
            p["nota"] = "No se pudo saber el marcador al descanso"
        lab["hist"].append(p)
    lab["pendientes"] = quedan
    lab["hist"] = lab["hist"][-400:]


# ---------- Elección del día ----------
def _contexto(g):
    ia = g.get("ia") or {}
    pr = ia.get("prob") or (g.get("modelo") or {}).get("prob") or g.get("p") or {}
    forma = g.get("form") or {}
    return (f"- {g['home']} vs {g['away']} ({g.get('league')}, {g.get('time')} hora de Chile). "
            f"Goles esperados: {g['home']} {goles_esperados(g)[0]}, {g['away']} {goles_esperados(g)[1]}. "
            f"Prob. final L/E/V: {pr.get('h')}/{pr.get('d')}/{pr.get('a')}. Racha: {json.dumps(forma, ensure_ascii=False)[:120]}. "
            f"Récord: {json.dumps(g.get('rec'), ensure_ascii=False)[:80]}. Lesionados: {len(g.get('injuries') or [])}. "
            f"{_mitades(g['home'])} {_mitades(g['away'])} Parte de goles en el 1er tiempo usada: {round(parte_1t(g) * 100)}%. "
            f"Razón de la IA: {ia.get('razon', '')}")


def _mitades(nombre):
    e = TEND["equipo"].get(nombre)
    if not e or e["pj"] < 2:
        return ""
    return (f"{nombre} en sus últimos {e['pj']} partidos registrados: 1er tiempo {e['gf1']} a favor y {e['gc1']} en contra; "
            f"2do tiempo {e['gf2']} a favor y {e['gc2']} en contra.")


def calidad(g, c):
    """Qué tan confiable es el partido para estos mercados (0 a 1): datos de la casa de apuestas (el mejor
    pronosticador según Spann y Skiera, 2009), análisis de la IA, y datos por mitad de la liga y de ambos equipos."""
    q = 0.0
    if (g.get("p") or {}).get("d"):
        q += 0.35
    if g.get("ia") or (g.get("modelo") or {}).get("esperado"):
        q += 0.15
    l = TEND["liga"].get(g.get("league")) or [0, 0]
    q += 0.15 * min(1.0, l[1] / 60)
    for nombre in (g["home"], g["away"]):
        e = TEND["equipo"].get(nombre) or {"pj": 0}
        q += 0.175 * min(1.0, e["pj"] / 5)
    return round(q, 3)


def preseleccion(juegos, ahora):
    """Embudo: de todos los partidos de fútbol del día quedan solo los ~20 mejores candidatos.
    Se ordenan por la probabilidad de su mejor opción de cuota alta y por la calidad de sus datos."""
    from datetime import timedelta
    from datetime import datetime as dt
    limite = ahora + timedelta(minutes=MARGEN_MIN)
    lista = []
    for g in juegos:
        if g.get("sport") != "futbol" or dt.fromisoformat(g["inicio"]) <= limite:
            continue
        if not ((g.get("p") or {}).get("d") or (g.get("modelo") or {}).get("esperado")):
            continue
        c = candidatos(g)
        if not c:
            continue
        q = calidad(g, c)
        if q < 0.35:  # sin datos de la casa ni del modelo/equipos: no es confiable
            continue
        puntaje = c[0]["prob"] / 100 * (0.6 + 0.4 * q)
        lista.append((puntaje, q, g, c))
    lista.sort(key=lambda t: -t[0])
    return [(g, c, q) for _, q, g, c in lista[:20]]


def elegir(juegos, ahora, gemini):
    lista = preseleccion(juegos, ahora)
    print(f"Laboratorio: {len(lista)} partidos pasaron el filtro de candidatos.")
    if not lista:
        return []
    elegidos = []
    if gemini:
        bloques = []
        for g, c, q in lista:
            ops = "; ".join(f"[{x['id']}] {x['mercado']} = {x['prob']}% (cuota justa {x['cuota']})" for x in c)
            bloques.append(_contexto(g) + f" Calidad de datos: {round(q * 100)}%.\n  Opciones (eid {g['eid']}): {ops}")
        prompt = (
            "Eres un analista de fútbol experto en mercados por mitades (1er tiempo, 2do tiempo, medio tiempo/final, "
            "marcador al descanso). Abajo están los mejores candidatos de hoy, ya filtrados, con las probabilidades de un modelo "
            "de goles basado en las cuotas de las casas de apuestas. Elige ENTRE " + str(MIN_PICKS) + " Y " + str(MAX_PICKS) +
            " partidos (solo los que de verdad te den confianza; si hay pocos buenos, elige menos de 10) y una jugada de cuota "
            "alta por partido, corrigiendo el modelo con lo que sabes de cada equipo. Revisa siempre: (1) si arranca lento o "
            "fuerte y cómo reparte sus goles por mitad (datos abajo); (2) si el favorito es defensivo o especulador, que deja el "
            "1er tiempo empatado; (3) si su técnico suele mejorar al equipo en el 2do tiempo con cambios; (4) que en el 2do tiempo "
            "caen más goles y el que va perdiendo ataca más, por eso las remontadas y los empates tardíos pasan más de lo que "
            "parece; (5) cansancio por partidos seguidos, rotaciones, motivación (tabla, copa, clásico) y lesionados clave; "
            "(6) las cuotas muy largas suelen estar sobrevaloradas por la gente: desconfía de jugadas raras con poca base. "
            "Prefiere jugadas donde tu probabilidad ajustada quede POR ENCIMA de la del modelo (eso es valor) y descarta "
            "partidos con calidad de datos baja. Usa SOLO los ids de la lista.\n\n"
            + "\n".join(bloques) +
            "\n\nResponde SOLO con JSON, sin markdown, ordenado de más a menos confianza: [{\"eid\": \"...\", \"id\": \"...\", "
            "\"prob_ajustada\": número 0-100, \"por\": \"una o dos frases en español latino de por qué\"}]"
        )
        try:
            t = gemini(prompt, 0.3) or ""
            t = t.strip().strip("`")
            t = t[t.find("["): t.rfind("]") + 1]
            for x in json.loads(t):
                g, c = next(((g, c) for g, c, _ in lista if g["eid"] == str(x.get("eid"))), (None, None))
                if not g:
                    continue
                op = next((o for o in c if o["id"] == x.get("id")), None)
                if not op or any(e["eid"] == g["eid"] for e in elegidos):
                    continue
                elegidos.append(_pick(g, op, x.get("por"), x.get("prob_ajustada")))
                if len(elegidos) >= MAX_PICKS:
                    break
        except Exception as e:  # noqa: BLE001
            print(f"  ! Laboratorio: la IA no respondió bien ({e}); se usa solo el modelo.")
    if len(elegidos) < MIN_PICKS:
        for g, c, q in lista:
            if len(elegidos) >= MIN_PICKS:
                break
            if any(e["eid"] == g["eid"] for e in elegidos):
                continue
            elegidos.append(_pick(g, c[0], "Elegida por el modelo de goles: la opción de cuota alta más probable entre los mejores candidatos del día.", None))
    return elegidos


def _pick(g, op, por, prob_aj):
    try:
        prob_aj = float(prob_aj) if prob_aj is not None else None
    except (TypeError, ValueError):
        prob_aj = None
    return {"fecha": None, "eid": g["eid"], "partido": f"{g['home']} vs {g['away']}", "liga": g.get("league"),
            "hora": g.get("time"), "id": op["id"], "mercado": op["mercado"], "prob": op["prob"], "cuota": op["cuota"],
            "prob_ia": prob_aj, "por": (por or "").strip()[:400], "logo": g.get("logo")}


def correr(juegos, hoy, ahora, gemini, leer_json, con_ia):
    """Punto de entrada desde robot.py. Nunca debe romper el robot."""
    try:
        lab = leer()
        calificar_pendientes(lab, leer_json)
        aprender()
        if con_ia and lab.get("hoy") != hoy:
            picks = elegir(juegos, ahora, gemini)
            for p in picks:
                p["fecha"] = hoy
            lab["pendientes"] = (lab.get("pendientes") or []) + picks
            lab["hoy"] = hoy
            print(f"Laboratorio: {len(picks)} jugadas de cuota alta para hoy.")
        lab["actualizado"] = ahora.strftime("%Y-%m-%d %H:%M")
        guardar(lab)
        return True
    except Exception as e:  # noqa: BLE001
        print(f"  ! Laboratorio falló (el resto del robot sigue): {e}")
        return False
