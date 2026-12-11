const fs = require('node:fs')
const path = require('node:path')

const schema = fs.readFileSync(path.join(__dirname, '..', 'db', 'init.sql'), 'utf8')
const migrations = fs.readFileSync(path.join(__dirname, '..', 'db', 'migrations', '001_integracao_app.sql'), 'utf8')

describe('contrato do schema do banco', () => {
  test('a inicialização usa o schema selecionado pelo Compose, sem nome de banco fixo', () => {
    expect(schema).not.toMatch(/CREATE\s+DATABASE/i)
    expect(schema).not.toMatch(/^\s*USE\s+/im)
    expect(schema).toContain('CREATE TABLE IF NOT EXISTS tarefa')
  })

  test('a migração contém as colunas que os handlers consultam', () => {
    expect(migrations).toContain('ADD COLUMN arquivada_em')
    expect(migrations).toContain('ADD COLUMN pasta')
    expect(migrations).toContain('CREATE TABLE IF NOT EXISTS tarefa_calendario')
  })
})
