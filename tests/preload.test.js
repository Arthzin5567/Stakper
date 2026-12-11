const mockBridge = { exposeInMainWorld: jest.fn() }
const mockInvoke = jest.fn((channel, payload) => Promise.resolve({ channel, payload }))

jest.mock('electron', () => ({ contextBridge: mockBridge, ipcRenderer: { invoke: mockInvoke } }))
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
})
