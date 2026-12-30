# Portfólio | Guilherme Santos

Portfólio profissional público de Guilherme dos Santos, estudante de Ciência da Computação na UniFG, no Recife.

**Site:** https://gdsantos-dev.com/

## Submerso

Uma experiência subaquática em rubi. O conteúdo é organizado em apresentação, formação, interesses, projetos e contato. A galeria apresenta ORLIQ.me, CutHub e DashLIQ em diferentes níveis de profundidade, com cores originais e estudos de caso individuais.

- Português, inglês e espanhol: `/pt/`, `/en/` e `/es/`.
- Superfície animada por ondas espectrais em GLSL/WebGL, com fallback em Canvas 2D.
- Neve marinha, bolhas, refração interativa e naufrágio ancorado no fundo da página.
- Demonstrações visuais locais de ORLIQ.me e DashLIQ; o DashLIQ usa dados fictícios e não contém o sistema financeiro, autenticação ou API.
- Currículo atualizado em PDF nos três idiomas, links profissionais, metadados e sitemap.
- Navegação por teclado e modo de redução de movimento.

## Executar e verificar

Node.js 20 ou superior, sem dependências de execução.

```sh
npm start
npm test
```

Acesse `http://localhost:3000/pt/`.

## Estrutura

- `public/{pt,en,es}/`: páginas localizadas, galeria e estudos de caso.
- `public/submerso/`: motor do oceano, estilos, imagens, fontes, recursos e demonstrações visuais.
- `public/data/curriculos/`: PDFs localizados. O PDF em português também está disponível no caminho histórico.
- `server.mjs`: servidor estático, rotas compatíveis, MIME e cabeçalhos de segurança.
- `scripts/validate-submerso.mjs`: testes de rotas, recursos, metadados, PDFs e cabeçalhos.

A página histórica do ScoutLIQ continua acessível pelo endereço original. Os links antigos do DashLIQ são encaminhados para o estudo de caso correspondente. Os arquivos históricos permanecem disponíveis no Git, inclusive o layout anterior no commit `9eb97f8`.

## Publicação

O deploy ocorre manualmente no Railway por Dockerfile. A aplicação não exige banco, credenciais ou serviços privados. As demonstrações são carregadas do mesmo domínio e não permitem enquadramento por terceiros. Os DOCX, os scripts de geração de currículo e a animação Liquio da página anterior foram arquivados no histórico do Git (commit `a83880f`). Os ícones móveis Liquio continuam ativos; os favicons usam a Órbita transparente. O comando `npm test` verifica também os ícones e todos os quadros do fallback de água.
