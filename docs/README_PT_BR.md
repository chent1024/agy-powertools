<div align="center">
  <img src="../assets/logo.svg" width="72" height="72" alt="Agy Powertools Logo" />
  <h1>Agy Powertools</h1>
  <p><strong>Plugin local de aprimoramento para o Antigravity 2.0</strong></p>
  <p>13 idiomas de interface, estatísticas de contexto e uso, troca entre múltiplas contas, estimativa de cotas, proxy sem TUN, sincronização entre dispositivos, suporte a SSH e WSL2, subagentes com modelos de terceiros</p>
  <!-- plugin-badges:start -->
  <p>
    <a href="https://github.com/WhiteBr1ck/agy-powertools/releases"><img src="https://img.shields.io/github/v/release/WhiteBr1ck/agy-powertools?label=Release&color=2563eb" height="20" alt="Release" /></a>
    <a href="https://github.com/WhiteBr1ck/agy-powertools/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/WhiteBr1ck/agy-powertools/ci.yml?label=CI" height="20" alt="CI" /></a>
    <a href="../LICENSE"><img src="https://img.shields.io/github/license/WhiteBr1ck/agy-powertools?label=License&color=16a34a" height="20" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/Antigravity-2.33--2.43%2B-0f172a" height="20" alt="Antigravity 2.33-2.43+" />
    <img src="https://img.shields.io/badge/Node.js-%3E%3D22.13-339933" height="20" alt="Node.js >= 22.13" />
    <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20WSL2-475569" height="20" alt="Platform" />
  </p>
  <!-- plugin-badges:end -->
  <p><a href="../README.md">简体中文</a> | <a href="README_ZH_TW.md">繁體中文</a> | <a href="../README_EN.md">English</a> | <a href="README_FR.md">Français</a> | <a href="README_JA.md">日本語</a> | <a href="README_KO.md">한국어</a> | <a href="README_DE.md">Deutsch</a> | <a href="README_ES.md">Español</a> | <a href="README_RU.md">Русский</a> | <a href="README_VI.md">Tiếng Việt</a> | <strong>Português (BR)</strong> | <a href="README_TR.md">Türkçe</a> | <a href="README_TH.md">ไทย</a></p>
  <p>
    <a href="#capturas-de-tela">Capturas de tela</a> |
    <a href="#recursos">Recursos</a> |
    <a href="#estável-vs-beta">Estável vs Beta</a> |
    <a href="#instalação">Instalação</a> |
    <a href="#configuração">Configuração</a> |
    <a href="#registro-de-alterações">Registro de alterações</a>
  </p>
</div>

<p align="center">
  <img src="./images/hero-workspace.png" alt="Espaço de trabalho do Agy Powertools" width="100%" />
</p>

> Conecta-se ao Antigravity 2.0 pela interface local de depuração e lê os bancos de dados locais de sessão e registros em modo somente leitura. Não modifica os arquivos de instalação do cliente nem abre páginas web externas.

---

## Capturas de tela

<table>
  <tr>
    <th width="50%">Indicadores do editor, cota em anel duplo e barra Git</th>
    <th width="50%">Progresso, cota e subagentes na Visão geral</th>
  </tr>
  <tr>
    <td>
      <img src="./images/card-composer.png" alt="Popovers de contexto, velocidade, cota e barra Git no editor" width="100%" />
      <p>Consulte o detalhamento de contexto, as curvas duplas de velocidade e acertos de cache e as cotas de 5 horas e semanal (com marcador de ritmo de 7 dias no Beta) ao lado do editor, com uma barra opcional de branches Git acima da entrada (Beta).</p>
    </td>
    <td>
      <img src="./images/card-overview-panel.png" alt="Progresso de tarefas, cota e subagentes na Visão geral" width="100%" />
      <p>Exibe barras de progresso de etapas em tempo real, listas de tarefas, contagem de chamadas de ferramentas, cotas da conta ativa e subagentes vinculados no painel direito Visão geral, com fixação em janelas estreitas.</p>
    </td>
  </tr>
  <tr>
    <th>Visão geral de uso (claro)</th>
    <th>Visão geral de uso (escuro)</th>
  </tr>
  <tr>
    <td>
      <img src="./images/card-dashboard-light.png" alt="Visão geral de uso no tema claro" width="100%" />
      <p>Resume solicitações, tokens, taxa de acertos de cache, custo estimado, mapa de calor de atividade e saúde dos modelos no ciclo de cota semanal atual, com filtros por conta e origem.</p>
    </td>
    <td>
      <img src="./images/card-dashboard-dark.png" alt="Visão geral de uso no tema escuro" width="100%" />
      <p>Acompanha automaticamente os temas claro e escuro do cliente, comparando participação de tokens, participação de custos, taxa de acertos de cache e tempo até o primeiro token entre modelos.</p>
    </td>
  </tr>
  <tr>
    <th>Eventos de solicitação e filtros de origem</th>
    <th>Troca de contas, contagens regressivas e curvas de consumo (desativado por padrão)</th>
  </tr>
  <tr>
    <td>
      <img src="./images/card-requests.png" alt="Eventos de solicitação e filtros de origem" width="100%" />
      <p>Filtre solicitações individuais por conta, origem, modelo, conversa e resultado, sinalizando quedas de cache em intervalos curtos, compactações e roteamento real do modelo de resposta (Beta).</p>
    </td>
    <td>
      <img src="./images/card-accounts.png" alt="Troca entre múltiplas contas e curvas de consumo de cota" width="100%" />
      <p>Armazene e alterne várias contas do Google localmente pelo chaveiro do sistema operacional, exibindo cotas de 5 horas e semanais, contagens regressivas de redefinição e curvas locais de consumo (Beta).</p>
    </td>
  </tr>
  <tr>
    <th>Configurações por categoria, 13 idiomas e temas personalizados</th>
    <th>Opções de conta, proxy sem TUN e controle de atualizações</th>
  </tr>
  <tr>
    <td>
      <img src="./images/card-settings.png" alt="Configurações por categoria e temas CSS personalizados" width="100%" />
      <p>Seis abas categorizadas com busca entre abas, 13 idiomas de interface, fontes e pesos locais, layout compacto, destaque de balões do usuário e CSS personalizado com vários temas.</p>
    </td>
    <td>
      <img src="./images/card-proxy.png" alt="Opções de conta e configurações de proxy sem TUN" width="100%" />
      <p>Direcione o Antigravity por um proxy HTTP ou SOCKS5 sem TUN em todo o sistema, com detecção automática de proxy local, teste de conectividade e atalhos de inicialização direta no Windows.</p>
    </td>
  </tr>
  <tr>
    <th>IA avançada e subagentes externos (Beta, desativado por padrão)</th>
    <th>Sincronização entre dispositivos, WebDAV e canais de atualização</th>
  </tr>
  <tr>
    <td>
      <img src="./images/card-ai-assist.png" alt="Recursos avançados de IA e seletor de modelos em várias colunas" width="100%" />
      <p>Inclui tradução de pensamento, tradução automática de títulos, previsão de intenção no editor, aprimoramento de prompts e subagentes baseados em MCP com Codex local, Claude Code CLI ou modelos personalizados.</p>
    </td>
    <td>
      <img src="./images/card-channels.png" alt="Sincronização do sistema e troca de canal de atualização" width="100%" />
      <p>Agrega o uso entre dispositivos por pasta compartilhada ou SSH, sincroniza configurações não sigilosas via WebDAV (Beta) e alterna entre os canais Estável e Beta em Sobre.</p>
    </td>
  </tr>
</table>

---

## Recursos

- **13 idiomas de interface**: Suporta chinês simplificado e tradicional, inglês, francês, japonês, coreano, alemão, espanhol, russo, vietnamita, português do Brasil, turco e tailandês em menus, caixas de diálogo, configurações e painéis Swarm sem alterar textos de conversas ou blocos de código; suporta recarregamento automático de `custom-i18n.json`.
- **Indicadores de contexto, velocidade e cota**: Exibe o detalhamento de contexto por categoria, reaproveitamento de cache e contagem de compactações ao lado do editor, junto com curvas duplas de vazão e acertos de cache, tempo até o primeiro token e anéis concêntricos opcionais de cota `5h + Semanal` e halo de contorno.
- **Painel local de uso e sincronização entre dispositivos**: Adiciona a página `Powertools` na barra lateral (e um resumo rápido opcional na barra de título) combinando o uso do cliente desktop e da CLI `agy`, com 16 moedas de exibição usando câmbio atualizado e agregação opcional entre dispositivos por pasta compartilhada ou SSH (corpos de conversas nunca são sincronizados).
- **Layout, pesquisa de texto completo e Visão geral**: Oferece espaçamento compacto, destaque de balões do usuário, controle de fontes locais e CSS personalizado; estende a busca nativa para mensagens, blocos de código e comandos de terminal; exibe progresso de tarefas, status de subagentes e cotas na Visão geral, além de contador de não lidas na barra de tarefas quando conversas em segundo plano terminam.
- **Ações de sessão e auxílios de entrada**: Ramifique uma nova conversa a partir de qualquer resposta, edite mensagens enviadas no próprio local, exporte conversas para Markdown, abra arquivos em editores externos com salto para linha por **Abrir com >**, arraste pastas para criar projetos, converta arquivos locais acima de 20 MB em menções nativas e transforme opcionalmente textos colados longos em anexos `.txt`.
- **Troca entre múltiplas contas e proxy sem TUN (desativado por padrão)**: Isola várias contas Google pelo Gerenciador de Credenciais do Windows, Acesso às Chaves do macOS ou Secret Service do Linux, com troca automática opcional ao esgotar a cota e exibição em janela dupla somente Gemini; roteia o Antigravity via HTTP ou SOCKS5 com detecção de proxy local, verificação de conectividade e Forçar HTTP/1.1.
- **Suporte a SSH remoto e WSL2**: Lê sessões remotas e telemetria de uso em janelas SSH do desktop sem instalar nada no servidor; cuida da ponte entre Windows + WSL2, isolamento de credenciais e reinicializações.
- **Recursos experimentais de IA (desativado por padrão)**: Oferece tradução de pensamento (mecanismo integrado sem login ou modelo de IA personalizado), tradução automática de títulos de novas conversas, previsão de intenção inline com `Tab`, provedores personalizados em 4 protocolos (OpenAI, OpenAI Responses, Anthropic, Gemini) e subagentes externos via MCP usando Codex local ou modelos personalizados.

---

## Estável vs Beta

O Powertools mantém dois canais de lançamento, **Estável** e **Beta**, compartilhando as mesmas configurações locais e os mesmos dados de uso.

| Item | Estável | Beta |
| --- | --- | --- |
| Linha de versão | `v2.20.x` | `v2.21.0-beta.x` |
| Canal padrão | Ativo em novas instalações | Ativação manual nas Configurações |
| Ritmo de lançamentos | Mais constante, focado em correções validadas e compatibilidade do cliente | Mais frequente, introduzindo recursos novos durante sua estabilização |
| Recomendado para | Trabalho diário onde previsibilidade importa | Testar próximos recursos e compartilhar feedback |

### Como alternar de canal

1. Abra **Powertools -> Configurações** e role até a seção **Sobre** na parte inferior de qualquer aba de configurações (como **Sistema** ou **Contas e proxy**).
2. Altere **Canal de atualização** para **Beta** ou **Estável** e clique em **Verificar se há atualizações** para instalar.
3. Voltar do Beta para o Estável **não força um downgrade**. O plugin permanece na compilação atual até que uma versão Estável mais recente seja publicada. A troca de canal preserva configurações, contas salvas e histórico local de uso.

### Novidades no v2.20.0 Estável

Os recursos abaixo de `v2.20.0-beta.x` agora fazem parte do `v2.20.0` Estável (novos recursos experimentais chegarão primeiro em `v2.21.0-beta.x`):

- **Espaço de trabalho e visualizações offline**: Barra de status Git e seletor de branches no editor (abrir pasta do espaço de trabalho, pesquisar e alternar branches locais, inspecionar worktrees ativos, desativado por padrão); visualização offline do Office para `.xlsx`, `.csv`, `.tsv` e `.docx` (desativado por padrão); visualização local de HTML no navegador integrado (desativado por padrão).
- **Assistentes de IA e subagentes externos**: Backend local **Claude Code CLI** para subagentes externos; seletor unificado em várias colunas de provedor, modelo e esforço de raciocínio; aprimorador de prompt no editor (`Alt+Shift+E` por padrão com gravação de atalho personalizado e restauração em um clique, desativado por padrão); idioma de destino separado para tradução e prompt personalizado para tradução de títulos da barra lateral.
- **Planejamento de cotas e fontes extras**: Linha local de ritmo de 7 dias para cota semanal e orientação de orçamento diário; instantâneos offline de cota, notas de conta e curvas de consumo acessíveis por clique; fontes extras de uso configuráveis (alternador para mesclar CLI `agy`, inclusão de sessões locais T3 Code Antigravity ACP e inclusão opcional de modelos de pré-verificação de segurança); observação do modelo real de resposta e da variante de roteamento nas estatísticas e nos eventos de solicitação.
- **Temas, sincronização e opções de interface**: Gerenciador de vários temas CSS personalizados (4 predefinições integradas incluindo `pixel-mascots`, arquivos `.css` por tema e redefinição de predefinição); sincronização WebDAV para configurações não sigilosas, temas CSS, dicionários personalizados e notas de conta; limite de taxa de quadros de animação no macOS (15 a 60 FPS); prefixos de data de criação na barra lateral, expansão automática de blocos principais de pensamento, recolhimento automático de cartões de ferramentas MCP; diretório selecionado de extensões complementares com detecção local.

---

## Recursos inúteis (mas legais)

<p align="center">
  <img src="./images/card-border-beam.webp" alt="Prévia do feixe de luz na borda do editor ao trabalhar" width="100%" />
</p>

<p align="center">
  <img src="./images/card-sidebar-beam.webp" alt="Prévia do feixe de luz nas conversas ativas da barra lateral" width="100%" />
</p>

<p align="center">
  <img src="./images/card-progress-orb.webp" alt="Prévia da esfera 3D de partículas de progresso da tarefa" width="100%" />
</p>

- **Feixe de luz na borda do editor ao trabalhar (desativado por padrão)**: Usa um shader WebGL leve para animar ao redor do editor enquanto o agente trabalha e interrompe a renderização ao ficar ocioso, com 6 paletas de cores e controle de velocidade de `0.25x - 2.0x`.
- **Feixe de luz nas conversas ativas da barra lateral (desativado por padrão)**: Destaca conversas em execução na barra lateral com os estilos **Varredura na borda inferior**, **Pulsação interna** ou **Pulsação externa**, mudando para âmbar quando aguarda aprovação.
- **Esfera 3D de progresso da tarefa (alternável individualmente)**: Renderiza uma esfera 3D de partículas no cartão Progresso da tarefa do painel direito Visão geral que alterna entre 5 estados ao vivo (Resolvendo, Pesquisando, Trabalhando, Redigindo e Conectando), pausando automaticamente quando a janela perde o foco ou fica oculta; pode ser desativada separadamente em **Configurações -> Estatísticas e chat** para manter apenas a lista de tarefas e a barra de pontos.

---

## Instalação

> Requisitos: ter o Antigravity instalado e iniciado ao menos uma vez. Usa o Node.js local `>= 22.13` ou recorre ao `agy-node` embutido no Antigravity. Não exige `npm install` nem privilégios de administrador.

### Opção 1: Deixar um agente instalar (recomendado)

Envie este prompt ao Antigravity ou a outro agente local de programação:

> Instale o Agy Powertools a partir de https://github.com/WhiteBr1ck/agy-powertools . Leia primeiro README_EN.md e docs/INSTALL_AGENT.md e execute o instalador unificado fornecido pelo projeto usando o Node.js local ou o runtime embutido do Antigravity. Mantenha todos os outros plugins, configurações de conta e histórico de conversas intactos, e não encerre à força o cliente em execução. Verifique a versão instalada ao final e avise se for necessário reiniciar o cliente.

Consulte o [Guia de instalação para agentes](INSTALL_AGENT.md) para detalhes.

### Opção 2: Linha de comando

Baixe e extraia o ZIP mais recente em [Releases](https://github.com/WhiteBr1ck/agy-powertools/releases) (ou clone este repositório) e execute:

```powershell
# Windows (PowerShell)
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
```

```sh
# macOS / Linux / WSL2
sh ./install.sh
```

A reinstalação mantém as configurações salvas e não fecha o Antigravity à força. Reinicie o Antigravity ao concluir sua tarefa; **Powertools** aparecerá na barra lateral esquerda. No macOS, abrir o aplicativo original reinicia automaticamente uma vez com a flag de depuração quando necessário, ou você pode criar um aplicativo de inicialização direta em `~/Applications/Antigravity (Powertools).app` nas Configurações (se fixado no Dock, o app original assinado abre como um ícone separado no Dock devido à correspondência de bundle ID do macOS; remova o inicializador quando quiser em **Configurações -> Sistema** ou movendo-o para o Lixo).

**Se o Antigravity não conseguir se conectar na primeira inicialização e o Powertools não aparecer** (sem TUN nem proxy do sistema): o Antigravity desativa os plugins quando está offline. No Windows, feche o Antigravity por completo e execute isto no PowerShell com a sua porta. Depois, ative o proxy integrado nas configurações de conta e rede do Powertools.

```powershell
$env:HTTP_PROXY = $env:HTTPS_PROXY = 'http://127.0.0.1:7890'
Start-Process "$env:LOCALAPPDATA\Programs\antigravity\Antigravity.exe" -ArgumentList '--proxy-server=http://127.0.0.1:7890'
```

### Atualizações e desinstalação

- **Atualizações no aplicativo**: Abra **Powertools -> Configurações -> Sobre -> Verificar se há atualizações** e clique em **Instalar atualização**. Os pacotes são verificados com SHA-256 e revertidos automaticamente se a inicialização falhar.
- **Desinstalação**: Execute `powershell -NoProfile -ExecutionPolicy Bypass -File .\uninstall.ps1` (Windows) ou `sh ./uninstall.sh` (macOS / Linux / WSL2). Adicione `--keep-settings` para manter suas preferências. O histórico nativo de conversas, as contas e os demais plugins não são afetados.

---

## Configuração

Todas as opções são aplicadas imediatamente nas 6 abas categorizadas de **Powertools -> Configurações**, com busca entre abas, redefinição por seção, exportação/importação em JSON e redefinição completa.

<details>
<summary><strong>Expandir todas as configurações, variáveis de ambiente e caminhos</strong></summary>

### Geral

| Configuração | Padrão | Descrição |
| --- | --- | --- |
| Ativar Powertools | Ativado | Interruptor principal; pausa as melhorias de interface mantendo as configurações salvas |
| Idioma | Idioma do sistema | Escolha entre 13 idiomas de interface |
| Fonte local e peso | Padrão do cliente | Pesquise fontes locais e defina fonte e peso para interface/código (o terminal mantém o padrão) |
| Layout compacto | Ativado | Ajusta altura de linha, espaçamento de blocos e linhas de ferramentas mantendo o tamanho de fonte do cliente |
| Destacar balões de mensagens do usuário | Desativado | Adiciona cor de fundo e borda às mensagens do usuário com predefinições, cor personalizada e intensidade |
| CSS personalizado | Desativado | `custom.css` local com recarregamento automático; o Beta adiciona gerenciador de temas com 4 predefinições integradas |
| Resumo rápido na barra de título | Desativado | Adiciona um botão no canto superior direito para abrir o painel flutuante do Powertools sobre o chat ativo |

### Movimento e barra lateral

| Configuração | Padrão | Descrição |
| --- | --- | --- |
| Taxa de quadros das animações (Beta) | Acompanhar tela | Limita a renderização de indicadores de status e da esfera 3D a 15, 24, 30, 45 ou 60 FPS no macOS |
| Feixe de luz na borda do editor ao trabalhar | Desativado | Feixe animado ao redor do editor durante a execução com 6 paletas e controle de velocidade |
| Halo de cota no editor | Desativado | Desenha a cota restante ao longo da borda do editor com opções de janela e tonalidade |
| Feixe de luz nas conversas ativas da barra lateral | Desativado | Efeito de varredura ou pulsação na borda de conversas ativas da barra lateral (âmbar ao aguardar aprovação) |
| Mostrar data de criação nos títulos da barra lateral (Beta) | Desativado | Adiciona um prefixo discreto `MM-DD` de data de criação sem alterar os títulos salvos |
| Grupo Em execução na barra lateral | Desativado | Fixa conversas ativas, subagentes e itens aguardando aprovação no topo da barra lateral |
| Conversas por projeto | `Padrão (6)` | Controla as conversas visíveis por projeto (`Padrão (6)`, `1-10` ou `Mostrar tudo`) |
| Contador de não lidas na barra de tarefas | Ativado | Exibe o contador `(N)` de não lidas no título da janela quando conversas em segundo plano terminam |
| Estrutura persistente / Manter Visão geral | Ativado | Mantém a navegação por turnos visível e preserva o estado do painel Visão geral entre conversas |
| Fixar Visão geral em janelas estreitas | Desativado | Mantém a Visão geral acoplada em janelas estreitas (também alternável pelo pino da Visão geral) |
| Barra de worktree e branches no editor (Beta) | Desativado | Exibe o caminho do espaço de trabalho e um seletor pesquisável de branches Git locais acima do editor |

### Estatísticas e chat

| Configuração | Padrão | Descrição |
| --- | --- | --- |
| Mesclar fontes externas de uso | CLI ativado / outros desativados | Mescla o uso da CLI `agy`; o Beta adiciona alternador independente da CLI, T3 Code ACP local e modelos de pré-verificação de segurança |
| Base de custo / Unidade de token / Moeda | Padrão / `K/M/B` / `USD` | Escolha tarifas padrão/promocionais, unidades compactas/chinesas e 16 moedas com câmbio atualizado |
| Anel de contexto / Velocidade e estatísticas | Ativado | Detalhamento de contexto e medidor de velocidade nos estilos semântico, discreto ou somente ícone |
| Indicador de cota no editor | Desativado | Exibe cota `Automático`, `5h`, `Semanal` ou anéis concêntricos `5h + Semanal` ao lado do anel de contexto |
| Progresso de tarefas / Cota na Visão geral | Ativado / Desativado | Esfera 3D (alternável individualmente), barra de progresso de 20 pontos, lista de etapas e cotas da conta/Codex |
| Estatísticas de subagentes / Duração do turno / Rodapé | Ativado / Ativado / Desativado | Uso por subagente, cabeçalhos de duração do turno (clique para ver ferramentas) e estatísticas no rodapé da resposta |
| Atualizações de etapa / Pesquisa e leitura em paralelo | Desativado / Desativado | Resumos breves de progresso recolhidos ao concluir; orientação opcional para agrupar leituras de arquivos |
| Expandir blocos de pensamento automaticamente (Beta) | Desativado | Mantém expandidos os blocos de pensamento da conversa principal respeitando o recolhimento manual |
| Recolher automaticamente cartões de ferramentas MCP (Beta) | Desativado | Recolhe cartões de ferramentas MCP finalizados (ou por padrão) sem ocultar cartões ativos, pendentes ou com falha |
| Pesquisa de texto completo no seletor nativo | Ativado | Pesquisa em corpos de mensagens, blocos de código e comandos de terminal dentro da busca nativa |
| Ramificação / Edição / Exportação / Menu de arquivos | Ativado | Ramificação de sessões, edição no local, exportação em Markdown, **Abrir com >** e análise de comandos `ssh` colados |
| Anexar automaticamente textos colados longos | Desativado | Converte texto simples acima do limite (`1K-8K` caracteres) em anexos `.txt` privados |
| Visualização do Office (Beta) | Desativado | Visualização offline de `.xlsx`, `.csv`, `.tsv` e `.docx` com busca, planilhas e estrutura |
| Visualização de HTML local (Beta) | Desativado | Abre arquivos `.html` / `.htm` locais no navegador integrado por meio de token aleatório de loopback |
| Arrastar pastas para a barra lateral | Ativado | Arraste pastas locais para a barra lateral para criar ou abrir projetos |

### Contas e proxy

| Configuração | Padrão | Descrição |
| --- | --- | --- |
| Ativar troca entre múltiplas contas | Desativado | Ativação manual com aviso de risco; seletor na barra lateral, opção para ocultar cota Claude/GPT e troca automática |
| Proxy de aplicativo (sem TUN) | Desativado | Proxy HTTP / SOCKS5 / HTTPS com detecção automática, verificação de conectividade, Forçar HTTP/1.1 e atalho direto |

### Sistema

| Configuração | Padrão | Descrição |
| --- | --- | --- |
| Reinício automático no macOS / App de inicialização direta | Ativado / Opcional | Reinicia automaticamente uma vez com flag de depuração na partida a frio ou cria um inicializador em `~/Applications` |
| Meta de contexto (Experimental) | `Padrão` | Escolha `Padrão`, `256K`, `500K` ou `1M` (`Padrão` mantém o comportamento do cliente inalterado) |
| Sincronização de uso entre dispositivos | Desativado | Agrega o uso via pasta compartilhada ou SSH (sem corpos de conversas) com exportação preservando privacidade |
| Sincronização WebDAV (Beta) | Desativado | Sincroniza configurações não sigilosas, temas CSS, dicionários personalizados e notas de conta sem enviar credenciais |
| Backup e redefinição de configurações | - | Exportar/importar configurações JSON portáteis (sem segredos) ou restaurar padrões |
| Canal de atualização | `Estável` | Alterne entre Estável e Beta em Sobre sem downgrade forçado |

### Avançado (Beta)

| Configuração | Padrão | Descrição |
| --- | --- | --- |
| Tradução de pensamento / atividade | Desativado | Traduz blocos de pensamento e resumos de etapas via mecanismo gratuito integrado ou modelo de IA personalizado; o Beta adiciona idioma de destino independente |
| Traduzir automaticamente títulos de novas conversas | Desativado | Traduz no local títulos gerados automaticamente em outros idiomas; o Beta adiciona prompt personalizado |
| Previsão de intenção no editor | Desativado | Sugestões inline de continuação com `Tab` em editores vazios e ociosos |
| Aprimorador de prompt no editor (Beta) | Desativado | Reescrita de rascunho no local com `Alt+Shift+E` (atalho personalizável) usando contexto do espaço de trabalho e restauração em um clique |
| Subagentes (Powertools) | Desativado | Delega tarefas do repositório local via MCP ao Codex local, Claude Code CLI (Beta) ou modelos personalizados |
| Provedores personalizados e seletor de modelos | - | Configure provedores OpenAI, OpenAI Responses, Anthropic e Gemini com seleção unificada em várias colunas |

### Variáveis de ambiente e caminhos

| Nome / Caminho | Descrição |
| --- | --- |
| `ANTIGRAVITY_USER_DATA_DIR` | Diretório personalizado de dados de usuário do Antigravity para perfis isolados |
| `ANTIGRAVITY_CLI_DATA_DIR` | Diretório personalizado de dados da CLI `agy` (padrão `~/.gemini/antigravity-cli`) |
| `ANTIGRAVITY_CDP_PORT_FILE` | Caminho explícito para `DevToolsActivePort` (também respeita `AGY_BROWSER_ACTIVE_PORT_FILE`) |
| `~/.gemini/config/plugins/agy-powertools/` | Arquivos instalados do plugin e scripts de tempo de execução |
| `~/.gemini/antigravity/plugin_data/agy-powertools/` | Configurações salvas, metadados de contas, histórico de cotas e cache de preços |

</details>

---

## Extensões da comunidade

As extensões abaixo são mantidas e publicadas de forma independente por autores da comunidade e não acompanham os lançamentos oficiais do Powertools. Elas funcionam junto ao Powertools respeitando limites documentados; instalação, compatibilidade e relatos de problemas pertencem ao repositório de cada projeto. Revise o código de terceiros antes de instalar.

- **[agy-supplier-models](https://github.com/holoiallo/agy-supplier-models)** (por [`@holoiallo`](https://github.com/holoiallo), [Releases](https://github.com/holoiallo/agy-supplier-models/releases)): Reaproveita as configurações de provedores personalizados do Powertools para expor modelos de terceiros no seletor nativo de modelos para o chat principal e chamadas de ferramentas.
- **[agy-colab-panel](https://github.com/cyscjl/agy-colab-panel)** (por [`@cyscjl`](https://github.com/cyscjl), [Releases](https://github.com/cyscjl/agy-colab-panel/releases)): Exibe o saldo de CU do Google Colab e o uso de RAM/GPU dentro do Antigravity com suporte a keep-alive e fila automática.
- **[agy-powertools-mods-windows-tray](https://github.com/Arcueid77/agy-powertools-mods-windows-tray)** (por [`@Arcueid77`](https://github.com/Arcueid77), [Releases](https://github.com/Arcueid77/agy-powertools-mods-windows-tray/releases)): Utilitário opcional de bandeja do sistema para Windows x64 que oculta janelas minimizadas do Antigravity e as restaura sob demanda.
- **[agy-powertools-mods-agent-commander](https://github.com/buguoshixc/agent-commander)** (por [`@buguoshixc`](https://github.com/buguoshixc), [Releases](https://github.com/buguoshixc/agent-commander/releases)): Conecta agentes de código ACP/CLI locais (DSH, Qoder Desktop/CLI, OpenCode, Gemini CLI) aos subagentes do Powertools e ao MCP oficial.

**Criar uma extensão complementar**: Consulte o [Guia de criação de plugins complementares](COMPANION_PLUGINS.md). Novas extensões devem seguir a convenção de diretório e identificador `agy-powertools-mods-<slug>`, ser instaladas lado a lado em `~/.gemini/config/plugins/` sem modificar arquivos do Powertools, marcar raízes DOM injetadas com `data-agy-ext-root` e ler variáveis CSS de tema compartilhadas e metadados de provedores em modo somente leitura. Abra um pull request adicionando sua entrada em `plugins/registry.json` para aparecer no diretório das Configurações.

---

## Registro de alterações

### v2.20.31

**Correções**
- **ai** Corrigidas a previsão de intenção e a melhoria de prompt que não retornavam nada quando o serviço de IA só aceita streaming, ou com alguns modelos que pensam primeiro (#952, PR #953)
- **privacy** Corrigidos os cookies e alguns tokens de login em solicitações coladas que não eram ocultados antes do envio ao serviço de IA (#955, PR #956)

### v2.20.30

**Correções**
- **subagents** Corrigido o número de subtarefas abaixo do real na barra lateral enquanto membros do Swarm aguardam tarefas em segundo plano (PR #948)
- **subagents** Corrigido o painel do subagente Codex que mostrava o mesmo texto duas vezes após uma chamada de ferramenta (#945, PR #946)
- **requests** Corrigida a tabela de solicitações que exigia rolagem horizontal em janelas estreitas (#950)
- **files** Corrigida a prévia de CSV que colocava o restante do arquivo em uma única célula quando uma célula contém aspas (PR #944)

### v2.20.29

**Novidades**
- **plugins** Mobile Web (usar o Antigravity do computador pelo navegador do celular) e ZMemory (memória do projeto em Markdown) adicionados ao diretório de plugins complementares (PR #863, PR #931)

**Correções**
- **context** Corrigidas as categorias de contexto ausentes e a velocidade que podia ficar em uma solicitação antiga ao ver uma conversa de outro computador (#936)
- **sidebar** Corrigido o cartão do próprio Antigravity que aparecia por um instante atrás do cartão da barra lateral (#938)
- **requests** Corrigidos os textos sobrepostos na tabela de solicitações em alguns idiomas (#939, PR #940)
- **files** Corrigida a prévia de CSV que separava colunas incorretamente quando uma célula tinha quebras de linha (PR #935)

<details>
<summary>v2.20.28 / v2.20.0</summary>

### v2.20.28

**Novidades**
- **plugins** Family Usage adicionado ao diretório de plugins complementares. Ele reúne o uso dos dispositivos de um grupo familiar (PR #925)

**Correções**
- **accounts** Corrigida a troca automática de conta que não acontecia após a contagem, sem explicação, quando outras conversas estavam em execução. Agora ela informa que está aguardando e troca quando elas terminam
- **accounts** A troca automática considera a cota de 5 horas, a semanal e o plano, em vez de escolher uma conta com pouca cota semanal só porque a de 5 horas é um pouco maior
- **proxy** Corrigido um único tempo limite de conexão do proxy que encerrava a tarefa de um subagente. Agora a etapa é repetida automaticamente (#914)
- **files** Corrigida a janela do editor que às vezes ficava oculta no Windows ao abrir um arquivo no VS Code ou em outro editor (#927, PR #932)
- **wsl** Corrigida a opção de abrir a pasta de um arquivo, que no WSL sempre abria Documentos (#929)
- **macos** Corrigidas as reinicializações automáticas no macOS e no Linux que às vezes fechavam uma janela recém-aberta (#934)

### v2.20.27

**Correções**
- **update** Corrigidas as atualizações no aplicativo que falhavam no Windows e voltavam à versão antiga quando outro programa usa a pasta do plugin. Se a atualização para esta versão também falhar, instale-a manualmente uma vez (#910)
- **accounts** Corrigida a troca automática de conta que às vezes não ocorria quando a mensagem de cota esgotada não está em inglês
- **subagents** Corrigido o tamanho de contexto pequeno demais do Kimi K3, GLM-5.4, MiniMax M4 e Qwen4, que também podia compactar a conversa cedo demais (#912)
- **subagents** Corrigida a lista de modelos de subagentes de um plugin complementar que não carregava quando ele demora a iniciar (#909)

### v2.20.26

**Novidades**
- **plugins** Adicionado o Token Stats, que detalha o uso de tokens, à lista de plugins complementares (PR #895)

**Correções**
- **overview** Corrigida uma área invisível, mas clicável, que ficava à direita após recolher a visão geral fixada com o atalho ou o botão (PR #889)
- **overview** Corrigida a troca constante de posição dos cartões ao usar um plugin complementar que também adiciona cartões à visão geral (PR #887)
- **quota** Corrigida a estimativa da cota semanal que podia permanecer em `-` após o uso em outro dispositivo (#896)
- **wsl** Corrigido o desaparecimento repetido do contexto e da velocidade na janela do Windows quando outro computador se conecta ao WSL por SSH, ou quando a versão Linux do Antigravity é executada no WSL (#897)
- **files** O motivo é informado quando um arquivo do Office fora da pasta do projeto atual não pode ser pré-visualizado (#829)

### v2.20.25

**Correções**
- **subagents** Correção dos subagentes concluídos que continuavam esperando, ou esgotavam o tempo e perdiam o resultado, porque um programa iniciado por eles ainda estava em execução
- **sidebar** Correção da alteração do número de conversas por projeto na barra lateral, que não tinha efeito no Antigravity 2.43 e posteriores (PR #880)

### v2.20.24

**Correções**
- **quota** Correção das estimativas de cota que ainda podiam ficar muito altas após o início de um novo ciclo ou a restauração da cota no meio do ciclo (#885)
- **updates** Correção do download de atualizações por proxy em algumas versões do Node.js. Se a atualização para esta versão ainda falhar, desative o proxy e tente novamente, ou instale manualmente (#886)
- **proxy** Correção da conexão por proxy com endereços HTTPS informados como endereço IP (#874, PR #876)
- **subagents** Correção dos subagentes do Codex que exibiam o uso total de uma execução como uso do contexto, podendo mostrar 100% por engano (#871)

### v2.20.23

**Correções**
- **quota** Correção das estimativas de cota muito altas ou exibidas como `-` depois que a cota é restaurada no meio do ciclo, como na redefinição de Natal (#862, #865)
- **quota** Correção das estimativas altas demais quando a cota é descontada com alguns minutos de atraso e era confundida com uso em outro dispositivo (#857)
- **compatibility** Correção do plugin que não aparecia e informava uma incompatibilidade falsa ao iniciar em computadores mais lentos (#858)
- **fonts** Correção de um possível travamento ao arrastar a barra de rolagem da lista de fontes (#838)
- **remote-control** Redução dos travamentos ao carregar mensagens antigas em conversas de outros dispositivos (#845)
- **progress** Correção da lista de tarefas antiga e inacabada que continuava visível após o fim das respostas seguintes (#864)
- **sync** Redução do tráfego da pasta de sincronização; históricos grandes são sincronizados com menos frequência (#850)

### v2.20.22

**Correções**
- **fonts** Correção do travamento do aplicativo ao abrir a lista de fontes quando há muitas fontes instaladas (#838, PR #848)
- **remote-control** Correção das conversas de outros dispositivos que ficavam carregando e das mensagens antigas que muitas vezes não carregavam (#845, PR #849)

### v2.20.21

**Correções**
- **accounts** Corrige a troca automática de conta que não era acionada quando a cota acabava, mas um pequeno saldo ainda era exibido. Agora são encontradas contas candidatas para Orchestrator (Neon / Carbon) e modelos de provedores personalizados, e contas sem o modelo atual são ignoradas (#833)
- **auto-allow** Corrige a permissão automática de solicitações que não funcionava quando o Antigravity usa a própria interface em outro idioma que não o inglês (#840)
- **providers** Corrige a rejeição de solicitações ao CommandCode por falta do identificador de sessão (#839)
- **updates** Adia as atualizações automáticas enquanto houver subagentes externos em execução, para não interromper o trabalho deles (PR #844)
- **install** Corrige falhas de instalação e atualização quando `.gemini` está em uma unidade exFAT (#843)
- **git** Corrige branches com o mesmo nome de uma tag, que apareciam de forma errada na lista da caixa de entrada e não podiam ser selecionados (PR #834)

### v2.20.20

**Correções**
- **prompt-enhance** O aprimoramento de prompts não remove mais referências `@arquivo` nem comandos de barra. Perguntas continuam sendo perguntas e não viram pedidos de alteração de código
- **overview** Correção do painel de visão geral que sumia ao mover a janela entre telas com escalas diferentes (PR #832)
- **proxy** Correção de proxies somente com senha, que perdiam a senha e não conectavam após reiniciar pelo aplicativo (PR #827)
- **subagents** Correção da reativação da conversa original quando outra conversa já havia assumido a espera por um subagente externo (#828)

### v2.20.19

**Correções**
- **translate** Correção da retradução completa dos blocos de raciocínio após o término. Os parágrafos já traduzidos são mantidos e apenas os que faltam são traduzidos (#822)
- **remote-control** Correção da ausência de contexto, velocidade e uso em conversas longas do Remote Control. Em conversas extremamente longas, eles ainda podem não aparecer (PR #810)

### v2.20.18

**Correções**
- **compat** Adaptação à nova estrutura de linhas de configuração do Antigravity 2.43.0, corrigindo o bloqueio de compatibilidade que impedia o carregamento do plugin após a atualização (#817, #819, PR #812)
- **i18n** Suporte à interface multilíngue oficial do Antigravity 2.42+ / 2.43.0 para estilos de grupos na barra lateral, menu de contexto, cópia apenas da resposta final, detecção de estado em tempo real e rótulos de duração em turco (PR #821)

### v2.20.17

**Correções**
- **overview** Mantém estável a janela semanal ativa durante a atualização de cota para evitar que a página Visão geral pisque entre o uso de hoje e o da semana inteira

### v2.20.16

**Novidades**
- **plugins** Adicionados Project Style (gradientes, ícones e selos por projeto, PR #791) e Command Hang Guard (limita o tempo de notificação de comandos em segundo plano para evitar travamentos silenciosos, PR #808) ao diretório de extensões da comunidade

**Correções**
- **settings** Mecanismo de tradução e idioma de destino unificados no topo da seção Tradução, removendo seletores duplicados dos três subpainéis e ocultando o painel vazio de títulos fora do modo IA (#807)
- **quota** Corrigido o cálculo do início do ciclo semanal de cota quando o horário de reinício oscila levemente dentro do mesmo ciclo
- **accounts** Suporte ao formato unificado de tokens de login do Antigravity 2.40 para troca de contas e leitura de cota em Remote-SSH (#655)
- **sidebar** Suprimidos estados de execução residuais de conversas encerradas e subagentes parados para evitar que animações e selos da barra lateral fiquem presos (PR #792)
- **sidebar** Reaplicação automática do limite de conversas visíveis por projeto quando a barra lateral monta após a inicialização (#800, PR #804)
- **providers** Aumentado o limite de tamanho da chave de API de provedores personalizados de 512 para 8192 caracteres, com aviso ao ignorar registros inválidos (#801, PR #802)
- **intent** Aumentado o orçamento de tokens de saída para modelos de raciocínio Gemini na previsão de entrada, evitando sugestões vazias (#795, PR #796)
- **macos** Detecção de pacotes Antigravity.app renomeados ou reempacotados pelo identificador do aplicativo em vez de apenas pelo nome do arquivo (PR #786)

### v2.20.15

**Correções**
- **codex** Corrigida a exibição de `(+0 -0)` nas edições de arquivos do subagente Codex recuperando a contagem real de linhas e o diff dos registros locais da sessão, exibindo o tipo de operação quando a contagem não estiver disponível

### v2.20.14

**Novidades**
- **remote-control** Telemetria em tempo real para conversas Remote Control (`rc~`) em janela única sem configurar SSH: anel de contexto, velocidade, TTFT, detalhes de turno, progresso e estatísticas de subagentes (#777)
- **subagents** Exibir subagentes externos ativos ou aguardando resposta na barra superior de linha única do campo de entrada, com clique direto para a saída ao vivo e integração ao feixe luminoso (#772, #778)
- **context** Adicionada a opção 400K na configuração Alvo de contexto e no seletor por conversa (#780)
- **providers** Enviar cabeçalhos de sessão isolados nas requisições do OpenCode Go para evitar bloqueios de limite do provedor (#527, #783)

**Correções**
- **remote-control** Corrigido o comportamento do feixe lateral, feixe do campo de entrada, prévia ao passar o cursor, pré-carregamento, ramificação e rascunhos em IDs Remote Control (`rc~`) com til (PR #776)
- **sidebar** Otimizado o custo de renderização e o cache de estado do feixe lateral e do grupo de monitoramento para reduzir significativamente o uso de CPU e GPU (#785)
- **install** Permitir instalação e atualização no Windows quando o perfil do usuário é uma junção de diretório apontando para uma pasta real não ASCII (#779)
- **wsl** Corrigida a detecção da porta de depuração no WSL2 quando o nome de usuário do Windows contém caracteres não ASCII (PR #781)
- **i18n** Corrigidas as traduções estáticas de "Message from parent agent" em todos os 13 idiomas (#784)

### v2.20.13

**Correções**
- **models** Unificados os nomes antigos "Gemini 4 X" e atuais "Gemini X" em um único modelo no Resumo, Solicitações, Preços e filtros (#771, PR #775)

### v2.20.12

**Novidades**
- **sidebar** Adicionada opção de diálogo de confirmação antes de arquivar conversas ou projetos (desativada por padrão, com foco inicial em Cancelar) (PR #768)
- **plugins** Adicionado Delete Guard (proteção em duas camadas contra exclusão acidental no modo Turbo, atualmente Windows x64) ao diretório de extensões da comunidade (PR #773)

**Correções**
- **pricing** Suporte ao novo formato de tabela da página de preços do Google AI Studio para corrigir a atualização de preços oficiais na versão Stable (PR #765)
- **webdav** Corrigido o salvamento de senhas WebDAV no WSL para usar corretamente o Gerenciador de Credenciais do Windows (#767, PR #769)

### v2.20.11

**Correções**
- **pricing** Suporte a nomes de exibição Gemini sem "4" do Antigravity 2.42.0 e preço-base oficial integrado para Gemini Helium, corrigindo custos vazios e cálculos de cota travados (#763, PR #762)
- **routing** Reconhecimento dos nomes Gemini sem "4" junto aos modelos de resposta correspondentes sem falsos alertas de família cruzada (#761, PR #762)
- **accounts** Aplicação da mesma correspondência às travas de contas gratuitas e verificação de modelos suportados (PR #762)
- **hooks** Desativação automática do hook de despertar quando os subagentes externos estão desativados, evitando abrir processos Node extras em chamadas MCP comuns (#757)
- **i18n** Compatibilidade com os rótulos oficiais multilíngues de tempo de trabalho e ocultação do subtítulo do computador local na barra lateral do Antigravity 2.42.0

### v2.20.10

**Novidades**
- **sidebar** Adicionada opção (desativada por padrão) para ocultar o sufixo "This computer" nos projetos e conversas locais da barra lateral esquerda, ampliando o espaço para os títulos (PR #755)
- **plugins** Adicionado o Auto Skill (registro de aprendizados e gestão progressiva de Skills) ao diretório de extensões complementares da comunidade (PR #727)

**Correções**
- **linux** Suporte à renomeação do executável e do atalho no Linux para `antigravity-app` no Antigravity 2.42.0, mantendo a detecção e a recuperação de inicialização (#747, PR #754)
- **preview** Corrigida falha na pré-visualização de documentos Office quando atributos entre aspas contêm o caractere `>` sem escape (PR #730)
- **wsl** Corrigida a leitura de montagens de unidade no WSL quando não há delimitador de opções após a raiz da unidade (PR #737)
- **update** Corrigida a comparação de versões que tratava strings inválidas como ordenação válida (PR #736)

### v2.20.9

**Novos recursos**
- **i18n** Aumentar o limite do dicionário de tradução personalizado para 5000 entradas e registrar aviso quando houver truncamento (#708, PR #711)
- **plugins** Adicionar Chat Images (mural de imagens e arquivos da conversa com visualização e salto para a mensagem) ao diretório de extensões da comunidade (PR #703)

**Correções**
- **compat** Exibir um cartão de aviso flutuante no canto inferior direito da janela principal quando uma atualização quebrar a compatibilidade, com verificação, instalação em um clique e diagnóstico recolhível (#704, PR #710)
- **update** Delegar a recuperação de falhas do serviço gerenciado pelo host para um processo separado com espera progressiva e limite de tentativas, evitando reinícios repetidos ou estados antigos de reversão (#693, PR #695)
- **windows** Suportar elevação de administrador sob demanda ao reiniciar um cliente Antigravity em execução elevada (#706, PR #707)
- **native** Usar sempre leitura em partes quando a leitura local de recursos falhar, expor a acessibilidade da porta de depuração no diagnóstico e ignorar proxies de ambiente vazados em chamadas locais (#649)
- **accounts** Recorrer à leitura de bytes brutos no chaveiro do Linux quando a decodificação UTF-8 falhar ao ler credenciais (#701, PR #705)
- **accounts** Informar os grupos de cota da conta ao verificar suporte a modelos para evitar erros de elegibilidade entre grupos (PR #700)
- **ui** Detectar painéis de extensões complementares na barra auxiliar direita e excluí-los da alternância entre abas vizinhas para evitar sobreposição (#691, PR #696)
- **composer** Permitir anexar automaticamente texto colado de até 1 MB como arquivo `.txt` em janelas SSH remotas (#713, PR #716)
- **proxy** Suportar padrões com múltiplos curingas `*.` e domínios com ponto inicial nas regras de exceção de proxy (PR #699)
- **plugins** Separar o uso de contexto do último turno do total acumulado da sessão para extensões complementares (#697, PR #698)

### v2.20.8

**Novos recursos**
- **ui** Exibe estatísticas por turno (duração, tokens e velocidade) na parte inferior das respostas nas conversas laterais `/btw` (PR #628)

**Correções**
- **update** Permite que o serviço em segundo plano busque e instale atualizações compatíveis da mesma versão principal quando uma atualização do cliente quebra a interface, com espera para limite de taxa e proteção contra loop após reversão (PR #667)
- **ui** Evita que o painel lateral de visão geral abra automaticamente ao alternar janelas estreitas ou divididas (#654, PR #664)
- **sidebar** Corrige a falha ao aplicar o limite de conversas por projeto e ao localizar a barra lateral em interfaces traduzidas, redefinindo grupos expandidos quando o limite muda (#671, PR #674)
- **ssh** Busca recursos da interface em blocos via SSH e WSL2 preservando o erro original, e agrupa solicitações remotas concorrentes de uso com tempos limite menores (#636, #672, PR #686)
- **wsl** Abre corretamente caminhos do WSL2 no Explorador do Windows ao usar "Mostrar na pasta" (#650)
- **windows** Examina atalhos na Área de Trabalho redirecionada, pastas públicas e Inicializar, restaura apenas os parâmetros adicionados pelo Powertools e corrige automaticamente o ambiente de ativação dos subagentes (#547, PR #629, PR #690)
- **macos** Evita classificar incorretamente janelas locais que herdam variáveis SSH do terminal como sessões SSH remotas (PR #663)
- **subagents** Restaura a nova tentativa automática do campo de limite de tokens de saída para provedores compatíveis com OpenAI quando não configurado explicitamente (#680, PR #683)
- **translation** Cancela imediatamente as requisições paralelas restantes quando um lote de tradução por IA falha e conta corretamente todas as letras Unicode em títulos em tailandês, árabe e grego (#681, PR #684)
- **sync** Corrige a filtragem de diretórios ACP externos personalizados na sincronização multidispositivo, o reinício de espera na atualização manual, condições de corrida no encerramento e falhas de limpeza no Windows (#682, PR #685)
- **i18n** Esclarece rótulos chineses ambíguos nos menus de worktree e conversa, aprimora os textos em inglês e corrige textos de fallback e plurais (PR #641, PR #642)
- **perf** Libera nós de cronômetro desconectados e agrupa atualizações frequentes da área de chat para reduzir travamentos e aumento de memória em conversas longas (#678)

### v2.20.7

**Correções**
- **native** Compatibilidade com Antigravity 2.41.0 e 2.41.1, corrigindo falhas nas dicas flutuantes e na lista de conversas da barra lateral que impediam a interface do plugin de carregar (#648, #660, PR #651, PR #653)
- **stability** Interrompe a reinjeção repetida do script de interface após um erro de compatibilidade, evitando crescimento contínuo de memória e travamentos do cliente (#661, PR #662)
- **perf** Pausa a borda luminosa do campo de entrada quando recolhido, fora da tela ou sem foco, e respeita a taxa de quadros configurada para reduzir o uso de GPU (#625)

### v2.20.6

**Novos recursos**
- **update** Permite atualizar o plugin por variável de ambiente quando `~/.gemini` é um repositório Git de dotfiles (#607, #616)

**Correções**
- **ui** Evita que tis simples nas respostas (como faixas numéricas) apareçam riscados, mantendo o tachado padrão com til duplo (#618)
- **perf** Evita reescritas completas repetidas do cache de uso e das amostras de cota durante a inatividade (#617)
- **composer** Converte arquivos locais de texto, código e log colados em referências de caminho como no arrastar e soltar nativo (#597)
- **translation** Isola o texto original na tradução do raciocínio e descarta saídas desviadas para evitar poluir o cache (#604, #610)
- **subagents** Permite escolher o nível de raciocínio persistent no GPT-6.3 Astra e o reconhece na detecção leve automática (#605, #613)
- **i18n** Aplica o dicionário personalizado (`custom-i18n.json`) às saudações e sugestões da tela inicial (#614)
- **windows** Corrige a detecção de processos quando o nome de usuário do Windows contém caracteres não ASCII ou parênteses (#606, #615)
- **privacy** Mascara cabeçalhos de autenticação Basic e chaves secretas de acesso (#570, #571)

### v2.20.5

**Correções**
- **accounts** Contas e notas são preservadas se a lista de contas não puder ser lida (#581, #600)
- **native** Corrigidas reconexões contínuas em janelas abertas por muito tempo (#572)
- **macOS / Linux** Corrigidas falhas de ativação em segundo plano e janelas inesperadas após atualizações no macOS e Linux (#584)
- **update** Desativar as verificações cancela instalações automáticas pendentes. As preferências são sincronizadas entre janelas e há menos avisos falsos de falha (#582)
- **composer** A edição de mensagens anteriores mantém referências a arquivos e quebras de linha sem sobrescrever rascunhos se o reenvio falhar (#579)
- **progress** Ferramentas paralelas em execução continuam visíveis e os erros e tarefas do turno anterior são removidos (#576)
- **usage** Incluídas sessões das novas versões do Orca e corrigidos nomes de modelos e detalhes de uso anteriores (#583, #598, #599)
- **translation** Traduções pendentes não voltam a preencher o cache depois da limpeza (#578)
- **ui** Os números do rodapé ficam estáveis, a barra lateral segue a cor do tema e as estatísticas usam o tamanho de texto do menu nativo (#569, #596, #601)

### v2.20.4

**Correções**
- **native** Compatibilidade com o Antigravity 2.40.0. Depois de atualizar, a interface do plugin volta a aparecer em vez de ficar esperando a janela do Antigravity (#573, PR #591)

### v2.20.3

**Correções**
- **codex** O Codex da Microsoft Store não aparece mais como não instalado quando a detecção demora demais (#568)
- **update** As atualizações pelo app não falham mais sempre com o aviso de que já há uma atualização em andamento (#475)

### v2.20.2

**Correções**
- **macos** As chamadas de ferramentas MCP não são mais todas bloqueadas após instalar no macOS (#554, PR #562)
- **ui** O botão do modo de voz não continua mais visível quando a opção para ocultá-lo está ativada (#559, PR #560)
- **subagents** Removida a borda azul quadrada ao focar o campo de entrada da barra lateral de subagentes (#553)
- **launcher** O aviso de inicialização agora mostra o motivo real, que o Powertools não foi carregado com o Antigravity desta vez, em vez de falar em atualização (#547)
- **ssh** No SSH, um Node remoto com suporte às estatísticas é preferido e, se for antigo demais, as estatísticas da sessão pedem Node.js 22.13 ou mais recente (#539)
- **outline** Os pontos de navegação da Visão geral e da barra lateral não ficam mais fora do lugar em conversas com edições inline ou reversões (#561)
- **quota** A estimativa de 100% da cota semanal não sai mais baixa demais quando há muitas amostras (#548)
- **subagents** Subagentes externos limitam as novas tentativas em compactação de contexto e chamadas de ferramenta malformadas, e a conversa principal continua sendo avisada se o host MCP fechar inesperadamente (PR #543, PR #556)

### v2.20.1

**Correções**
- **settings** As configurações salvas não voltam mais ao padrão quando o arquivo não pode ser lido na inicialização, e a velocidade média não aparece mais maior que a máxima (#534)
- **translate** A tradução por IA personalizada não responde mais a resumos de etapas e comandos como instruções, não registra traduções vazias do raciocínio como bem-sucedidas e traduz blocos de raciocínio tardios e perguntas paralelas (`/btw`) (#523, #524, #525, #508)
- **perf** Corrigido o uso alto e ocasional de CPU em segundo plano com a tradução automática de títulos de novas conversas (#491)
- **update** Atualizações interrompidas dentro do app se recuperam sozinhas, e depois é verificado se a nova versão está realmente em uso (#477)
- **edit** Enter e Esc voltam a funcionar ao editar mensagens no lugar, e a caixa de entrada não fica mais presa em uma mensagem antiga (PR #538)
- **sidebar** O nome do projeto não se repete mais nos títulos ao agrupar por projeto no Antigravity 2.39, e o submenu da lista de monitoramento não fecha mais antes da hora (#537, PR #484)
- **ui** Corrigidas as dicas desalinhadas dos pontos do sumário e os anéis ou mudanças de título que ficavam após desativar opções da interface (#530, PR #533, PR #502)
- **i18n** Os menus de contexto do sistema do Antigravity 2.39 agora são traduzidos, e os textos restantes da tela inicial em chinês tradicional foram concluídos (PR #486, #497)
- **subagents** Corrigidos o aviso que não chegava à conversa principal ao terminar um subagente externo, trabalhos presos em execução após uma falha do host e permissões de continuação não limitadas à conversa atual; a janela de 1M do DeepSeek V4 é reconhecida (#540, #496, #479, PR #483)
- **progress** Corrigidos o tempo de ferramentas em paralelo e os selos duplicados na visão geral (PR #513)
- **wsl** Corrigido o aviso repetido de reinício no WSL2 quando appendWindowsPath está como false (#518)
- **macos** Corrigida a cópia de arquivos cujo caminho contém caracteres não ASCII ou espaços (#507)
- **accounts** O motivo específico aparece quando a troca de conta falha, e falhas de conexão na inicialização ou de atualização de cota no Antigravity 2.39 se recuperam sozinhas (PR #482, #478)

### v2.20.0

**Novidades**
- **stable** Consolida `v2.20.0-beta.1` a `beta.23` no canal Estável: compatibilidade e cotas do Antigravity 2.39.0, backend local Claude Code CLI com despertar automático nativo (#437), detecção externa de ACP com atribuição por conta, barra de branches Git, prévias offline de Office e HTML local, gerenciador CSS multi-tema, sincronização WebDAV, aprimorador de prompts, linha de ritmo semanal de 7 dias, comparação de variantes de roteamento, ocultação de privacidade (PR #433) e catálogo de extensões com Agent Commander ACP Bridge (PR #466)
- **i18n** Alternador independente para localizar a interface nativa do Antigravity e mantê-la em inglês quando desejado (#470, PR #471)
- **ui** Ajuste de espessura do feixe luminoso na borda do editor durante a execução (PR #445)
- **subagents** Resultados de subagentes externos agora incluem o uso de contexto em tempo real (PR #426)

**Correções**
- **perf** Reduz a sobrecarga de tradução durante respostas em streaming e pausa a observação em segundo plano quando a interface nativa está em inglês (#452)
- **update** Corrige falhas de atualização no Windows em caminhos de usuário não ASCII (#454, PR #456) e tenta novamente em bloqueios temporários de backup (#461)
- **subagents** Recuperação automática quando modelos de raciocínio atingem o limite de tamanho na compactação de contexto (#472, PR #473)
- **sidebar** Preserva a ordem do grupo em execução e corrige itens perdidos ao manter lidos (PR #450)
- **ui** Alinha o selo `[Tab]` e o botão de atualizar (PR #451), uniformiza a fonte de Modelo real e melhora a correspondência de Markdown na previsão de intenção (#458)
- **sidecar** Adiciona carimbos de data/hora aos registros de status (#453), evita alterar atalhos quando desativado e inclui aviso da FAQ na troca automática de conta (#444)
- **ssh** Aumenta o intervalo após falha de autenticação SSH para 5 minutos com orientação mais clara para chaves sem senha (#463)

</details>

<details>
<summary>Histórico Beta do v2.20.0 (v2.20.0-beta.1 - v2.20.0-beta.23)</summary>

- **v2.20.0-beta.22 - beta.23**: Compatibilidade e cotas do Antigravity 2.39.0, tela inicial em 13 idiomas (#443), opção de ocultar o botão de voz (#447) e tradução de novos chats fixados (#420, #449).
- **v2.20.0-beta.20 - beta.21**: Despertar nativo de subagentes (#437), bloqueio de modelo (#422), detecção unificada de ACP externo, privacidade de contas (PR #433), fallback de atualizações (#430) e melhorias de desempenho, explorador e reinício no macOS (#427, #432, #442).
- **v2.20.0-beta.16 - beta.19**: Limite de contexto por sessão (#417), protocolo de adaptadores (#406), uso do Orca ACP (PR #413), comparativo de variantes (#392, PR #402), atualização inline de sugestões (PR #404) e melhorias no atualizador Windows, proxy, barra lateral e SSH (#398, #399, #416, PR #418).
- **v2.20.0-beta.15**: Lançador batch estático nas atualizações do Windows para reduzir falsos positivos de antivírus (#382, #396); correções de desinstalação com pasta bloqueada e **Abrir com** (#394); menos CPU ociosa na tradução de títulos (#388), transferências em blocos (#387), tooltips de contorno restauradas (#390), contagens regressivas rápidas, ocultação da cota Claude / GPT (#393) e rastreamento de variantes de roteamento em 13 idiomas (PR #391).
- **v2.20.0-beta.14**: Relatórios de etapa, busca paralela e limite de contexto desativados por padrão em novas instalações; adicionados Claude Code CLI local (PR #372), barra Git (PR #380), T3 Code ACP (PR #335), snapshots offline de cota (#375), diretório de complementos e exportação em Markdown (#336, PR #343, #367, #373).
- **v2.20.0-beta.13**: Adicionados Fase 1 da sincronização WebDAV para configurações não sigilosas, temas, dicionários e notas de conta (PR #331), seletor unificado em várias colunas de modelo e raciocínio, acompanhamento opcional de pré-verificação de segurança (#332), prompts personalizados de tradução de títulos (PR #329) e saudações iniciais nos 13 idiomas (PR #333); adaptação ao layout da barra lateral do Antigravity v2.38.0 e botão de recuperação do Sidecar (#338, #341, #351, #360).
- **v2.20.0-beta.12**: Melhorado o isolamento do processo de atualização a quente no Windows com reversão automática em interrupções (#319); sondagens de credenciais no Windows movidas para fora da thread principal (#318); reduzido o tráfego ocioso de sincronização SSH (#324); adicionados selos opcionais de cota local do Codex na Visão geral (#316); atualizado o monitoramento da barra lateral com tamanho nativo, opção de manter lidos e sublinhas `/btw` (#315, #317, #321); adicionada a predefinição de tema CSS `pixel-mascots` (#322).
- **v2.20.0-beta.11**: Reforçada a verificação da conta ativa e adiada a troca no macOS até o encerramento (PR #300); grupo de monitoramento da barra lateral conectado aos menus de contexto nativos (PR #302); adicionadas flags de imagem e modo efêmero para subagentes Codex (#307); melhoradas a previsão em conversas longas (#306) e a tradução de títulos (#304).
- **v2.20.0-beta.10**: Corrigidas divergências de estilo no modo escuro dos temas CSS integrados (#298); alinhadas as visualizações de múltiplas contas com o e-mail ativo de login com avisos de divergência (PR #296); adicionadas detecção somente leitura de travamento de stream e avisos de 90 segundos de silêncio (#297); corrigido recorte de popovers sem moldura no Linux X11 (PR #236).
- **v2.20.0-beta.9**: Adicionados marcadores locais de referência de ritmo de 7 dias para cota semanal (#285); adicionada exportação de sessão em Markdown em um clique (#282); adicionados atalhos personalizáveis para aprimoramento de prompt (#292); adicionadas camadas de velocidade do Codex (PR #295); preservada a estrutura nativa da conversa em janelas estreitas (#280).
- **v2.20.0-beta.8**: Expandidos os popovers de contexto e velocidade do editor com subcategorias recolhíveis, percentis de TTFT e resumos de tentativas (#264); adicionados filtragem cruzada na Visão geral, links de detalhamento e cartões de distribuição lado a lado (#275).
- **v2.20.0-beta.7**: Separada a tradução de resumos de atividade em uma opção própria (#271); reforçados o cache de tradução e a visualização do original ao passar o ponteiro (#266 - #270); melhorados o pool de proxy, o tratamento de colagem grande da área de transferência (1-32 MiB, PR #265), gravações de cache de análise e acompanhamento em segundo plano de `/btw`.
- **v2.20.0-beta.6**: Corrigida a detecção falsa de SSH remoto em janelas locais na Visualização do Office, Visualização de HTML e aprimoramento de prompt (PR #251); adicionado filtro de grupo de cota para troca automática (#250); adicionada trilha de perímetro completo ao halo de cota do editor (#254).
- **v2.20.0-beta.5**: Melhorado o desempenho da visualização do Office em planilhas e documentos grandes (#245); adicionados análise incremental de logs, percentis de TTFT e opção de pool compartilhado de cota na sincronização entre dispositivos (#234, #237, PR #239).
- **v2.20.0-beta.4**: Atualizada a seleção de modelos de subagentes para um seletor de raciocínio em 3 colunas (#228); adicionados visualização local de HTML no navegador integrado (#233), minigráficos de acertos de cache (PR #230), idioma de destino separado para tradução (PR #221) e limites de FPS de animação no macOS (PR #226).
- **v2.20.0-beta.3**: Arquivos locais colados acima de 20 MB convertidos em menções nativas (PR #211); adicionados expansão automática de blocos de pensamento, recolhimento automático de cartões de ferramentas MCP (#218) e prefixos de data de criação na barra lateral (PR #216).
- **v2.20.0-beta.2**: Rotuladas origens de uso `App` vs `CLI` (#208); adicionado fallback manual de código OAuth no login de conta (#195); adicionados aprimorador de prompt no editor (PR #196) e visualização offline do Office (PR #164).
- **v2.20.0-beta.1**: Introduzido o gerenciador de vários temas CSS personalizados com as predefinições Default, Warm paper e Morandi mineral, arquivos por tema e redefinição de predefinição.

</details>

<details>
<summary>Lançamentos Estáveis anteriores (v2.10.0 - v2.19.5)</summary>

- **v2.19.3 - v2.19.5**: Adicionado tailandês como 13º idioma de interface e expandida a exibição com câmbio atualizado para 16 moedas globais (PR #232); restringida a sondagem de cota em segundo plano (#231); corrigidas instalações no modo PowerShell ConstrainedLanguage e verificação de atualizações no Windows (#210, PR #213); melhorados inicializações assíncronas de subagentes e rastreamento de modelos sem preço (#182, #183).
- **v2.19.0 - v2.19.2**: Adicionados troca de canal Estável/Beta, editor de CSS personalizado (#184), tradução automática de títulos (PR #175), distribuição de uso por projeto, suporte a múltiplas contas em Linux SSH (#170), grupo de monitoramento de execução na barra lateral e atalhos de inicialização direta no Windows (#168).
- **v2.18.0**: Lançados subagentes externos (Powertools) delegando tarefas locais de repositório via MCP ao OpenAI Codex local ou provedores personalizados com painel acoplado e espaço de trabalho completo.
- **v2.17.0 - v2.17.3**: Adicionados tradução de pensamento, previsão de intenção no editor, provedores personalizados em 4 protocolos, sincronização de uso entre dispositivos, detecção automática de proxy local, anexo `.txt` para textos colados longos, indicador de cota em anel duplo, esfera de progresso 3D e contabilização de compactações.
- **v2.15.0 - v2.16.14**: Configurações reorganizadas em abas pesquisáveis; mesclado o uso da CLI `agy`; adicionados feixes de luz na borda do editor e da barra lateral, resumo rápido na barra de título, pesquisa de texto completo no seletor nativo, **Abrir com >** dinâmico e 9 idiomas de interface adicionais.
- **v2.10.0 - v2.14.3**: Adicionados compatibilidade com Antigravity 2.32 - 2.35, troca entre múltiplas contas, proxy sem TUN, estatísticas remotas via SSH, suporte a WSL2, atualizações verificadas no aplicativo, ramificação de sessões e edição de mensagens no local.

</details>

---

## Licença e links

- **Licença**: [MIT License](../LICENSE)
- **Problemas**: [GitHub Issues](https://github.com/WhiteBr1ck/agy-powertools/issues) (inclua seu sistema operacional, versão do Antigravity e versão do plugin)
- **Comunidade**: [LINUX DO](https://linux.do/)
