import React, { useEffect, useRef, useState, useCallback } from 'react';
import { createRoot } from 'react-dom/client';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { ListPlugin } from '@lexical/react/LexicalListPlugin';
import { TabIndentationPlugin } from '@lexical/react/LexicalTabIndentationPlugin';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { ListNode, ListItemNode, $createListNode, $createListItemNode } from '@lexical/list';
import { $getRoot, KEY_TAB_COMMAND, INDENT_CONTENT_COMMAND, OUTDENT_CONTENT_COMMAND, COMMAND_PRIORITY_HIGH } from 'lexical';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import './style.css';

const VERSION = '1.1';
const TARGET = 'Hôm nay tôi mua cổ phiếu FPT, đường dài thì ổn; nghĩ kỹ rồi hãy quyết định. Người già ở Huế ăn bưởi, phở, chè. Thuở ấy Ưu và Đạt thức khuya';
const HINT = 'Hoomf nay tooi mua coor phieeus FPT, dduwowngf daif thif oonr; nghix kyx roofi hayx quyeets ddinhj. Nguwowif giaf owr Huees awn buwowir, phowr, chef. Thuowr aays Uwu vaf DDatj thuwcs khuya';
const PANELS = [
  { id: 'textarea', name: '1. textarea có kiểm soát (React state)' },
  { id: 'input', name: '2. input có kiểm soát' },
  { id: 'ce', name: '3. contentEditable do React điều khiển (cách ngây thơ)' },
  { id: 'lexical', name: '4. Lexical + danh sách lồng (Tab / Shift-Tab)', outline: true },
  { id: 'tiptap', name: '5. Tiptap / ProseMirror + bullet (Tab / Shift-Tab)', outline: true },
  { id: 'raw', name: '6. textarea không kiểm soát (nhóm đối chứng)' },
];

// ---------- global event log ----------
const LOG = []; // last 200, report keeps 60
const STATS = {}; // per panel
const RESULTS = {}; // per panel
const MANUAL = {}; // per panel manual checks
const listeners = new Set();
function notify() { listeners.forEach(f => f()); updateTitle(); }
function stat(p) { return STATS[p] || (STATS[p] = { keydown: 0, k229: 0, compStart: 0, compEnd: 0, beforeinput: {}, input: 0, undoEv: 0, pasteOk: null, pasteText: null }); }
const t0 = performance.now();
function logEv(panel, e) {
  const s = stat(panel);
  let d = { p: panel, t: Math.round(performance.now() - t0), ty: e.type };
  if (e.type === 'keydown') { s.keydown++; if (e.keyCode === 229) s.k229++; d.k = e.key; d.kc = e.keyCode; d.ic = e.isComposing; }
  else if (e.type.startsWith('composition')) { if (e.type === 'compositionstart') s.compStart++; if (e.type === 'compositionend') s.compEnd++; d.data = e.data; }
  else if (e.type === 'beforeinput') { s.beforeinput[e.inputType] = (s.beforeinput[e.inputType] || 0) + 1; if (e.inputType === 'historyUndo') s.undoEv++; d.it = e.inputType; d.data = e.data; d.ic = e.isComposing; }
  else if (e.type === 'input') { s.input++; d.it = e.inputType; d.data = e.data; d.ic = e.isComposing; }
  else if (e.type === 'paste') { const txt = (e.clipboardData && e.clipboardData.getData('text/plain')) || ''; s.pasteText = txt.slice(0, 200); s.pasteOk = norm(txt) === norm(TARGET); d.data = txt.slice(0, 40); }
  LOG.push(d); if (LOG.length > 200) LOG.shift();
}
const EVS = ['keydown', 'compositionstart', 'compositionupdate', 'compositionend', 'beforeinput', 'input', 'paste', 'copy'];
function useInstrument(panel) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const h = e => logEv(panel, e);
    EVS.forEach(n => el.addEventListener(n, h, true));
    return () => EVS.forEach(n => el.removeEventListener(n, h, true));
  }, [panel]);
  return ref;
}

// ---------- compare ----------
function norm(s) { return (s || '').normalize('NFC').replace(/\s+/g, ' ').trim(); }
function diff(a, b) { // a = target, b = got ; LCS on code points
  const A = [...a], B = [...b]; const n = A.length, m = B.length;
  if (n * m > 400000) return { ops: [], lost: -1, extra: -1 };
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const ops = []; let i = 0, j = 0;
  while (i < n && j < m) { if (A[i] === B[j]) { ops.push(['=', A[i]]); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) { ops.push(['-', A[i]]); i++; } else { ops.push(['+', B[j]]); j++; } }
  while (i < n) ops.push(['-', A[i++]]); while (j < m) ops.push(['+', B[j++]]);
  let lost = 0, extra = 0, dup = 0;
  ops.forEach((o, k) => { if (o[0] === '-') lost++; if (o[0] === '+') { extra++; const prev = ops[k - 1], next = ops[k + 1]; if ((prev && prev[1] === o[1]) || (next && next[1] === o[1])) dup++; } });
  const merged = []; for (const o of ops) { const last = merged[merged.length - 1]; if (last && last[0] === o[0]) last[1] += o[1]; else merged.push([o[0], o[1]]); }
  return { ops: merged, lost, extra, dup };
}
function analyse(panel, rawText, extra = {}) {
  const raw = (rawText || '').replace(/\u00a0/g, ' ');
  const got = norm(raw);
  const isNFC = raw === raw.normalize('NFC');
  const hasComb = /[\u0300-\u036f]/.test(raw);
  const d = diff(TARGET, got);
  const compact = raw.replace(/\s+/g, ' ').trim();
  RESULTS[panel] = {
    len: [...got].length, rawPass: compact === TARGET, nfcPass: got === TARGET, form: isNFC ? (hasComb ? 'NFC+combining?' : 'NFC') : 'NFD/mixed',
    lost: d.lost, extra: d.extra, dup: d.dup,
    diff: d.ops.filter(o => o[0] !== '=').slice(0, 20).map(o => o[0] + JSON.stringify(o[1])).join(' '),
    text: got.slice(0, 220), ...extra,
  };
  notify();
}
function updateTitle() {
  const parts = PANELS.map(p => { const r = RESULTS[p.id]; if (!r) return p.id + ':-'; return p.id + ':' + (r.nfcPass ? 'PASS' : 'FAIL') + '/' + r.len + '/L' + r.lost + 'X' + r.extra + (r.depth != null ? '/D' + r.depth : ''); });
  document.title = 'TL|' + parts.join('|');
}

function useTick() { const [, set] = useState(0); useEffect(() => { const f = () => set(x => x + 1); listeners.add(f); return () => listeners.delete(f); }, []); }

// ---------- editors ----------
function PTextarea({ id }) { const [v, setV] = useState(''); useEffect(() => analyse(id, v), [v]); return <textarea data-edit rows={4} value={v} onChange={e => setV(e.target.value)} />; }
function PInput({ id }) { const [v, setV] = useState(''); useEffect(() => analyse(id, v), [v]); return <input data-edit value={v} onChange={e => setV(e.target.value)} />; }
function PRaw({ id }) { return <textarea data-edit rows={4} defaultValue="" onInput={e => analyse(id, e.currentTarget.value)} />; }
function PCE({ id }) { const [v, setV] = useState(''); useEffect(() => analyse(id, v), [v]); return <div data-edit className="ce" contentEditable suppressContentEditableWarning onInput={e => setV(e.currentTarget.innerText)}>{v}</div>; }
function depthOf(el) { let max = 0; el.querySelectorAll('li').forEach(li => { let d = 0, n = li; while (n && n !== el) { if (n.tagName === 'UL' || n.tagName === 'OL') d++; n = n.parentElement; } max = Math.max(max, d); }); return max; }
function textOf(el) { return el ? el.innerText : ''; }
function LexTabs() {
  const [editor] = useLexicalComposerContext();
  useEffect(() => editor.registerCommand(KEY_TAB_COMMAND, e => { e.preventDefault(); return editor.dispatchCommand(e.shiftKey ? OUTDENT_CONTENT_COMMAND : INDENT_CONTENT_COMMAND, undefined); }, COMMAND_PRIORITY_HIGH), [editor]);
  return <IndentBtns onIn={() => editor.dispatchCommand(INDENT_CONTENT_COMMAND, undefined)} onOut={() => editor.dispatchCommand(OUTDENT_CONTENT_COMMAND, undefined)} />;
}
function IndentBtns({ onIn, onOut }) {
  const keep = e => e.preventDefault();
  return <div className="ind"><button onMouseDown={keep} onTouchStart={keep} onClick={onOut}>← Lùi</button><button onMouseDown={keep} onTouchStart={keep} onClick={onIn}>Thụt →</button><span className="muted"> (iPhone không có phím Tab: dùng 2 nút này)</span></div>;
}
function PLexical({ id }) {
  const wrap = useRef(null);
  const cfg = { namespace: 'telex', nodes: [ListNode, ListItemNode], onError: e => console.error(e), theme: { list: { nested: { listitem: 'nested-li' } } },
    editorState: () => { $getRoot().append($createListNode('bullet').append($createListItemNode())); } };
  const onMut = () => { const el = wrap.current && wrap.current.querySelector('[contenteditable]'); if (el) analyse(id, textOf(el), { depth: depthOf(el) }); };
  useEffect(() => { const el = wrap.current; const mo = new MutationObserver(onMut); mo.observe(el, { subtree: true, childList: true, characterData: true }); return () => mo.disconnect(); }, []);
  return <div ref={wrap}><LexicalComposer initialConfig={cfg}>
    <RichTextPlugin contentEditable={<ContentEditable data-edit className="ce" />} placeholder={null} ErrorBoundary={LexicalErrorBoundary} />
    <HistoryPlugin /><ListPlugin /><LexTabs />
  </LexicalComposer></div>;
}
function PTiptap({ id }) {
  const editor = useEditor({ extensions: [StarterKit], content: '<ul><li><p></p></li></ul>',
    onUpdate: ({ editor }) => analyse(id, editor.view.dom.innerText, { depth: depthOf(editor.view.dom) }),
    editorProps: { attributes: { class: 'ce', 'data-edit': '1' } } });
  return <><EditorContent editor={editor} /><IndentBtns onIn={() => editor && editor.chain().focus().sinkListItem('listItem').run()} onOut={() => editor && editor.chain().focus().liftListItem('listItem').run()} /></>;
}
const COMP = { textarea: PTextarea, input: PInput, ce: PCE, lexical: PLexical, tiptap: PTiptap, raw: PRaw };

function Manual({ id, outline }) {
  useTick();
  const m = MANUAL[id] || (MANUAL[id] = {});
  const items = [['undo', 'Hoàn tác (⌘Z / lắc máy)'], ['paste', 'Chọn hết → chép → dán lại'], ...(outline ? [['tab', 'Tab thụt / Shift-Tab lùi']] : [])];
  return <div className="manual">{items.map(([k, label]) => <span key={k}>{label}: 
    {['đúng', 'lỗi'].map(v => <button key={v} className={m[k] === v ? 'on ' + (v === 'đúng' ? 'ok' : 'bad') : ''} onClick={() => { m[k] = v; notify(); }}>{v}</button>)}</span>)}</div>;
}
function Panel({ p }) {
  useTick();
  const ref = useInstrument(p.id);
  const C = COMP[p.id]; const r = RESULTS[p.id]; const s = STATS[p.id];
  return <section data-panel={p.id} className="panel">
    <h3>{p.name}</h3>
    <div ref={ref}><C id={p.id} /></div>
    <div className={'res ' + (r ? (r.nfcPass ? 'ok' : 'bad') : '')}>
      {r ? <>{r.nfcPass ? 'ĐẠT' : 'CHƯA ĐẠT'} · {r.len}/{[...TARGET].length} ký tự · mất {r.lost} · thừa {r.extra} (lặp {r.dup}) · dạng {r.form}{r.depth != null ? ' · độ sâu bullet ' + r.depth : ''}
        {r.diff && <div className="diff">Khác: {r.diff}</div>}</> : 'Chưa gõ'}
      {s && <div className="stat">phím {s.keydown} · 229: {s.k229} · composition {s.compStart}/{s.compEnd} · undo-ev {s.undoEv}{s.pasteOk != null ? ' · dán khớp: ' + (s.pasteOk ? 'có' : 'không') : ''}</div>}
    </div>
    <Manual id={p.id} outline={p.outline} />
  </section>;
}
function buildReport() {
  return JSON.stringify({ v: VERSION, at: new Date().toISOString(), ua: navigator.userAgent, lang: navigator.language, target: TARGET,
    results: RESULTS, manual: MANUAL, stats: STATS, events: LOG.slice(-60) });
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) {
    const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok; }
}
function focusFromHash() {
  const m = location.hash.match(/focus=(\w+)/); if (!m) return;
  setTimeout(() => { const el = document.querySelector('[data-panel=' + m[1] + '] [data-edit], [data-panel=' + m[1] + '] [contenteditable]'); if (el) { el.scrollIntoView({ block: 'center' }); el.focus(); } }, 400);
}
function App() {
  useTick();
  const [msg, setMsg] = useState(''); const [show, setShow] = useState(false);
  useEffect(() => { focusFromHash(); window.addEventListener('hashchange', focusFromHash); window.__telexReport = buildReport; updateTitle(); }, []);
  return <main>
    <h1>Phòng thử gõ Telex · v{VERSION}</h1>
    <p className="muted">Gõ câu dưới đây vào <b>từng ô</b>, bằng bàn phím Tiếng Việt kiểu Telex. Trang tự so chữ gõ ra với câu mẫu. Không gửi gì đi đâu; chỉ khi bấm «Chép báo cáo» thì báo cáo vào bộ nhớ tạm.</p>
    <div className="target"><div className="lbl">Câu mẫu</div>{TARGET}</div>
    <div className="hint"><div className="lbl">Phím Telex gợi ý</div><code>{HINT}</code></div>
    {PANELS.map(p => <Panel key={p.id} p={p} />)}
    <div className="bar">
      <button className="primary" onClick={async () => { const ok = await copyText(buildReport()); setMsg(ok ? 'Đã chép báo cáo. Dán vào chat cho Grok.' : 'Không chép được, bấm «Hiện báo cáo» rồi tự chọn chữ.'); }}>Chép báo cáo</button>
      <button onClick={() => setShow(s => !s)}>Hiện báo cáo</button> <span>{msg}</span>
    </div>
    {show && <textarea className="report" readOnly value={buildReport()} onFocus={e => e.target.select()} />}
  </main>;
}
createRoot(document.getElementById('root')).render(<App />);
