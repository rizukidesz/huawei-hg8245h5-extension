// HG8245H5 Console content ui-base.js: icons, theme, CSS, formatters, validators, shared state, HTML helpers.
// Part 5 of 13. Classic script, shared global scope. Load order follows manifest.json.
'use strict';
var ICONS = {
  globe: '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/></svg>',
  wifi: '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 10a12 12 0 0 1 16 0"/><path d="M7 13.5a7.5 7.5 0 0 1 10 0"/><path d="M10 17a3 3 0 0 1 4 0"/><circle cx="12" cy="19.5" r="1" fill="currentColor"/></svg>',
  refresh: '<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 3v4h-4"/></svg>',
  out: '<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M14 4h5v16h-5"/><path d="M10 8l-4 4 4 4"/><path d="M6 12h10"/></svg>',
  eye: '<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><ellipse cx="12" cy="12" rx="8" ry="5"/><circle cx="12" cy="12" r="2" fill="currentColor"/></svg>',
  eyeOff: '<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><ellipse cx="12" cy="12" rx="8" ry="5"/><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M4 4l16 16"/></svg>',
  home: '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11l8-7 8 7"/><path d="M6 10v10h12V10"/></svg>',
  revert: '<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 12a8 8 0 1 0 2.3-5.6"/><path d="M4 3v4h4"/></svg>',
  power: '<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3v9"/><path d="M6.3 6.3a8 8 0 1 0 11.4 0"/></svg>',
  chip: '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/></svg>',
  pulse: '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h4l3-8 4 16 3-8h6"/></svg>',
  pencil: '<svg aria-hidden="true" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  lock: '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>',
  help: '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.4 2.3c-.8.3-.9 1-.9 1.7"/><circle cx="12" cy="17" r=".5" fill="currentColor"/></svg>',
  term: '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3 3-3 3"/><path d="M12 15h5"/></svg>',
  chev: '<svg class="chev" aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
  sun: '<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19"/></svg>',
  moon: '<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>',
  auto: '<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>',
  search: '<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4-4"/></svg>'
};
var THEME_KEY = 'hgconsole-theme';
function sysTheme() { return (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) ? 'light' : 'dark'; }
function themePref() { try { var p = localStorage.getItem(THEME_KEY); return (p === 'light' || p === 'dark' || p === 'auto') ? p : 'auto'; } catch (e) { return 'auto'; } }
function applyThemePref(p) { document.documentElement.setAttribute('data-theme', p === 'auto' ? sysTheme() : (p === 'light' ? 'light' : 'dark')); }
function themeLabel() { var p = themePref(); return p === 'light' ? ICONS.sun + ' Light' : p === 'dark' ? ICONS.moon + ' Dark' : ICONS.auto + ' Follow system'; }
function setTheme(p) {
  if (p !== 'light' && p !== 'dark' && p !== 'auto') p = 'auto';
  try { localStorage.setItem(THEME_KEY, p); } catch (e) {}
  applyThemePref(p);
  var b = document.getElementById('btn-theme');
  if (b) b.innerHTML = themeLabel();
  var st = document.getElementById('theme-status');
  if (st) st.textContent = 'Theme: ' + (p === 'light' ? 'Light' : p === 'dark' ? 'Dark' : 'Follow system');
}
function cycleTheme() { var p = themePref(); setTheme(p === 'dark' ? 'light' : (p === 'light' ? 'auto' : 'dark')); }

var CSS = [
  ':root{--bg:#0e1216;--panel:#161c22;--panel2:#1e262e;--line:#2a343d;--gaugetrack:#7b8894;--cline:#6b7682;--txt:#e4ebf1;--dim:#93a0ab;--acc:#3ddc84;--acc2:#2fb26c;--acc-ink:#05271a;--warn:#e8b046;--bad:#ef5b52;--accbg:rgba(61,220,132,.13);--accline:rgba(61,220,132,.5);--warnbg:rgba(232,176,70,.12);--warnline:rgba(232,176,70,.5);--badline:rgba(239,91,82,.5);--badbg:rgba(239,91,82,.08);--shadow:0 1px 2px rgba(0,0,0,.3),0 10px 26px rgba(0,0,0,.26);--mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;--r:10px;--r2:7px;--r3:14px;}',
  ':root[data-theme="light"]{--bg:#f4f6f8;--panel:#ffffff;--panel2:#eceff2;--line:#dde2e7;--gaugetrack:#67727b;--cline:#7a8691;--txt:#18212a;--dim:#586673;--acc:#0f7a44;--acc2:#0c6338;--acc-ink:#ffffff;--warn:#8a5a0f;--bad:#be352d;--accbg:rgba(15,122,68,.10);--accline:rgba(15,122,68,.45);--warnbg:rgba(138,90,15,.10);--warnline:rgba(138,90,15,.45);--badline:rgba(190,53,45,.45);--badbg:rgba(190,53,45,.10);--shadow:0 1px 2px rgba(16,24,32,.08),0 10px 26px rgba(16,24,32,.10);}',
  '*{box-sizing:border-box}',
  'html,body{margin:0;padding:0;background:var(--bg);color:var(--txt);font:15px/1.55 -apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased}',
  'body{transition:background-color .25s ease,color .25s ease}',
  'a{color:var(--acc)}button{font:inherit;cursor:pointer}input,select,textarea{font:inherit;font-size:16px}',
  'select,label.check,input[type=checkbox],input[type=radio]{cursor:pointer}',
  ':focus-visible{outline:2px solid var(--acc);outline-offset:2px;border-radius:4px}',
  '.linkbtn{background:none;border:none;color:var(--acc);font:inherit;padding:6px 8px;text-decoration:underline;cursor:pointer;min-height:44px;display:inline-flex;align-items:center}',
  '#hgconsole{text-align:left}',
  '.shell{display:flex;min-height:100vh;align-items:stretch}',
  '.side{width:248px;flex:none;background:var(--panel);border-right:1px solid var(--line);padding:16px 12px;position:sticky;top:0;height:100vh;overflow-y:auto;display:flex;flex-direction:column;gap:2px}',
  '.main{flex:1;min-width:0}',
  '.wrap{max-width:1360px;margin:0 auto;padding:26px 30px 56px}',
  '.s-brand{display:flex;align-items:center;gap:11px;padding:4px 8px 16px;margin-bottom:6px;border-bottom:1px solid var(--line)}',
  '.s-brand .mark{width:38px;height:38px;flex:none;border-radius:11px;display:flex;align-items:center;justify-content:center;color:var(--acc-ink);background:var(--acc);box-shadow:var(--shadow)}',
  '.s-brand b{font-size:15px;display:block;line-height:1.25;letter-spacing:.2px}',
  '.s-brand small{display:block;color:var(--dim);font-size:12px;font-family:var(--mono);white-space:nowrap}',
  '.role-pill{display:inline-block;font-size:11px;font-weight:600;color:var(--acc);background:var(--accbg);border-radius:99px;padding:2px 9px;margin-top:5px;white-space:nowrap}',
  '.role-pill.limited{color:var(--warn);background:var(--warnbg)}',
  '.s-group{font-size:11px;text-transform:uppercase;letter-spacing:.9px;color:var(--dim);padding:14px 12px 5px;font-weight:600}',
  '.nav-btn{display:flex;align-items:center;gap:11px;width:100%;background:transparent;border:none;border-radius:var(--r2);color:var(--dim);padding:10px 12px;min-height:44px;font-weight:600;font-size:14px;text-align:left;transition:background-color .15s,color .15s}',
  '.nav-btn:hover{color:var(--txt);background:var(--panel2)}',
  '.nav-btn[aria-selected="true"]{color:var(--acc);background:var(--accbg)}',
  '.nav-btn .chev{margin-left:auto;flex:none;transition:transform .15s}',
  '.nav-btn[aria-expanded="true"] .chev{transform:rotate(90deg)}',
  '.s-subs{display:flex;flex-direction:column;gap:1px;margin:2px 0 8px 24px;padding-left:9px;border-left:1px solid var(--line)}',
  '.sub-btn{background:transparent;border:none;color:var(--dim);text-align:left;padding:7px 10px;min-height:44px;font-size:13px;border-radius:var(--r2);transition:background-color .15s,color .15s}',
  '.sub-btn:hover{color:var(--txt);background:var(--panel2)}',
  '.sub-btn[aria-current="true"]{color:var(--acc);background:var(--panel2)}',
  '.s-actions{margin-top:auto;padding-top:16px;display:flex;flex-direction:column;gap:8px}',
  '.s-actions .btn{width:100%;justify-content:flex-start}',
  '.btn{display:inline-flex;align-items:center;gap:7px;border:1px solid var(--cline);background:var(--panel);color:var(--txt);border-radius:var(--r2);padding:8px 14px;min-height:44px;text-decoration:none;font-weight:500;transition:border-color .15s,background-color .15s,transform .05s}',
  '.btn:hover{border-color:var(--acc)}',
  '.btn:active{transform:translateY(1px)}',
  '.btn.primary{background:var(--acc);border-color:var(--acc);color:var(--acc-ink);font-weight:650}',
  '.btn.primary:hover{background:var(--acc2);border-color:var(--acc2)}',
  '.btn.danger{color:var(--bad);border-color:var(--badline)}',
  '.btn.danger:hover{background:var(--badbg);border-color:var(--bad)}',
  '.btn.small{min-height:44px;padding:5px 11px;font-size:13px}',
  '.btn:disabled{opacity:.5;cursor:not-allowed}',
  '.btn.icon-on{border-color:var(--acc);color:var(--acc)}',
  '.toolbar{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;align-items:center}',
  '.chip{border:1px solid var(--cline);background:var(--panel);color:var(--dim);border-radius:99px;padding:9px 16px;min-height:44px;transition:border-color .15s,background-color .15s,color .15s}',
  '.chip:hover{color:var(--txt);border-color:var(--acc)}',
  '.chip[aria-pressed="true"]{background:var(--acc);border-color:var(--acc);color:var(--acc-ink);font-weight:650}',
  '.toolbar.subnav{position:sticky;top:0;z-index:50;background:var(--bg);padding:10px 2px;border-bottom:1px solid var(--line);margin-bottom:16px;display:none}',
  '.search{margin-left:auto;background:var(--bg);border:1px solid var(--cline);border-radius:var(--r2);color:var(--txt);padding:8px 12px;min-width:220px;min-height:44px}',
  '.sel{width:100%;background:var(--bg);border:1px solid var(--cline);border-radius:var(--r2);color:var(--txt);padding:9px 12px;min-height:44px}',
  '.field input:focus,.sel:focus,.search:focus{border-color:var(--acc)}',
  'input:-webkit-autofill,input:-webkit-autofill:hover,input:-webkit-autofill:focus{-webkit-text-fill-color:var(--txt);-webkit-box-shadow:0 0 0 60px var(--bg) inset;caret-color:var(--txt)}',
  '.term{background:var(--bg);border:1px solid var(--line);border-radius:var(--r);padding:12px;font-family:var(--mono);font-size:12.5px;white-space:pre-wrap;word-break:break-word;max-height:420px;overflow:auto;margin:8px 0 0}',
  '.gauge{position:relative;width:220px;margin:6px 0 4px}',
  '.gauge{max-width:100%}.gauge svg{max-width:100%;height:auto}',
  '.gauge-num{position:absolute;left:0;right:0;bottom:-6px;text-align:center}',
  '.gauge-num span{font-size:32px;font-weight:700;font-family:var(--mono)}',
  '.gauge-num small{display:block;color:var(--dim);font-size:12px}',
  '.strip{margin:4px 0 24px;border:1px solid var(--line);border-radius:var(--r3);background:var(--panel2);box-shadow:var(--shadow);padding:18px 20px;display:flex;gap:18px;flex-wrap:wrap;align-items:center}',
  '.strip .idx{font-family:var(--mono);font-size:11px;color:var(--dim);text-transform:uppercase;letter-spacing:1px}',
  '.status{font-size:22px;font-weight:700;letter-spacing:.2px}',
  '.status.up{color:var(--acc)}.status.down{color:var(--bad)}.status.unknown{color:var(--warn)}',
  '.meta{font-family:var(--mono);font-size:13px;color:var(--dim);display:flex;gap:16px;flex-wrap:wrap}',
  '.meta b{color:var(--txt);font-weight:600}',
  '.dim{color:var(--dim)}.nowrap{white-space:nowrap}',
  'h2.sec{font-size:12px;text-transform:uppercase;letter-spacing:.8px;color:var(--dim);margin:28px 0 11px;display:flex;align-items:center;gap:9px;font-weight:700}',
  'h2.sec .n{font-family:var(--mono);color:var(--acc);background:var(--accbg);border-radius:5px;padding:1px 6px;letter-spacing:0;font-weight:600}',
  '.h-sub{font-size:14px;margin:14px 0 6px}',
  '.panel{border:1px solid var(--line);border-radius:var(--r);background:var(--panel);padding:16px 18px;box-shadow:var(--shadow)}',
  '.panel + .panel{margin-top:14px}',
  '.kv{display:grid;grid-template-columns:auto 1fr;gap:6px 16px;margin:10px 0 2px;font-size:14px}',
  '.kv dt{color:var(--dim);font-size:13px}',
  '.kv dd{margin:0;font-family:var(--mono);font-size:13px;word-break:break-all}',
  '.wifi-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}',
  '.radio h3{margin:0 0 2px;font-size:16px}',
  '.radio .band{font-family:var(--mono);font-size:12px;color:var(--acc)}',
  '.field{margin:10px 0}',
  '.field label{display:block;font-size:13px;color:var(--dim);margin-bottom:5px}',
  '.field input[type=text],.field input[type=password]{width:100%;background:var(--bg);border:1px solid var(--cline);border-radius:var(--r2);color:var(--txt);padding:9px 12px;min-height:44px}',
  '.row2{display:flex;gap:10px;flex-wrap:wrap}.row2 .field{flex:1}',
  '.pw-wrap{display:flex;gap:8px}.pw-wrap input{flex:1}',
  '.check{display:flex;align-items:center;gap:9px;margin:9px 0;font-size:14px;min-height:44px}',
  '.check input{width:19px;height:19px;accent-color:var(--acc)}',
  '.formline{display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end;margin-top:10px}',
  '.formline .field{margin:0;flex:1;min-width:150px}',
  '.msg{font-size:13px;margin-top:9px;min-height:20px}',
  '.msg.ok{color:var(--acc)}.msg.err{color:var(--bad)}',
  '.checkrow{display:flex;gap:12px;align-items:flex-start;padding:11px 2px;border-bottom:1px solid var(--line)}',
  '.checkrow:last-child{border-bottom:none}',
  '.checkrow .dot{flex:none;width:10px;height:10px;border-radius:99px;margin-top:6px}',
  '.dot.ok{background:var(--acc)}.dot.warn{background:var(--warn)}.dot.bad{background:var(--bad)}',
  '.checkrow b{display:block;font-size:14px}',
  '.checkrow span{color:var(--dim);font-size:13px}',
  '.attr{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap;padding:9px 2px;border-bottom:1px solid var(--line);font-size:14px}',
  '.attr:last-child{border-bottom:none}',
  '.attr a{font-family:var(--mono);font-size:13px;overflow-wrap:anywhere}',
  '.attr span{color:var(--dim);font-size:13px}',
  '.warnbox{border:1px solid var(--warnline);background:var(--warnbg);border-radius:var(--r2);padding:10px 14px;font-size:13px;color:var(--warn);margin:10px 0}',
  '.warnbox.bad{border-color:var(--badline);color:var(--bad);background:var(--badbg)}',
  '.login-box{max-width:420px;margin:7vh auto 0}',
  '.login-box .panel{padding:24px}',
  '.login-box h1{margin:0 0 4px;font-size:20px}',
  '.login-box .sub{color:var(--dim);font-size:13px;margin:0 0 8px}',
  '.foot{margin-top:30px;color:var(--dim);font-size:12px;display:flex;gap:14px;flex-wrap:wrap;border-top:1px solid var(--line);padding-top:16px}',
  '.updated{font-family:var(--mono);font-size:12px;color:var(--dim)}',
  '.sig{display:inline-flex;gap:3px;align-items:flex-end;height:14px;vertical-align:-2px}',
  '.sig i{width:4px;background:var(--gaugetrack);border-radius:1px}',
  '.sig i.f{background:var(--acc)}.sig i:nth-child(1){height:4px}.sig i:nth-child(2){height:7px}.sig i:nth-child(3){height:10px}.sig i:nth-child(4){height:13px}',
  'table.grid{width:100%;border-collapse:collapse;font-size:14px}',
  'table.grid th{text-align:left;font-size:12px;text-transform:uppercase;letter-spacing:.6px;color:var(--dim);font-weight:600;padding:9px 10px;border-bottom:1px solid var(--line)}',
  'table.grid td{padding:10px;border-bottom:1px solid var(--line);vertical-align:top;min-width:0;word-break:break-word}',
  'table.grid tbody tr{transition:background-color .12s}',
  'table.grid tbody tr:hover{background:var(--panel2)}',
  'table.grid tr:last-child td{border-bottom:none}',
  '.mono{font-family:var(--mono);font-size:13px}',
  '.pill{display:inline-block;font-size:12px;border:1px solid var(--line);border-radius:99px;padding:2px 10px;color:var(--dim);white-space:nowrap}',
  '.pill.on{color:var(--acc);border-color:var(--accline)}.pill.off{color:var(--dim)}.pill.warn{color:var(--warn);border-color:var(--warnline)}.pill.bad{color:var(--bad);border-color:var(--badline)}',
  '.state{padding:28px 10px;text-align:center;color:var(--dim)}',
  '.state.left{text-align:left}',
  '.state .t{font-size:16px;color:var(--txt);margin:0 0 6px}',
  '.state p{margin:0 0 12px}',
  '.progress{height:10px;background:var(--bg);border:1px solid var(--line);border-radius:6px;overflow:hidden}',
  '.progress .bar{height:100%;background:var(--acc);width:0%;transition:width .2s}',
  '@media(max-width:900px){.shell{flex-direction:column;align-items:stretch}.side{width:auto;height:auto;position:static;border-right:none;border-bottom:1px solid var(--line);padding:12px}.s-brand{border-bottom:none;margin-bottom:0;padding-bottom:8px}.s-nav{display:flex;overflow-x:auto;gap:6px;padding-bottom:4px}.s-nav>div{display:contents}.s-group{display:none}.nav-btn{white-space:nowrap;border-radius:var(--r2)}.s-subs{display:none}.s-actions{flex-direction:row;flex-wrap:wrap}.s-actions .btn{width:auto}.wrap{padding:18px 15px 44px}.toolbar.subnav{display:flex}.toolbar.subnav{flex-wrap:nowrap;overflow-x:auto}}',
  '@media(max-width:760px){.wifi-grid{grid-template-columns:1fr}.search{margin-left:0;width:100%}table.grid thead{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}table.grid tr{display:block;border:1px solid var(--line);border-radius:var(--r2);margin-bottom:10px;padding:6px 4px}table.grid tbody tr:hover{background:transparent}table.grid td{display:flex;justify-content:space-between;gap:12px;border-bottom:1px dashed var(--line)}table.grid td:last-child{border-bottom:none;justify-content:flex-end}table.grid td::before{content:attr(data-h);color:var(--dim);font-size:12px;text-transform:uppercase;letter-spacing:.5px}table.grid td:not([data-h])::before,table.grid td[data-h=""]::before{display:none}table.grid td[colspan]{display:block}}',
  '#hgconsole-palette{position:fixed;inset:0;z-index:2147483646;background:rgba(0,0,0,.5);display:flex;align-items:flex-start;justify-content:center;padding:12vh 16px 16px}',
  '.pal-box{width:100%;max-width:560px;background:var(--panel);border:1px solid var(--line);border-radius:var(--r);box-shadow:var(--shadow);overflow:hidden;max-height:70vh;display:flex;flex-direction:column}',
  '.pal-input{border:none;border-bottom:1px solid var(--line);background:var(--panel);color:var(--txt);padding:14px 16px;font-size:16px;outline:none}',
  '.pal-input:focus{box-shadow:inset 0 -2px 0 var(--acc)}',
  '.pal-list{overflow-y:auto}',
  '.pal-item{display:block;width:100%;text-align:left;background:transparent;border:none;color:var(--txt);padding:11px 16px;font-size:14px;min-height:44px;cursor:pointer}',
  '.pal-item:hover,.pal-item.sel{background:var(--accbg);color:var(--acc)}',
  '.pal-empty{padding:16px;color:var(--dim);font-size:14px}',
  '::placeholder{color:var(--dim);opacity:1}',
  '@media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}',
  '.vh{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}',
  '.skip{position:absolute;left:12px;top:-56px;z-index:100;background:var(--acc);color:var(--acc-ink);padding:8px 14px;border-radius:7px;font-weight:600}',
  '.skip:focus{top:12px}'
].join('\n');

function bars(rssi) {
  var n = 0;
  if (rssi != null) n = rssi >= -55 ? 4 : rssi >= -65 ? 3 : rssi >= -75 ? 2 : 1;
  var lbl = rssi == null ? 'wired' : rssi + ' dBm';
  var s = '<span class="sig" role="img" aria-label="' + lbl + '" title="' + lbl + '">';
  for (var i = 0; i < 4; i++) s += '<i class="' + (i < n ? 'f' : '') + '"></i>';
  return s + '</span>';
}
function fmtLease(sec) {
  var s = parseInt(sec, 10);
  if (isNaN(s) || s <= 0) return '-';
  if (s < 3600) return Math.floor(s / 60) + ' min';
  return Math.floor(s / 3600) + ' h ' + Math.floor(s % 3600 / 60) + ' min';
}
function fmtDur(min) {
  if (!min) return '-';
  if (min < 60) return min + ' min';
  var h = Math.floor(min / 60);
  return h + ' h ' + (min % 60) + ' min';
}
function fmtUptime(sec) {
  if (sec == null) return '-';
  var d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600), m = Math.floor(sec % 3600 / 60);
  if (d > 0) return d + ' d ' + h + ' h';
  if (h > 0) return h + ' h ' + m + ' min';
  return m + ' min';
}
function fmtBytes(n) {
  if (n == null) return '-';
  if (n < 1024) return n + ' B';
  var u = ['KB', 'MB', 'GB', 'TB'], v = n / 1024, i = 0;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return (v >= 100 ? Math.round(v) : v.toFixed(1)) + ' ' + u[i];
}
function now() {
  var d = new Date();
  function p(n) { return (n < 10 ? '0' : '') + n; }
  return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
}
function validIp(s) {
  var m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s || '');
  if (!m) return false;
  return m.slice(1).every(function (o) { return +o <= 255; });
}
function validMac(s) {
  return /^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$/.test(s || '');
}
function validDnsIp(s) {
  var n = normIp(s);
  return validIp(n) && n !== '0.0.0.0' && n !== '255.255.255.255';
}
function checkLanIp(ip) {
  ip = normIp(ip);
  if (!validIp(ip) || ip === '0.0.0.0') return 'Invalid IP format.';
  var lastOct = String(ip).split('.')[3];
  if ((lastOct === '0' || lastOct === '255') && !maskWiderThan24(S.dhcpSrvFull && S.dhcpSrvFull.mask)) return 'Invalid IP format.';
  var host = normIp(String(ROUTER_HOST || '').split(':')[0]);
  if (host && ip === host) return 'That is the router address itself.';
  var base = '192.168.100';
  try {
    var hn = (typeof location !== 'undefined' && location.hostname) ? location.hostname : '';
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hn)) base = hn.split('.').slice(0, 3).join('.');
    else if (S.dhcpSrvFull && validIp(S.dhcpSrvFull.gw)) base = S.dhcpSrvFull.gw.split('.').slice(0, 3).join('.');
  } catch (e) {}
  if (ip.split('.').slice(0, 3).join('.') !== base) {
    if (!confirm('IP ' + ip + ' is outside ' + base + '.x. Continue?')) return 'Canceled.';
  }
  return null;
}

var S = {
  tab: 'overview', loaded: {}, pendingNotice: null,
  devices: [], stats: {}, radios: [], wan: [], wanStats: null,
  sys: null, optic: null, eth: [], wlaninfo: null,
  mac: { list: [], whitelist: false }, dhcpStatic: [], dhcpLeases: [], dmz: [],
  ont: null, dhcpSrv: null, firewall: '', alg: [], tr069: null,
  selftest: [], support: null, fwpage: null,
  prov: null, voip: [], wlanStats: [], sta: [], staAt: '', nap: [], napAt: '',
  speed: null, speedRunning: false, lab: [], labRunning: false, crackRunning: false,
  speedAbort: null, speedStopped: false, speedControllers: null, speedLocal: null, speedPhase: '', speedHist: [], avail: [], cfgText: '', cfgPatched: '', cfgUsers: [], cfgCli: [], cfgTelnet: null, crackTarget: null,
  sub: {}, role: null, telnetPw: '', navOpen: {}, speedShown: 0, speedTarget: 0, speedPeak: 0, pubip: null, dbglog: null,
  homenet: null, topo: [],
  sntp: null, arp: [], users: [], repeater: null, ontReg: null, wps: {}, acl: null,
  filter: 'all', q: '', qRaw: '', updated: '', model: 'HG8245H5',
  dns: null, dhcpSrvFull: null, dnsHosts: [], portmaps: [], firewallFull: null,
  wlanAdv: {}, parental: { rules: [], templates: [] }, ddns: [], upnp: null, ontAuth: null
};
var saving = false, booting = false, reloadTimer = null, availTimer = null, reloadBusy = false, availBusy = false;
var savingOps = 0;
var drafts = {};
var tabTs = {};
function isTabStale(name) { return !!(tabTs[name] && Date.now() - tabTs[name] > 5 * 60 * 1000); }
function draftKey(t) { return (S.sub[t] && SUBS[t]) ? t + ':' + S.sub[t] : t; }
var SNAP_IDS = ['dhcp-mac', 'dhcp-ip', 'dmz-ip', 'dhcp-enable', 'wa-2G-autoch', 'wa-5G-autoch', 'dns1', 'dns2', 'dhcp-gw', 'dhcp-mask', 'dhcp-start', 'dhcp-end', 'dhcp-lease', 'host-ip', 'host-name', 'pm-desc', 'pm-client', 'pm-inport', 'pm-export', 'parental-mac', 'parental-desc', 'ddns-user', 'ddns-domain', 'ddns-host', 'profile-name', 'pm-proto', 'fw-level', 'wa-2G-channel', 'wa-2G-ht20', 'wa-2G-power', 'wa-2G-std', 'wa-2G-regdom', 'wa-5G-channel', 'wa-5G-ht20', 'wa-5G-power', 'wa-5G-std', 'wa-5G-regdom', 'parental-tpl', 'ddns-provider', 'sntp-enable', 'sntp-ntp1', 'sntp-ntp2', 'sntp-ntp1-sel', 'sntp-ntp2-sel', 'sntp-ntp3', 'sntp-ntp4', 'sntp-wan', 'ddns-wan', 'arp-enable', 'arp-wan', 'arp-interval', 'arp-repeat', 'cfg-crack-words', 'cfg-crack-def'];

function snapTab(t) {
  var d = { qRaw: S.qRaw };
  try {
    var ae = document.activeElement;
    d._focus = ae && ae.id ? ae.id : null;
  } catch (e) { d._focus = null; }
  Array.prototype.forEach.call(document.querySelectorAll('#hgconsole [data-f]'), function (el) {
    if (el.getAttribute('data-f') === 'password') return;
    var key = (el.getAttribute('data-dom') || el.getAttribute('data-i')) + ':' + el.getAttribute('data-f');
    d[key] = el.type === 'checkbox' ? el.checked : el.value;
  });
  SNAP_IDS.forEach(function (id) {
    var el = document.getElementById(id);
    if (el) d[id] = el.type === 'checkbox' ? el.checked : el.value;
  });
  var k = draftKey(t);
  var got = Object.keys(d).length > 2 || d.qRaw;
  if (!got && drafts[k]) return;
  drafts[k] = d;
}
function dropDraft(t) {
  try { delete drafts[draftKey(t)]; } catch (e) {}
}
function restoreTab(t) {
  var k = draftKey(t);
  var d = drafts[k];
  if (!d) return;
  Array.prototype.forEach.call(document.querySelectorAll('#hgconsole [data-f]'), function (el) {
    var key = (el.getAttribute('data-dom') || el.getAttribute('data-i')) + ':' + el.getAttribute('data-f');
    if (!(key in d)) return;
    if (el.type === 'checkbox') el.checked = !!d[key]; else el.value = d[key];
  });
  SNAP_IDS.forEach(function (id) {
    var el = document.getElementById(id);
    if (el && d[id] != null) {
      if (el.type === 'checkbox') el.checked = !!d[id]; else el.value = d[id];
    }
  });
  var q = document.querySelector('#hgconsole #dev-search');
  if (q && d.qRaw) q.value = d.qRaw;
  if (d._focus) { var f = document.getElementById(d._focus); if (f) f.focus(); }
  if (t !== 'wifi' && S.loaded[t]) delete drafts[k];
}
function kvHtml(rows) {
  return '<dl class="kv">' + rows.map(function (r) {
    return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>';
  }).join('') + '</dl>';
}
function emptyState(t, d) {
  return '<div class="panel"><div class="state"><p class="t">' + esc(t) + '</p><p>' + esc(d) + '</p></div></div>';
}
function inet() {
  return S.wan.filter(function (w) { return w.service === 'INTERNET'; })[0];
}

function stripHtml() {
  var w = inet();
  var cls = 'unknown', label = 'UNKNOWN';
  if (w) {
    if (wanUp(w.status)) { cls = 'up'; label = 'CONNECTED'; }
    else if (w.status === 'Disconnected') { cls = 'down'; label = 'DISCONNECTED'; }
  }
  var wIp = w ? (w.ip || (w.addresses && w.addresses[0]) || '') : '';
  var ip = (w && wanUp(w.status) && wIp) ? wIp : '-';
  var online = S.devices.filter(function (d) { return d.online; });
  var wifiN = online.filter(function (d) { return d.wifi; }).length;
  var traf = S.wanStats ? ' down <b>' + esc(fmtBytes(S.wanStats.down)) + '</b> up <b>' + esc(fmtBytes(S.wanStats.up)) + '</b>' : '';
  var upt = S.sys && S.sys.uptime != null ? ' uptime <b>' + esc(fmtUptime(S.sys.uptime)) + '</b>' : '';
  return '<div class="strip"><span class="idx">internet</span>' +
    '<span class="status ' + cls + '">' + label + '</span>' +
    '<div class="meta"><span>WAN IP <b>' + esc(ip) + '</b></span>' + pubIpHtml() +
    (traf ? '<span>Traffic' + traf + '</span>' : '') +
    (upt ? '<span>' + upt + '</span>' : '') +
    '<span>Devices online <b>' + online.length + '</b> (WiFi ' + wifiN + ')</span>' +
    (S.updated ? '<span class="updated">updated ' + esc(S.updated) + '</span>' : '') + '</div></div>';
}
function deviceRowsHtml() {
  var rows = S.devices.filter(function (d) {
    if (S.filter === 'wifi' && !d.wifi) return false;
    if (S.filter === 'lan' && d.wifi) return false;
    if (S.q) {
      var hay = (devLabel(d.mac) + ' ' + d.name + ' ' + d.ip + ' ' + d.mac).toLowerCase();
      if (hay.indexOf(S.q) < 0) return false;
    }
    return true;
  }).map(function (d) {
    var st = S.stats[d.mac] || {};
    var sig = d.wifi ? bars(st.rssi) + ' <span class="mono">' + (st.rssi == null ? '' : st.rssi + ' dBm') + '</span>' : '<span class="dim">wired</span>';
    var lbl = devLabel(d.mac);
    return '<tr><td data-h="Name">' + esc(lbl || d.name) + ' <button type="button" class="linkbtn" data-devlabel="' + esc(d.mac) + '" title="Rename device" aria-label="Rename device">' + ICONS.pencil + '</button>' + (lbl ? '<br><span class="dim" style="font-size:12px">' + esc(d.name) + '</span>' : '') + '</td>' +
      '<td data-h="IP" class="mono">' + esc(d.ip || '-') + '</td>' +
      '<td data-h="MAC" class="mono">' + esc(d.mac) + '</td>' +
      '<td data-h="Link"><span class="pill ' + (d.wifi ? 'on' : '') + '">' + esc(d.wifi ? 'WiFi' : 'Wired') + '</span></td>' +
      '<td data-h="Status"><span class="pill ' + (d.online ? 'on' : 'off') + '">' + (d.online ? 'Online' : 'Offline') + '</span></td>' +
      '<td data-h="Signal" class="nowrap">' + sig + '</td>' +
      '<td data-h="Rate" class="mono nowrap">' + (st.rate ? st.rate + ' Mbps' : '-') + '</td>' +
      '<td data-h="Duration">' + fmtDur(st.minutes) + '</td></tr>';
  }).join('');
  if (!rows) return '<div class="state"><p class="t">No matching devices</p><p>Change the filter or search, or choose Reload data.</p></div>';
  return '<div style="overflow-x:auto"><table class="grid" aria-label="Devices"><thead><tr><th>Name</th><th>IP</th><th>MAC</th><th>Link</th><th>Status</th><th>Signal</th><th>Rate</th><th>Duration</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
}
function onDevLabelEdit(btn) {
  var mac = btn.getAttribute('data-devlabel'), cell = btn.parentNode;
  if (!cell || !mac) return;
  cell.innerHTML = '<input type="text" class="sel" style="max-width:150px;min-height:42px" value="' + esc(devLabel(mac)) + '" placeholder="Friendly name" aria-label="Device name">';
  var inp = cell.firstChild, done = false;
  function finish(saveIt) {
    if (done) return; done = true;
    function doneRender() {
      var dl = document.getElementById('dev-list');
      if (dl) dl.innerHTML = deviceRowsHtml();
      var back = document.querySelector('#hgconsole [data-devlabel="' + mac + '"]');
      if (back) back.focus();
      else { var lm0 = document.getElementById('label-msg'); if (lm0) { lm0.setAttribute('tabindex', '-1'); lm0.focus(); } }
    }
    if (!saveIt) { doneRender(); return; }
    var v = inp.value.trim(), key = (mac || '').toUpperCase();
    withLock('hgconsole-devlabels', function () {
      var m = devLabels();
      if (v) m[key] = v.slice(0, 40); else delete m[key];
      saveJSON(LABELS_KEY, m);
      var back = devLabels();
      return v ? (back[key] === v.slice(0, 40)) : !(key in back);
    }).then(function (ok) {
      doneRender();
      var lm = document.getElementById('label-msg');
      if (lm) {
        if (ok) { lm.className = 'msg'; lm.textContent = ''; }
        else { lm.className = 'msg err'; lm.textContent = 'Save failed. Storage is full or blocked.'; }
      }
    }, function () {
      doneRender();
      var lm2 = document.getElementById('label-msg');
      if (lm2) { lm2.className = 'msg err'; lm2.textContent = 'Save failed. Storage is full or blocked.'; }
    });
  }
  inp.focus();
  inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); finish(true); } else if (e.key === 'Escape') { e.preventDefault(); finish(false); } });
  inp.addEventListener('blur', function () { finish(true); });
}
