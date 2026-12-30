# Ícones do portfólio

A marca Órbita em rubi, com fundo transparente, é a fonte única de todos os favicons e ícones de instalação no iOS/Android. A imagem histórica do Liquio não é usada pelos ícones atuais.

- SVG: `public/assets/favicon.svg`
- PNG: 32 × 32
- ICO: 16, 32, 48 e 64 px
- PWA: 180, 192 e 512 px

Os arquivos gerados são versionados. Para regerar explicitamente os ícones: instale Pillow e CairoSVG, execute `python scripts/generate-liquio-icons.py` e revise o diff antes de publicar. `npm run check:icons` confere dimensões, referências e SVG sem fundo.

O workflow de CI apenas valida; não faz commits automáticos.
