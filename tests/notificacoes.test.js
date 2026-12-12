const mockHandlers = new Map()
const mockNotificationInstances = []
const mockWindows = []
class mockNativeNotification {
  static isSupported = jest.fn(() => true)

  constructor(options) {
    this.options = options
    this.listeners = new Map()
    this.show = jest.fn()
    mockNotificationInstances.push(this)
  }

  once(event, callback) {
    this.listeners.set(event, callback)
    return this
  }

  emit(event, ...args) {
    this.listeners.get(event)?.(...args)
  }
}

jest.mock('electron', () => ({
  ipcMain: { handle: jest.fn((channel, handler) => mockHandlers.set(channel, handler)) },
  Notification: mockNativeNotification,
  BrowserWindow: { getAllWindows: jest.fn(() => mockWindows) }
}))
jest.mock('../src/main/db/pool', () => ({ execute: jest.fn() }))

const pool = require('../src/main/db/pool')
const {
  registerNotificacoesHandlers,
  criarOpcoesNotificacao,
  idDaAtivacaoWindows
} = require('../src/main/ipc/notificacoes')

const invoke = (channel, payload) => mockHandlers.get(channel)({}, payload)
const row = (overrides = {}) => ({
  id_notificacao: 12,
  id_usuario: 7,
  id_tarefa: 32,
  id_evento: null,
  titulo: 'Revisar capítulo',
  mensagem: 'Prazo da tarefa',
  tipo: 'lembrete_tarefa',
  data_agendada: new Date('2026-12-12T12:00:00.000Z'),
  data_envio: null,
  lida: 0,
  ...overrides
})

beforeEach(() => {
  mockHandlers.clear()
  mockNotificationInstances.length = 0
  mockWindows.length = 0
  jest.clearAllMocks()
  pool.execute.mockReset()
  mockNativeNotification.isSupported.mockReset().mockReturnValue(true)
  registerNotificacoesHandlers()
})

describe('handlers IPC de notificações', () => {
  test('monta Toast XML seguro e trata ativação de Toast no Windows', () => {
    const opcoes = criarOpcoesNotificacao(row({
      id_notificacao: 246,
      titulo: 'Prova <final> & revisão',
      mensagem: 'Conteúdo "importante"'
    }), 'win32')

    expect(opcoes).toMatchObject({
      id: 'stakper-notificacao-246',
      groupId: 'stakper-lembretes',
      toastXml: expect.stringContaining('launch="stakper-notificacao:246"')
    })
    expect(opcoes.toastXml).toContain('Prova &lt;final&gt; &amp; revisão')
    expect(opcoes.toastXml).toContain('Conteúdo &quot;importante&quot;')
    expect(idDaAtivacaoWindows('stakper-notificacao:246')).toBe(246)
    expect(idDaAtivacaoWindows('stakper-notificacao:0')).toBeNull()
    expect(idDaAtivacaoWindows('qualquer-outro-argumento')).toBeNull()
  })

  test('usa identificador agrupado e respeita limite de bytes do macOS', () => {
    const opcoes = criarOpcoesNotificacao(row({
      id_notificacao: 247,
      titulo: 'É'.repeat(200),
      mensagem: '🗓️'.repeat(200)
    }), 'darwin')

    expect(opcoes).toMatchObject({
      id: 'stakper-notificacao-247',
      groupId: 'stakper-lembretes',
      subtitle: 'Lembrete do Stakper'
    })
    expect(Buffer.byteLength(opcoes.title + opcoes.subtitle + opcoes.body, 'utf8')).toBeLessThanOrEqual(256)
  })

  test('sincroniza lembretes de tarefa e evento e reporta inserções', async () => {
    pool.execute
      .mockResolvedValueOnce([{ affectedRows: 0 }])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
      .mockResolvedValueOnce([{ affectedRows: 2 }])
      .mockResolvedValueOnce([{ affectedRows: 3 }])
      .mockResolvedValueOnce([{ affectedRows: 4 }])
    const response = await invoke('notificacoes:sincronizar', { idUsuario: 7 })

    expect(response).toEqual({ ok: true, data: { tarefasCriadas: 2, eventosCriados: 4 } })
    expect(pool.execute).toHaveBeenCalledTimes(5)
    expect(pool.execute.mock.calls[2][0]).toContain('LEFT JOIN notificacao')
    expect(pool.execute.mock.calls[2][1]).toEqual([7])
    expect(pool.execute.mock.calls[4][0]).toContain('DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 7 DAY)')
  })

  test('lista notificações no contrato camelCase e filtra não lidas', async () => {
    pool.execute.mockResolvedValueOnce([[row(), row({ id_notificacao: 13, lida: 1 })]])
    const response = await invoke('notificacoes:listar', { idUsuario: 7, filtro: { somenteNaoLidas: true } })

    expect(response).toMatchObject({ ok: true, data: [
      { idNotificacao: 12, idUsuario: 7, idTarefa: 32, idEvento: null, lida: false,
        dataAgendada: '2026-12-12T12:00:00.000Z', dataEnvio: null },
      { idNotificacao: 13, lida: true }
    ] })
    expect(pool.execute.mock.calls[0][0]).toContain('id_usuario = ? AND lida = FALSE')
    expect(pool.execute.mock.calls[0][1]).toEqual([7])
  })

  test('recusa usuário e filtro inválidos sem consultar o banco', async () => {
    await expect(invoke('notificacoes:listar', { idUsuario: 0 })).resolves.toMatchObject({
      ok: false, error: { code: 'VALIDATION_ERROR' }
    })
    await expect(invoke('notificacoes:listar', { idUsuario: 7, filtro: { somenteNaoLidas: 'sim' } }))
      .resolves.toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } })
    await expect(invoke('notificacoes:listar', { idUsuario: 7, filtro: [] }))
      .resolves.toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } })
    await expect(invoke('notificacoes:marcar-lida', { idUsuario: 7, idNotificacao: -1 }))
      .resolves.toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR' } })
    expect(pool.execute).not.toHaveBeenCalled()
  })

  test('marca uma notificação do próprio usuário como lida e oculta ids alheios', async () => {
    pool.execute.mockResolvedValueOnce([[{ id_notificacao: 12 }]]).mockResolvedValueOnce([{ affectedRows: 1 }])
    await expect(invoke('notificacoes:marcar-lida', { idUsuario: 7, idNotificacao: 12 }))
      .resolves.toEqual({ ok: true, data: { idNotificacao: 12, lida: true } })

    pool.execute.mockResolvedValueOnce([[]])
    await expect(invoke('notificacoes:marcar-lida', { idUsuario: 8, idNotificacao: 12 }))
      .resolves.toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } })
    expect(pool.execute).toHaveBeenCalledTimes(3)
    expect(pool.execute.mock.calls[0][1]).toEqual([12, 7])
  })

  test('marca todas as não lidas do usuário sem afetar outro usuário', async () => {
    pool.execute.mockResolvedValueOnce([{ affectedRows: 2 }])
    await expect(invoke('notificacoes:marcar-todas-lidas', { idUsuario: 7 }))
      .resolves.toEqual({ ok: true, data: { atualizadas: 2 } })
    expect(pool.execute.mock.calls[0][0]).toContain('WHERE id_usuario = ? AND lida = FALSE')
    expect(pool.execute.mock.calls[0][1]).toEqual([7])
  })

  test('envia lembretes vencidos pelo serviço nativo e registra a entrega', async () => {
    pool.execute.mockResolvedValueOnce([[row({ id_notificacao: 91, id_tarefa: 32 })]])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
    const response = await invoke('notificacoes:despachar-pendentes', { idUsuario: 7 })

    expect(response).toEqual({ ok: true, data: { enviadas: 1, suportada: true } })
    expect(mockNotificationInstances[0].options).toMatchObject({
      title: 'Revisar capítulo', body: 'Prazo da tarefa', urgency: 'normal'
    })
    expect(mockNotificationInstances[0].show).toHaveBeenCalledTimes(1)
    mockNotificationInstances[0].emit('show')
    await Promise.resolve()
    expect(pool.execute.mock.calls[1][0]).toContain('data_envio = CURRENT_TIMESTAMP')
    expect(pool.execute.mock.calls[1][1]).toEqual([91, 7])
  })

  test('clique na notificação restaura a janela e informa o destino ao renderer', async () => {
    const webContents = { send: jest.fn() }
    mockWindows.push({
      isDestroyed: () => false,
      isMinimized: () => true,
      restore: jest.fn(), show: jest.fn(), focus: jest.fn(), webContents
    })
    pool.execute.mockResolvedValueOnce([[row({ id_notificacao: 92, id_tarefa: 32 })]])
      .mockResolvedValueOnce([{ affectedRows: 1 }])
    await invoke('notificacoes:despachar-pendentes', { idUsuario: 7 })
    mockNotificationInstances[0].emit('click')

    expect(mockWindows[0].restore).toHaveBeenCalled()
    expect(mockWindows[0].show).toHaveBeenCalled()
    expect(mockWindows[0].focus).toHaveBeenCalled()
    expect(webContents.send).toHaveBeenCalledWith('notificacoes:abrir', {
      idNotificacao: 92, idTarefa: 32, idEvento: null
    })
  })

  test('não consulta o banco quando o sistema não aceita notificações', async () => {
    mockNativeNotification.isSupported.mockReturnValueOnce(false)
    await expect(invoke('notificacoes:despachar-pendentes', { idUsuario: 7 }))
      .resolves.toEqual({ ok: true, data: { enviadas: 0, suportada: false } })
    expect(pool.execute).not.toHaveBeenCalled()
  })

  test('mantém o lembrete pendente quando Windows ou macOS reporta falha', async () => {
    const falha = jest.spyOn(console, 'error').mockImplementation(() => {})
    pool.execute.mockResolvedValueOnce([[row({ id_notificacao: 93 })]])
      .mockResolvedValueOnce([[row({ id_notificacao: 93 })]])

    const primeiro = await invoke('notificacoes:despachar-pendentes', { idUsuario: 7 })
    expect(primeiro).toEqual({ ok: true, data: { enviadas: 1, suportada: true } })
    mockNotificationInstances[0].emit('failed', {}, 'serviço de notificações indisponível')
    await invoke('notificacoes:despachar-pendentes', { idUsuario: 7 })

    expect(mockNotificationInstances).toHaveLength(2)
    expect(pool.execute).toHaveBeenCalledTimes(2)
    expect(falha).toHaveBeenCalledWith(
      `[notificacoes:sistema:${process.platform}]`, 'serviço de notificações indisponível'
    )
    falha.mockRestore()
  })
})
