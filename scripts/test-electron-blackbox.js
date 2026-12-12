const assert = require('node:assert/strict')
const path = require('node:path')
const { app, BrowserWindow } = require('electron')

app.whenReady().then(async () => {
  const errors = []
  const window = new BrowserWindow({
    show: false,
    webPreferences: { preload: path.resolve(__dirname, '../src/preload/preload.js') }
  })
  window.webContents.on('console-message', (_event, level, message) => {
    if (level >= 3) errors.push(message)
  })

  try {
    await window.loadFile(path.resolve(__dirname, '../src/renderer/index.html'))
    const page = await window.webContents.executeJavaScript(`({
      title: document.title,
      authVisible: !document.getElementById('auth-screen').hidden,
      loginForm: Boolean(document.getElementById('login-form')),
      taskForm: Boolean(document.getElementById('task-form')),
      safeApi: typeof window.stakper?.tarefas?.listar === 'function',
      notificationsTab: [...document.querySelectorAll('.nav-item')].some((item) => item.dataset.view === 'notifications'),
      notificationsView: Boolean(document.getElementById('view-notifications')),
      notificationFilters: document.querySelectorAll('[data-action="notifications-filter"]').length,
      notificationActions: Boolean(document.querySelector('[data-action="notifications-mark-all"]')),
      notificationApi: ['sincronizar', 'despacharPendentes', 'listar', 'marcarLida', 'marcarTodasLidas', 'aoAbrir']
        .every((method) => typeof window.stakper?.notificacoes?.[method] === 'function')
    })`)

    assert.equal(page.title, 'Stakper')
    assert.equal(page.authVisible, true)
    assert.equal(page.loginForm, true)
    assert.equal(page.taskForm, true)
    assert.equal(page.safeApi, true)
    assert.equal(page.notificationsTab, true)
    assert.equal(page.notificationsView, true)
    assert.equal(page.notificationFilters, 2)
    assert.equal(page.notificationActions, true)
    assert.equal(page.notificationApi, true)
    assert.deepEqual(errors, [])
    console.log('Electron black-box smoke test passou:', page)
  } catch (error) {
    console.error(error)
    if (errors.length) console.error('Erros do renderer:', errors)
    process.exitCode = 1
  } finally {
    window.destroy()
    app.quit()
  }
})
