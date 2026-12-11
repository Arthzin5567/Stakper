const { spawnSync } = require('node:child_process')

const jestBin = require.resolve('jest/bin/jest')
const result = spawnSync(process.execPath, [jestBin, '--runInBand'], {
  stdio: 'inherit',
  env: { ...process.env, RUN_DB_INTEGRATION: '1' }
})

if (result.error) {
  console.error(`Não foi possível executar os testes integrados: ${result.error.message}`)
  process.exitCode = 1
} else {
  process.exitCode = result.status ?? 1
}
