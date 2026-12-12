const pool = require('../db/pool')
const { handle, AppError } = require('./helpers')
const { Notification, BrowserWindow } = require('electron')

const despachosAtivos = new Set()
const MAX_BYTES_NOTIFICACAO_MACOS = 256

function limitarBytes(texto, limite) {
  let resultado = ''
  for (const caractere of String(texto ?? '')) {
    if (Buffer.byteLength(resultado + caractere, 'utf8') > limite) break
    resultado += caractere
  }
  return resultado
}

function escaparXml(texto) {
  return String(texto ?? '').replace(/[&<>"']/g, (caractere) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'
  })[caractere])
}

function criarOpcoesNotificacao(row, plataforma = process.platform) {
  const subtitulo = 'Lembrete do Stakper'
  const titulo = plataforma === 'darwin' ? limitarBytes(row.titulo, 96) : row.titulo
  const corpoOriginal = row.mensagem || 'Você tem um lembrete no Stakper.'
  const bytesRestantesMac = MAX_BYTES_NOTIFICACAO_MACOS
    - Buffer.byteLength(titulo, 'utf8') - Buffer.byteLength(subtitulo, 'utf8') - 8
  const corpo = plataforma === 'darwin' ? limitarBytes(corpoOriginal, Math.max(0, bytesRestantesMac)) : corpoOriginal
  const opcoes = { title: titulo, body: corpo }

  if (plataforma === 'win32') {
    const id = Number(row.id_notificacao)
    opcoes.id = `stakper-notificacao-${id}`
    opcoes.groupId = 'stakper-lembretes'
    opcoes.toastXml = `<toast launch="stakper-notificacao:${id}"><visual><binding template="ToastGeneric"><text>${escaparXml(titulo)}</text><text>${escaparXml(corpo)}</text></binding></visual></toast>`
  } else if (plataforma === 'darwin') {
    opcoes.id = `stakper-notificacao-${Number(row.id_notificacao)}`
    opcoes.groupId = 'stakper-lembretes'
    opcoes.subtitle = subtitulo
  } else if (plataforma === 'linux') {
    opcoes.urgency = 'normal'
    opcoes.timeoutType = 'default'
  }
  return opcoes
}

function idDaAtivacaoWindows(argumentos) {
  const match = /^stakper-notificacao:(\d+)$/.exec(String(argumentos || ''))
  if (!match) return null
  const id = Number(match[1])
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

function validarIdUsuario(valor) {
  const idUsuario = Number(valor)
  if (!Number.isSafeInteger(idUsuario) || idUsuario <= 0) {
    throw new AppError('VALIDATION_ERROR', 'Id de usuário inválido', { field: 'idUsuario' })
  }
  return idUsuario
}

function validarIdNotificacao(valor) {
  const idNotificacao = Number(valor)
  if (!Number.isSafeInteger(idNotificacao) || idNotificacao <= 0) {
    throw new AppError('VALIDATION_ERROR', 'Id de notificação inválido', { field: 'idNotificacao' })
  }
  return idNotificacao
}

function toNotificacao(row) {
  return {
    idNotificacao: row.id_notificacao,
    idUsuario: row.id_usuario,
    idTarefa: row.id_tarefa,
    idEvento: row.id_evento,
    titulo: row.titulo,
    mensagem: row.mensagem,
    tipo: row.tipo,
    dataAgendada: row.data_agendada ? row.data_agendada.toISOString() : null,
    dataEnvio: row.data_envio ? row.data_envio.toISOString() : null,
    lida: Boolean(row.lida)
  }
}

const COLUNAS = `id_notificacao, id_usuario, id_tarefa, id_evento, titulo,
                 mensagem, tipo, data_agendada, data_envio, lida`

function registerNotificacoesHandlers({ aoAbrirNotificacao } = {}) {
  // Mantém os lembretes ligados aos dados atuais. O LEFT JOIN torna a criação
  // idempotente; alterações de data atualizam o lembrete sem duplicá-lo.
  handle('notificacoes:sincronizar', async (payload) => {
    const idUsuario = validarIdUsuario(payload?.idUsuario)

    await pool.execute(
      `UPDATE notificacao n
         JOIN tarefa t ON t.id_tarefa = n.id_tarefa
          SET n.titulo = t.titulo,
              n.mensagem = 'Prazo da tarefa',
              n.data_agendada = t.data_limite,
              n.data_envio = NULL,
              n.lida = FALSE
        WHERE n.id_usuario = ? AND n.tipo = 'lembrete_tarefa'
          AND t.data_limite IS NOT NULL
          AND (n.data_agendada <> t.data_limite OR NOT (n.titulo <=> t.titulo))`,
      [idUsuario]
    )
    await pool.execute(
      `UPDATE notificacao n
         JOIN tarefa t ON t.id_tarefa = n.id_tarefa
          SET n.lida = TRUE
        WHERE n.id_usuario = ? AND n.tipo = 'lembrete_tarefa'
          AND (t.data_limite IS NULL OR t.status IN ('concluida', 'cancelada') OR t.arquivada_em IS NOT NULL)
          AND n.lida = FALSE`,
      [idUsuario]
    )
    const [tarefas] = await pool.execute(
      `INSERT INTO notificacao (id_usuario, id_tarefa, titulo, mensagem, tipo, data_agendada)
       SELECT t.id_usuario, t.id_tarefa, t.titulo, 'Prazo da tarefa', 'lembrete_tarefa', t.data_limite
         FROM tarefa t
         LEFT JOIN notificacao n ON n.id_tarefa = t.id_tarefa AND n.tipo = 'lembrete_tarefa'
        WHERE t.id_usuario = ? AND t.data_limite IS NOT NULL
          AND t.status NOT IN ('concluida', 'cancelada') AND t.arquivada_em IS NULL
          AND n.id_notificacao IS NULL`,
      [idUsuario]
    )

    await pool.execute(
      `UPDATE notificacao n
         JOIN evento_calendario e ON e.id_evento = n.id_evento
          SET n.titulo = e.titulo,
              n.data_agendada = e.data_inicio,
              n.mensagem = e.descricao,
              n.data_envio = NULL,
              n.lida = FALSE
        WHERE n.id_usuario = ? AND n.tipo = 'lembrete_evento'
          AND (n.data_agendada <> e.data_inicio OR NOT (n.titulo <=> e.titulo)
               OR NOT (n.mensagem <=> e.descricao))`,
      [idUsuario]
    )
    const [eventos] = await pool.execute(
      `INSERT INTO notificacao (id_usuario, id_evento, titulo, mensagem, tipo, data_agendada)
       SELECT e.id_usuario, e.id_evento, e.titulo, e.descricao, 'lembrete_evento', e.data_inicio
         FROM evento_calendario e
         LEFT JOIN notificacao n ON n.id_evento = e.id_evento AND n.tipo = 'lembrete_evento'
        WHERE e.id_usuario = ? AND e.data_inicio >= DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 7 DAY)
          AND n.id_notificacao IS NULL`,
      [idUsuario]
    )

    return { tarefasCriadas: tarefas.affectedRows, eventosCriados: eventos.affectedRows }
  })

  handle('notificacoes:listar', async (payload) => {
    const idUsuario = validarIdUsuario(payload?.idUsuario)
    const filtro = payload?.filtro ?? {}
    if (typeof filtro !== 'object' || Array.isArray(filtro)) {
      throw new AppError('VALIDATION_ERROR', 'Filtro inválido', { field: 'filtro' })
    }
    if (filtro.somenteNaoLidas !== undefined && typeof filtro.somenteNaoLidas !== 'boolean') {
      throw new AppError('VALIDATION_ERROR', 'somenteNaoLidas deve ser booleano', { field: 'somenteNaoLidas' })
    }

    const condicoes = ['id_usuario = ?']
    const valores = [idUsuario]
    if (filtro.somenteNaoLidas) condicoes.push('lida = FALSE')

    const [rows] = await pool.execute(
      `SELECT ${COLUNAS} FROM notificacao WHERE ${condicoes.join(' AND ')} ORDER BY data_agendada DESC, id_notificacao DESC`,
      valores
    )
    return rows.map(toNotificacao)
  })

  // O processo principal usa a API nativa do Electron, que no Linux encaminha
  // as notificações via libnotify para o serviço freedesktop da sessão.
  handle('notificacoes:despachar-pendentes', async (payload) => {
    const idUsuario = validarIdUsuario(payload?.idUsuario)
    if (!Notification.isSupported()) return { enviadas: 0, suportada: false }

    const [rows] = await pool.execute(
      `SELECT id_notificacao, id_tarefa, id_evento, titulo, mensagem
         FROM notificacao
        WHERE id_usuario = ? AND data_agendada <= CURRENT_TIMESTAMP AND data_envio IS NULL
        ORDER BY data_agendada ASC, id_notificacao ASC`,
      [idUsuario]
    )

    let enviadas = 0
    for (const row of rows) {
      const idNotificacao = Number(row.id_notificacao)
      if (despachosAtivos.has(idNotificacao)) continue

      try {
        despachosAtivos.add(idNotificacao)
        const notification = new Notification(criarOpcoesNotificacao(row))
        notification.once('show', () => {
          pool.execute(
            `UPDATE notificacao SET data_envio = CURRENT_TIMESTAMP
              WHERE id_notificacao = ? AND id_usuario = ? AND data_envio IS NULL`,
            [idNotificacao, idUsuario]
          ).catch((error) => console.error('[notificacoes:registrar-envio]', error))
            .finally(() => despachosAtivos.delete(idNotificacao))
        })
        notification.once('close', () => despachosAtivos.delete(idNotificacao))
        notification.once('failed', (_event, error) => {
          despachosAtivos.delete(idNotificacao)
          console.error(`[notificacoes:sistema:${process.platform}]`, error)
        })
        notification.once('click', () => {
          if (aoAbrirNotificacao) {
            aoAbrirNotificacao({
              idNotificacao,
              idTarefa: row.id_tarefa,
              idEvento: row.id_evento
            })
            return
          }
          const window = BrowserWindow.getAllWindows().find((item) => !item.isDestroyed())
          if (!window) return
          if (window.isMinimized()) window.restore()
          window.show()
          window.focus()
          window.webContents.send('notificacoes:abrir', {
            idNotificacao,
            idTarefa: row.id_tarefa,
            idEvento: row.id_evento
          })
        })
        notification.show()
        enviadas += 1
      } catch (error) {
        despachosAtivos.delete(idNotificacao)
        console.error('[notificacoes:sistema]', error)
      }
    }
    return { enviadas, suportada: true }
  })

  handle('notificacoes:marcar-lida', async (payload) => {
    const idUsuario = validarIdUsuario(payload?.idUsuario)
    const idNotificacao = validarIdNotificacao(payload?.idNotificacao)
    const [rows] = await pool.execute(
      'SELECT id_notificacao FROM notificacao WHERE id_notificacao = ? AND id_usuario = ?',
      [idNotificacao, idUsuario]
    )
    if (!rows.length) throw new AppError('NOT_FOUND', 'Notificação não encontrada', { field: 'idNotificacao' })

    await pool.execute(
      'UPDATE notificacao SET lida = TRUE WHERE id_notificacao = ? AND id_usuario = ?',
      [idNotificacao, idUsuario]
    )
    return { idNotificacao, lida: true }
  })

  handle('notificacoes:marcar-todas-lidas', async (payload) => {
    const idUsuario = validarIdUsuario(payload?.idUsuario)
    const [resultado] = await pool.execute(
      'UPDATE notificacao SET lida = TRUE WHERE id_usuario = ? AND lida = FALSE',
      [idUsuario]
    )
    return { atualizadas: resultado.affectedRows }
  })
}

module.exports = { registerNotificacoesHandlers, criarOpcoesNotificacao, idDaAtivacaoWindows }
