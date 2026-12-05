// 年齢早見表の計算(DOM に触らない純関数だけ)。
// ブラウザ(hayamihyo.js)と、静的な表を HTML に焼き込む tools/build-hayamihyo.mjs の両方が import する。
// 規則は年齢表アプリ(nennrei)の lib/logic/ と揃えてある:
//   age.dart / wareki.dart / kazoe_eto.dart / nyugaku.dart(日本) / tradition.dart(日本の年忌)
// アプリ側の規則を変えたらここも合わせること。

/** 元号。start は改元日(この日から新元号)。月は 1 始まり。 */
export const ERAS = [
  { name: '明治', start: [1868, 10, 23] },
  { name: '大正', start: [1912, 7, 30] },
  { name: '昭和', start: [1926, 12, 25] },
  { name: '平成', start: [1989, 1, 8] },
  { name: '令和', start: [2019, 5, 1] },
];

const ymd = (y, m, d) => y * 10000 + m * 100 + d;

/** その日の和暦 { era, year }。明治より前は null。 */
export function toWareki(y, m, d) {
  let era = null;
  for (const e of ERAS) {
    if (ymd(y, m, d) >= ymd(...e.start)) era = e;
  }
  if (!era) return null;
  return { era: era.name, year: y - era.start[0] + 1 };
}

const nen = (w) => `${w.era}${w.year === 1 ? '元' : w.year}年`;

/** 年の和暦ラベル。改元のあった年は「平成31年/令和元年」のように両方。 */
export function warekiYearLabel(year) {
  const labels = [];
  for (const w of [toWareki(year, 1, 1), toWareki(year, 12, 31)]) {
    if (!w) continue;
    const label = nen(w);
    if (!labels.includes(label)) labels.push(label);
  }
  return labels.join('/');
}

/** 日付の和暦「令和元年5月1日」。 */
export function warekiDateLabel(y, m, d) {
  const w = toWareki(y, m, d);
  return w ? `${nen(w)}${m}月${d}日` : '';
}

const ETO = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const ETO_YOMI = ['ね', 'うし', 'とら', 'う', 'たつ', 'み', 'うま', 'ひつじ', 'さる', 'とり', 'いぬ', 'い'];
const ETO_ANIMAL = ['ねずみ', 'うし', 'とら', 'うさぎ', 'たつ', 'へび', 'うま', 'ひつじ', 'さる', 'とり', 'いぬ', 'いのしし'];

/** 干支(十二支)。元日で切り替える(立春・旧正月ではない)。 */
export function etoOfYear(year) {
  const i = (((year - 4) % 12) + 12) % 12;
  return { kanji: ETO[i], yomi: ETO_YOMI[i], animal: ETO_ANIMAL[i] };
}

/** 満年齢。誕生日の当日に1つ増える。 */
export function calcAge(by, bm, bd, y, m, d) {
  let age = y - by;
  if (m < bm || (m === bm && d < bd)) age--;
  return age;
}

/** 数え年。生まれた年を1歳とし、元日ごとに1つ増える(誕生日を見ない)。 */
export const kazoe = (birthYear, year) => year - birthYear + 1;

/** 長寿の祝い。数え年で判定(還暦は満60歳の年と一致)。 */
export const KAJU = [
  { name: '還暦', kazoe: 61 },
  { name: '古希', kazoe: 70 },
  { name: '喜寿', kazoe: 77 },
  { name: '傘寿', kazoe: 80 },
  { name: '米寿', kazoe: 88 },
  { name: '卒寿', kazoe: 90 },
  { name: '白寿', kazoe: 99 },
  { name: '百寿', kazoe: 100 },
];

export const kajuForYear = (birthYear, year) =>
  KAJU.find((k) => k.kazoe === kazoe(birthYear, year)) || null;

/** 日本の学制。4/2〜翌4/1生まれが同じ学年。入学は4月。 */
export const SCHOOLS = [
  { name: '小学校', offset: 7 },
  { name: '中学校', offset: 13 },
  { name: '高校', offset: 16 },
  { name: '大学（現役）', offset: 19 },
];

/** 学年の基準年(4/1以前の生まれは前の年の学年=いわゆる早生まれ)。 */
export function cohortYear(by, bm, bd) {
  return bm > 4 || (bm === 4 && bd >= 2) ? by : by - 1;
}

/** その年の4月に入学する人の生年月日の範囲。 */
export function enrollRange(year, offset) {
  const base = year - offset;
  return { from: [base, 4, 2], to: [base + 1, 4, 1] };
}

/** 日本の年忌法要。一周忌は満1年、n回忌は没後(n-1)年(亡くなった年を1と数える)。 */
export const KAIKI = [
  { name: '一周忌', years: 1 },
  { name: '三回忌', years: 2 },
  { name: '七回忌', years: 6 },
  { name: '十三回忌', years: 12 },
  { name: '十七回忌', years: 16 },
  { name: '二十三回忌', years: 22 },
  { name: '二十七回忌', years: 26 },
  { name: '三十三回忌', years: 32 },
  { name: '三十七回忌', years: 36 },
  { name: '五十回忌', years: 49 },
];

/** 次の誕生日までの日数(当日は0)。2/29生まれは平年は3/1(Date の繰り上がり。アプリと同じ)。 */
export function daysUntilBirthday(bm, bd, y, m, d) {
  const today = Date.UTC(y, m - 1, d);
  let next = Date.UTC(y, bm - 1, bd);
  if (next < today) next = Date.UTC(y + 1, bm - 1, bd);
  return Math.round((next - today) / 86400000);
}

/** 早見表に並べる生まれ年(新しい順)。 */
export const FIRST_BIRTH_YEAR = 1920;

/** 早見表の1行ぶんのデータ。 */
export function row(birthYear, year) {
  const eto = etoOfYear(birthYear);
  const kaju = kajuForYear(birthYear, year);
  return {
    birthYear,
    wareki: warekiYearLabel(birthYear),
    eto,
    after: year - birthYear,
    before: year - birthYear - 1,
    kazoe: kazoe(birthYear, year),
    note: kaju ? kaju.name : '',
  };
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const dateText = ([y, m, d]) => `${y}年${m}月${d}日`;

/** 早見表の <tbody> の中身。生まれ年が year の行(0歳)から。 */
export function tableRowsHtml(year) {
  const rows = [];
  for (let b = year; b >= FIRST_BIRTH_YEAR; b--) {
    const r = row(b, year);
    const cls = r.note ? ' class="is-kaju"' : '';
    rows.push(
      `<tr${cls}><th scope="row">${r.birthYear}年<span class="sub">${esc(r.wareki)}</span></th>` +
        `<td>${r.eto.kanji}<span class="sub">${r.eto.yomi}</span></td>` +
        `<td class="num">${r.after}歳</td><td class="num">${r.before < 0 ? '—' : r.before + '歳'}</td>` +
        `<td class="num">${r.kazoe}歳</td><td>${esc(r.note)}</td></tr>`,
    );
  }
  return rows.join('\n');
}

/** 入学・進学の表の <tbody>。 */
export function schoolRowsHtml(year) {
  return SCHOOLS.map((s) => {
    const r = enrollRange(year, s.offset);
    return `<tr><th scope="row">${esc(s.name)}入学</th><td>${dateText(r.from)} 〜 ${dateText(r.to)}</td></tr>`;
  }).join('\n');
}

/** 長寿の祝いの表の <tbody>。 */
export function kajuRowsHtml(year) {
  return KAJU.map((k) => {
    const b = year - k.kazoe + 1;
    return `<tr><th scope="row">${esc(k.name)}</th><td class="num">数え${k.kazoe}歳</td><td>${b}年（${esc(warekiYearLabel(b))}）生まれ</td></tr>`;
  }).join('\n');
}

/** 年忌法要の表の <tbody>。 */
export function kaikiRowsHtml(year) {
  return KAIKI.map((k) => {
    const d = year - k.years;
    return `<tr><th scope="row">${esc(k.name)}</th><td>${d}年（${esc(warekiYearLabel(d))}）に亡くなった方</td></tr>`;
  }).join('\n');
}

/** 見出しに使う「2027年(令和9年)」。 */
export const yearTitle = (year) => `${year}年（${warekiYearLabel(year)}）`;
