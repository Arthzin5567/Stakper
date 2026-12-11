const pool = require('../db/pool')
const { handle, AppError } = require('./helpers')

function validarUsuario(valor) {
  const id = Number(valor)
  if (!Number.isSafeInteger(id) || id <= 0) throw new AppError('VALIDATION_ERROR', 'Id de usuário inválido', { field: 'idUsuario' })
  return id
}

function registerSessoesHandlers() {
  handle('sessoes:listar', async (payload) => {
    const idUsuario = validarUsuario(payload?.idUsuario)
    const [rows] = await pool.execute(
      "SELECT id_sessao, inicio, duracao_real_minutos FROM sessao_foco WHERE id_usuario = ? AND status = 'concluida' ORDER BY inicio DESC",
      [idUsuario]
    )
    return rows.map((row) => ({ idSessao: row.id_sessao, data: row.inicio.toISOString().slice(0, 10), minutos: row.duracao_real_minutos }))
  })

  handle('sessoes:registrar', async (payload) => {
    const idUsuario = validarUsuario(payload?.idUsuario)
    const minutos = Number(payload?.minutos)
    if (!Number.isInteger(minutos) || minutos < 1 || minutos > 1440) throw new AppError('VALIDATION_ERROR', 'Duração da sessão inválida', { field: 'minutos' })
    const inicio = payload?.inicio ? new Date(payload.inicio) : new Date(Date.now() - minutos * 60000)
    if (Number.isNaN(inicio.getTime())) throw new AppError('VALIDATION_ERROR', 'Data da sessão inválida', { field: 'inicio' })
    const [result] = await pool.execute(
      "INSERT INTO sessao_foco (id_usuario, inicio, fim, duracao_planejada_minutos, duracao_real_minutos, status) VALUES (?, ?, ?, ?, ?, 'concluida')",
      [idUsuario, inicio, new Date(inicio.getTime() + minutos * 60000), minutos, minutos]
    )
    return { idSessao: result.insertId, data: inicio.toISOString().slice(0, 10), minutos }
  })
}

module.exports = { registerSessoesHandlers }
