const { composeArgsFor } = require('../scripts/start-db')

describe('seleção do Compose do banco', () => {
  test('usa o override de host networking no Linux', () => {
    expect(composeArgsFor('linux')).toEqual([
      'compose', '-f', 'compose.yml', '-f', 'compose.linux-host.yml', 'up', '-d'
    ])
  })

  test.each(['darwin', 'win32'])('mantém a bridge portátil em %s', (platform) => {
    expect(composeArgsFor(platform)).toEqual(['compose', 'up', '-d'])
  })
})
