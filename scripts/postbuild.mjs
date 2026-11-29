// O GitHub Pages só conhece ficheiros reais. Copiamos o index.html para que
// /callback (o regresso do login do Spotify) e qualquer outra rota funcionem.
import { copyFileSync } from 'node:fs'
copyFileSync('dist/index.html', 'dist/callback.html')
copyFileSync('dist/index.html', 'dist/404.html')
