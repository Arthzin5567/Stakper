const enabled = process.env.RUN_DB_INTEGRATION === '1'
const integrationTest = enabled ? test : test.skip

let connection

beforeAll(async () => {
  if (!enabled) return
  require('dotenv').config({ quiet: true })
  connection = await require('mysql2/promise').createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
  })
})

afterAll(async () => {
  await connection?.end()
})

describe('integração com o schema MySQL configurado', () => {
  integrationTest('as consultas usadas pelos handlers funcionam sem alterar dados', async () => {
    const consultas = [
      `SELECT id_usuario, nome, email, timezone, data_criacao, ultimo_acesso, status_conta, senha_hash
         FROM usuario LIMIT 0`,
      `SELECT id_tarefa, id_usuario, titulo, descricao, pasta, data_criacao,
              data_limite, prioridade, status, concluida_em, arquivada_em
         FROM tarefa LIMIT 0`,
      `SELECT id_evento, id_usuario, titulo, descricao, data_inicio, data_fim
         FROM evento_calendario LIMIT 0`,
      `SELECT id_sessao, inicio, duracao_real_minutos
         FROM sessao_foco LIMIT 0`,
      `SELECT id_notificacao, id_usuario, id_tarefa, id_evento, titulo, mensagem,
              tipo, data_agendada, data_envio, lida
         FROM notificacao LIMIT 0`,
      `SELECT id_tarefa, data FROM tarefa_calendario LIMIT 0`
    ]

    for (const sql of consultas) {
      await expect(connection.query(sql)).resolves.toBeDefined()
    }
  })
})
