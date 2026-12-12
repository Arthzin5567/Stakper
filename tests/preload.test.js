const mockBridge = { exposeInMainWorld: jest.fn() }
const mockInvoke = jest.fn((channel, payload) => Promise.resolve({ channel, payload }))
const mockOn = jest.fn()
const mockRemoveListener = jest.fn()

jest.mock('electron', () => ({
  contextBridge: mockBridge,
  ipcRenderer: { invoke: mockInvoke, on: mockOn, removeListener: mockRemoveListener }
}))
require('../src/preload/preload')

const api = mockBridge.exposeInMainWorld.mock.calls.find(([name]) => name === 'stakper')[1]

describe('ponte segura do preload', () => {
  beforeEach(() => mockInvoke.mockClear())

  test('expõe métodos específicos de tarefas e encaminha os canais esperados', async () => {
    await api.tarefas.atualizar({ idTarefa: 4 })
    expect(mockInvoke).toHaveBeenCalledWith('tarefas:atualizar', { idTarefa: 4 })
    expect(api).not.toHaveProperty('ipcRenderer')
  })

  test('expõe sessões sem disponibilizar IPC genérico à tela', async () => {
    await api.sessoes.registrar({ minutos: 25 })
    expect(mockInvoke).toHaveBeenCalledWith('sessoes:registrar', { minutos: 25 })
    expect(Object.keys(api.sessoes).sort()).toEqual(['listar', 'registrar'])
  })

  test('expõe métodos explícitos de notificações com seus canais IPC', async () => {
    const payload = { idUsuario: 7, filtro: { somenteNaoLidas: true } }
    await api.notificacoes.listar(payload)
    await api.notificacoes.sincronizar({ idUsuario: 7 })
    await api.notificacoes.marcarLida({ idUsuario: 7, idNotificacao: 12 })
    await api.notificacoes.marcarTodasLidas({ idUsuario: 7 })

    expect(mockInvoke.mock.calls).toEqual([
      ['notificacoes:listar', payload],
      ['notificacoes:sincronizar', { idUsuario: 7 }],
      ['notificacoes:marcar-lida', { idUsuario: 7, idNotificacao: 12 }],
      ['notificacoes:marcar-todas-lidas', { idUsuario: 7 }]
    ])
    expect(Object.keys(api.notificacoes).sort()).toEqual([
      'aoAbrir', 'despacharPendentes', 'listar', 'marcarLida', 'marcarTodasLidas', 'sincronizar'
    ])
  })

  test('inscreve a tela no clique nativo sem expor canais genéricos', () => {
    const callback = jest.fn()
    const remover = api.notificacoes.aoAbrir(callback)
    const [canal, listener] = mockOn.mock.calls[0]
    const payload = { idNotificacao: 12, idTarefa: 32 }
    listener({}, payload)

    expect(canal).toBe('notificacoes:abrir')
    expect(callback).toHaveBeenCalledWith(payload)
    remover()
    expect(mockRemoveListener).toHaveBeenCalledWith(canal, listener)
  })
})
