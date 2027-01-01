# SpriteLab Studio v0.4 Alpha

Estúdio 2D mobile-first independente do Sunset Brawler. React, TypeScript, Vite, Canvas 2D, IndexedDB e JSZip. Não contém assets do jogo nem serviços pagos obrigatórios.

## Executar
Node 22.13+ (recomendado 24).
```sh
npm ci
npm run dev
npm run build
npm test
npm run preview
```
O conteúdo de `dist/` é estático; configure Vite como preset no Vercel, saída `dist`. O GitHub Actions gera artefato de build para cada PR. Não há deploy público automático.

## Fluxo
1. Importe imagens PNG/JPEG/WebP na biblioteca, selecione uma.
2. Em Sprites, arraste sobre a imagem ou informe X/Y/W/H. Adicione o recorte ou divida grade (até 256 células).
3. Em Animação, escolha personagem/estado, ordene os frames, ajuste pivôs com toque ou números, FPS, loop e onion skin. Remoção de fundo por cor uniforme, brilho, saturação, matiz, opacidade e espelhamento. As originais permanecem intactas. Exporte PNG/WebP de frame ou ZIP da sheet + JSON.
4. Cenários: adicione a imagem selecionada como camada, ajuste posição, dimensões, profundidade, visibilidade, iluminação, ordem e exporte PNG/WebP.
5. Composição: simule câmera/parallax, posicione o personagem e marque spawns e colisões por toque, edite coordenadas. O preview não simula física.
6. IA: prompts editáveis e salváveis, uso manual em geradores externos ou endpoint HTTPS opcional (contrato abaixo).
7. Exporte pacote do jogo na lateral; selecione fase e quantidade de colunas. Salve backups JSON para transferir projetos. Undo/redo de até 20 alterações por sessão. IndexedDB persiste o projeto após pausa de 350 ms; não encerre antes do status de salvo. Use backup regularmente.

## Compatibilidade: BeatEmUPMobile
Inspecionados `src/game/SpriteManager.ts`, `Entity.ts`, `Player.ts`, `GameEngine.ts` (main). SpriteManager divide PNG por columns/rows e usa centro inferior como âncora, com offsetY. A exportação usa células iguais com pivô alinhado e compensação vertical. O ZIP inclui public/sprite, public/background, spritelab-manifest.json e INTEGRACAO.md. Os estados seguem EntityState; as propriedades de registro são compatíveis. Protagonista/playerOne usa nomes existentes; outros personagens usam pastas próprias. Ajuste manual de registros e mapeamento de estados é necessário se não forem idênticos. Velocidade exportada assume 60 ticks/s, confirme no loop real. Colisões/spawns/hitboxes/parallax são metadados auxiliares, o engine atual não os importa automaticamente. Nenhum código do jogo é alterado.

## Endpoint de IA (opcional)
Configure URL HTTPS de um servidor seu que permita CORS. O app envia POST JSON `{kind,prompt,reference?}`, reference como data URL quando autorizada, token Bearer opcional em memória (nunca gravado). O servidor deve retornar bytes de PNG, JPEG ou WebP com Content-Type correspondente. Nenhum endpoint é incluído; nenhum modelo de geração é simulado. O usuário controla créditos, segurança e política de dados do servidor.

## Limites de Alpha
- Chroma key global, não segmentação IA; pode apagar pixels internos de cor semelhante. Não gera frames automaticamente. Spritesheet por grade, não detecção semântica.
- Editor não destrutivo: ajustes globais em cada frame/camada, sem pintura por pincel. Fonte original local, sem sincronização.
- 25 MB por imagem, 24 MP, máximo 8192 px por dimensão; atlas limitado ao mesmo teto. Canvas no thread principal, caches LRU aproximados limitados por quantidade; projetos grandes ainda podem pressionar RAM Android.
- Exportação usa compartilhamento nativo quando disponível e download de arquivo como fallback. A pasta final depende do navegador; teste em aparelho físico antes de confiar.
- Backup contém imagens em base64; não compartilhe backups privados. Sem APK, sem service worker/offline após recarregar sem rede; edição funciona sem chamadas remotas após carregar.
- Sem deploy automático e sem alteração de repositórios dos jogos.

## Teste em navegador
```sh
npx playwright-core install chromium
npm run preview -- --host 127.0.0.1 --port 4173
# em outro terminal:
npm run test:browser
```
O teste importa uma imagem sintética, valida recorte, undo/redo, hitbox, camadas, marcadores, prompts, conteúdo do ZIP, persistência e layouts 390×844 / 844×390. Use CHROMIUM_PATH se precisar de executável alternativo.

## Fluxo guiado de animação e escala real (atualização)
A aba Animação reúne seis etapas: escolher personagem/estado → importar frames (ordem natural por nome, ou recortar uma sheet) → organizar → ajustar → sincronizar → exportar. O Sunset Brawler usa células originais de 128×128 px (2560×128 para 20 quadros; 1280×128 para 10), verificadas nos PNGs do repositório. Protagonista/capangas têm escala 1,2×; Chefes 1 e 2, respectivamente, 1,5× e 2× no engine. Offset vertical do protagonista: 3 px, demais: 0. A prévia 800×600 representa o espaço lógico do engine; a escala de edição é zoom, não tamanho de exportação. Frame individual e sheet têm a mesma célula fixa: 128×128. O ajuste padrão mantém arquivos já em 128×128 em escala original; para outros arquivos usa escala uniforme baseada nos limites visíveis (alpha > 32), preservando proporções e diferenças de altura nas poses. Ajuste manual de escala/offset ou auto encaixe individual estão disponíveis. Remova fundos opacos antes de usar auto encaixe. Um número de frames diferente do original exige alterar a configuração do SpriteManager do jogo; nenhum código do jogo foi modificado.

### Perfil de animação a 24 FPS

Novos clips usam 24 FPS. A escolha do estado aplica o timing e o loop recomendados; clips existentes mantêm seu FPS até o usuário aplicar o padrão ou escolher outro estado. O Animation Lab mostra a quantidade sugerida, progresso e duração; não cria, duplica nem corta frames automaticamente. Sugestões para personagens comuns: idle 24, caminhada 12, jab 8, direto 10, especial 24, esquiva 10, dano 6 e queda 20; chefes têm ações mais pesadas com 8–32 frames conforme o estado. As sugestões são ajustáveis e não substituem as dimensões originais das sheets. O motor atual do jogo usa ticks normalizados a 60 Hz; a exportação mantém essa conversão de velocidade para compatibilidade (24 FPS = 2,5 ticks/frame). Limitar a renderização do jogo a 24 FPS exige uma alteração separada no jogo e não foi realizado aqui.

### Importação de folhas de poses (spritesheets)

Em Animação → Importar, escolha Spritesheet (padrão) ou Frames individuais. As folhas aceitam PNG, JPG e WebP, inclusive imagens já na biblioteca. Sugestão de produção: células de 256×256, lotes de 4 ou 8 poses (4×1, 2×2, 4×2 ou 8×1); outras grades disponíveis. Confirme as linhas e colunas, ajuste margens simétricas e intervalos em pixels, e toque nas células para descartar poses vazias ou incorretas. A grade faz recortes não destrutivos em ordem de leitura. A remoção de fundo opcional por cor é aplicada a cada frame, podendo ser refinada na etapa Ajustar. Adicione várias folhas sucessivamente à mesma animação; a exportação continua com células 128×128, FPS configurado e escala do personagem. A detecção inicial de grade é uma sugestão geométrica, não reconhecimento IA de personagens.

### Smart Sprite Cutter (folha combinada)

Em Animação → Importar → Folha combinada, escolha o personagem no primeiro passo e selecione um dos três modelos baseados nas folhas do tutorial (protagonista A/B e capanga verde). São sete linhas: Idle, Walk, Running, Dodge, Jab, Straight e Death. Cada linha tem quantidade e região ajustáveis; o cálculo usa projeção de contraste e procura cortes próximos dos espaços esperados. Revise os recortes pela sobreposição, selecione uma pose, ajuste X/Y/W/H ou exclua-a. A remoção adaptativa estima o fundo de cada linha de pixels pelas bordas laterais e remove apenas pixels similares conectados ao perímetro; a prévia permite ajustar a tolerância. Não é segmentação por IA e pode deixar halos ou afetar roupas quando têm cor semelhante ao fundo. A folha original é mantida; os recortes e a remoção são não destrutivos. Adicione uma linha ou todas as restantes, organizadas nos clips correspondentes do personagem. Walk é um estado adicional de exportação; o registro desse novo estado no Sunset Brawler exige integração posterior. A exportação usa 128×128 e 24 FPS como antes, sem inventar frames intermediários.
