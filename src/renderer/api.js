// =============================================================================
// api.js  -  CAMADA DE ACESSO AO BACKEND (window.stakper)
// =============================================================================
// A tela nunca chama window.stakper diretamente. Ela passa por aqui, e este
// arquivo cuida de três coisas:
//
//   1. Traduzir a resposta { ok, data } / { ok, error } do backend em uma
//      chamada simples: Api.call() devolve os dados, ou null se deu erro (e
//      o aviso ao usuário já foi mostrado).
//   2. Mostrar o erro junto do campo certo do formulário.
//   3. Guardar localmente o que o banco ainda não tem coluna para guardar
//      (curso, semestre e objetivo do perfil).
//
// Dependências: este arquivo usa $, setError e showToast, que são definidos no
// renderer.js. Eles só são chamados depois que a página carrega, então a
// ordem dos <script> no index.html é: api.js antes do renderer.js.
// =============================================================================

const Api = (() => {
  // Mensagens para erros que o backend não explica bem para o usuário.
  const MENSAGENS = {
    DB_UNAVAILABLE: 'Sem conexão com o banco de dados. Verifique se o MySQL está rodando.',
    INTERNAL_ERROR: 'Erro interno. Tente novamente.',
    IPC_ERROR: 'Falha de comunicação interna do aplicativo.'
  }

  const avisar = (error) => {
    const texto = MENSAGENS[error.code] || error.message || MENSAGENS.INTERNAL_ERROR
    if (typeof showToast === 'function') showToast(texto)
    else console.error(texto)
  }

  // Mostra o erro embaixo do campo do formulário.
  // mapa: { nomeDoCampoNoBackend: 'id-do-input' }
  // Devolve true quando o erro foi tratado aqui.
  const erroNoCampo = (error, mapa) => {
    const id = mapa[error.details?.field]
    if (!id) return false
    setError(id, error.message)
    $(id).focus()
    return true
  }

  // Executa uma chamada ao backend.
  //   fn:      () => window.stakper.dominio.acao(payload)
  //   onError: opcional. Recebe o erro e devolve true se já tratou; se
  //            devolver false (ou não existir), o aviso padrão aparece.
  // Devolve os dados em caso de sucesso, ou null em caso de erro.
  const call = async (fn, { onError } = {}) => {
    try {
      const res = await fn()
      if (res.ok) return res.data
      const tratado = onError ? onError(res.error) : false
      if (!tratado) avisar(res.error)
      return null
    } catch (err) {
      // Falha do próprio canal IPC (por exemplo, canal sem handler registrado).
      console.error(err)
      avisar({ code: 'IPC_ERROR' })
      return null
    }
  }

  // Converte o usuário do backend para o formato que a tela usa em store.user.
  const fromUsuario = (u) => ({
    idUsuario: u.idUsuario,
    name: u.nome,
    email: u.email,
    timezone: u.timezone
  })

  // Fuso horário do computador (nome IANA, como America/Sao_Paulo).
  const fusoDoSistema = () => Intl.DateTimeFormat().resolvedOptions().timeZone

  // Campos do perfil que não existem na tabela usuario. Ficam no localStorage,
  // separados por usuário. Se um dia o banco ganhar essas colunas, é só trocar
  // estas duas funções por chamadas ao backend.
  const chavePerfil = (idUsuario) => `stakper:perfil:${idUsuario}`
  const VAZIO = { course: '', semester: '', objective: '' }

  const perfilLocal = {
    get(idUsuario) {
      try {
        const salvo = JSON.parse(localStorage.getItem(chavePerfil(idUsuario)) || '{}')
        return {
          course: salvo.course || '',
          semester: salvo.semester || '',
          objective: salvo.objective || ''
        }
      } catch {
        return { ...VAZIO }
      }
    },
    set(idUsuario, { course, semester, objective }) {
      try {
        localStorage.setItem(chavePerfil(idUsuario), JSON.stringify({ course, semester, objective }))
      } catch {
        // Sem armazenamento, o perfil extra só vale até fechar o app.
      }
    }
  }

  return { call, erroNoCampo, fromUsuario, fusoDoSistema, perfilLocal }
})()