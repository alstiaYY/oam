// IDからHTML要素を取得します。
const byId = id => document.getElementById(id);

// 入力された &、<、> を、HTMLのタグではなく文字として表示します。
function escapeHtml(text) {
  return text.replace(/[&<>]/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;'
  })[char]);
}

// 文字サイズを8〜300pxの整数に収めます。空欄の場合は既定値を使います。
function readSize(id, fallback) {
  const value = byId(id).valueAsNumber;
  return Number.isFinite(value)
    ? Math.min(300, Math.max(8, Math.round(value)))
    : fallback;
}

// 色が「#」と6桁の16進数になっていることを確認します。
function readColor(id, fallback = '#ffffff') {
  const value = byId(id).value;
  return /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
}

// OBSで単独で使えるHTMLを組み立てます。
// 出力側では別ファイルが不要になるように、CSSと必要なJSをHTML内に含めます。
function makeHtml(title, styles, content, script = '') {
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
html, body { margin: 0; background: transparent; }
${styles}
</style>
</head>
<body>
${content}
${script ? `<script>\n${script}\n</script>` : ''}
</body>
</html>`;
}

// 時計タブの設定から、時計のHTMLを作ります。
function makeClockHtml() {
  const prefix = escapeHtml(byId('clock-prefix').value);
  const size = readSize('clock-size', 48);
  const color = readColor('clock-color');
  const showSeconds = byId('clock-seconds').value === 'show';
  const use12Hours = byId('clock-format').value === '12';

  return makeHtml(
    'OBS時計',
    `#clock {
  color: ${color};
  font: ${size}px/1.2 system-ui, sans-serif;
  font-variant-numeric: tabular-nums;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}`,
    `<div id="clock">${prefix}<time id="time"></time></div>`,
    `// この処理は、出力した時計HTMLの中で動きます。
const time = document.getElementById('time');
const showSeconds = ${showSeconds};
const use12Hours = ${use12Hours};

// 秒ありなら1秒ごと、秒なしなら1分ごとに更新します。
const step = showSeconds ? 1000 : 60000;
const pad = number => String(number).padStart(2, '0');

function tick() {
  const now = new Date();
  const hour = now.getHours();

  // 12時間表記では、0時と12時を「12」と表示します。
  const parts = [use12Hours ? (hour % 12 || 12) : hour, now.getMinutes()];
  if (showSeconds) parts.push(now.getSeconds());

  // 12時間表記の場合だけ、時刻の後ろに AM または PM を付けます。
  const suffix = use12Hours ? (hour < 12 ? ' AM' : ' PM') : '';
  time.textContent = parts.map(pad).join(':') + suffix;

  // 次の秒または分の切り替わりに合わせて更新します。
  setTimeout(tick, step - (Date.now() % step));
}

tick();`
  );
}

// 日にちタブの設定から、日付のHTMLを作ります。
function makeDateHtml() {
  const prefix = escapeHtml(byId('date-prefix').value);
  const size = readSize('date-size', 48);
  const color = readColor('date-color');
  const weekday = byId('date-weekday').checked;

  return makeHtml(
    'OBS日にち',
    `#date-line {
  color: ${color};
  font: ${size}px/1.2 system-ui, sans-serif;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}`,
    `<div id="date-line">${prefix}<time id="today"></time></div>`,
    `// この処理は、出力した日付HTMLの中で動きます。
const today = document.getElementById('today');
const options = { year: 'numeric', month: 'long', day: 'numeric' };

// チェックが付いている場合だけ曜日を追加します。
if (${weekday}) options.weekday = 'long';
const formatter = new Intl.DateTimeFormat('ja-JP', options);
const pad = number => String(number).padStart(2, '0');

function updateDate() {
  const now = new Date();

  // 画面には日本語の日付を表示します。
  today.textContent = formatter.format(now);

  // time要素には機械で読み取れる YYYY-MM-DD 形式も設定します。
  today.dateTime = [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate())
  ].join('-');
}

// 開いた直後に表示し、日付が変わっても反映するようにします。
updateDate();
setInterval(updateDate, 1000);`
  );
}

// UIタブの設定から、配信用ラベルのHTMLを作ります。
function makeLabelHtml() {
  const text = escapeHtml(byId('label-text').value);
  const size = readSize('label-size', 32);
  const color = readColor('label-color');
  const background = readColor('label-background', '#20242b');

  // 背景色はラベルにだけ付けます。静止ラベルなのでJSは不要です。
  return makeHtml(
    'OBS配信用ラベル',
    `#stream-label {
  display: inline-block;
  box-sizing: border-box;
  max-width: 100%;
  padding: .5em 1em;
  border-radius: .4em;
  color: ${color};
  background: ${background};
  font: ${size}px/1.2 system-ui, sans-serif;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}`,
    `<div id="stream-label">${text}</div>`
  );
}

// 生成したHTMLをダウンロードし、コピー用の欄にも表示します。
function saveHtml(filename, html) {
  // 手動保存の案内とHTMLを表示します。画面はスクロールさせません。
  byId('html-source').value = html;
  byId('copy-status').textContent = '';
  byId('save-help').textContent =
    `ダウンロードが始まらない場合は、下のHTMLをコピーして「${filename}」としてUTF-8で保存してください。`;
  byId('save-panel').hidden = false;

  // HTML文字列から、ダウンロード用の一時URLを作ります。
  const file = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(file);

  // 一時的なリンクを押して、指定したファイル名で保存します。
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();

  // ダウンロード開始後に、不要になったリンクとURLを片付けます。
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

// 「HTMLをコピー」ボタンで、生成したコードをクリップボードに入れます。
byId('copy-html').addEventListener('click', async () => {
  const source = byId('html-source');
  const status = byId('copy-status');

  try {
    await navigator.clipboard.writeText(source.value);
    status.textContent = 'コピーしました。';
  } catch {
    // 自動コピーできない場合は、手動でコピーできるように選択します。
    source.focus({ preventScroll: true });
    source.select();
    status.textContent =
      'HTMLを選択しました。Ctrl+C（Macでは⌘C）でコピーしてください。';
  }
});

// 各タブの入力欄、プレビュー、ダウンロードボタンを結び付けます。
function setupGenerator(panelId, previewId, buttonId, filename, build, height) {
  const panel = byId(panelId);
  const preview = byId(previewId);

  function refresh() {
    // 文字サイズに応じて枠の高さを決め、生成したHTMLを表示します。
    preview.style.height = `${Math.max(128, Math.ceil(height()))}px`;
    preview.srcdoc = build();
  }

  // 入力が変わればプレビューを更新します。
  panel.addEventListener('input', refresh);

  // ダウンロード時は、最新の入力値でHTMLを作り直します。
  byId(buttonId).addEventListener('click', () => saveHtml(filename, build()));

  // ページを開いた直後にも、既定値でプレビューを表示します。
  refresh();
}

// 時計の設定です。
setupGenerator(
  'panel-clock', 'clock-preview', 'download-clock',
  'obs-clock.html', makeClockHtml, () => readSize('clock-size', 48) * 1.2 + 16
);

// 日にちの設定です。
setupGenerator(
  'panel-date', 'date-preview', 'download-date',
  'obs-date.html', makeDateHtml, () => readSize('date-size', 48) * 1.2 + 16
);

// UIの設定です。プレビューの高さにはラベル内側の余白も含めます。
setupGenerator(
  'panel-ui', 'label-preview', 'download-label',
  'obs-label.html', makeLabelHtml, () => readSize('label-size', 32) * 2.2 + 16
);

// メニューを押したら、対応する設定欄だけを表示します。
const tabs = document.querySelectorAll('nav button[aria-controls]');

for (const tab of tabs) {
  tab.addEventListener('click', () => {
    for (const item of tabs) {
      const active = item === tab;
      item.setAttribute('aria-pressed', String(active));
      byId(item.getAttribute('aria-controls')).hidden = !active;
    }

    // 前に出力したHTMLが別のタブに残らないよう、出力欄を閉じます。
    byId('save-panel').hidden = true;
  });
}