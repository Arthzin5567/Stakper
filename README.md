<div align="center">

# Stakper

**Organize suas tarefas e estude com foco, tudo em um só lugar.**

Gerenciador de tarefas pessoais para estudantes, com temporizador Pomodoro nativo, listas com filtros, quadro Kanban e agenda.

![Status](https://img.shields.io/badge/status-em%20desenvolvimento-orange)
![Electron](https://img.shields.io/badge/Electron-44-47848F?logo=electron&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-LTS-339933?logo=node.js&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-9.7-4479A1?logo=mysql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

</div>

<!-- Adicione capturas de tela do aplicativo nesta área quando estiverem disponíveis. -->

## Sumário

- [Sobre o projeto](#sobre-o-projeto)
- [Funcionalidades](#funcionalidades)
- [Arquitetura](#arquitetura)
- [Início rápido](#início-rápido)
- [Pré-requisitos](#pré-requisitos)
- [Preparando o ambiente por sistema operacional](#preparando-o-ambiente-por-sistema-operacional)
- [Instalação passo a passo](#instalação-passo-a-passo)
- [Variáveis de ambiente](#variáveis-de-ambiente)
- [Banco de dados](#banco-de-dados)
- [Integração com IA e chaves de API](#integração-com-ia-e-chaves-de-api)
- [Scripts disponíveis](#scripts-disponíveis)
- [Comunicação entre tela e backend (IPC)](#comunicação-entre-tela-e-backend-ipc)
- [Segurança](#segurança)
- [Solução de problemas](#solução-de-problemas)
- [Ambientes validados](#ambientes-validados)
- [Testes](#testes)
- [Como contribuir](#como-contribuir)
- [Roadmap](#roadmap)
- [Equipe e créditos](#equipe-e-créditos)
- [Licença](#licença)

## Sobre o projeto

O **Stakper** é um aplicativo desktop para organizar a rotina de estudos e de trabalho. Ele nasceu para estudantes universitários, mas serve a qualquer pessoa que precise organizar tarefas, como quem quer estruturar a rotina ou executar um projeto.

O diferencial é reunir, em um só lugar, a lista de tarefas e o temporizador **Pomodoro**. O usuário executa uma tarefa sem sair do aplicativo para um relógio externo e continua vendo as demais tarefas e os prazos mais próximos.

Princípios do produto:

- **Simplicidade:** interface limpa e fácil de aprender, para reduzir o abandono causado por ferramentas complexas.
- **Visão imediata do dia:** a tela inicial mostra o que importa (tarefas pendentes, prazos próximos, agenda e temporizador).
- **Permanência:** o objetivo é que o usuário continue usando o aplicativo, inclusive no plano gratuito.

Modelo de negócio previsto: B2C e SaaS, com plano gratuito (com anúncios) e plano pago (sem anúncios). O plano gratuito deve continuar plenamente utilizável.

O projeto é desenvolvido por estudantes como parte das disciplinas de **Startup** e **Residência Digital**.

## Funcionalidades

| Funcionalidade | Situação |
|---|---|
| Cadastro, edição e exclusão de tarefas (título, descrição, pasta, prioridade, prazo e status) | Disponível na interface |
| Organização por pastas (Universidade, Projeto e Pessoal) | Disponível na interface |
| Lista de tarefas com busca, filtros por status e pasta, e ordenação por prazo, prioridade ou título | Disponível na interface |
| Quadro Kanban (arrastar e soltar ou usar as setas) | Disponível na interface |
| Temporizador Pomodoro configurável: foco de 10 a 180 minutos, pausas de 5 a 60 minutos, atalhos de 25, 50 e 90 minutos | Disponível na interface |
| Modo foco em tela cheia, com a tarefa em andamento | Disponível na interface |
| Tela inicial com estatísticas, próximas tarefas, semana e agenda do dia | Disponível |
| Perfil do usuário e objetivo semanal | Dados principais no banco; curso, semestre e objetivo ficam locais por usuário |
| Atalhos: `Ctrl + N` para nova tarefa e `Esc` para sair do modo foco | Disponível |
| Persistência em banco MySQL | Integrada para usuários, tarefas, eventos e sessões de foco |
| Aba de calendário com as tarefas em seus prazos | Planejada |
| Central de notificações e avisos do sistema para prazos e eventos | Disponível no app; avisos do SO enquanto aberto |
| Alertas nativos do sistema operacional (Windows, Linux e macOS) | Código integrado; Windows e macOS dependem de empacotamento/configuração do SO |
| Plano gratuito com anúncios e plano pago sem anúncios | Planejada |
| Versão para equipes e empresas | Ideia futura |

## Arquitetura

O Stakper é um aplicativo [Electron](https://www.electronjs.org/). A tela roda em um processo isolado, sem acesso direto ao Node.js, e só conversa com o banco por meio do processo principal, usando uma ponte segura (preload).

```mermaid
flowchart LR
  subgraph Renderer["Tela (renderer)"]
    UI["index.html e renderer.js"]
  end
  subgraph Preload["Ponte (preload)"]
    API["window.stakper"]
  end
  subgraph Main["Processo principal (Node.js)"]
    IPC["Handlers IPC"]
    POOL["Pool mysql2"]
  end
  DB[("MySQL 9.7 em Docker")]
  UI --> API --> IPC --> POOL --> DB
```

### Estrutura de pastas

```
Stakper/
├── src/
│   ├── main/
│   │   ├── main.js            # Ponto de entrada: janela e registro dos handlers
│   │   ├── db/pool.js         # Pool de conexões do MySQL
│   │   └── ipc/               # Handlers: tarefas, calendário, usuários, foco e notificações
│   ├── preload/
│   │   └── preload.js         # Expõe window.stakper para a tela
│   └── renderer/
│       ├── index.html         # Estrutura da interface
│       ├── api.js             # Tratamento das respostas IPC
│       ├── renderer.js        # Lógica da interface
│       ├── styles.css         # Estilos
│       └── assets/            # Imagens e ícones
├── db/
│   ├── init.sql               # Criação das tabelas (executa na primeira inicialização)
│   └── migrations/            # Atualizações de schema para volumes existentes
├── docs/                      # Guias de API, banco e histórico técnico
├── compose.yml                # MySQL via Docker Compose
├── compose.linux-host.yml     # Override de rede para Linux sem suporte a veth
├── scripts/                   # Inicialização do banco e testes black-box/integrados
├── tests/                     # Testes Jest
├── .env.example               # Modelo das variáveis de ambiente
└── package.json
```

## Início rápido

Para quem já tem Node.js, Git e Docker instalados e funcionando. Execute tudo na raiz do projeto.

```bash
git clone https://github.com/Arthzin5567/Stakper.git
cd Stakper
npm install
cp .env.example .env          # Windows (PowerShell): Copy-Item .env.example .env
npm run start-db
npm start
```

Se algo falhar, veja [Solução de problemas](#solução-de-problemas).

## Pré-requisitos

| Ferramenta | Versão | Para que serve |
|---|---|---|
| [Node.js](https://nodejs.org/) | LTS recente (desenvolvido com Node 26) | Executar o npm e as ferramentas do projeto |
| npm | Vem com o Node.js | Instalar as dependências |
| [Git](https://git-scm.com/) | Qualquer versão atual | Baixar o código |
| [Docker](https://docs.docker.com/get-started/get-docker/) com Compose v2 | Comando `docker compose` | Executar o MySQL |
| Ambiente gráfico | Windows, macOS ou Linux com desktop | O aplicativo abre uma janela |

O Electron traz o próprio Node.js embutido. A versão do Node instalada na máquina só é usada pelo npm.

## Preparando o ambiente por sistema operacional

Escolha o seu sistema. Depois, siga a [instalação passo a passo](#instalação-passo-a-passo).

<details>
<summary><strong>Windows 11</strong></summary>

No PowerShell:

```powershell
winget install OpenJS.NodeJS.LTS
winget install Git.Git
winget install Docker.DockerDesktop
```

- Reinicie o computador se o instalador do Docker pedir.
- Abra o **Docker Desktop** e espere ele indicar que está em execução antes de usar o `docker compose`.
- Feche e abra o terminal (e o editor) depois de instalar, para o `PATH` ser atualizado.
- Confira: `node -v`, `npm -v`, `git --version` e `docker compose version`.

</details>

<details>
<summary><strong>macOS</strong></summary>

Com o [Homebrew](https://brew.sh/):

```bash
brew install node git
```

Instale o [Docker Desktop](https://docs.docker.com/desktop/setup/install/mac-install/) pelo site oficial (ou pelo Homebrew, conforme a sua versão) e abra-o antes de usar o `docker compose`.

O macOS ainda não foi validado pela equipe (veja [Ambientes validados](#ambientes-validados)).

</details>

<details>
<summary><strong>Arch Linux e derivadas (Manjaro, EndeavourOS)</strong></summary>

```bash
sudo pacman -S --needed nodejs npm git docker docker-compose
sudo systemctl enable --now docker.service
sudo usermod -aG docker $USER
```

Depois do `usermod`, **saia da sessão e entre de novo** (ou reinicie) para usar o Docker sem `sudo`. O grupo `docker` dá acesso equivalente ao de administrador, o que é comum em máquinas de desenvolvimento.

</details>

<details>
<summary><strong>Debian e Ubuntu</strong></summary>

```bash
sudo apt update
sudo apt install -y git curl ca-certificates
```

- **Node.js:** o pacote dos repositórios costuma ser antigo. Use o [nvm](https://github.com/nvm-sh/nvm) (veja o comando de instalação atualizado na página dele) e depois `nvm install --lts`.
- **Docker:** siga a instalação oficial do Docker Engine para [Ubuntu](https://docs.docker.com/engine/install/ubuntu/) ou [Debian](https://docs.docker.com/engine/install/debian/), que inclui o plugin `docker compose`.
- Depois: `sudo systemctl enable --now docker` e `sudo usermod -aG docker $USER`, e então saia da sessão e entre de novo.

Em instalações mínimas, o Electron pode exigir bibliotecas gráficas (GTK, NSS e outras). Veja [Solução de problemas](#solução-de-problemas).

</details>

<details>
<summary><strong>Fedora e derivadas (RHEL, CentOS Stream)</strong></summary>

```bash
sudo dnf install -y nodejs npm git
```

Para o Docker, siga a instalação oficial para [Fedora](https://docs.docker.com/engine/install/fedora/), que inclui o plugin `docker compose`. Depois:

```bash
sudo systemctl enable --now docker
sudo usermod -aG docker $USER
```

Saia da sessão e entre de novo para o grupo valer.

</details>

<details>
<summary><strong>Outras distribuições Linux</strong></summary>

Instale Node.js (LTS), npm, Git e Docker com Compose v2 pelo gerenciador de pacotes da sua distribuição ou pelos sites oficiais, garanta que o serviço do Docker esteja ativo e que o seu usuário esteja no grupo `docker`.

</details>

## Instalação passo a passo

Execute os comandos na **raiz do projeto**. O `.env` e os scripts dependem do diretório atual.

### 1. Obter o código

```bash
git clone https://github.com/Arthzin5567/Stakper.git
cd Stakper
```

### 2. Instalar as dependências

```bash
npm install
```

Esse comando também baixa o binário do Electron, então precisa de internet e pode demorar na primeira vez. Se o repositório for atualizado depois (`git pull`), rode o `npm install` de novo.

### 3. Criar o arquivo `.env`

O `.env` guarda a configuração local e **não é versionado**. Crie o seu a partir do modelo:

```bash
cp .env.example .env
```

No PowerShell do Windows: `Copy-Item .env.example .env`.

Confira os valores e ajuste se precisar (veja [Variáveis de ambiente](#variáveis-de-ambiente)). Se a porta 3306 estiver ocupada na sua máquina (por exemplo, por um MariaDB ou MySQL local), mude `DB_PORT` para outra, como `3307`.

### 4. Subir o banco de dados

```bash
npm run start-db
docker compose ps
docker compose logs -f db
```

Espere a mensagem `ready for connections` nos logs (na primeira vez, ela aparece duas vezes: uma do servidor temporário de inicialização e outra do definitivo). Saia dos logs com `Ctrl + C`.

### 5. Executar o aplicativo

```bash
npm start
```

### 6. Verificar a instalação

Marque cada item:

- [ ] `docker compose ps` mostra o serviço `db` em execução. No modo bridge, confira também a porta publicada; no modo host Linux, confira `DB_PORT` no `.env`.
- [ ] `npm start` abre a janela do Stakper.
- [ ] No DevTools (`Ctrl + Shift + I`, aba Console), `await window.stakper.ping()` devolve `'pong'`.
- [ ] O banco tem as tabelas: `docker compose exec db mysql -uroot -p Stakper -e "SHOW TABLES;"` (a senha é a do `MYSQL_ROOT_PASSWORD`, ou `DB_PASSWORD` se ela estiver omitida).
- [ ] Teste de conexão do aplicativo com o banco, a partir da raiz do projeto:

```bash
node -e "require('dotenv').config(); require('./src/main/db/pool').query('SELECT 1 AS ok').then(([r])=>console.log(r)).catch(e=>console.error(e.code,e.message)).finally(()=>process.exit())"
```

O resultado esperado é `[ { ok: 1 } ]`.

## Variáveis de ambiente

Definidas no arquivo `.env` (modelo em [`.env.example`](.env.example), sem credenciais reais).

| Variável | Obrigatória | Exemplo | Finalidade |
|---|---|---|---|
| `MYSQL_ROOT_PASSWORD` | Não | `troque-esta-senha-root` | Senha root inicial do container. Se omitida, o Compose usa `DB_PASSWORD` como fallback |
| `DB_HOST` | Não | `127.0.0.1` | Endereço do MySQL usado pelo aplicativo. Se ausente, usa `localhost`. Com o Docker, use `127.0.0.1` |
| `DB_PORT` | Sim | `3306` | Porta do MySQL no computador. No modo bridge é publicada para a porta 3306 do container; no override Linux o MySQL escuta diretamente nela |
| `DB_USER` | Sim | `stakper_app` | Usuário de aplicação criado pelo container e usado pelo aplicativo |
| `DB_PASSWORD` | Sim | `troque-esta-senha` | Senha do usuário de aplicação; também é o fallback da senha root do container |
| `DB_NAME` | Sim | `Stakper` | Nome do banco criado no container e usado pelo aplicativo |
| `DB_CONNECTION_LIMIT` | Não | `10` | Limite de conexões abertas pelo pool do aplicativo |

Pontos de atenção:

- O Docker Compose lê o `.env` da pasta para montar o `compose.yml`. **Sem o `.env`**, ele avisa que as variáveis não estão definidas e o container do MySQL não inicia.
- A inicialização do banco acontece **uma única vez**, quando `db/data` está vazia. Mudar `DB_PASSWORD` ou `DB_NAME` depois **não** altera um banco já criado. Para atualizar tabelas em um volume existente, aplique uma migração; não apague o banco apenas porque `init.sql` mudou.
- Os valores de exemplo servem só para desenvolvimento. Fora do ambiente de desenvolvimento, use outro usuário e uma senha forte.
- Nunca faça commit do `.env`.

## Banco de dados

O MySQL roda em um container definido em [`compose.yml`](compose.yml), com imagem `mysql:9.7`. As tabelas são criadas pelo script [`db/init.sql`](db/init.sql) na primeira inicialização.

A configuração base usa a bridge e publicação de portas do Docker, adequada ao
Linux, macOS e Windows. `npm run start-db` seleciona um override específico no
Linux para hosts cujo Docker não consegue criar interfaces `veth`; nesse modo,
o MySQL fica limitado a `127.0.0.1` e à porta `DB_PORT`. Mantenha
`DB_HOST=127.0.0.1` no `.env`.

Tabelas: `usuario`, `plano`, `assinatura`, `tarefa`, `tarefa_calendario`, `evento_calendario`, `sessao_foco` e `notificacao`.

Em bancos existentes criados antes desta integração, aplique uma vez o script
[`db/migrations/001_integracao_app.sql`](db/migrations/001_integracao_app.sql)
no schema configurado em `DB_NAME`. O `init.sql` só é executado automaticamente quando o
volume do MySQL é criado pela primeira vez.

### Comandos do dia a dia

```bash
npm run start-db                     # iniciar (seleciona o modo de rede por sistema)
docker compose ps                    # ver o estado
docker compose logs -f db            # acompanhar os logs
docker compose stop                  # parar, mantendo os dados
docker compose down                  # parar e remover o container, mantendo os dados
docker compose exec db mysql -uroot -p Stakper   # abrir o cliente MySQL
```

Os dados ficam na pasta local `db/data`. Ela é local de cada máquina e **não deve ser versionada**.

Para usar uma ferramenta gráfica (como o MySQL Workbench), conecte por **TCP/IP** em `127.0.0.1`, na porta de `DB_PORT`, com o usuário e a senha do `.env`.

### Recomeçar o banco do zero

Isso **apaga todos os dados locais**.

```bash
docker compose down
```

Depois apague a pasta `db/data`:

```bash
# Linux (os arquivos pertencem ao container, então precisa de sudo) e macOS:
sudo rm -rf db/data
```

```powershell
# Windows (PowerShell):
Remove-Item -Recurse -Force db\data
```

Por fim, rode `npm run start-db`. Como o volume está vazio, o `init.sql` será executado na inicialização. Para alterações futuras em bancos existentes, use um arquivo de migração.

## Integração com IA e chaves de API

O Stakper **não integra nenhum serviço de inteligência artificial**. Por isso:

- não há chaves de API de IA para configurar;
- as únicas variáveis de ambiente necessárias são as do banco de dados, listadas acima;
- o aplicativo funciona sem qualquer conta ou serviço externo, além do MySQL local.

**Uso de IA no desenvolvimento:** ferramentas de IA foram usadas pelos membros da equipe como apoio ao desenvolvimento (por exemplo, explicações e sugestões). As decisões e o código são de responsabilidade da equipe. A IA não faz parte do produto.

## Scripts disponíveis

| Comando | O que faz |
|---|---|
| `npm install` | Instala as dependências |
| `npm start` | Abre o aplicativo (Electron) |
| `npm run start-db` | Inicia o MySQL usando a configuração apropriada ao sistema |
| `npm test` | Executa testes unitários dos handlers IPC, validações e preload |
| `npm run test:integration` | Exercita persistência e sincronização de notificações no MySQL configurado |
| `npm run test:blackbox` | Abre Electron oculto e verifica a aba e a API de notificações |

## Comunicação entre tela e backend (IPC)

A tela nunca acessa o banco. Ela chama funções expostas pelo preload em `window.stakper`, e o processo principal executa a consulta e responde.

| Domínio | Funções | Canais IPC |
|---|---|---|
| `tarefas` | `listar`, `criar`, `atualizar`, `remover`, `arquivar` | `tarefas:listar`, `tarefas:criar`, `tarefas:atualizar`, `tarefas:remover`, `tarefas:arquivar` |
| `calendario` | `listar`, `criar`, `associarTarefa`, `atualizar`, `remover` | `calendario:listar`, `calendario:criar`, `calendario:associar-tarefa`, `calendario:atualizar`, `calendario:remover` |
| `usuarios` | `criar`, `autenticar`, `buscar`, `atualizar`, `alterarSenha`, `desativar` | `usuarios:criar`, `usuarios:autenticar`, `usuarios:buscar`, `usuarios:atualizar`, `usuarios:alterar-senha`, `usuarios:desativar` |
| `sessoes` | `listar`, `registrar` | `sessoes:listar`, `sessoes:registrar` |
| `notificacoes` | `sincronizar`, `listar`, `despacharPendentes`, `marcarLida`, `marcarTodasLidas`, `aoAbrir` | `notificacoes:sincronizar`, `notificacoes:listar`, `notificacoes:despachar-pendentes`, `notificacoes:marcar-lida`, `notificacoes:marcar-todas-lidas`, `notificacoes:abrir` |

Toda resposta segue o mesmo formato:

```json
{ "ok": true, "data": { } }
```

```json
{ "ok": false, "error": { "code": "VALIDATION_ERROR", "message": "Id de usuário inválido", "details": { "field": "idUsuario" } } }
```

Códigos de erro: `VALIDATION_ERROR`, `NOT_FOUND`, `CONFLICT`, `INVALID_CREDENTIALS`, `DB_UNAVAILABLE` e `INTERNAL_ERROR`.

Exemplo de teste pelo console do DevTools:

```js
await window.stakper.ping()
await window.stakper.tarefas.listar({ idUsuario: 1 })
```

Os contratos dos endpoints estão nos guias de [usuários](docs/GUIA-API-usuarios.md), [calendário](docs/GUIA-API-calendario.md), [notificações](docs/GUIA-API-notificacoes.md) e [tarefas](docs/GUIA-API-catalogo-tarefas-listar.md). Os guias específicos de criação, remoção e arquivamento de tarefas também estão na pasta [`docs/`](docs/).

## Segurança

- **Isolamento:** a tela roda sem acesso ao Node.js, e o preload expõe só funções específicas.
- **Content Security Policy:** o `index.html` só permite scripts do próprio aplicativo.
- **Consultas parametrizadas** no MySQL, contra injeção de SQL.
- **Senhas** guardadas apenas como hash (scrypt, módulo nativo do Node.js), e o login devolve a mesma mensagem para e-mail inexistente e senha errada.
- **Segredos** ficam no `.env`, fora do Git.

Observação: cadastro e autenticação já usam os handlers de usuários e o MySQL. O processo principal ainda não mantém uma sessão autenticada; os handlers recebem `idUsuario` nos payloads IPC.

## Solução de problemas

| Sintoma | Causa provável | Solução |
|---|---|---|
| `npm: command not found` ou `'npm' não é reconhecido` | Node.js não instalado, ou terminal aberto antes da instalação | Instale o Node.js LTS e abra um terminal novo. No VS Code instalado por Flatpak, o terminal integrado não enxerga o Node do sistema: use um terminal externo ou uma versão sem sandbox |
| `electron: command not found` | Dependências não instaladas | Rode `npm install` e depois `npm start` |
| `npm.ps1 não pode ser carregado` (Windows) | Política de execução do PowerShell | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, ou use o `cmd` |
| `Cannot find module '../db/pool'` ou `'./helpers'` | Código desatualizado | `git pull` na branch certa e `npm install` |
| `The "DB_PASSWORD" variable is not set` | Falta o `.env` | `cp .env.example .env` na raiz do projeto |
| O container `db` sai logo: `Database is uninitialized and password option is not specified` | `DB_PASSWORD` vazio, por falta do `.env` | Crie o `.env`, rode `docker compose down` e suba com `npm run start-db` |
| `address already in use` ou `port is already allocated` | A porta já está ocupada (por exemplo, MariaDB ou MySQL local) | Mude `DB_PORT` no `.env` (por exemplo, para `3307`), rode `docker compose down` e `npm run start-db`. Confira o dono da porta com `sudo ss -ltnp \| grep 3306` (Linux) |
| `permission denied ... docker.sock` (Linux) | Usuário fora do grupo `docker` | `sudo usermod -aG docker $USER` e saia da sessão e entre de novo |
| `Cannot connect to the Docker daemon` | Serviço do Docker parado | Linux: `sudo systemctl enable --now docker`. Windows e macOS: abra o Docker Desktop |
| `docker: 'compose' is not a docker command` | Plugin do Compose ausente | Instale o `docker-compose` (Arch) ou o plugin `docker-compose-plugin` (Debian, Ubuntu e Fedora) |
| `The container name "/db" is already in use` | Sobrou um container `db` de outro clone | `docker rm db` (se for o antigo) e suba de novo |
| `ECONNREFUSED` no aplicativo | Banco ainda iniciando ou parado, ou porta diferente da do `.env` | `docker compose ps`, espere o `ready for connections` e confira `DB_PORT` e `DB_HOST` |
| `Access denied for user 'root'@'localhost'` | O aplicativo está falando com outro MySQL ou MariaDB local | Confira se `DB_PORT` é a porta publicada pelo container (`docker compose ps`) |
| `ER_ACCESS_DENIED_ERROR` | Usuário, senha ou servidor/porta não correspondem ao banco existente | Confira `DB_HOST`, `DB_PORT`, `DB_USER` e `DB_PASSWORD`. Alterar o `.env` não muda as credenciais de um volume já inicializado |
| `ER_NO_SUCH_TABLE` | O app está conectado a outro schema ou o banco não foi inicializado | Confira `DB_NAME`; em volume existente, confira e aplique a migração apropriada. Só recrie o banco se puder perder os dados locais |
| A janela não abre no Linux e o terminal cita `chrome-sandbox` ou `SUID sandbox` | Restrições do sistema ao sandbox do Chromium (podem ocorrer, por exemplo, no Ubuntu 24.04) | Consulte a [documentação do Electron](https://www.electronjs.org/docs/latest/) sobre o sandbox no Linux. Para testar apenas em desenvolvimento, `npx electron . --no-sandbox` |
| Erros de biblioteca (GTK, NSS) ao abrir no Linux | Instalação mínima, sem bibliotecas gráficas | Instale as dependências gráficas da sua distribuição |
| Arquivo não encontrado só no Linux | Diferença de maiúsculas e minúsculas nos nomes (o Linux diferencia, o Windows não) | Use nomes em minúsculas e confira o caminho |
| Vulnerabilidades reportadas pelo `npm audit` | Avisos nas dependências instaladas | Consulte `npm audit`; dependências de produção verificadas sem alertas. Evite `npm audit fix --force` sem avaliar |

## Ambientes validados

| Ambiente | Situação |
|---|---|
| Arch Linux | Validado pelo autor do projeto |
| Windows 11 | A validar seguindo este README |
| Ubuntu e Debian | A validar |
| Fedora | A validar |
| macOS | A validar |

Ajude a ampliar esta tabela: se você seguir este README em um sistema limpo, abra uma issue com o resultado.

## Testes

`npm test` roda os testes unitários, dos handlers IPC e da ponte preload. Os
testes de integração usam o banco configurado no `.env`; eles criam uma conta
com e-mail aleatório, exercitam os fluxos de usuário, tarefas, calendário, foco
e notificações, e removem essa conta ao final. Aplique as migrações antes de
executá-los:

```bash
npm run test:integration
```

O smoke test manual do Electron e a validação nos sistemas operacionais
indicados em [Ambientes validados](#ambientes-validados) continuam necessários
para certificar cada ambiente.

## Como contribuir

1. Atualize a `main` e crie uma branch para a sua tarefa: `git switch main`, `git pull origin main` e `git switch -c tipo/descricao-curta` (por exemplo, `feat/calendario`).
2. Tipos de branch e de commit: `feat`, `fix`, `docs`, `chore`, `test` e `refactor`. Exemplo de commit: `feat: adiciona listagem de notificações`.
3. Faça commits pequenos e com mensagem clara.
4. Abra um Pull Request para a `main` e peça revisão. A `main` deve estar sempre funcional.
5. Ao criar ou alterar um endpoint, atualize o guia correspondente em [`docs/`](docs/).
6. Mudanças de schema devem vir com uma migração para bancos existentes; `db/init.sql` é usado em volumes novos. Avise o grupo ao alterar o schema.
7. Não faça commit de `.env`, `node_modules` nem `db/data`.

## Roadmap

- [x] Interface: tela inicial, listas com filtros, Kanban, Pomodoro, modo foco e perfil
- [x] Banco MySQL em Docker com o schema inicial
- [x] Handlers IPC de tarefas, calendário e usuários
- [x] Alinhar os handlers ao schema usado pelo aplicativo
- [x] Ligar cadastro, login, tarefas, eventos e sessões de foco ao backend
- [ ] Aba de calendário
- [ ] Notificações: lista no aplicativo e integração com o sistema operacional
- [x] Testes unitários, de handlers, integração com MySQL e smoke test do Electron
- [ ] Instaladores para Windows, Linux e macOS
- [ ] Plano gratuito com anúncios e plano pago sem anúncios
- [ ] Versão para equipes e empresas

## Equipe e créditos

Projeto desenvolvido por estudantes de graduação nas disciplinas de Startup e Residência Digital.

| Integrante | Papel |
|---|---|
| [Nome] | [Papel] |

Agradecimento ao mentor do projeto pelo acompanhamento e pelo retorno sobre o desenvolvimento.

## Licença

Licença a definir pelo grupo. Enquanto isso, todos os direitos são reservados aos autores.
