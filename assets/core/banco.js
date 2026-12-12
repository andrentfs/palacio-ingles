/* Palácio do Inglês — banco: o progresso no IndexedDB do navegador (ADR 0010).

   Um banco `palacio-ingles`, um object store `registros`, chaves de texto:
   - 'principal'        {formato, rev, autor, gravadoEm, estado}: a única fonte de verdade
   - 'backup-anterior'  {salvoEm, motivo, rev, estado}: o estado antes da última troca inteira
   - 'meta'             {migracao: {de, em}, legado: {v1, v2}}: hashes dos textos legados já vistos
   - 'copia:<tipo>:<id>' {nome, tipo, salvoEm, texto}: textos preservados como estavam
     (tipos: nao-gravado, corrompido, legado-v1, legado-v2, legado-backup, legado-copia)

   Toda gravação é UMA transação readwrite que lê o principal, confere a revisão que a aba
   conhece e só então grava rev + 1. O IndexedDB serializa transações readwrite que se
   sobrepõem no mesmo store, inclusive entre abas: duas abas que partem da mesma revisão nunca
   confirmam as duas; a segunda encontra a revisão nova e recebe 'conflito'.
   Dentro da transação só há pedidos ao próprio IndexedDB e código síncrono: nada de await de
   outra coisa (FSRS, rede, timers), que encerraria a transação antes da hora.
   Se a transação abortar (falha, cota, aba fechada antes do commit), nada do que ela pediu
   fica gravado: o último estado confirmado continua inteiro. */
(function (raiz, nome, fabrica) {
  const m = fabrica(raiz);
  if (typeof module === 'object' && module.exports) module.exports = m;
  else (raiz.Palacio = raiz.Palacio || {})[nome] = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, 'banco', function () {
  const NOME = 'palacio-ingles';
  const VERSAO_BANCO = 1;
  const STORE = 'registros';
  const FORMATO = 'palacio/idb1';
  const PRINCIPAL = 'principal', BACKUP = 'backup-anterior', META = 'meta';
  const AVISO_TAMANHO = 5_000_000;   // caracteres do JSON do estado; ver ADR 0010

  class Conflito extends Error { constructor(revAtual) { super('conflito'); this.revAtual = revAtual; } }
  class Recusa extends Error { constructor(motivo, msg) { super(msg || motivo); this.motivo = motivo; } }

  function motivoDe(err) {
    const n = err && err.name;
    if (n === 'QuotaExceededError') return 'cota';
    if (n === 'AbortError') return 'abortada';
    if (n === 'VersionError') return 'versao';
    if (n === 'InvalidStateError' || n === 'UnknownError') return 'indisponivel';
    return 'erro';
  }

  /** Abre (ou cria) o banco. Rejeita com {motivo} se o IndexedDB não estiver disponível. */
  function abrir(idb, opcoes = {}) {
    return new Promise((ok, falha) => {
      if (!idb || typeof idb.open !== 'function') return falha(new Recusa('indisponivel', 'IndexedDB indisponível'));
      let req;
      try { req = idb.open(opcoes.nome || NOME, VERSAO_BANCO); }
      catch (e) { return falha(new Recusa('indisponivel', String(e && e.message || e))); }
      const limite = setTimeout(() => falha(new Recusa('bloqueado', 'o banco não abriu (outra aba bloqueando?)')), opcoes.espera || 10000);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      req.onerror = () => { clearTimeout(limite); falha(new Recusa(motivoDe(req.error), String(req.error && req.error.message || req.error))); };
      req.onblocked = () => { /* outra aba com versão antiga aberta: espera o limite */ };
      req.onsuccess = () => {
        clearTimeout(limite);
        const db = req.result;
        // outra aba quer uma versão nova do banco: fecha esta conexão para não travar a outra
        db.onversionchange = () => { try { db.close(); } catch (e) { /* já fechado */ } if (opcoes.aoFechar) opcoes.aoFechar(); };
        ok(criarBanco(db, opcoes));
      };
    });
  }

  function criarBanco(db, opcoes) {
    const id = opcoes.id || `aba-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const agora = opcoes.agora || (() => new Date().toISOString());
    const sufixo = opcoes.sufixo || (() => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);

    /**
     * Uma transação readwrite: lê `chaves`, chama `planejar(lidos)` (síncrono) e aplica o plano.
     * planejar devolve {gravar: {chave: valor}, apagar: [chave], resultado} ou lança
     * Conflito/Recusa (a transação é abortada e nada muda).
     * Resolve só depois do commit: {ok: true, resultado} | {ok: false, motivo, ...}.
     */
    function transacao(chaves, planejar) {
      return new Promise(resolve => {
        let tx;
        try { tx = db.transaction(STORE, 'readwrite'); }
        catch (e) { return resolve({ ok: false, motivo: motivoDe(e), erro: String(e && e.message || e) }); }
        const store = tx.objectStore(STORE);
        const lidos = {};
        let faltam = chaves.length, resultado, recusa = null;
        const falhar = (r) => { recusa = r; try { tx.abort(); } catch (e) { /* já terminou */ } };
        const executar = () => {
          let plano;
          try { plano = planejar(lidos) || {}; }
          catch (e) {
            if (e instanceof Conflito) return falhar({ ok: false, motivo: 'conflito', revAtual: e.revAtual });
            if (e instanceof Recusa) return falhar({ ok: false, motivo: e.motivo, erro: e.message });
            return falhar({ ok: false, motivo: 'erro', erro: String(e && e.message || e) });
          }
          resultado = plano.resultado;
          try {
            for (const [k, v] of Object.entries(plano.gravar || {})) store.put(v, k);
            for (const k of plano.apagar || []) store.delete(k);
          } catch (e) { falhar({ ok: false, motivo: motivoDe(e), erro: String(e && e.message || e) }); }
        };
        tx.oncomplete = () => resolve({ ok: true, resultado });
        tx.onabort = () => resolve(recusa || { ok: false, motivo: tx.error ? motivoDe(tx.error) : 'abortada', erro: String(tx.error && tx.error.message || 'transação abortada') });
        tx.onerror = ev => { if (ev && ev.preventDefault && recusa) ev.preventDefault(); };
        if (!faltam) return executar();
        for (const k of chaves) {
          let r;
          try { r = store.get(k); } catch (e) { return falhar({ ok: false, motivo: motivoDe(e), erro: String(e && e.message || e) }); }
          r.onsuccess = () => { lidos[k] = r.result === undefined ? null : r.result; if (--faltam === 0) executar(); };
        }
      });
    }

    /** Leitura consistente de várias chaves (transação readonly). */
    function ler(chaves) {
      return new Promise(resolve => {
        let tx;
        try { tx = db.transaction(STORE, 'readonly'); }
        catch (e) { return resolve({ ok: false, motivo: motivoDe(e), erro: String(e && e.message || e) }); }
        const store = tx.objectStore(STORE), lidos = {};
        for (const k of chaves) { const r = store.get(k); r.onsuccess = () => { lidos[k] = r.result === undefined ? null : r.result; }; }
        tx.oncomplete = () => resolve({ ok: true, lidos });
        tx.onabort = tx.onerror = () => resolve({ ok: false, motivo: motivoDe(tx.error), erro: String(tx.error && tx.error.message || tx.error) });
      });
    }

    /** Nomes e conteúdo das cópias guardadas ('copia:*'). */
    function listarCopias() {
      return new Promise(resolve => {
        let tx;
        try { tx = db.transaction(STORE, 'readonly'); } catch (e) { return resolve([]); }
        const r = tx.objectStore(STORE).getAll(IDBKeyRange.bound('copia:', 'copia:￿'));
        r.onsuccess = () => resolve((r.result || []).sort((a, b) => a.nome < b.nome ? -1 : 1));
        r.onerror = () => resolve([]);
      });
    }

    const envelope = (estado, rev) => ({ formato: FORMATO, rev, autor: id, gravadoEm: agora(), estado });
    const confere = (principal, revEsperada) => {
      const revAtual = principal ? principal.rev : 0;
      if (principal && principal.formato !== FORMATO) throw new Recusa('formato', 'documento de outro formato');
      if (revAtual !== revEsperada) throw new Conflito(revAtual);
      return revAtual;
    };
    const copia = (tipo, texto) => {
      const nome = `copia:${tipo}:${sufixo()}`;
      return [nome, { nome, tipo, salvoEm: agora(), texto }];
    };

    return {
      id, FORMATO,
      transacao, ler, listarCopias,
      fechar() { try { db.close(); } catch (e) { /* já fechado */ } },

      /** Grava o estado se o principal ainda está na revisão `revEsperada`. */
      gravar(estado, revEsperada) {
        return transacao([PRINCIPAL], l => {
          const rev = confere(l[PRINCIPAL], revEsperada) + 1;
          return { gravar: { [PRINCIPAL]: envelope(estado, rev) }, resultado: { rev } };
        });
      },

      /**
       * Lê-modifica-grava numa só transação (F3, ADR 0012). Sem registro principal (instalação limpa, nada salvo ainda), a
       * transação parte de `inicial` na revisão 0 e grava a revisão 1: a inicialização e a alteração são UMA transação
       * (atômica, conferida por revisão: duas abas disputando a primeira gravação não se sobrescrevem; a perdedora recebe
       * Conflito). Sem `inicial` e sem principal, recusa ('sem-principal'). Gerar um prompt nunca chama isto. `aplicar(estadoSalvo)` é uma função PURA e síncrona que recebe o
       * estado que está salvo AGORA e devolve {estado, resultado, ...} (ou só {resultado} para não gravar nada).
       * A transação confere `revEsperada` (a revisão que esta aba conhece) como em `gravar`: se outra aba gravou antes, nada é
       * escrito e o resultado é {motivo: 'conflito', revAtual}. Quem chama decide o que fazer (a importação NÃO bloqueia a aba:
       * adota o que está salvo e pede nova confirmação). Mesmo envelope, mesma revisão (rev + 1); não cria cópia nem toca no backup.
       */
      atualizar(revEsperada, aplicar, inicial) {
        return transacao([PRINCIPAL], l => {
          const p = l[PRINCIPAL];
          const rev = confere(p, revEsperada);                           // sem principal = revisão 0 (o mesmo critério de gravar/substituir)
          const base = p ? p.estado : inicial;
          if (!base) throw new Recusa('sem-principal', 'não há progresso salvo');
          const r = aplicar(base) || {};
          if (!r.estado || r.estado === base) return { resultado: { ...r, estado: base, rev, gravou: false } };
          return { gravar: { [PRINCIPAL]: envelope(r.estado, rev + 1) }, resultado: { ...r, rev: rev + 1, gravou: true } };
        });
      },

      /** Troca o estado inteiro (importar, apagar): o atual vira o backup e o novo vira o
          principal, na MESMA transação. Ou as duas coisas ficam, ou nenhuma. */
      substituir(novo, revEsperada, motivo, opcoes = {}) {
        return transacao([PRINCIPAL, META], l => {
          const revAtual = confere(l[PRINCIPAL], revEsperada);
          const g = { [PRINCIPAL]: envelope(novo, revAtual + 1) };
          if (l[PRINCIPAL]) g[BACKUP] = { salvoEm: agora(), motivo, rev: revAtual, estado: l[PRINCIPAL].estado };
          // o hash do texto legado efetivamente aplicado é registrado junto com a troca: ou os dois
          // ficam, ou nenhum (um texto legado que chegou depois continua não visto)
          if (opcoes.legado) g[META] = { ...(l[META] || {}), legado: { ...((l[META] || {}).legado || {}), ...opcoes.legado } };
          return { gravar: g, resultado: { rev: revAtual + 1 } };
        });
      },

      /** Restaura o backup: troca principal e backup de lugar numa transação. O backup que está
          sendo restaurado só deixa de ser backup se a troca inteira for confirmada; e nesse caso
          ele é o principal e o estado anterior virou o backup. Nada some. */
      restaurar(revEsperada, validar) {
        return transacao([PRINCIPAL, BACKUP], l => {
          const b = l[BACKUP];
          if (!b || !b.estado) throw new Recusa('sem-backup', 'não há cópia anterior');
          if (validar) { const p = validar(b.estado); if (p.length) throw new Recusa('invalido', p.slice(0, 3).join('; ')); }
          const revAtual = confere(l[PRINCIPAL], revEsperada);
          const g = { [PRINCIPAL]: envelope(b.estado, revAtual + 1) };
          g[BACKUP] = l[PRINCIPAL] ? { salvoEm: agora(), motivo: 'restaurar', rev: revAtual, estado: l[PRINCIPAL].estado } : b;
          return { gravar: g, resultado: { rev: revAtual + 1, estado: b.estado } };
        });
      },

      /** Guarda um texto como cópia (nome único; nunca sobrescreve outra). */
      guardarCopia(tipo, texto) {
        const [nome, valor] = copia(tipo, texto);
        return transacao([], () => ({ gravar: { [nome]: valor }, resultado: { nome } }));
      },
      apagarCopia(nome) {
        if (!String(nome).startsWith('copia:')) return Promise.resolve({ ok: false, motivo: 'erro' });
        return transacao([], () => ({ apagar: [nome] }));
      },

      /**
       * Primeira gravação depois de ler o progresso das versões em localStorage. Só grava se
       * ainda não houver principal (duas abas migrando ao mesmo tempo: a segunda encontra o
       * principal e não faz nada). Guarda, na mesma transação, os textos originais como cópias
       * e os hashes dos legados vistos. Os originais no localStorage não são apagados.
       */
      migrar(estado, { de, originais = [], backupAnterior = null, legado = {} }) {
        return transacao([PRINCIPAL, META], l => {
          if (l[PRINCIPAL]) return { resultado: { jaMigrado: true } };
          const g = { [PRINCIPAL]: envelope(estado, 1), [META]: { migracao: { de, em: agora() }, legado } };
          for (const o of originais) { const [n, v] = copia(o.tipo, o.texto); g[n] = v; }
          if (backupAnterior) g[BACKUP] = { salvoEm: agora(), motivo: 'legado', rev: 0, estado: backupAnterior };
          return { gravar: g, resultado: { rev: 1 } };
        });
      },

      /** Atualiza os hashes dos textos legados já vistos (sem mexer no principal). */
      marcarLegado(legado) {
        return transacao([META], l => ({ gravar: { [META]: { ...(l[META] || {}), legado: { ...((l[META] || {}).legado || {}), ...legado } } } }));
      },
    };
  }

  return { NOME, STORE, FORMATO, PRINCIPAL, BACKUP, META, AVISO_TAMANHO, abrir, motivoDe, Conflito, Recusa };
});
