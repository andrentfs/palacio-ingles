/* Palácio do Inglês — armazém: persistência do progresso, separada da lógica pedagógica.
   Recebe o `storage` (localStorage no navegador, um falso nos testes), então trocar por
   IndexedDB no futuro muda só este arquivo.

   Garantias:
   - antes de migrar uma v1, o texto original vai para 'palacio-backup-v1' (gravado uma vez só);
   - antes de importar ou apagar, o estado atual vai para 'palacio-backup-anterior';
   - um principal ilegível é copiado para 'palacio-corrompido' antes de qualquer outra coisa;
   - falha de escrita nunca é silenciosa: `gravar` devolve o motivo. */
(function (raiz, nome, fabrica) {
  const m = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'armazem', function (raiz) {
  const CHAVE = 'palacio-ingles-v1';      // mesma chave da v1: exportações antigas e novas convivem
  const BACKUP_V1 = 'palacio-backup-v1';
  const BACKUP_ANTERIOR = 'palacio-backup-anterior';
  const CORROMPIDO = 'palacio-corrompido';

  function motivoDe(err) {
    if (!err) return 'desconhecido';
    if (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED' || err.code === 22 || err.code === 1014) return 'cota';
    if (err.name === 'SecurityError') return 'indisponivel';
    return 'desconhecido';
  }

  function criarArmazem(storage) {
    const disponivel = !!storage;
    const ler = k => { try { return disponivel ? storage.getItem(k) : null; } catch (e) { return null; } };
    const escrever = (k, texto) => {
      if (!disponivel) return { ok: false, motivo: 'indisponivel' };
      try { storage.setItem(k, texto); return { ok: true, bytes: texto.length }; }
      catch (e) { return { ok: false, motivo: motivoDe(e), erro: String(e && e.message || e) }; }
    };
    return {
      CHAVE, BACKUP_V1, BACKUP_ANTERIOR, CORROMPIDO,
      lerBruto: () => ler(CHAVE),
      gravar: estado => escrever(CHAVE, JSON.stringify(estado)),
      lerBackup: nome => ler(nome),
      /** Guarda uma cópia. Com `soUmaVez`, não sobrescreve uma cópia existente. */
      guardarBackup(nome, texto, soUmaVez) {
        if (soUmaVez && ler(nome) !== null) return { ok: true, jaExistia: true };
        return escrever(nome, texto);
      },
      apagarBackup(nome) { try { if (disponivel) storage.removeItem(nome); } catch (e) { /* nada a fazer */ } },
    };
  }

  /**
   * Lê o progresso, migra se for v1 e devolve o que o app deve usar.
   * @param armazem criado por criarArmazem
   * @param estadoMod módulo estado.js
   * @param legadoMapa curso.legado
   * @param agoraIso instante atual
   * @returns {{estado, origem, migrou, avisos: string[], gravarBloqueado: string|null}}
   *   gravarBloqueado != null: o app NÃO deve gravar por cima do principal (ex.: sem espaço para o backup).
   */
  function carregar(armazem, estadoMod, legadoMapa, agoraIso) {
    const avisos = [];
    let texto = armazem.lerBruto(), origem = 'principal';
    if (texto === null) return { estado: estadoMod.vazio(), origem: 'novo', migrou: false, avisos, gravarBloqueado: null };

    let bruto = null;
    try { bruto = JSON.parse(texto); } catch (e) { bruto = null; }
    if (estadoMod.versaoDe(bruto) === 'invalido') {
      armazem.guardarBackup(CORROMPIDO, texto, false);
      const anterior = armazem.lerBackup(BACKUP_ANTERIOR);
      let rec = null;
      try { rec = anterior !== null ? JSON.parse(anterior) : null; } catch (e) { rec = null; }
      if (estadoMod.versaoDe(rec) !== 'invalido') {
        avisos.push('O progresso salvo estava ilegível. Restaurei a cópia anterior; o texto ilegível ficou guardado.');
        bruto = rec; texto = anterior; origem = 'backup';
      } else {
        avisos.push('O progresso salvo estava ilegível e não havia cópia. Comecei do zero; o texto ilegível ficou guardado.');
        return { estado: estadoMod.vazio(), origem: 'vazio-apos-falha', migrou: false, avisos, gravarBloqueado: null };
      }
    }

    if (estadoMod.versaoDe(bruto) === 'v1') {
      const b = armazem.guardarBackup(BACKUP_V1, texto, true);
      let r;
      try { r = estadoMod.migrar(bruto, legadoMapa, agoraIso); }
      catch (e) {
        avisos.push(`Não consegui atualizar o formato do progresso (${e.message}). Ele continua como estava.`);
        return { estado: bruto, origem, migrou: false, avisos, gravarBloqueado: 'migracao' };
      }
      avisos.push(...r.avisos);
      if (!b.ok) {
        avisos.push('Sem espaço para guardar a cópia de segurança do progresso antigo. Ele não foi alterado; exporte seu progresso.');
        return { estado: r.estado, origem, migrou: true, avisos, gravarBloqueado: 'backup' };
      }
      return { estado: r.estado, origem, migrou: true, avisos, gravarBloqueado: null };
    }
    return { estado: estadoMod.migrar(bruto, legadoMapa, agoraIso).estado, origem, migrou: false, avisos, gravarBloqueado: null };
  }

  return { criarArmazem, carregar, motivoDe, CHAVE, BACKUP_V1, BACKUP_ANTERIOR, CORROMPIDO };
});
