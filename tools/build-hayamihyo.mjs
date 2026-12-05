// 年齢早見表(hayamihyo/index.html)に、表の中身と年の文字を焼き込む。
// 検索エンジンと JavaScript なしの閲覧でも表が読めるようにするため。計算は hayamihyo/core.js をそのまま使う。
//
//   node tools/build-hayamihyo.mjs
//
// 毎年12月ごろに DEFAULT_YEAR を翌年へ上げ、index.html の年ボタン・title・description・og:title・JSON-LD の年も直して実行する。
// tools/ は .assetsignore で配信から外してある。
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  tableRowsHtml, schoolRowsHtml, kajuRowsHtml, kaikiRowsHtml, yearTitle,
} from '../hayamihyo/core.js';

const DEFAULT_YEAR = 2027;

const path = fileURLToPath(new URL('../hayamihyo/index.html', import.meta.url));
let html = readFileSync(path, 'utf8');

const fill = (id, rows) => {
  const re = new RegExp(`(<tbody id="${id}">)[\\s\\S]*?(</tbody>)`);
  if (!re.test(html)) throw new Error(`tbody#${id} が見つからない`);
  html = html.replace(re, `$1\n${rows}\n$2`);
};
fill('t-age', tableRowsHtml(DEFAULT_YEAR));
fill('t-school', schoolRowsHtml(DEFAULT_YEAR));
fill('t-kaju', kajuRowsHtml(DEFAULT_YEAR));
fill('t-kaiki', kaikiRowsHtml(DEFAULT_YEAR));
html = html.replace(/(<span data-bind="yearTitle">)[^<]*(<\/span>)/g, `$1${yearTitle(DEFAULT_YEAR)}$2`);
html = html.replace(/(<span data-bind="year">)[^<]*(<\/span>)/g, `$1${DEFAULT_YEAR}$2`);
html = html.replace(/(<button type="button" data-year="(\d+)" aria-pressed=")[a-z]+(")/g,
  (_, a, y, b) => `${a}${Number(y) === DEFAULT_YEAR}${b}`);

writeFileSync(path, html);
console.log(`hayamihyo/index.html を ${DEFAULT_YEAR} 年で書き出した`);
