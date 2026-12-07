/* Palácio do Inglês — armazém: LEITOR do formato das versões anteriores no localStorage.
   Desde o ADR 0010 o progresso fica no IndexedDB (banco.js). Este módulo continua lendo e
   interpretando o localStorage antigo para a migração e para avisar quando uma aba de versão
   anterior continua gravando; o app o usa sobre uma camada que nunca escreve no localStorage.
   As funções de gravação abaixo são do desenho anterior (ADR 0009) e seguem testadas porque o
   leitor de migração passa por elas.

   Chaves:
   - 'palacio-ingles-v2'      documento atual: {formato, rev, gravadoEm, v1Visto, estado}
   - 'palacio-ingles-v1'      progresso da versão anterior. A versão nova LÊ, mas nunca escreve:
                              uma aba antiga aberta continua gravando ali sem apagar nada daqui.
   - 'palacio-backup-v1'      cópia do texto v1 no momento da migração (uma vez só)
   - 'palacio-backup-anterior' estado antes de importar, restaurar ou apagar
   - 'palacio-corrompido-*'   cada documento ilegível encontrado, nunca sobrescrito
   - 'palacio-nao-gravado-*'  o que uma aba tinha e não pôde gravar por conflito

   Gravação (síncrona, numa só tarefa): relê o documento e só escreve se a revisão for a que
   esta aba conhece; grava rev + 1 com o identificador da aba. Outra revisão = gravação
   obsoleta: não escreve e devolve 'obsoleto'.
   O localStorage não é transacional entre abas (cada processo vê as gravações dos outros com
   atraso), então duas abas ainda podem gravar a mesma revisão quase ao mesmo tempo. Isso é
   detectado depois, pelo evento de storage (`analisarMudanca`): mesma revisão de outro autor
   = a gravação desta aba foi coberta; a aba preserva o que tinha e avisa. Nada se perde em
   silêncio. Ver ADR 0009. */
(function (raiz, nome, fabrica) {
  const m = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'armazem', function () {
  const CHAVE = 'palacio-ingles-v2';
  const CHAVE_V1 = 'palacio-ingles-v1';
  const BACKUP_V1 = 'palacio-backup-v1';
  const BACKUP_ANTERIOR = 'palacio-backup-anterior';
  const PREFIXO_CORROMPIDO = 'palacio-corrompido-';
  const PREFIXO_NAO_GRAVADO = 'palacio-nao-gravado-';
  const FORMATO = 'palacio/2';
  // Aviso de crescimento. O limite comum do localStorage é ~5 milhões de caracteres por site, e
  // as cópias de segurança (backup anterior, backup v1, cópias guardadas) ocupam o mesmo espaço:
  // o aviso vem cedo o bastante para ainda caber um backup do tamanho do documento (ADR 0009).
  const AVISO_TAMANHO = 1_500_000;   // só o documento principal
  const AVISO_TOTAL = 3_000_000;     // tudo o que é do Palácio neste navegador

  function motivoDe(err) {
    if (!err) return 'desconhecido';
    if (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED' || err.code === 22 || err.code === 1014) return 'cota';
    if (err.name === 'SecurityError') return 'indisponivel';
    return 'desconhecido';
  }

  /** FNV-1a 32 bits, para reconhecer um texto sem guardá-lo. */
  function hashTexto(s) {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, '0');
  }

  const parse = t => { try { return JSON.parse(t); } catch (e) { return undefined; } };

  function criarArmazem(storage, opcoes = {}) {
    const id = opcoes.id || `aba-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const agora = opcoes.agora || (() => new Date().toISOString());
    const sufixo = opcoes.sufixo || (() => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);
    let rev = 0, v1Visto = null, ilegivelAceito = null;

    /** {status: 'ausente'|'ok'|'erro', texto?, erro?} — chave inexistente e falha de leitura são casos diferentes. */
    function ler(k) {
      if (!storage) return { status: 'erro', erro: 'armazenamento indisponível' };
      try { const t = storage.getItem(k); return t === null ? { status: 'ausente' } : { status: 'ok', texto: t }; }
      catch (e) { return { status: 'erro', erro: String(e && e.message || e) }; }
    }
    function ocupado() {
      let n = 0;
      try {
        for (let i = 0; i < storage.length; i++) {
          const k = storage.key(i);
          if (k && k.startsWith('palacio-')) { const t = storage.getItem(k); n += k.length + (t ? t.length : 0); }
        }
      } catch (e) { /* sem listagem: conta só o que dá */ }
      return n;
    }
    function escrever(k, texto) {
      if (!storage) return { ok: false, motivo: 'indisponivel' };
      try { storage.setItem(k, texto); return { ok: true, bytes: texto.length }; }
      catch (e) { return { ok: false, motivo: motivoDe(e), erro: String(e && e.message || e) }; }
    }
    const envelope = (estado, r) => ({ formato: FORMATO, rev: r, autor: id, gravadoEm: agora(), v1Visto, estado });

    return {
      CHAVE, CHAVE_V1, BACKUP_V1, BACKUP_ANTERIOR, PREFIXO_CORROMPIDO, PREFIXO_NAO_GRAVADO, FORMATO, AVISO_TAMANHO, AVISO_TOTAL,
      ler, escrever, id,
      revisao: () => rev,
      definirRevisao(r) { rev = r; },
      v1Visto: () => v1Visto,
      definirV1Visto(h) { v1Visto = h; },
      /** O documento principal está ilegível e já foi copiado: pode ser substituído (só este texto). */
      aceitarIlegivel(texto) { ilegivelAceito = hashTexto(texto); },

      /** Caracteres ocupados por todas as chaves do Palácio (documento, backups e cópias). */
      ocupado,

      /** Grava se ninguém gravou desde a revisão conhecida. Nunca sobrescreve um documento que não entende. */
      gravar(estado) {
        const atual = ler(CHAVE);
        if (atual.status === 'erro') return { ok: false, motivo: 'leitura' };
        let revAtual = 0;
        if (atual.status === 'ok') {
          const d = parse(atual.texto);
          if (d && d.formato === FORMATO && Number.isInteger(d.rev)) revAtual = d.rev;
          else if (ilegivelAceito && hashTexto(atual.texto) === ilegivelAceito) revAtual = 0;
          else return { ok: false, motivo: 'ilegivel' };
        }
        if (revAtual !== rev) return { ok: false, motivo: 'obsoleto', revAtual };
        const texto = JSON.stringify(envelope(estado, revAtual + 1));
        const w = escrever(CHAVE, texto);
        if (!w.ok) return w;
        rev = revAtual + 1; ilegivelAceito = null;
        const total = texto.length > AVISO_TAMANHO / 3 ? ocupado() : texto.length;   // só soma as cópias quando já é grande
        return { ok: true, rev, bytes: texto.length, total, grande: texto.length > AVISO_TAMANHO || total > AVISO_TOTAL };
      },

      /** O que fazer com uma mudança feita por outra aba na chave principal:
          'adotar' (revisão mais nova), 'coberta' (mesma revisão, outro autor: a gravação desta
          aba foi coberta) ou 'ignorar'. */
      analisarMudanca(texto) {
        const d = texto === null || texto === undefined ? null : parse(texto);
        if (!d || d.formato !== FORMATO || !Number.isInteger(d.rev)) return { tipo: 'ignorar' };
        if (d.rev > rev) return { tipo: 'adotar', doc: d };
        if (d.rev === rev && d.autor && d.autor !== id && rev > 0) return { tipo: 'coberta', doc: d };
        return { tipo: 'ignorar' };
      },

      /** Cópia com nome único: nunca sobrescreve outra. */
      guardarCopia(prefixo, texto) {
        const k = prefixo + sufixo();
        const w = escrever(k, texto);
        return w.ok ? { ok: true, chave: k } : w;
      },
      /** Cópia com nome fixo. Com `soUmaVez`, não sobrescreve a existente. */
      guardarBackup(nomeChave, texto, soUmaVez) {
        if (soUmaVez && ler(nomeChave).status === 'ok') return { ok: true, jaExistia: true };
        return escrever(nomeChave, texto);
      },
      lerBackup: k => { const r = ler(k); return r.status === 'ok' ? r.texto : null; },
      listar(prefixo) {
        const ks = [];
        try { for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k && k.startsWith(prefixo)) ks.push(k); } } catch (e) { /* sem listagem */ }
        return ks.sort();
      },
      apagar(k) { try { storage.removeItem(k); return true; } catch (e) { return false; } },
    };
  }

  /**
   * Lê o progresso e decide como o app deve abrir. Não grava nada no documento principal.
   * @returns {{estado, origem, migrou, modo: 'normal'|'bloqueado', motivo: string|null,
   *            avisos: string[], brutos: {rotulo, texto}[], v1Alterado: string|null}}
   *   modo 'bloqueado': o app não pode gravar nem fazer operações destrutivas; `brutos` traz os
   *   textos originais para o aluno baixar.
   */
  function carregar(armazem, estadoMod, legadoMapa, agoraIso) {
    const avisos = [], brutos = [];
    const bloquear = (motivo, texto, estado) => ({ estado: estado || estadoMod.vazio(), origem: 'bloqueado', migrou: false, modo: 'bloqueado', motivo, avisos: [...avisos, texto], brutos, v1Alterado: null, precisaGravar: false });
    const r2 = armazem.ler(CHAVE);
    const r1 = armazem.ler(CHAVE_V1);

    if (r2.status === 'erro') return bloquear('leitura', 'Não consegui ler o progresso salvo neste navegador. Nada foi alterado. Recarregue a página; se continuar, feche outras abas do site.');

    if (r2.status === 'ok') {
      const doc = parse(r2.texto);
      if (doc && doc.formato && doc.formato !== FORMATO) {
        brutos.push({ rotulo: 'progresso', texto: r2.texto });
        return bloquear('versao', 'Este progresso foi salvo por uma versão mais nova do site. Para não estragar nada, esta página não vai gravar. Abra a versão mais nova ou baixe o arquivo.');
      }
      // corpo que não é um progresso (ex.: estado {}) é tratado como documento ilegível: o original
      // é preservado e oferecido inteiro, nunca trocado por um estado vazio ou parcial
      if (!doc || doc.formato !== FORMATO || !doc.estado || typeof doc.estado !== 'object' || estadoMod.versaoDe(doc.estado) === 'invalido') {
        // documento inválido: copiar antes de qualquer outra coisa
        const c = armazem.guardarCopia(PREFIXO_CORROMPIDO, r2.texto);
        brutos.push({ rotulo: 'progresso-ilegivel', texto: r2.texto });
        if (!c.ok) return bloquear('copia', 'O progresso salvo está ilegível e não há espaço para guardar uma cópia dele. Nada foi alterado: baixe o arquivo original antes de continuar.');
        armazem.aceitarIlegivel(r2.texto);
        avisos.push('O progresso salvo estava ilegível. Uma cópia exata dele foi guardada; dá para baixá-la no aviso.');
        const anterior = parse(armazem.lerBackup(BACKUP_ANTERIOR));
        if (anterior && estadoMod.versaoDe(anterior) !== 'invalido' && estadoMod.versaoDe(anterior) !== 'futura') {
          avisos.push('Abri a cópia anterior do progresso.');
          return { estado: estadoMod.sanear(estadoMod.migrar(anterior, legadoMapa, agoraIso).estado).estado, origem: 'backup', migrou: false, modo: 'normal', motivo: null, avisos, brutos, v1Alterado: null, precisaGravar: true };
        }
        return { estado: estadoMod.vazio(), origem: 'vazio-apos-falha', migrou: false, modo: 'normal', motivo: null, avisos, brutos, v1Alterado: null, precisaGravar: true };
      }
      const estado = doc.estado;
      if (estadoMod.versaoDe(estado) === 'futura') {
        brutos.push({ rotulo: 'progresso', texto: r2.texto });
        return bloquear('versao', 'Este progresso foi salvo por uma versão mais nova do site. Para não estragar nada, esta página não vai gravar. Abra a versão mais nova ou baixe o arquivo.');
      }
      armazem.definirRevisao(doc.rev);
      armazem.definirV1Visto(doc.v1Visto || null);
      let s;
      try { s = estadoMod.sanear(estadoMod.migrar(estado, legadoMapa, agoraIso).estado); }
      catch (e) {
        brutos.push({ rotulo: 'progresso', texto: r2.texto });
        return bloquear('migracao', `O progresso salvo não pôde ser convertido (${e.message}). Nada foi alterado: baixe o arquivo original.`, estado);
      }
      if (s.problemas.length) {
        const c = armazem.guardarCopia(PREFIXO_CORROMPIDO, r2.texto);
        brutos.push({ rotulo: 'progresso-original', texto: r2.texto });
        if (!c.ok) return bloquear('copia', 'Parte do progresso salvo está danificada e não há espaço para guardar uma cópia. Nada foi alterado: baixe o arquivo original.', estado);
        avisos.push(`Parte do progresso estava danificada (${s.problemas.length} ${s.problemas.length === 1 ? 'item' : 'itens'}). Esses itens foram separados e continuam guardados; o resto abriu normalmente.`);
      }
      const v1Alterado = r1.status === 'ok' && hashTexto(r1.texto) !== (doc.v1Visto || null) ? r1.texto : null;
      return { estado: s.estado, origem: 'principal', migrou: false, modo: 'normal', motivo: null, avisos, brutos, v1Alterado, precisaGravar: s.problemas.length > 0 };
    }

    // sem documento v2: primeira vez da versão nova neste navegador
    if (r1.status === 'erro') return bloquear('leitura', 'Não consegui ler o progresso salvo neste navegador. Nada foi alterado. Recarregue a página.');
    if (r1.status === 'ausente') return { estado: estadoMod.vazio(), origem: 'novo', migrou: false, modo: 'normal', motivo: null, avisos, brutos, v1Alterado: null, precisaGravar: false };

    const bruto = parse(r1.texto), versao = estadoMod.versaoDe(bruto);
    if (versao === 'futura') {
      brutos.push({ rotulo: 'progresso', texto: r1.texto });
      return bloquear('versao', 'Este progresso foi salvo por uma versão mais nova do site. Para não estragar nada, esta página não vai gravar. Abra a versão mais nova ou baixe o arquivo.');
    }
    armazem.definirV1Visto(hashTexto(r1.texto));
    if (versao === 'invalido') {
      // a chave v1 nunca é escrita pela versão nova: o original continua lá
      brutos.push({ rotulo: 'progresso-antigo-ilegivel', texto: r1.texto });
      avisos.push('O progresso da versão anterior está ilegível. Ele foi mantido como estava; dá para baixá-lo no aviso. Comecei um progresso novo.');
      return { estado: estadoMod.vazio(), origem: 'vazio-apos-falha', migrou: false, modo: 'normal', motivo: null, avisos, brutos, v1Alterado: null, precisaGravar: false };
    }
    armazem.guardarBackup(BACKUP_V1, r1.texto, true);   // redundante: a chave v1 já fica intacta
    let r;
    try { r = estadoMod.migrar(bruto, legadoMapa, agoraIso); }
    catch (e) {
      brutos.push({ rotulo: 'progresso-antigo', texto: r1.texto });
      return bloquear('migracao', `Não consegui atualizar o formato do progresso (${e.message}). Ele continua como estava.`, bruto);
    }
    avisos.push(...r.avisos.filter(a => !/sem questão correspondente/.test(a)));
    const s = estadoMod.sanear(r.estado);
    if (s.problemas.length) avisos.push(`Parte do progresso antigo estava danificada (${s.problemas.length} ${s.problemas.length === 1 ? 'item' : 'itens'}); esses itens foram separados e continuam guardados.`);
    return { estado: s.estado, origem: 'v1', migrou: r.migrou, modo: 'normal', motivo: null, avisos, brutos, v1Alterado: null, precisaGravar: true };
  }

  return { criarArmazem, carregar, motivoDe, hashTexto, CHAVE, CHAVE_V1, BACKUP_V1, BACKUP_ANTERIOR, PREFIXO_CORROMPIDO, PREFIXO_NAO_GRAVADO, FORMATO, AVISO_TAMANHO, AVISO_TOTAL };
});
