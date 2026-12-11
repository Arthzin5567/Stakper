const mockHandlers = new Map()

jest.mock('electron', () => ({ ipcMain: { handle: jest.fn((channel, fn) => mockHandlers.set(channel, fn)) } }))
jest.mock('../src/main/db/pool', () => ({ execute: jest.fn(), getConnection: jest.fn() }))

const pool = require('../src/main/db/pool')
const { registerTarefasHandlers } = require('../src/main/ipc/tarefas')
const { registerCalendarioHandlers } = require('../src/main/ipc/calendario')
const { registerUsuariosHandlers } = require('../src/main/ipc/usuarios')
const { registerSessoesHandlers } = require('../src/main/ipc/sessoes')

const run = (channel, payload) => mockHandlers.get(channel)({}, payload)
const userRow = (overrides = {}) => ({
  id_usuario: 7,
  nome: 'Ana Souza',
  email: 'ana@example.com',
  timezone: 'America/Sao_Paulo',
  data_criacao: new Date('2026-01-01T00:00:00Z'),
  ultimo_acesso: null,
  status_conta: 'ativa',
  ...overrides
})
const taskRow = (overrides = {}) => ({
  id_tarefa: 11,
  id_usuario: 7,
  titulo: 'Estudar',
  descricao: null,
  pasta: 'universidade',
  data_criacao: new Date('2026-01-01T00:00:00Z'),
  data_limite: null,
  prioridade: 'media',
  status: 'nao_iniciada',
  concluida_em: null,
  arquivada_em: null,
  ...overrides
})

beforeEach(() => {
  mockHandlers.clear()
  jest.clearAllMocks()
  registerTarefasHandlers()
  registerCalendarioHandlers()
  registerUsuariosHandlers()
  registerSessoesHandlers()
})

describe('mockHandlers IPC de tarefas', () => {
  test('lista e converte as colunas do banco para o contrato da interface', async () => {
    pool.execute.mockResolvedValueOnce([[taskRow({ pasta: 'projeto' })]])
    const response = await run('tarefas:listar', { idUsuario: 7 })
    expect(response.ok).toBe(true)
    expect(response.data[0]).toMatchObject({ idTarefa: 11, pasta: 'projeto', status: 'nao_iniciada' })
    expect(pool.execute.mock.calls[0][0]).toContain('FROM tarefa')
  })

  test('recusa usuário inválido sem consultar o banco', async () => {
    const response = await run('tarefas:listar', { idUsuario: 0 })
    expect(response).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } })
    expect(pool.execute).not.toHaveBeenCalled()
  })

  test('cria tarefa com pasta e converte a linha recém-gravada', async () => {
    pool.execute
      .mockResolvedValueOnce([{ insertId: 11 }])
      .mockResolvedValueOnce([[taskRow({ pasta: 'pessoal' })]])
    const response = await run('tarefas:criar', { idUsuario: 7, titulo: ' Estudar ', pasta: 'pessoal' })
    expect(response).toMatchObject({ ok: true, data: { idTarefa: 11, titulo: 'Estudar', pasta: 'pessoal' } })
    expect(pool.execute.mock.calls[0][0]).toContain('pasta')
  })

  test('atualiza status e data de conclusão juntos', async () => {
    pool.execute
      .mockResolvedValueOnce([[taskRow()]])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([[taskRow({ status: 'concluida', concluida_em: new Date() })]])
    const response = await run('tarefas:atualizar', { idUsuario: 7, idTarefa: 11, status: 'concluida' })
    expect(response).toMatchObject({ ok: true, data: { status: 'concluida' } })
    expect(pool.execute.mock.calls[1][0]).toContain('concluida_em = ?')
  })
})

describe('mockHandlers IPC de calendário e sessões', () => {
  test('consulta a tabela de calendário existente no schema', async () => {
    pool.execute.mockResolvedValueOnce([[]])
    const response = await run('calendario:listar', { idUsuario: 7 })
    expect(response).toEqual({ ok: true, data: [] })
    expect(pool.execute.mock.calls[0][0]).toContain('FROM evento_calendario')
  })

  test('cria evento sem descrição usando NULL no banco', async () => {
    const row = {
      id_evento: 30, id_usuario: 7, titulo: 'Prova', descricao: null,
      data_inicio: new Date('2026-12-12T12:00:00Z'), data_fim: null
    }
    pool.execute
      .mockResolvedValueOnce([{ insertId: 30 }])
      .mockResolvedValueOnce([[row]])
    const response = await run('calendario:criar', {
      idUsuario: 7, titulo: 'Prova', dataInicio: '2026-12-12T12:00:00.000Z'
    })
    expect(response).toMatchObject({ ok: true, data: { idEvento: 30, descricao: null } })
    expect(pool.execute.mock.calls[0][1][2]).toBeNull()
  })

  test('valida duração de sessão antes de gravar', async () => {
    const response = await run('sessoes:registrar', { idUsuario: 7, minutos: 0 })
    expect(response).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } })
    expect(pool.execute).not.toHaveBeenCalled()
  })

  test('grava sessão concluída no formato do schema', async () => {
    pool.execute.mockResolvedValueOnce([{ insertId: 20 }])
    const response = await run('sessoes:registrar', { idUsuario: 7, minutos: 25, inicio: '2026-10-10T12:00:00Z' })
    expect(response).toMatchObject({ ok: true, data: { idSessao: 20, data: '2026-10-10', minutos: 25 } })
    expect(pool.execute.mock.calls[0][0]).toContain("'concluida'")
  })
})

describe('handler IPC de usuários', () => {
  test('cadastra sem devolver o hash da senha', async () => {
    pool.execute
      .mockResolvedValueOnce([{ insertId: 7 }])
      .mockResolvedValueOnce([[userRow()]])
    const response = await run('usuarios:criar', { nome: ' Ana Souza ', email: 'ANA@example.com', senha: 'senha-segura-123' })
    expect(response).toMatchObject({ ok: true, data: { idUsuario: 7, nome: 'Ana Souza', email: 'ana@example.com' } })
    expect(response.data).not.toHaveProperty('senha_hash')
    expect(pool.execute.mock.calls[0][1][2]).toMatch(/^scrypt\$/)
  })
})
