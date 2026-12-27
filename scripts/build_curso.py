#!/usr/bin/env python3
"""Monta data/curso.json a partir da planilha (CSV) e dos arquivos de conteúdo (conteudo/semana-XX.txt).

Uso: python3 scripts/build_curso.py planilha.csv   (gera também data/legendas/ a partir de legendas/)

Formato de cada aula em conteudo/semana-XX.txt:
  # <nº da aula>
  C: cena do Palácio da Memória
  A: âncora ; âncora ; âncora
  R: chave = valor ; chave = valor ; chave = valor
  P: palavra = pronúncia ; palavra = pronúncia ; palavra = pronúncia
  X: exemplo 1 | exemplo 2 (vira "montar a frase") | exemplo 3 | exemplo 4 (vira "ditado")
  L: frase com ___ [dica] = resposta / alternativa | explicação          (lacuna)
  M: frase com ___ {opção/opção certa*/opção} | explicação               (múltipla escolha)
  E: frase errada => correção / alternativa | explicação                 (achar o erro)
  T: frase em português => tradução / alternativa | explicação           (traduzir)
  F: tarefa da frase própria
  Q: m:ss > m:ss | pergunta {opção/opção certa*/opção} | explicação        (parada no vídeo: pausa > fala que responde)
     Com ~ antes do tempo (Q: ~m:ss > m:ss), a pausa já cai entre duas linhas da legenda e não corta nenhuma: é o que scripts/perguntas_video.py grava.
L, M, E, T e Q podem se repetir: as repetições viram exercícios extras.
"""
import csv, json, re, sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_conectada
import build_legendas
import ids_questoes

ROOT = pathlib.Path(__file__).resolve().parent.parent

AMBIENTES = [
    {"n": 1, "nome": "Sua Casa", "foco": "Fundamentos, Present Simple, objetos pessoais e rotina diária",
     "locais": ["Porta de entrada", "Sofá da sala", "Mesa de centro", "Estante com TV", "Janela com relógio"],
     "parede": "#fbd25f", "chao": "#d08e4a"},
    {"n": 2, "nome": "Comércio da Rua e Vizinhança", "foco": "Compras, direções, opiniões, sentimentos e Past Simple",
     "locais": ["Porta da padaria", "Banco da praça", "Balcão do mercadinho", "Vitrine da loja", "Ponto de ônibus"],
     "parede": "#a5d5f3", "chao": "#86b4cf"},
    {"n": 3, "nome": "Escritório e Ambiente de Trabalho", "foco": "Comunicação profissional, regras, obrigações e conselhos",
     "locais": ["Porta da recepção", "Cadeira giratória", "Mesa de reunião", "Quadro branco", "Janela com relógio de ponto"],
     "parede": "#b9d8ae", "chao": "#8fae8b"},
    {"n": 4, "nome": "Restaurante, Café e Lazer", "foco": "Restaurantes, música, viagens, deduções e 1º condicional",
     "locais": ["Porta do café", "Banqueta do balcão", "Mesa do jantar", "Palco da banda", "Varanda com vista"],
     "parede": "#f8ab90", "chao": "#d08059"},
    {"n": 5, "nome": "Aeroporto, Hotel e Viagens", "foco": "Viagens, hotéis, hipóteses, discurso indireto e tempos perfeitos",
     "locais": ["Portão de embarque", "Poltrona do avião", "Balcão do check-in", "Painel de voos", "Janela do quarto de hotel"],
     "parede": "#c9bdf0", "chao": "#a08fd1"},
    {"n": 6, "nome": "Clínica, Academia e Bem-Estar", "foco": "Saúde, rotina física, causa e efeito, contrastes e debates informais",
     "locais": ["Porta da clínica", "Maca do consultório", "Mesa do médico", "Espelho da academia", "Janela do spa"],
     "parede": "#9fe0d2", "chao": "#6fb9ac"},
    {"n": 7, "nome": "Centro da Cidade, Banco e Serviços", "foco": "Bancos, serviços, persuasão, expressões idiomáticas e linguagem formal",
     "locais": ["Porta giratória do banco", "Cadeira de espera", "Guichê do caixa", "Mural da prefeitura", "Saída para a praça"],
     "parede": "#dce38d", "chao": "#a8b061"},
    {"n": 8, "nome": "Auditório, Imprensa e Grandes Debates", "foco": "Debates, imprensa, política, sociedade e fluência avançada",
     "locais": ["Porta do auditório", "Poltrona da plateia", "Púlpito do palestrante", "Telão de notícias", "Cabine de imprensa"],
     "parede": "#f3aecb", "chao": "#d187ab"},
]
CHECKINS = [
    {"hora": "08:00", "acao": "Início da trilha: primeiras aulas"},
    {"hora": "13:00", "acao": "Vídeos e cenas no cômodo"},
    {"hora": "19:00", "acao": "Exercícios + frase própria"},
    {"hora": "20:00", "acao": "Revisão e registro"},
    {"hora": "21:00", "acao": "Treino de voz"},
]

def fail(msg):
    raise SystemExit(f"ERRO: {msg}")

def split_alts(s):
    return [a.strip() for a in s.split(" / ") if a.strip()]

def parse_blocks():
    aulas = {}
    for f in sorted((ROOT / "conteudo").glob("semana-*.txt")):
        cur = None
        for ln, raw in enumerate(f.read_text(encoding="utf-8").splitlines(), 1):
            line = raw.strip()
            if not line or line.startswith("//"):
                continue
            m = re.match(r"^#\s*(\d+)$", line)
            if m:
                cur = int(m.group(1))
                if cur in aulas: fail(f"{f.name}:{ln} aula {cur} repetida")
                aulas[cur] = {"_src": f"{f.name}:{ln}", "L": [], "M": [], "E": [], "T": [], "Q": []}
                continue
            m = re.match(r"^([CARPXLMETFQ]):\s*(.+)$", line)
            if not m or cur is None: fail(f"{f.name}:{ln} linha inválida: {line[:60]}")
            k, v = m.groups()
            if k in "LMETQ": aulas[cur][k].append(v)
            else: aulas[cur][k] = v
    return aulas

def build_ex(k, v, where):
    if "|" not in v: fail(f"{where} {k} sem explicação: {v}")
    body, explica = [p.strip() for p in v.rsplit("|", 1)]
    if k == "L":
        m = re.match(r"^(.*___.*?)\s*\[(.+?)\]\s*=\s*(.+)$", body)
        if not m or m.group(1).count("___") != 1: fail(f"{where} lacuna inválida: {body}")
        return {"tipo": "lacuna", "frase": m.group(1).strip(), "dica": m.group(2).strip(), "resposta": split_alts(m.group(3)), "explica": explica}
    if k == "M":
        m = re.match(r"^(.*)\{(.+)\}(.*)$", body)
        if not m: fail(f"{where} escolha sem opções: {body}")
        opts = [o.strip() for o in m.group(2).split("/")]
        certas = [o for o in opts if o.endswith("*")]
        if len(certas) != 1 or len(opts) < 2: fail(f"{where} escolha precisa de exatamente 1 opção com *: {body}")
        frase = (m.group(1) + m.group(3)).strip()
        if not frase: fail(f"{where} escolha sem enunciado")
        return {"tipo": "escolha", "frase": frase, "opcoes": [o.rstrip("*").strip() for o in opts], "resposta": certas[0].rstrip("*").strip(), "explica": explica}
    if k in "ET":
        if " => " not in body: fail(f"{where} {k} sem '=>': {body}")
        a, b = [p.strip() for p in body.split(" => ", 1)]
        alts = split_alts(b)
        if not alts: fail(f"{where} {k} sem resposta")
        if k == "E": return {"tipo": "erro", "frase": a, "resposta": alts, "explica": explica}
        return {"tipo": "traduzir", "pt": a, "resposta": alts, "explica": explica}

def secs(v, where):
    m = re.match(r"^(\d+):(\d{2}(?:\.\d+)?)$", v.strip())
    if not m: fail(f"{where} tempo inválido: {v}")
    return round(int(m.group(1)) * 60 + float(m.group(2)), 1)

SEM_CORTE = set()            # tempos das pausas que não cortam a legenda (zerado a cada aula)

def build_parada(v, where):
    parts = [p.strip() for p in v.split("|")]
    if len(parts) != 3 or " > " not in parts[0]: fail(f"{where} Q precisa de 'pausa > resposta | pergunta {{...}} | explicação'")
    livre = parts[0].startswith("~")
    a, b = [secs(x, where) for x in parts[0].lstrip("~").split(" > ")]
    if b <= a: fail(f"{where} Q: a resposta precisa vir depois da pausa")
    e = build_ex("M", parts[1] + " | " + parts[2], where)
    if livre: SEM_CORTE.add(a)
    return {"t": a, "fim": b, "frase": e["frase"], "opcoes": e["opcoes"], "resposta": e["resposta"], "explica": e["explica"]}

def gravar_arquivos(arquivos):
    """Grava tudo o que o build gerou, só depois de todas as validações. Cada arquivo vai para um
    temporário e é trocado de uma vez (os.replace): um arquivo nunca fica pela metade."""
    import os
    tmps = []
    for caminho, conteudo in arquivos:
        caminho.parent.mkdir(parents=True, exist_ok=True)
        tmp = caminho.with_name(caminho.name + ".tmp")
        tmp.write_text(conteudo, encoding="utf-8")
        tmps.append((tmp, caminho))
    for tmp, caminho in tmps:
        os.replace(tmp, caminho)


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    if len(argv) < 1: fail("informe o CSV da planilha")
    rows = list(csv.DictReader(open(argv[0], encoding="utf-8-sig")))
    arquivos = []                     # (caminho, conteúdo): nada é gravado antes de tudo validar
    if len(rows) != 264: print(f"aviso: {len(rows)} aulas na planilha")
    blocks = parse_blocks()
    aulas, faltando, livres = [], [], {}
    for r in rows:
        n = int(r["Nº Aula"]); b = blocks.get(n)
        if not b: faltando.append(n); continue
        where = f"aula {n} ({b['_src']})"
        for k in "CARPXF":
            if k not in b: fail(f"{where} sem campo {k}")
        if not (b["L"] and b["M"] and b["E"] and b["T"]): fail(f"{where} precisa de pelo menos 1 L, M, E e T")
        ex = [e.strip() for e in b["X"].split("|")]
        if len(ex) != 4: fail(f"{where} X precisa de 4 exemplos (tem {len(ex)})")
        pal = ex[1].split()
        if not 3 <= len(pal) <= 11: fail(f"{where} exemplo 2 precisa de 3 a 11 palavras para montar a frase")
        regra = [[p.strip() for p in item.split(" = ", 1)] for item in b["R"].split(" ; ")]
        if any(len(x) != 2 for x in regra): fail(f"{where} R mal formado")
        pron = [dict(zip(("en", "pt"), [p.strip() for p in item.split(" = ", 1)])) for item in b["P"].split(" ; ")]
        if any(len(p) != 2 for p in pron): fail(f"{where} P mal formado")
        L = [build_ex("L", v, where) for v in b["L"]]; M = [build_ex("M", v, where) for v in b["M"]]
        E = [build_ex("E", v, where) for v in b["E"]]; T = [build_ex("T", v, where) for v in b["T"]]
        nucleo = [L[0], M[0],
                  {"tipo": "ordem", "palavras": pal, "explica": "Frase-modelo da aula. Repita em voz alta na etapa Falar."},
                  E[0], T[0],
                  {"tipo": "ditado", "en": ex[3], "explica": "Exemplo-chave da aula: ouça de novo e repare em cada palavra."}]
        extras = L[1:] + M[1:] + E[1:] + T[1:]
        SEM_CORTE.clear()
        paradas = [build_parada(v, where) for v in b["Q"]]
        livres[n] = set(SEM_CORTE)
        if any(paradas[i]["t"] >= paradas[i + 1]["t"] for i in range(len(paradas) - 1)): fail(f"{where} Q fora de ordem")
        ponto = int(r["Ponto do Cômodo & Âncora Visual"].split(".")[0])
        sem = int(re.search(r"\d+", r["Semana"]).group())
        amb = AMBIENTES[sem - 1]
        vid = re.search(r"v=([\w-]{11})", r["Link YouTube"])
        if not vid: fail(f"{where} link do YouTube inválido")
        k = r["Transcrição-Chave & Exemplos do Vídeo"]
        transc = not k.startswith("Guia de Áudio")
        mc = re.match(r"^(?:Canal\s)?((?:Prof\.?ª?\s)?[^.(]*?(?:\s\([^)]*\))?)(?:\.\s|\s-\s)", k)
        canal = mc.group(1).strip() if (transc and mc) else ""
        mb = re.match(r"^\[(.+?) — .+?\]", k)                 # vídeo trocado: "[Canal — título] …"
        if mb: canal, transc = mb.group(1).strip(), False
        titulo = re.sub(r"^m\s+", "", r["Conteúdo / Tópico"].strip())
        aulas.append({
            "id": n, "dia": int(r["Dia"]), "semana": sem, "ponto": ponto, "movel": amb["locais"][ponto - 1],
            "titulo": titulo, "video": {"id": vid.group(1), "canal": canal, "nome": titulo},
            "fonte": "transcricao" if transc else "tema",
            "cena": b["C"], "ancoras": [a.strip() for a in b["A"].split(" ; ")],
            "regra": regra, "pronuncia": pron, "exemplos": ex,
            "exercicios": nucleo + extras, "tarefa": b["F"],
        })
        if paradas: aulas[-1]["paradas"] = paradas
    # Legendas: uma vez por vídeo, com as pausas de TODAS as aulas que usam esse vídeo
    # (vários dias repetem o mesmo vídeo; o último não pode apagar os cortes do primeiro).
    por_video = {}
    for a in aulas: por_video.setdefault(a["video"]["id"], []).append(a)
    (ROOT / "data" / "legendas").mkdir(parents=True, exist_ok=True)
    conectada = build_conectada.compilar((ROOT / "conteudo" / "fala-conectada.txt").read_text(encoding="utf-8"), len(rows))
    for l in conectada: por_video.setdefault(l["video"], []).append({"id": l["cod"], "trilha": l})
    livres.update({l["cod"]: [] for l in conectada})
    for vid_id, grupo in por_video.items():
        src = [f for f in (ROOT / "legendas").glob(f"{vid_id}.*") if f.suffix in (".srt", ".vtt")]
        if not src: continue
        cuts = sorted({q["t"] for a in grupo for q in a.get("paradas", []) if q["t"] not in livres[a["id"]]})
        leg = build_legendas.convert(src[0], cuts, sorted({t for a in grupo for t in livres[a["id"]]}))
        tsv = ROOT / "legendas" / "pt" / f"{vid_id}.tsv"
        trad = tsv.exists()
        if trad:                                               # tradução: casada pelo texto em inglês da frase
            pt = dict(ln.split("\t", 1) for ln in tsv.read_text(encoding="utf-8").splitlines() if "\t" in ln)
            falta = [x[3] for x in leg if x[3] not in pt]
            if falta: print(f"aviso: vídeo {vid_id} (aulas {[a['id'] for a in grupo]}): {len(falta)} frases sem tradução (ex.: {falta[0][:50]})")
            for x in leg: x.insert(4, pt.get(x[3], ""))        # antes do [de, até], quando ele existe
        else:
            for x in leg:
                if len(x) > 4: x.insert(4, "")
        arquivos.append((ROOT / "data" / "legendas" / f"{vid_id}.json", json.dumps(leg, ensure_ascii=False, separators=(",", ":"))))
        for a in grupo:
            alvo = a.get("trilha") or a["video"]
            alvo["legenda"] = True
            if trad: alvo["traducao"] = True
    # tradução dos exemplos-chave (conteudo/traducoes-pt.tsv: inglês<TAB>português — exemplos e frases dos exercícios)
    tsv_ex = ROOT / "conteudo" / "traducoes-pt.tsv"
    if tsv_ex.exists():
        tr = dict(ln.split("\t", 1) for ln in tsv_ex.read_text(encoding="utf-8").splitlines() if "\t" in ln)
        sem = [e for a in aulas for e in a["exemplos"] if e not in tr]
        if sem: print(f"aviso: {len(sem)} exemplos sem tradução (ex.: {sem[0][:50]})")
        for a in aulas: a["exemplos_pt"] = [tr.get(e, "") for e in a["exemplos"]]
        def chave(e):                                          # a frase em inglês que o exercício mostra
            t = e["tipo"]
            if t in ("lacuna", "escolha"): return e["frase"]
            if t == "erro": return e["resposta"][0]
            if t == "ordem": return " ".join(e["palavras"])
            if t == "ditado": return e["en"]
            return None                                        # traduzir já está em português
        sem_ex = 0
        for a in aulas:
            for e in a["exercicios"]:
                k = chave(e)
                if k is None: continue
                if k in tr: e["trad"] = tr[k]
                else: sem_ex += 1
        if sem_ex: print(f"aviso: {sem_ex} exercícios sem tradução")
    sobra = sorted(set(blocks) - {int(r["Nº Aula"]) for r in rows})
    if sobra: fail(f"conteúdo para aulas que não existem na planilha: {sobra}")
    # identidade permanente das questões (conteudo/ids-questoes.tsv): veja scripts/ids_questoes.py
    registro_tsv = ROOT / "conteudo" / "ids-questoes.tsv"
    legado, registro = ids_questoes.aplicar(aulas, registro_tsv, gravar_registro=False)
    out = {"ambientes": AMBIENTES, "checkins": CHECKINS, "total": len(rows), "aulas": aulas, "legado": legado,
           "conectada": conectada}
    arquivos.append((ROOT / "data" / "curso.json", json.dumps(out, ensure_ascii=False, separators=(",", ":"))))
    arquivos.append((registro_tsv, ids_questoes.texto(registro)))
    gravar_arquivos(arquivos)
    print(f"ok: {len(aulas)} aulas com conteúdo; faltando: {len(faltando)}" + (f" (ex.: {faltando[:8]})" if faltando else ""))

if __name__ == "__main__":
    main()
