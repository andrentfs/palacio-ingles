"""Compila conteudo/fala-conectada.txt (ADR 0046). Usado por build_curso.py; o resultado vai em curso.json, na chave "conectada"."""
import re


def compilar(texto, aulas=264):
    licoes, l = [], None
    for k, linha in enumerate(texto.splitlines(), 1):
        if not linha.strip() or (linha.startswith("#")): continue
        def fail(m): raise SystemExit(f"fala-conectada.txt, linha {k}: {m}")
        if linha.startswith("== "):
            p = [x.strip() for x in linha[3:].split(" | ")]
            if len(p) != 6: fail("cabeçalho com campos a mais ou a menos")
            cod, depois, vid, seg, titulo, canal = p
            m = re.fullmatch(r"(VOZ|CS)-(\d\d)", cod)
            if not m or not re.fullmatch(r"[\w-]{11}", vid): fail("código ou vídeo inválido")
            l = {"id": int(m[2]) + (10 if m[1] == "CS" else 0), "cod": cod, "titulo": titulo, "canal": canal, "video": vid, "seg": int(seg), "como": "", "regras": [], "frases": []}
            if depois != "-":
                l["depois"] = int(depois)
                if not 1 <= l["depois"] <= aulas: fail("aula que não existe")
            licoes.append(l)
        elif linha.startswith("? "): l["como"] = linha[2:].strip()
        elif linha.startswith("R "):
            p = [x.strip() for x in linha[2:].split(" => ", 1)]
            if len(p) != 2: fail("R sem =>")
            l["regras"].append(p)
        elif linha.startswith("F "):
            p = [x.strip() for x in linha[2:].split(" | ")]
            if len(p) != 3: fail("F precisa de inglês | som | português")
            l["frases"].append(dict(zip(("en", "som", "pt"), p)))
        else: fail("linha desconhecida")
    ids = [x["id"] for x in licoes]
    if len(set(ids)) != len(ids): raise SystemExit("fala-conectada.txt: código repetido")
    ruins = [x["cod"] for x in licoes if not x["como"] or not x["regras"] or len(x["frases"]) < 5]
    if ruins: raise SystemExit(f"fala-conectada.txt: lição incompleta: {ruins}")
    return sorted(licoes, key=lambda x: (x.get("depois", 9999), x["id"]))
