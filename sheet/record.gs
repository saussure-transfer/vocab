/**
 * Saussure Vocab: 앱에서 본 시험 결과(O/X)를 이 시트에 기록합니다.
 *
 * 쓰는 법: 앱의 설정 → 시험 기록에서 "코드 복사"를 누르면 비밀번호가 채워진 코드가 복사됩니다.
 * 단어장 시트의 확장 프로그램 → Apps Script에 붙여 넣고 웹 앱으로 배포한 뒤, 나온 주소를 앱에 붙여 넣습니다.
 *
 * 하는 일은 하나입니다. 단어를 찾아 1회, 2회, … 칸 중 비어 있는 첫 칸에 O나 X를 씁니다. 다른 칸은 고치지 않습니다.
 */
const KEY = '__KEY__';

const HEAD = {
  w: /^(어휘|단어|영단어|word|vocab)/i, st: /^(상태|status)/i, pos: /^(품사|pos\b|part of speech)/i,
  m: /(뜻|의미|meaning|definition)/i
};
const SLOT = /^\d+\s*회$/;

function doGet() {
  return ContentService.createTextOutput('시험 기록 연결이 켜져 있습니다. 주소창의 주소를 앱의 설정 → 시험 기록에 붙여 넣으세요.');
}

function doPost(e) {
  let out;
  try { out = handle_(JSON.parse(e.postData.contents)); }
  catch (err) { out = {ok: false, code: 'error', error: String(err && err.message || err)}; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function handle_(req) {
  if (KEY.length < 16 || req.key !== KEY) return {ok: false, code: 'key'};
  const at = find_(req.gid);
  if (!at) return {ok: false, code: 'cols'};
  if (req.op === 'ping') return {ok: true, sheet: at.sh.getName(), slots: at.slots.length};
  if (req.op !== 'record' || !Array.isArray(req.items) || !req.id) return {ok: false, code: 'error', error: '모르는 요청입니다.'};
  const lock = LockService.getScriptLock();
  lock.waitLock(25000); // 두 기기가 동시에 보내도 차례로 씁니다
  try { return record_(at, String(req.id), req.items); }
  finally { lock.releaseLock(); }
}

/* 단어, 뜻, 1회 열이 있는 탭을 찾습니다. 앱이 읽는 탭(gid)을 먼저 봅니다 */
function find_(gid) {
  const all = SpreadsheetApp.getActiveSpreadsheet().getSheets();
  const first = all.filter(s => String(s.getSheetId()) === String(gid));
  for (const sh of first.concat(all.filter(s => first.indexOf(s) < 0))) {
    const cols = sh.getLastColumn(), n = Math.min(5, sh.getLastRow());
    if (!cols || !n) continue;
    const top = sh.getRange(1, 1, n, cols).getDisplayValues();
    for (let r = 0; r < n; r++) {
      const at = {sh: sh, head: r + 1, slots: []};
      top[r].forEach((h, c) => {
        const t = h.trim();
        for (const k in HEAD) if (at[k] == null && HEAD[k].test(t)) at[k] = c;
        if (SLOT.test(t)) at.slots.push(c);
      });
      if (at.w != null && at.m != null && at.slots.length) return at;
    }
  }
  return null;
}

function norm_(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); }

function record_(at, id, items) {
  const sh = at.sh, n = sh.getLastRow() - at.head;
  const width = Math.max.apply(null, at.slots.concat([at.w, at.m, at.pos || 0, at.st || 0])) + 1;
  const rows = n > 0 ? sh.getRange(at.head + 1, 1, n, width).getDisplayValues() : [];
  // 응답을 받지 못한 앱이 같은 시험을 다시 보내도 두 번 쓰지 않습니다
  const props = PropertiesService.getScriptProperties();
  const seen = JSON.parse(props.getProperty('seen') || '[]'), again = seen.indexOf(id) >= 0;
  const done = items.map(it => {
    const i = row_(at, rows, it);
    if (i < 0) return {ok: false, why: 'none'};
    if (again) return {ok: true, i: i};
    const c = at.slots.find(s => norm_(rows[i][s]) === '');
    if (c === undefined) return {ok: false, why: 'full'};
    if (it.r !== 'O' && it.r !== 'X') return {ok: false, why: 'none'};
    sh.getRange(at.head + 1 + i, c + 1).setValue(it.r);
    rows[i][c] = it.r;
    return {ok: true, i: i};
  });
  if (!again) props.setProperty('seen', JSON.stringify(seen.concat(id).slice(-100)));
  if (at.st != null && done.some(d => d.ok)) {
    SpreadsheetApp.flush(); // 상태 수식을 다시 계산한 값으로 돌려줍니다
    const st = sh.getRange(at.head + 1, at.st + 1, n, 1).getDisplayValues();
    done.forEach(d => { if (d.ok) d.st = norm_(st[d.i][0]); });
  }
  return {ok: true, done: done.map(d => d.ok ? {ok: true, st: d.st} : d)};
}

/* 철자로 찾고, 같은 철자가 여러 줄이면 품사와 뜻까지 같은 줄로 정합니다. 확실하지 않으면 쓰지 않습니다 */
function row_(at, rows, it) {
  const w = norm_(it.w), hit = [];
  if (!w) return -1;
  rows.forEach((r, i) => { if (norm_(r[at.w]) === w) hit.push(i); });
  if (hit.length < 2) return hit.length ? hit[0] : -1;
  const same = hit.filter(i => norm_(rows[i][at.m]) === norm_(it.m) && (at.pos == null || norm_(rows[i][at.pos]) === norm_(it.p)));
  if (same.length < 2) return same.length ? same[0] : -1;
  return same.indexOf(it.row - at.head - 1) >= 0 ? it.row - at.head - 1 : same[0];
}
