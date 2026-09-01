# WFS Compras

Plataforma web desenvolvida em Google Apps Script para orquestrar requisições de materiais, fluxo de aprovações e rastreamento de entregas.

## 🚀 Funcionalidades Principais
* **Gestão de Prazos (SLA):** Trava de segurança para "Janela de Compras", com opções de acionamento automático (dias úteis definidos) ou manual.
* **Catálogo Dinâmico:** Leitura em tempo real de base externa (via ID de Planilha) para garantir a padronização de nomenclatura e unidade de medida.
* **Fluxo de Aprovação e Timeline:** Os pedidos passam por análise de Admin e, após aprovados, são cruzados automaticamente com a base de dadps para gerar uma timeline de entregas, previsões e fornecedores.
* **Repositório de Notas Fiscais:** Upload direto pelo navegador, salvamento automático via Blob e organização em pastas seguras no Google Drive.
* **Mural de Avisos (Chat):** Sistema interno de mensagens diretas e comunicados globais, segmentado por perfil de acesso.
* **Business Intelligence (BI):** Painel de estatísticas com evolução mensal, rank de materiais mais consumidos e consumo por setor.

## 🛠️ Tecnologias Utilizadas
* **Backend:** Google Apps Script (V8)
* **Banco de Dados:** Google Sheets (Múltiplas abas relacionais: Pedidos, Itens, Notificações).
* **Armazenamento de Arquivos:** Google Drive API.

## 📂 Integrações e Variáveis de Ambiente
Para rodar este sistema, é obrigatório configurar as seguintes Propriedades do Script (PropertiesService):
* `ID_CATALOGO`: ID da planilha que contém os produtos permitidos.
* `ID_CADIM_TOTVS`: ID da planilha espelho que fornece o status de requisições de compras e faturamento.
* `AUTO_MODE`, `MANUAL_START`, `MANUAL_END`: Controladores internos do prazo do sistema.

## ⚙️ Configuração e Instalação
1. Clone este repositório para o seu projeto no [Google Apps Script](https://script.google.com/).
2. Adicione os IDs das planilhas de espelho no menu de **Configurações do Projeto > Propriedades do script**.
3. Na primeira execução, rode a função `AUTORIZAR_SISTEMA()` manualmente no editor para conceder as permissões do Google Drive de forma transparente ao usuário final.
4. Faça o Implante (Deploy) como Aplicativo da Web.
