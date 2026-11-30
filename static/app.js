(() => {
  const $ = (selector) => document.querySelector(selector);
  const input = $('#emailText');
  const senderInput = $('#senderInput');
  const uploadStatus = $('#uploadStatus');
  const HISTORY_KEY = 'mail-sentinel-history-v1';
  const suspicious = ['urgent', 'act now', 'limited time', 'claim your', 'winner', 'won', 'free', 'guaranteed', 'verify', 'password', 'bank account', 'credit card', 'click here', 'risk free', 'investment', 'cash prize', 'suspended', 'expires today'];
  let toastTimer;

  const getHistory = () => { try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); } catch { return []; } };
  const setHistory = (items) => localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 100)));
  function toast(message) {
    const node = $('#toast'); node.textContent = message; node.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => node.classList.remove('show'), 2600);
  }
  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  }
  function highlight(text, terms) {
    const escaped = escapeHtml(text);
    const unique = [...new Set(terms)].filter(Boolean).sort((a,b) => b.length-a.length);
    if (!unique.length) return escaped;
    const regex = new RegExp(`(${unique.map(term => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
    return escaped.replace(regex, '<mark>$1</mark>');
  }
  function updateCount() { $('#charCount').textContent = `${input.value.length.toLocaleString()} / 30,000`; }
  function renderHistory() {
    const rows = getHistory();
    const spam = rows.filter(row => row.classification === 'SPAM').length;
    const ham = rows.length - spam;
    $('#totalCount').textContent = rows.length;
    $('#spamCount').textContent = spam;
    $('#hamCount').textContent = ham;
    $('#spamRate').textContent = `${rows.length ? Math.round(spam / rows.length * 100) : 0}%`;
    $('#historyCount').textContent = `${rows.length} RECORD${rows.length === 1 ? '' : 'S'}`;
    $('#donutTotal').textContent = rows.length;
    $('#legendSpam').textContent = spam;
    $('#legendHam').textContent = ham;
    const angle = rows.length ? spam / rows.length * 360 : 0;
    $('#donutChart').style.background = `conic-gradient(var(--red) 0deg ${angle}deg, var(--green) ${angle}deg 360deg)`;
    const body = $('#historyBody');
    if (!rows.length) { body.innerHTML = '<tr class="no-history"><td colspan="5">Your analyzed emails will show up here.</td></tr>'; return; }
    body.innerHTML = rows.slice(0, 12).map(row => {
      const cls = row.classification === 'SPAM' ? 'spam' : 'ham';
      const risk = row.risk_level.toLowerCase();
      return `<tr><td><span class="tag ${cls}">${row.classification}</span></td><td class="email-preview" title="${escapeHtml(row.preview)}">${escapeHtml(row.preview)}</td><td class="risk-cell ${risk}">${row.risk_level} · ${row.risk_score}</td><td>${row.spam_probability}%</td><td>${escapeHtml(row.time)}</td></tr>`;
    }).join('');
  }
  function renderResult(data) {
    $('#emptyResult').classList.add('hidden'); $('#analysisResult').classList.remove('hidden');
    const isSpam = data.classification === 'SPAM';
    const verdict = $('#verdict'); verdict.textContent = data.classification; verdict.classList.toggle('ham', !isSpam);
    $('#probabilityValue').textContent = `${data.spam_probability}%`;
    $('#probabilityBar').style.width = `${data.spam_probability}%`;
    $('#riskValue').textContent = `${data.risk_score}/100`;
    const badge = $('#riskLevel'); badge.textContent = `${data.risk_level} RISK`; badge.className = `risk-badge ${data.risk_level.toLowerCase()}`;
    $('#riskGauge').style.width = `${data.risk_score}%`;
    $('#urlCount').textContent = data.url_count;
    $('#keywordCount').textContent = data.signals.keywords.length;
    $('#modelName').textContent = data.model;
    $('#reasonList').innerHTML = data.signals.reasons.map(reason => `<div class="reason-item"><i>◈</i><span>${escapeHtml(reason)}</span></div>`).join('');
    $('#highlightContent').innerHTML = highlight(data.text, data.signals.keywords.map(item => item.term));
    const state = $('#resultState'); state.innerHTML = '<i></i> ANALYSIS COMPLETE'; state.classList.add('ready');
  }
  async function analyze() {
    const button = $('#analyzeButton');
    if (input.value.trim().length < 8) { toast('Paste or upload an email first.'); input.focus(); return; }
    button.disabled = true; button.innerHTML = '<span>◌</span> Analyzing email…';
    const form = new FormData(); form.set('text', input.value); form.set('sender', senderInput.value);
    try {
      const response = await fetch('/api/analyze', {method:'POST', body:form});
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not analyze this email.');
      renderResult(data);
      const history = getHistory();
      history.unshift({classification:data.classification, preview:(data.text.split(/\r?\n/).find(line => line.trim()) || data.text).slice(0,180), risk_level:data.risk_level, risk_score:data.risk_score, spam_probability:data.spam_probability, time:new Date().toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})});
      setHistory(history); renderHistory(); toast('Email analysis complete.');
    } catch (error) { toast(error.message); }
    finally { button.disabled = false; button.innerHTML = '<span>⌕</span> Analyze email <span class="button-arrow">→</span>'; }
  }
  async function loadMetrics() {
    try {
      const response = await fetch('/api/metrics'); const data = await response.json();
      const entries = Object.entries(data.models).sort((a,b) => b[1].f1-a[1].f1);
      const best = entries[0]; $('#bestAccuracy').innerHTML = `${best[1].accuracy}<small>%</small>`; $('#bestModel').textContent = `${best[0]} · best F1`;
      $('#modelRows').innerHTML = entries.map(([name, score], index) => `<div class="model-row ${index===0?'best':''}"><span class="model-row-name">${escapeHtml(name)}</span><div class="model-track" title="Accuracy ${score.accuracy}% · Precision ${score.precision}% · Recall ${score.recall}% · F1 ${score.f1}%"><span style="width:${score.accuracy}%"></span></div><span class="model-row-score">${score.accuracy}%</span></div>`).join('');
    } catch { $('#modelRows').innerHTML = '<div class="loading-row">Model metrics are unavailable.</div>'; }
  }
  async function readTextFile(file) {
    if (file.size > 2 * 1024 * 1024) throw new Error('File exceeds the 2 MB limit.');
    if (file.name.toLowerCase().endsWith('.eml')) {
      const raw = await file.text();
      const subject = raw.match(/^Subject:\s*(.*(?:\r?\n[ \t].*)*)/im)?.[1]?.replace(/\r?\n[ \t]/g, ' ') || '';
      const from = raw.match(/^From:\s*(.*)/im)?.[1] || '';
      const boundary = raw.match(/boundary\s*=\s*"?([^";\r\n]+)/i)?.[1];
      let body = raw.split(/\r?\n\r?\n/).slice(1).join('\n\n');
      if (boundary) body = body.split(new RegExp(`--${boundary.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))[1]?.split(/\r?\n--/)[0] || body;
      body = body.replace(/^Content-[^\r\n]*\r?\n/gim, '').replace(/^MIME-Version:[^\r\n]*\r?\n/gim, '').trim();
      if (from && !senderInput.value) senderInput.value = from.replace(/^.*<|>.*$/g, '').trim();
      return `${subject ? `Subject: ${subject}\n` : ''}${from ? `From: ${from}\n` : ''}\n${body}`.trim();
    }
    return file.text();
  }
  $('#themeToggle').addEventListener('click', () => {
    const root = document.documentElement;
    const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = theme; localStorage.setItem('mail-sentinel-theme', theme);
    $('#themeGlyph').textContent = theme === 'dark' ? '☼' : '☾';
    $('#themeToggle').setAttribute('aria-label', `Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`);
  });
  const savedTheme = localStorage.getItem('mail-sentinel-theme');
  if (savedTheme === 'light' || savedTheme === 'dark') document.documentElement.dataset.theme = savedTheme;
  $('#themeGlyph').textContent = document.documentElement.dataset.theme === 'dark' ? '☼' : '☾';
  $('#themeToggle').setAttribute('aria-label', `Switch to ${document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'} theme`);
  input.addEventListener('input', updateCount);
  $('#clearText').addEventListener('click', () => {input.value=''; senderInput.value=''; updateCount(); uploadStatus.textContent=''; input.focus();});
  $('#analyzeButton').addEventListener('click', analyze);
  $('#sampleButton').addEventListener('click', () => { input.value='Subject: Congratulations, you are our winner!\n\nCongratulations! You have won a $10,000 lottery. Click here to claim your prize now. This limited time offer expires today. Verify your account details immediately to receive your cash prize.'; senderInput.value='rewards@secure-prize-claim.example.top'; updateCount(); input.focus(); toast('Sample email loaded. Select Analyze email to inspect it.'); });
  $('#emailFile').addEventListener('change', async event => {
    const file = event.target.files[0]; if (!file) return;
    try { input.value = await readTextFile(file); updateCount(); uploadStatus.className='upload-status'; uploadStatus.textContent=`Loaded ${file.name} · review the message, then analyze.`; }
    catch (error) { uploadStatus.className='upload-status error'; uploadStatus.textContent=error.message; }
    event.target.value='';
  });
  $('#imageFile').addEventListener('change', async event => {
    const file = event.target.files[0]; if (!file) return;
    if (file.size > 8 * 1024 * 1024) { uploadStatus.className='upload-status error'; uploadStatus.textContent='Image exceeds the 8 MB OCR limit.'; event.target.value=''; return; }
    uploadStatus.className='upload-status'; uploadStatus.textContent='Reading image text in your browser… this can take a moment.';
    try {
      if (!window.Tesseract) throw new Error('OCR library did not load. Check your internet connection and refresh.');
      const result = await Tesseract.recognize(file, 'eng', {logger: info => { if (info.status === 'recognizing text') uploadStatus.textContent = `Reading image text… ${Math.round((info.progress || 0)*100)}%`; }});
      const recognized = result.data.text.trim();
      if (recognized.length < 8) throw new Error('Could not read enough text. Try a clearer screenshot.');
      input.value = recognized.slice(0,30000); updateCount(); uploadStatus.textContent=`Text recognized from ${file.name} · review OCR text, then analyze.`; input.focus();
    } catch (error) { uploadStatus.className='upload-status error'; uploadStatus.textContent=error.message; }
    event.target.value='';
  });
  $('#exportCsv').addEventListener('click', () => {
    const rows = getHistory(); if (!rows.length) {toast('There is no history to export yet.'); return;}
    const quote = value => `"${String(value).replace(/"/g,'""')}"`;
    const csv = ['Classification,Preview,Risk Level,Risk Score,Spam Probability,Time', ...rows.map(r => [r.classification,r.preview,r.risk_level,r.risk_score,r.spam_probability,r.time].map(quote).join(','))].join('\r\n');
    const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([csv],{type:'text/csv'})); link.download='mail-sentinel-history.csv'; link.click(); URL.revokeObjectURL(link.href);
  });
  $('#clearHistory').addEventListener('click', () => {if (!getHistory().length) {toast('History is already empty.'); return;} setHistory([]); renderHistory(); toast('Local activity history cleared.');});
  renderHistory(); updateCount(); loadMetrics();
})();

