// =====================================================
// 篇目表瀏覽器
// 流程：讀 toc.csv → 產生下拉選單 → 依條件篩選 → 畫出表格
// =====================================================

// ----- 1. 表格要顯示哪些欄位 -----
// key 是 CSV 第一行的欄位名稱，label 是網頁表頭顯示的文字。
// 想在網頁多顯示一欄：CSV 加欄位後，在這裡加一行。
const COLUMNS = [
  { key: '出版年', label: '出版年' },   // 由「民國」「西元」組合而成，見 loadData()
  { key: '冊次',   label: '冊次' },
  { key: '課次',   label: '課次' },     // 有子目時顯示成「5-1」
  { key: '課名',   label: '課名' },
  { key: '篇名',   label: '篇名' },
  { key: '作者',   label: '作者' },
  { key: '文體',   label: '文體' },
  { key: '朝代',   label: '朝代' },
  { key: '時期',   label: '時期' },
];

// ----- 2. 全域狀態 -----
let rows = [];                                  // 全部資料，一筆是一個物件
let sortKey = null;                             // 目前依哪一欄排序（null = 照原本冊次、課次順序）
let sortAsc = true;                             // 由小到大？

// 中文數字，用來把冊次顯示成「第一冊」
const CN_NUM = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

// ----- 3. 讀取 CSV -----
// 這個簡單的寫法假設欄位內容裡沒有半形逗號（作者之間請用「、」分隔）。
async function loadData() {
  const text = await (await fetch('toc.csv')).text();
  const lines = text.trim().split(/\r?\n/);
  const header = lines[0].split(',');

  rows = lines.slice(1).map((line, i) => {
    const cells = line.split(',');
    const row = { 原始順序: i };
    header.forEach((name, j) => { row[name] = (cells[j] || '').trim(); });

    // 組出要顯示的值
    row['出版年'] = `民國${row['民國']}（${row['西元']}）`;
    row['課次顯示'] = row['子目'] ? `${row['課次']}-${row['子目']}` : row['課次'];
    row['冊次顯示'] = `第${CN_NUM[Number(row['冊次'])]}冊`;
    return row;
  });
}

// ----- 4. 產生下拉選單 -----
// options 是 [值, 顯示文字] 的清單；第一個選項「全部」的值是空字串。
function fillSelect(id, options) {
  const select = document.getElementById(id);
  select.innerHTML = '<option value="">全部</option>' +
    options.map(([value, text]) => `<option value="${value}">${text}</option>`).join('');
}

// 計算某一欄每個值出現幾次，回傳 { 值: 次數 }
function countBy(key) {
  const counts = {};
  rows.forEach(r => { counts[r[key]] = (counts[r[key]] || 0) + 1; });
  return counts;
}

function buildFilters() {
  // 出版年：依民國年排序
  const years = [...new Set(rows.map(r => r['民國']))].sort();
  fillSelect('filter-year', years.map(y => [y, rows.find(r => r['民國'] === y)['出版年']]));

  // 冊次
  const vols = [...new Set(rows.map(r => r['冊次']))].sort((a, b) => a - b);
  fillSelect('filter-volume', vols.map(v => [v, `第${CN_NUM[Number(v)]}冊`]));

  // 作者：篇數多的排前面，旁邊標出篇數
  const authors = countBy('作者');
  const authorList = Object.keys(authors).sort((a, b) => authors[b] - authors[a] || a.localeCompare(b, 'zh-Hant'));
  fillSelect('filter-author', authorList.map(a => [a, `${a}（${authors[a]}）`]));

  // 文體
  const genres = countBy('文體');
  fillSelect('filter-genre', Object.keys(genres).sort().map(g => [g, `${g}（${genres[g]}）`]));
}

// ----- 5. 篩選 -----
function getFiltered() {
  const keyword = document.getElementById('keyword').value.trim();
  const year    = document.getElementById('filter-year').value;
  const volume  = document.getElementById('filter-volume').value;
  const author  = document.getElementById('filter-author').value;
  const genre   = document.getElementById('filter-genre').value;

  return rows.filter(r =>
    (!year   || r['民國'] === year) &&
    (!volume || r['冊次'] === volume) &&
    (!author || r['作者'] === author) &&
    (!genre  || r['文體'] === genre) &&
    // 關鍵字：篇名、課名、作者任一欄包含即可
    (!keyword || [r['篇名'], r['課名'], r['作者']].some(v => v.includes(keyword)))
  );
}

// ----- 6. 排序 -----
// 冊次、課次照數字排；其他欄照中文排；沒選排序時照 CSV 原本順序。
function sortRows(list) {
  if (!sortKey) return list;
  const numeric = sortKey === '冊次' || sortKey === '課次';
  return [...list].sort((a, b) => {
    let diff;
    if (numeric) {
      diff = Number(a[sortKey]) - Number(b[sortKey]) || Number(a['子目'] || 0) - Number(b['子目'] || 0);
    } else {
      diff = a[sortKey].localeCompare(b[sortKey], 'zh-Hant');
    }
    return (sortAsc ? diff : -diff) || a.原始順序 - b.原始順序;
  });
}

// ----- 7. 畫表格 -----
// 有些欄位顯示的文字和原始值不同（例如冊次顯示成「第一冊」）
function displayValue(row, key) {
  if (key === '冊次') return row['冊次顯示'];
  if (key === '課次') return row['課次顯示'];
  return row[key] || '';
}

function renderHead() {
  document.getElementById('table-head').innerHTML = COLUMNS.map(c => {
    const arrow = sortKey === c.key ? (sortAsc ? ' ▲' : ' ▼') : '';
    return `<th data-key="${c.key}">${c.label}${arrow}</th>`;
  }).join('');
}

function render() {
  const list = sortRows(getFiltered());
  const body = document.getElementById('table-body');

  body.innerHTML = list.length
    ? list.map(r => '<tr>' + COLUMNS.map(c => `<td>${displayValue(r, c.key)}</td>`).join('') + '</tr>').join('')
    : `<tr><td class="empty" colspan="${COLUMNS.length}">沒有符合條件的篇目</td></tr>`;

  document.getElementById('count').textContent = `共 ${list.length} 筆（全部 ${rows.length} 筆）`;
  renderHead();
}

// ----- 8. 綁定事件：使用者一操作就重畫 -----
function bindEvents() {
  document.getElementById('keyword').addEventListener('input', render);
  ['filter-year', 'filter-volume', 'filter-author', 'filter-genre'].forEach(id =>
    document.getElementById(id).addEventListener('change', render));

  // 清除條件
  document.getElementById('reset').addEventListener('click', () => {
    document.querySelectorAll('.controls input, .controls select').forEach(el => { el.value = ''; });
    sortKey = null;
    render();
  });

  // 點表頭排序：第一次由小到大，再點一次由大到小，第三次恢復原本順序
  document.getElementById('table-head').addEventListener('click', e => {
    const key = e.target.dataset.key;
    if (!key) return;
    if (sortKey !== key) { sortKey = key; sortAsc = true; }
    else if (sortAsc)    { sortAsc = false; }
    else                 { sortKey = null; }
    render();
  });
}

// ----- 9. 開始執行 -----
loadData().then(() => {
  buildFilters();
  bindEvents();
  render();
});
