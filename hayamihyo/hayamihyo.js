// 年齢早見表のページの動き: 年の切り替えと、生年月日からの計算。
// 表の初期表示は HTML に焼き込み済み(tools/build-hayamihyo.mjs)。ここでは年を切り替えたときだけ書き直す。
// core.js の中身を変えたら、下の ?v= と index.html の hayamihyo.js?v= を上げること(*.js は immutable キャッシュ)。
import {
  tableRowsHtml, schoolRowsHtml, kajuRowsHtml, kaikiRowsHtml, yearTitle,
  calcAge, kazoe, etoOfYear, warekiDateLabel, cohortYear, SCHOOLS, kajuForYear, daysUntilBirthday,
} from './core.js?v=1';

const $ = (sel) => document.querySelector(sel);

function render(year) {
  $('#t-age').innerHTML = tableRowsHtml(year);
  $('#t-school').innerHTML = schoolRowsHtml(year);
  $('#t-kaju').innerHTML = kajuRowsHtml(year);
  $('#t-kaiki').innerHTML = kaikiRowsHtml(year);
  for (const el of document.querySelectorAll('[data-bind="yearTitle"]')) el.textContent = yearTitle(year);
  for (const el of document.querySelectorAll('[data-bind="year"]')) el.textContent = String(year);
  for (const b of document.querySelectorAll('.years button')) {
    b.setAttribute('aria-pressed', String(Number(b.dataset.year) === year));
  }
}

for (const b of document.querySelectorAll('.years button')) {
  b.addEventListener('click', () => render(Number(b.dataset.year)));
}

function addRow(dl, term, value) {
  const dt = document.createElement('dt');
  dt.textContent = term;
  const dd = document.createElement('dd');
  dd.textContent = value;
  dl.append(dt, dd);
}

$('#calc-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = $('#birth').value; // YYYY-MM-DD
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return;
  const [by, bm, bd] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const now = new Date();
  const [y, mo, d] = [now.getFullYear(), now.getMonth() + 1, now.getDate()];

  const dl = $('#calc-result');
  dl.replaceChildren();
  const age = calcAge(by, bm, bd, y, mo, d);
  if (age < 0) {
    addRow(dl, '満年齢', 'まだ生まれていない日付です');
    dl.hidden = false;
    return;
  }
  const eto = etoOfYear(by);
  const days = daysUntilBirthday(bm, bd, y, mo, d);
  addRow(dl, '満年齢（今日）', `${age}歳`);
  addRow(dl, '次の誕生日', days === 0 ? '今日です。おめでとうございます！' : `あと${days}日（${age + 1}歳に）`);
  addRow(dl, `数え年（${y}年）`, `${kazoe(by, y)}歳`);
  addRow(dl, '干支', `${eto.kanji}（${eto.yomi}）` + (eto.yomi === eto.animal ? '' : `・${eto.animal}年`));
  const wareki = warekiDateLabel(by, bm, bd);
  if (wareki) addRow(dl, '和暦', wareki);
  const base = cohortYear(by, bm, bd);
  addRow(dl, '入学', SCHOOLS.map((s) => `${s.name} ${base + s.offset}年4月`).join(' / '));
  for (const yy of [y, y + 1]) {
    const k = kajuForYear(by, yy);
    if (k) addRow(dl, '長寿のお祝い', `${yy}年に${k.name}（数え${k.kazoe}歳）`);
  }
  dl.hidden = false;
});
