"""La portada enlaza ejemplos: deben existir en el índice y cubrir los tres niveles que anuncia."""
import json
import re
from pathlib import Path

SITE = Path(__file__).resolve().parents[1] / "site"


def test_ejemplos_de_portada_existen_y_cubren_tres_niveles():
    js = (SITE / "app.js").read_text("utf-8")
    ids = re.findall(r'"(\d+)"', re.search(r"const EXAMPLES = \[(.*?)\];", js).group(1))
    filas = {f[0]: f for f in json.loads((SITE / "data" / "indice.json").read_text("utf-8"))["filas"]}
    assert len(ids) == 3 and all(i in filas for i in ids)
    assert [filas[i][5] for i in ids] == ["senal", "indicio", "sin_senal"]
    assert all((SITE / "data" / "u" / f"{i}.json").exists() for i in ids)


def test_textos_de_interfaz_en_los_dos_idiomas():
    js = (SITE / "app.js").read_text("utf-8")
    usados = set(re.findall(r'data-t="(\w+)"', (SITE / "index.html").read_text("utf-8")))
    for clave in usados | {"ex_label"}:
        assert len(re.findall(rf"\b{clave}: ", js)) == 2, clave


def test_respuesta_de_portada_sale_de_los_datos():
    """La respuesta de la portada y la nota de importes repetidos no llevan cifras escritas a mano."""
    js = (SITE / "app.js").read_text("utf-8")
    for clave in ("answer", "answer_go", "answer_note", "nat_freq"):
        assert len(re.findall(rf"\b{clave}: ", js)) == 2, clave
    nac = json.loads((SITE / "data" / "nacional.json").read_text("utf-8"))
    ss, regla = nac["reglas"]["ss"], nac["criterios"]["reglas"]["ss"]
    for cifra in (ss["n_cerca"], round(ss["esperado"]), ss["n"]):
        assert f"{cifra:,}" not in js and f"{cifra:,}".replace(",", ".") not in js and str(cifra) not in js
    frecuentes = ss["importes_frecuentes"]
    justo = [f for f in frecuentes if f["importe"] == regla["umbral"] - 1]
    assert len(justo) == 1 and frecuentes[0]["n"] >= justo[0]["n"] > 0
    assert all(regla["cerca_desde"] < f["importe"] <= regla["umbral"] for f in frecuentes)
    # La fecha de la portada es la de la descarga real y la franja se dice entera: incluye el propio límite.
    assert all(re.fullmatch(r"\d{4}-\d{2}-\d{2}T.*", f["descargado"]) for f in nac["fuente"])
    assert "f.descargado" in js and "fmtDate(bajado || NAC.generado), !!bajado" in js
    assert "en el límite o justo debajo" in js and "at or just under the limit" in js

