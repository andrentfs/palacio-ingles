#!/usr/bin/env python3
"""Traduz para o português do Brasil as legendas que ainda não têm tradução.

Lê data/legendas/<vídeo>.json (gerado por build_curso.py) e grava legendas/pt/<vídeo>.tsv
(inglês<TAB>português, uma frase por linha) — o mesmo formato das traduções feitas à mão.
Depois é só rodar build_curso.py de novo para a tradução aparecer no site.

Uso:
  pip install anthropic
  export ANTHROPIC_API_KEY=sk-ant-...
  python3 scripts/traduzir_legendas.py --estimar          # só conta frases e estima o custo
  python3 scripts/traduzir_legendas.py --videos ZwSmUux1ZSg   # testa num vídeo
  python3 scripts/traduzir_legendas.py                    # traduz tudo o que falta

Pode parar (Ctrl+C) e rodar de novo: o que já foi traduzido fica salvo e é pulado.
Nunca sobrescreve um .tsv existente sem --refazer (as aulas 1 a 18 foram traduzidas à mão).
"""
import argparse, json, pathlib, sys, time
from concurrent.futures import ThreadPoolExecutor, as_completed

ROOT = pathlib.Path(__file__).resolve().parent.parent
PT_DIR = ROOT / "legendas" / "pt"
LOTE, CONTEXTO = 40, 6           # frases por pedido e frases anteriores enviadas só como contexto

SISTEMA = """Você traduz legendas de videoaulas de inglês para alunos brasileiros iniciantes.
Regras:
1. Português do Brasil, natural e falado, como uma legenda de verdade.
2. Traduza CADA linha numerada separadamente e devolva exatamente uma tradução por linha, na mesma ordem.
   Nunca junte, divida ou mova palavras entre linhas: as frases foram cortadas de propósito
   (cada corte pode ser uma pausa com pergunta no vídeo, e a linha não pode adiantar o que vem depois).
   Se a linha é um pedaço de frase, traduza só aquele pedaço.
3. Quando o professor está ensinando uma palavra ou estrutura em inglês (exemplos, entre aspas, listas
   de vocabulário, "say X", "we use X"), mantenha a palavra em inglês; se ajudar, ponha o sentido entre
   parênteses: "a recliner (poltrona reclinável)". Nomes próprios, marcas e números continuam iguais.
4. Legendas automáticas têm erros de reconhecimento (sem pontuação, palavras trocadas pelo som).
   Traduza o que o professor quis dizer, pelo contexto.
5. Linhas de música, ruído ou vazias: devolva "…".
Responda SOMENTE com um array JSON de strings, sem comentários."""


def pendentes(curso):
    """Vídeos com legenda própria e sem .tsv de tradução."""
    vistos, out = set(), []
    for a in curso["aulas"]:
        v = a["video"]["id"]
        if v in vistos or not a["video"].get("legenda"): continue
        vistos.add(v); out.append((v, a["id"]))
    return out


def carregar_feito(v):
    f = PT_DIR / f"{v}.tsv"
    if not f.exists(): return {}
    return dict(ln.split("\t", 1) for ln in f.read_text(encoding="utf-8").splitlines() if "\t" in ln)


def pedir(cliente, modelo, contexto, linhas, tentativas=4):
    ctx = "\n".join(f"- {c}" for c in contexto) or "(início do vídeo)"
    num = "\n".join(f"{i + 1}. {t}" for i, t in enumerate(linhas))
    prompt = f"Contexto (já traduzido, NÃO traduza):\n{ctx}\n\nTraduza estas {len(linhas)} linhas:\n{num}"
    for k in range(tentativas):
        try:
            r = cliente.messages.create(model=modelo, max_tokens=4000, system=SISTEMA,
                                        messages=[{"role": "user", "content": prompt}])
            txt = "".join(b.text for b in r.content if getattr(b, "type", "") == "text").strip()
            txt = txt[txt.find("["): txt.rfind("]") + 1]
            out = json.loads(txt)
            if isinstance(out, list) and len(out) == len(linhas) and all(isinstance(x, str) and x.strip() for x in out):
                return [x.replace("\t", " ").replace("\n", " ").strip() for x in out]
            print(f"   resposta com {len(out) if isinstance(out, list) else '?'} linhas, esperava {len(linhas)}; tentando de novo")
        except Exception as e:                      # rede, limite de uso, JSON quebrado
            print(f"   erro ({type(e).__name__}: {str(e)[:120]}); tentando de novo")
            time.sleep(2 ** k * 3)
    if len(linhas) > 1:                             # último recurso: metade de cada vez
        m = len(linhas) // 2
        return pedir(cliente, modelo, contexto, linhas[:m]) + pedir(cliente, modelo, contexto + linhas[:m][-CONTEXTO:], linhas[m:])
    raise RuntimeError(f"não consegui traduzir: {linhas[0][:60]}")


def traduzir_video(cliente, modelo, v, aula):
    frases = [x[3] for x in json.loads((ROOT / "data" / "legendas" / f"{v}.json").read_text(encoding="utf-8"))]
    feito = carregar_feito(v)
    falta = [i for i, f in enumerate(frases) if f not in feito]
    if not falta: return v, 0
    for s in range(0, len(falta), LOTE):
        idx = falta[s:s + LOTE]
        ctx = frases[max(0, idx[0] - CONTEXTO):idx[0]]
        res = pedir(cliente, modelo, ctx, [frases[i] for i in idx])
        for i, t in zip(idx, res): feito[frases[i]] = t
        PT_DIR.mkdir(parents=True, exist_ok=True)        # grava a cada lote: dá para parar e continuar
        (PT_DIR / f"{v}.tsv").write_text("".join(f"{f}\t{feito[f]}\n" for f in frases if f in feito), encoding="utf-8")
    print(f"✓ aula {aula} ({v}): {len(falta)} frases")
    return v, len(falta)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--estimar", action="store_true", help="só conta e estima o custo, sem chamar a API")
    ap.add_argument("--videos", nargs="*", help="traduzir só estes vídeos (IDs)")
    ap.add_argument("--modelo", default="claude-haiku-5-5")
    ap.add_argument("--paralelo", type=int, default=4, help="vídeos ao mesmo tempo")
    ap.add_argument("--refazer", action="store_true", help="refaz também vídeos que já têm .tsv completo")
    args = ap.parse_args()

    curso = json.loads((ROOT / "data" / "curso.json").read_text(encoding="utf-8"))
    alvo = [(v, a) for v, a in pendentes(curso) if not args.videos or v in args.videos]
    if not args.refazer:
        alvo = [(v, a) for v, a in alvo if (ROOT / "data" / "legendas" / f"{v}.json").exists()
                and any(x[3] not in carregar_feito(v) for x in json.loads((ROOT / "data" / "legendas" / f"{v}.json").read_text(encoding="utf-8")))]
    n = sum(len(json.loads((ROOT / "data" / "legendas" / f"{v}.json").read_text(encoding="utf-8"))) for v, _ in alvo)
    ch = sum(sum(len(x[3]) for x in json.loads((ROOT / "data" / "legendas" / f"{v}.json").read_text(encoding="utf-8"))) for v, _ in alvo)
    tok_in = ch / 3.5 * 1.6 + n / LOTE * 450        # texto + contexto repetido + instruções
    tok_out = ch / 3.5 * 1.3
    print(f"{len(alvo)} vídeos, {n} frases, {ch:,} caracteres".replace(",", "."))
    print(f"estimativa: ~{tok_in / 1e6:.2f} M tokens de entrada e ~{tok_out / 1e6:.2f} M de saída")
    print("custo: confira os preços do modelo em https://platform.claude.com/docs/en/about-claude/pricing")
    if args.estimar or not alvo: return

    try:
        import anthropic
    except ImportError:
        sys.exit("Instale o SDK: pip install anthropic")
    cliente = anthropic.Anthropic()                 # lê ANTHROPIC_API_KEY do ambiente
    total = 0
    with ThreadPoolExecutor(max_workers=args.paralelo) as ex:
        futs = [ex.submit(traduzir_video, cliente, args.modelo, v, a) for v, a in alvo]
        for f in as_completed(futs):
            try: total += f.result()[1]
            except Exception as e: print("✗", e)
    print(f"\nPronto: {total} frases traduzidas. Agora rode: python3 scripts/build_curso.py <planilha.csv>")


if __name__ == "__main__":
    main()
