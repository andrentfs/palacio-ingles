#!/usr/bin/env python3
"""Baixa a legenda em inglês de aulas sem transcrição. Funciona em qualquer pasta.

  python3 baixar_faltantes.py                 # baixa as 6 aulas que ainda faltam
  python3 baixar_faltantes.py ID_DO_VIDEO ... # baixa outros vídeos pelo ID do YouTube

Precisa de yt-dlp (pip install yt-dlp) e de acesso ao YouTube.
Salva em ./legendas/<id>.en.vtt (legenda manual, se existir; senão a automática).
Pula o que já foi baixado, espera entre os vídeos e tenta de novo se o YouTube
responder "Too Many Requests" (429). Pode rodar de novo sem medo. Sem API, sem chave, sem custo.
"""
import pathlib, random, shutil, subprocess, sys, time

PADRAO = [  # aulas sem transcrição
    "_IUBdlpyHNg",  # 90  Be like for descriptions
    "9O4jGeSAByE",  # 92  Basic suffixes
    "HRzO7p3vdVQ",  # 127 When, while
    "tbru3bW2kVE",  # 174 Be able to, can, manage to
    "zwWk4iu0Jbc",  # 179 Furniture and appliances
    "8XewVNmTQqg",  # 260 Eccentricity and individuality
]
PAUSA = (25, 45)              # segundos de espera entre vídeos (sorteado)
ESPERA_429 = [120, 300, 600]  # esperas (s) se o YouTube bloquear; 3 novas tentativas

if not shutil.which("yt-dlp"):
    sys.exit("yt-dlp não encontrado. Instale com: pip install yt-dlp")

aqui = pathlib.Path(__file__).resolve().parent
raiz = aqui.parent if aqui.name == "scripts" else aqui
pasta = raiz / "legendas"
pasta.mkdir(exist_ok=True)


def tem(v):
    return any(pasta.glob(f"{v}.*vtt"))


def tenta(v, extra):
    """Roda o yt-dlp; devolve (baixou, foi_bloqueado_por_429)."""
    cmd = ["yt-dlp", extra, "--skip-download", "--sub-langs", "en.*,en", "--sub-format", "vtt",
           "--sleep-requests", "2", "--sleep-subtitles", "5", "--retries", "3",
           "-o", str(pasta / "%(id)s"), f"https://www.youtube.com/watch?v={v}"]
    r = subprocess.run(cmd, capture_output=True, text=True)
    saida = (r.stdout or "") + (r.stderr or "")
    print(saida.strip()[-600:])
    return tem(v), ("429" in saida or "Too Many Requests" in saida)


falhas = []
videos = sys.argv[1:] or PADRAO
for i, v in enumerate(videos):
    print(f"\n>> [{i + 1}/{len(videos)}] {v}")
    if tem(v):
        print("   já baixado, pulando")
        continue
    ok = False
    for tentativa in range(len(ESPERA_429) + 1):
        bloqueado = False
        for extra in ("--write-subs", "--write-auto-subs"):  # 1º manual, depois automática
            ok, b = tenta(v, extra)
            bloqueado = bloqueado or b
            if ok:
                break
        if ok or not bloqueado or tentativa == len(ESPERA_429):
            break
        esp = ESPERA_429[tentativa]
        print(f"   YouTube limitou (429). Esperando {esp}s antes de tentar de novo...")
        time.sleep(esp)
    if not ok:
        falhas.append(v)
    if i < len(videos) - 1:
        p = random.randint(*PAUSA)
        print(f"   pausa de {p}s...")
        time.sleep(p)

print()
if falhas:
    print("Não baixou:", ", ".join(falhas))
    print("Se foi bloqueio (429), espere ~1 hora ou troque de rede e rode de novo: ele pula o que já baixou.")
    print("Se o vídeo não tem legenda, a alternativa gratuita é transcrever o áudio com whisper.")
else:
    print(f"Pronto. Envie para o Claude os arquivos .vtt da pasta: {pasta}")
