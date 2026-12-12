const mockHandlers = new Map()
jest.mock('electron', () => ({
  ipcMain: { handle: jest.fn((channel, handler) => mockHandlers.set(channel, handler)) }
}))

const enabled = process.env.RUN_DB_INTEGRATION === '1'
const integrationTest = enabled ? test : test.skip
let pool
let testUserId

const invoke = (channel, payload) => mockHandlers.get(channel)({}, payload)

beforeAll(async () => {
  if (!enabled) return
  require('dotenv').config({ quiet: true })
  pool = require('../src/main/db/pool')
  require('../src/main/ipc/usuarios').registerUsuariosHandlers()
  require('../src/main/ipc/tarefas').registerTarefasHandlers()
  require('../src/main/ipc/calendario').registerCalendarioHandlers()
  require('../src/main/ipc/sessoes').registerSessoesHandlers()
  require('../src/main/ipc/notificacoes').registerNotificacoesHandlers()
})

afterAll(async () => {
  if (testUserId) await pool.execute('DELETE FROM usuario WHERE id_usuario = ?', [testUserId])
  await pool?.end()
})

describe('fluxo IPC com MySQL real', () => {
  integrationTest('cadastra, autentica e persiste tarefas, calendário e foco', async () => {
    const unique = `${Date.now()}-${Math.random().toString(16).slice(2)}`
    const email = `stakper-test-${unique}@example.invalid`
    const createdUser = await invoke('usuarios:criar', {
      nome: 'Usuário de teste', email, senha: 'senha-integração-123'
    })
    expect(createdUser.ok).toBe(true)
    testUserId = createdUser.data.idUsuario

    const authenticated = await invoke('usuarios:autenticar', { email, senha: 'senha-integração-123' })
    expect(authenticated).toMatchObject({ ok: true, data: { idUsuario: testUserId, email } })

    const due = new Date(Date.now() + 86400000).toISOString()
    const createdTask = await invoke('tarefas:criar', {
      idUsuario: testUserId, titulo: 'Tarefa de integração', pasta: 'projeto', prioridade: 'alta', dataLimite: due
    })
    expect(createdTask).toMatchObject({ ok: true, data: { pasta: 'projeto', prioridade: 'alta' } })
    const idTarefa = createdTask.data.idTarefa

    const updatedTask = await invoke('tarefas:atualizar', {
      idUsuario: testUserId, idTarefa, status: 'concluida', pasta: 'pessoal'
    })
    expect(updatedTask).toMatchObject({ ok: true, data: { status: 'concluida', pasta: 'pessoal' } })

    const event = await invoke('calendario:criar', {
      idUsuario: testUserId,
      titulo: 'Evento de integração',
      dataInicio: new Date(Date.now() + 3600000).toISOString()
    })
    expect(event.ok).toBe(true)
    await expect(invoke('calendario:associar-tarefa', {
      idUsuario: testUserId, idTarefa, dias: ['2026-12-12']
    })).resolves.toMatchObject({ ok: true, data: { idTarefa } })

    const session = await invoke('sessoes:registrar', { idUsuario: testUserId, minutos: 25 })
    expect(session).toMatchObject({ ok: true, data: { minutos: 25 } })
    const sessions = await invoke('sessoes:listar', { idUsuario: testUserId })
    expect(sessions).toMatchObject({ ok: true, data: [expect.objectContaining({ minutos: 25 })] })

    expect(await invoke('tarefas:arquivar', { idUsuario: testUserId, idTarefa })).toMatchObject({ ok: true })
    expect(await invoke('tarefas:listar', { idUsuario: testUserId })).toEqual({ ok: true, data: [] })
    expect(await invoke('tarefas:listar', { idUsuario: testUserId, filtro: { incluirArquivadas: true } }))
      .toMatchObject({ ok: true, data: [expect.objectContaining({ idTarefa, arquivadaEm: expect.any(String) })] })

    const events = await invoke('calendario:listar', { idUsuario: testUserId })
    expect(events).toMatchObject({ ok: true, data: [expect.objectContaining({ titulo: 'Evento de integração' })] })

    const synchronized = await invoke('notificacoes:sincronizar', { idUsuario: testUserId })
    expect(synchronized).toMatchObject({ ok: true, data: { tarefasCriadas: 0, eventosCriados: 1 } })
    const notifications = await invoke('notificacoes:listar', { idUsuario: testUserId })
    expect(notifications).toMatchObject({ ok: true, data: [
      expect.objectContaining({ idEvento: event.data.idEvento, tipo: 'lembrete_evento', lida: false })
    ] })

    const eventNotification = notifications.data.find((item) => item.idEvento === event.data.idEvento)
    expect(await invoke('notificacoes:marcar-lida', {
      idUsuario: testUserId, idNotificacao: eventNotification.idNotificacao
    })).toMatchObject({ ok: true, data: { lida: true } })
    expect(await invoke('notificacoes:listar', {
      idUsuario: testUserId, filtro: { somenteNaoLidas: true }
    })).toMatchObject({ ok: true, data: [] })

    const resynchronized = await invoke('notificacoes:sincronizar', { idUsuario: testUserId })
    expect(resynchronized).toMatchObject({ ok: true, data: { eventosCriados: 0 } })

    expect(await invoke('notificacoes:marcar-todas-lidas', { idUsuario: testUserId }))
      .toMatchObject({ ok: true, data: { atualizadas: 0 } })
  })
})
