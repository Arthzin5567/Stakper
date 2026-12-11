const { spawnSync } = require('node:child_process')

function composeArgsFor(platform) {
  const files = platform === 'linux'
    ? ['-f', 'compose.yml', '-f', 'compose.linux-host.yml']
    : []
  return ['compose', ...files, 'up', '-d']
}

function startDatabase() {
  const result = spawnSync('docker', composeArgsFor(process.platform), {
    stdio: 'inherit',
    shell: process.platform === 'win32'
  })
  if (result.error) {
    console.error(`Não foi possível executar o Docker Compose: ${result.error.message}`)
    process.exitCode = 1
    return
  }
  process.exitCode = result.status ?? 1
}

if (require.main === module) startDatabase()

module.exports = { composeArgsFor }
