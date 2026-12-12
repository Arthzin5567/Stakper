# API interna — Notificações

As notificações são persistidas em `notificacao` e acessadas pela tela por
`window.stakper.notificacoes`. O renderer não consulta o MySQL diretamente.

| Canal IPC | Método | Função |
|---|---|---|
| `notificacoes:sincronizar` | `sincronizar({ idUsuario })` | Cria lembretes ausentes de tarefas com prazo e eventos recentes; atualiza lembretes cuja data mudou |
| `notificacoes:listar` | `listar({ idUsuario, filtro? })` | Lista notificações; aceita `filtro.somenteNaoLidas` |
| `notificacoes:despachar-pendentes` | `despacharPendentes({ idUsuario })` | Exibe no sistema operacional lembretes vencidos ainda não enviados |
| `notificacoes:marcar-lida` | `marcarLida({ idUsuario, idNotificacao })` | Marca uma notificação como lida |
| `notificacoes:marcar-todas-lidas` | `marcarTodasLidas({ idUsuario })` | Marca todas as notificações não lidas do usuário |

## Sincronização

`sincronizar` procura vínculos existentes por `id_tarefa`/`id_evento` antes de
inserir lembretes ausentes, evitando duplicatas em chamadas sequenciais. Tarefas
concluídas ou arquivadas têm seus lembretes marcados como lidos. Eventos com
início anterior a sete dias não geram lembretes novos.

Os horários vêm de `tarefa.data_limite` e `evento_calendario.data_inicio`.
Alterações nesses horários atualizam o lembrete e o deixam não lido novamente.
Ao iniciar a sessão e a cada minuto enquanto o app estiver aberto e conectado,
os lembretes vencidos são enviados pela API nativa do Electron. No Linux, o
Electron usa `libnotify` e a especificação freedesktop; KDE Plasma, GNOME e
Cinnamon suportam esse caminho. O clique restaura o app e abre a tarefa ou a
central de notificações. O envio é marcado em `data_envio` quando o Electron
confirma que a notificação foi exibida; `lida` continua representando a leitura
na central do app.

O COSMIC usa o daemon `cosmic-notifications`, mas há instalações reportadas em
que ele não registra o nome D-Bus `org.freedesktop.Notifications`. Nesses casos,
o Electron não tem um endpoint padrão para entregar a notificação. O app não
inicia um segundo daemon nem altera a sessão; a entrega depende de o serviço
freedesktop estar disponível. O comportamento também depende de o app estar
aberto e de as notificações estarem permitidas nas configurações da DE.

## Windows e macOS

O mesmo dispatcher usa `Electron.Notification` no processo principal em todas
as plataformas. No Windows, os Toasts usam `com.stakper.desktop`, um CLSID
estável e argumentos de ativação; o clique em um Toast persistido pode iniciar
o app e abrir o lembrete correspondente. O instalador de produção ainda precisa
criar o atalho do Menu Iniciar associado ao AppUserModelID e ao ToastActivatorCLSID.
Executar `npm start` isoladamente não cria esse registro/atalho.

No macOS, as notificações usam identificador e grupo próprios e o texto é
limitado para respeitar o tamanho aceito pelo Notification Center. A versão
atual do Electron exige que o app esteja assinado para entregar notificações;
as builds de desenvolvimento sem assinatura reportam o evento `failed` e o
lembrete continua pendente para nova tentativa. O projeto ainda não tem fluxo
de build, assinatura ou notarização para macOS, nem instaladores Windows.

## Objeto de notificação

Datas são devolvidas como ISO 8601 e `lida` como booleano.

```json
{
  "idNotificacao": 12,
  "idUsuario": 4,
  "idTarefa": 32,
  "idEvento": null,
  "titulo": "Revisar capítulo",
  "mensagem": "Prazo da tarefa",
  "tipo": "lembrete_tarefa",
  "dataAgendada": "2026-12-12T12:00:00.000Z",
  "dataEnvio": null,
  "lida": false
}
```

Todas as respostas usam o envelope IPC padrão: `{ ok: true, data }` ou
`{ ok: false, error }`. Erros de validação e não encontrado usam os códigos
`VALIDATION_ERROR` e `NOT_FOUND`; falhas de banco são traduzidas pelo helper
comum de IPC.
