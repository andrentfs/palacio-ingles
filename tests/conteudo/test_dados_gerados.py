"""Os arquivos gerados estão em dia com a origem (ADRs 0032 e 0034)."""
import subprocess
import sys
from pathlib import Path

import pytest

RAIZ = Path(__file__).resolve().parents[2]


@pytest.mark.parametrize('script', ['build_simbolos.py', 'build_dicionario.py'])
def test_gerado_confere_com_a_origem(script):
    r = subprocess.run([sys.executable, str(RAIZ / 'scripts' / script), '--conferir'], capture_output=True, text=True)
    assert r.returncode == 0, r.stdout + r.stderr
