// Собирает src/* и three.js в один автономный index.html
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
const r = await build({ entryPoints: ['src/game.js'], bundle: true, minify: true, format: 'iife', target: 'es2022', charset: 'utf8', legalComments: 'eof', write: false });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
writeFileSync('index.html', readFileSync('src/template.html', 'utf8').replace('/*GAME*/', () => js));
console.log('index.html', Math.round(js.length / 1024) + ' KB');
