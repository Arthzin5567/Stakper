const pool = require('../db/pool')
const { handle, AppError } = require('./helpers')

const STATUS_VALIDOS = ['nao_iniciada', 'em_progresso', 'concluida', 'bloqueada', 'cancelada']
const PRIORIDADES_VALIDAS = ['baixa', 'media', 'alta', 'urgente']
const PASTAS_VALIDAS = ['universidade', 'projeto', 'pessoal']

// Regras de criação. Os limites de tamanho seguem o schema da tabela tarefa;
// ajuste aqui se o tamanho das colunas for diferente.
const PRIORIDADE_PADRAO = 'media'
const TITULO_MAX = 150
const DESCRICAO_MAX = 2000

// Whitelist de ordenação. O valor vindo da tela nunca entra no SQL;
// só a chave é aceita e o trecho SQL sai daqui.
const ORDENACOES = {
  dataLimite: 'data_limite ASC',
  dataCriacao: 'data_criacao DESC',
  prioridade: "FIELD(prioridade, 'urgente', 'alta', 'media', 'baixa'), data_limite ASC"
}

// Colunas usadas em todo SELECT de tarefa, para o retorno ser sempre igual.
const COLUNAS_TAREFA = `id_tarefa, id_usuario, titulo, descricao, pasta, data_criacao,
             data_limite, prioridade, status, concluida_em, arquivada_em`

// Banco usa snake_case; a API devolve camelCase (GUIA-API, seção 2).
// Datas viram ISO 8601 (string), que é o formato combinado.
function toTarefa(row) {
  return {
    idTarefa: row.id_tarefa,
    idUsuario: row.id_usuario,
    titulo: row.titulo,
    descricao: row.descricao,
    pasta: row.pasta,
    dataCriacao: row.data_criacao ? row.data_criacao.toISOString() : null,
    dataLimite: row.data_limite ? row.data_limite.toISOString() : null,
    prioridade: row.prioridade,
    status: row.status,
    concluidaEm: row.concluida_em ? row.concluida_em.toISOString() : null,
    arquivadaEm: row.arquivada_em ? row.arquivada_em.toISOString() : null
  }
}

function registerTarefasHandlers() {
  handle('tarefas:listar', async (payload) => {
    // TODO: quando houver login, usar o id da sessão e não o do payload.
    const idUsuario = Number(payload?.idUsuario)
    if (!Number.isInteger(idUsuario) || idUsuario <= 0) {
      throw new AppError('VALIDATION_ERROR', 'Id de usuário inválido', { field: 'idUsuario' })
    }

    const filtro = payload?.filtro ?? {}
    if (typeof filtro !== 'object' || Array.isArray(filtro)) {
      throw new AppError('VALIDATION_ERROR', 'Filtro inválido', { field: 'filtro' })
    }

    if (filtro.incluirArquivadas !== undefined && typeof filtro.incluirArquivadas !== 'boolean') {
      throw new AppError('VALIDATION_ERROR', 'incluirArquivadas deve ser booleano', { field: 'incluirArquivadas' })
    }

    const condicoes = ['id_usuario = ?']
    const valores = [idUsuario]

    // Por padrão, tarefas arquivadas não aparecem nas telas de trabalho.
    // O histórico continua disponível com filtro.incluirArquivadas = true.
    if (!filtro.incluirArquivadas) {
      condicoes.push('arquivada_em IS NULL')
    }

    if (filtro.status !== undefined) {
      if (!STATUS_VALIDOS.includes(filtro.status)) {
        throw new AppError('VALIDATION_ERROR', `Status inválido. Use: ${STATUS_VALIDOS.join(', ')}`, { field: 'status' })
      }
      condicoes.push('status = ?')
      valores.push(filtro.status)
    }

    if (filtro.prioridade !== undefined) {
      if (!PRIORIDADES_VALIDAS.includes(filtro.prioridade)) {
        throw new AppError('VALIDATION_ERROR', `Prioridade inválida. Use: ${PRIORIDADES_VALIDAS.join(', ')}`, { field: 'prioridade' })
      }
      condicoes.push('prioridade = ?')
      valores.push(filtro.prioridade)
    }

    const ordenar = filtro.ordenar ?? 'dataLimite'
    if (!Object.hasOwn(ORDENACOES, ordenar)) {
      throw new AppError('VALIDATION_ERROR', `Ordenação inválida. Use: ${Object.keys(ORDENACOES).join(', ')}`, { field: 'ordenar' })
    }

    const sql = `
      SELECT ${COLUNAS_TAREFA}
        FROM tarefa
       WHERE ${condicoes.join(' AND ')}
       ORDER BY ${ORDENACOES[ordenar]}`

    const [rows] = await pool.execute(sql, valores)
    return rows.map(toTarefa)
  })

  // Cria uma tarefa para o usuário. A tarefa sempre nasce com status
  // 'nao_iniciada' e concluida_em nulo; esses campos não vêm do payload.
  handle('tarefas:criar', async (payload) => {
    const body = payload ?? {}

    // TODO: quando houver login, usar o id da sessão e não o do payload.
    const idUsuario = Number(body.idUsuario)
    if (!Number.isInteger(idUsuario) || idUsuario <= 0) {
      throw new AppError('VALIDATION_ERROR', 'Id de usuário inválido', { field: 'idUsuario' })
    }

    const titulo = typeof body.titulo === 'string' ? body.titulo.trim() : ''
    if (!titulo) {
      throw new AppError('VALIDATION_ERROR', 'Título é obrigatório', { field: 'titulo' })
    }
    if (titulo.length > TITULO_MAX) {
      throw new AppError('VALIDATION_ERROR', `Título deve ter no máximo ${TITULO_MAX} caracteres`, { field: 'titulo' })
    }

    let descricao = null
    if (body.descricao !== undefined && body.descricao !== null) {
      if (typeof body.descricao !== 'string') {
        throw new AppError('VALIDATION_ERROR', 'Descrição inválida', { field: 'descricao' })
      }
      const texto = body.descricao.trim()
      if (texto.length > DESCRICAO_MAX) {
        throw new AppError('VALIDATION_ERROR', `Descrição deve ter no máximo ${DESCRICAO_MAX} caracteres`, { field: 'descricao' })
      }
      descricao = texto || null
    }

    const prioridade = body.prioridade ?? PRIORIDADE_PADRAO
    if (!PRIORIDADES_VALIDAS.includes(prioridade)) {
      throw new AppError('VALIDATION_ERROR', `Prioridade inválida. Use: ${PRIORIDADES_VALIDAS.join(', ')}`, { field: 'prioridade' })
    }
    const pasta = body.pasta ?? 'universidade'
    if (!PASTAS_VALIDAS.includes(pasta)) throw new AppError('VALIDATION_ERROR', 'Pasta inválida', { field: 'pasta' })

    let dataLimite = null
    if (body.dataLimite !== undefined && body.dataLimite !== null) {
      const data = typeof body.dataLimite === 'string' ? new Date(body.dataLimite) : null
      if (!data || Number.isNaN(data.getTime())) {
        throw new AppError('VALIDATION_ERROR', 'Data limite inválida. Use o formato ISO 8601', { field: 'dataLimite' })
      }
      dataLimite = data
    }

    const [resultado] = await pool.execute(
      `INSERT INTO tarefa (id_usuario, titulo, descricao, pasta, data_criacao, data_limite, prioridade, status, concluida_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'nao_iniciada', NULL)`,
      [idUsuario, titulo, descricao, pasta, new Date(), dataLimite, prioridade]
    )

    // Relê a linha recém-criada para devolver exatamente o que está no banco.
    const [rows] = await pool.execute(
      `SELECT ${COLUNAS_TAREFA} FROM tarefa WHERE id_tarefa = ?`,
      [resultado.insertId]
    )
    return toTarefa(rows[0])
  })

  // Remove uma tarefa do usuário. O WHERE inclui id_usuario, assim um usuário
  // não consegue apagar tarefa de outro, mesmo conhecendo o id.
  handle('tarefas:remover', async (payload) => {
    const body = payload ?? {}

    // TODO: quando houver login, usar o id da sessão e não o do payload.
    const idUsuario = Number(body.idUsuario)
    if (!Number.isInteger(idUsuario) || idUsuario <= 0) {
      throw new AppError('VALIDATION_ERROR', 'Id de usuário inválido', { field: 'idUsuario' })
    }

    const idTarefa = Number(body.idTarefa)
    if (!Number.isInteger(idTarefa) || idTarefa <= 0) {
      throw new AppError('VALIDATION_ERROR', 'Id de tarefa inválido', { field: 'idTarefa' })
    }

    const [resultado] = await pool.execute(
      'DELETE FROM tarefa WHERE id_tarefa = ? AND id_usuario = ?',
      [idTarefa, idUsuario]
    )

    if (resultado.affectedRows === 0) {
      throw new AppError('NOT_FOUND', 'Tarefa não encontrada', { field: 'idTarefa' })
    }

    return { idTarefa }
  })

  // Arquivar não apaga a tarefa: apenas registra quando ela saiu da lista
  // principal. Usamos COALESCE para que uma chamada repetida mantenha a data
  // original de arquivamento.
  handle('tarefas:arquivar', async (payload) => {
    const body = payload ?? {}
    const idUsuario = Number(body.idUsuario)
    if (!Number.isInteger(idUsuario) || idUsuario <= 0) {
      throw new AppError('VALIDATION_ERROR', 'Id de usuário inválido', { field: 'idUsuario' })
    }

    const idTarefa = Number(body.idTarefa)
    if (!Number.isInteger(idTarefa) || idTarefa <= 0) {
      throw new AppError('VALIDATION_ERROR', 'Id de tarefa inválido', { field: 'idTarefa' })
    }

    const [resultado] = await pool.execute(
      'UPDATE tarefa SET arquivada_em = COALESCE(arquivada_em, ?) WHERE id_tarefa = ? AND id_usuario = ?',
      [new Date(), idTarefa, idUsuario]
    )
    if (resultado.affectedRows === 0) {
      throw new AppError('NOT_FOUND', 'Tarefa não encontrada', { field: 'idTarefa' })
    }

    const [rows] = await pool.execute(
      `SELECT ${COLUNAS_TAREFA} FROM tarefa WHERE id_tarefa = ? AND id_usuario = ?`,
      [idTarefa, idUsuario]
    )
    return toTarefa(rows[0])
  })

  handle('tarefas:atualizar', async (payload) => {
    const body = payload ?? {}
    const idUsuario = Number(body.idUsuario)
    const idTarefa = Number(body.idTarefa)
    if (!Number.isInteger(idUsuario) || idUsuario <= 0) throw new AppError('VALIDATION_ERROR', 'Id de usuário inválido', { field: 'idUsuario' })
    if (!Number.isInteger(idTarefa) || idTarefa <= 0) throw new AppError('VALIDATION_ERROR', 'Id de tarefa inválido', { field: 'idTarefa' })
    const [existentes] = await pool.execute(`SELECT ${COLUNAS_TAREFA} FROM tarefa WHERE id_tarefa = ? AND id_usuario = ?`, [idTarefa, idUsuario])
    if (!existentes.length) throw new AppError('NOT_FOUND', 'Tarefa não encontrada', { field: 'idTarefa' })
    const atual = existentes[0]
    const titulo = body.titulo === undefined ? atual.titulo : (typeof body.titulo === 'string' ? body.titulo.trim() : '')
    if (!titulo || titulo.length > TITULO_MAX) throw new AppError('VALIDATION_ERROR', 'Título inválido', { field: 'titulo' })
    if (body.descricao !== undefined && body.descricao !== null && typeof body.descricao !== 'string') throw new AppError('VALIDATION_ERROR', 'Descrição inválida', { field: 'descricao' })
    const descricao = body.descricao === undefined ? atual.descricao : (body.descricao === null ? null : (body.descricao.trim() || null))
    if (descricao && descricao.length > DESCRICAO_MAX) throw new AppError('VALIDATION_ERROR', 'Descrição inválida', { field: 'descricao' })
    const prioridade = body.prioridade === undefined ? atual.prioridade : body.prioridade
    const pasta = body.pasta === undefined ? atual.pasta : body.pasta
    const status = body.status === undefined ? atual.status : body.status
    if (!PRIORIDADES_VALIDAS.includes(prioridade)) throw new AppError('VALIDATION_ERROR', 'Prioridade inválida', { field: 'prioridade' })
    if (!PASTAS_VALIDAS.includes(pasta)) throw new AppError('VALIDATION_ERROR', 'Pasta inválida', { field: 'pasta' })
    if (!STATUS_VALIDOS.includes(status)) throw new AppError('VALIDATION_ERROR', 'Status inválido', { field: 'status' })
    let dataLimite = atual.data_limite
    if (body.dataLimite !== undefined) {
      dataLimite = body.dataLimite ? new Date(body.dataLimite) : null
      if (dataLimite && Number.isNaN(dataLimite.getTime())) throw new AppError('VALIDATION_ERROR', 'Data limite inválida', { field: 'dataLimite' })
    }
    const concluidaEm = status === 'concluida' ? (atual.concluida_em || new Date()) : null
    await pool.execute('UPDATE tarefa SET titulo = ?, descricao = ?, pasta = ?, prioridade = ?, status = ?, data_limite = ?, concluida_em = ? WHERE id_tarefa = ? AND id_usuario = ?', [titulo, descricao, pasta, prioridade, status, dataLimite, concluidaEm, idTarefa, idUsuario])
    const [rows] = await pool.execute(`SELECT ${COLUNAS_TAREFA} FROM tarefa WHERE id_tarefa = ?`, [idTarefa])
    return toTarefa(rows[0])
  })
}

module.exports = { registerTarefasHandlers }
