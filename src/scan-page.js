// Page ouverte par le téléphone quand on scanne un tag (URL /t/<id>).
// Elle déclenche le tag en JavaScript puis remplace l'URL par /t/<id>?done=<scan> : si Safari recharge
// l'onglet plus tard, la page affiche ce scan au lieu de refaire les actions.
// HTML autonome (styles en ligne, aucune police ni script à télécharger) : elle doit s'afficher tout de suite au scan.
// Habillage Vibe Design : fond nuit quadrillé, filets cyan, chiffres monospace, panneau à équerres, sombre et clair.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const STYLE = `
:root{color-scheme:dark;--bg:#05080d;--panel:#0a1018;--panel-2:#0e1621;--line:#16303f;--line-soft:#10212c;--text:#e6f2fa;--muted:#7d93a6;--faint:#4a6072;--hud:#5fd4ff;--good:#22c55e;--warn:#fbb315;--bad:#ef5555;--grid:rgba(95,212,255,.035);--shadow:rgba(0,0,0,.8)}
:root[data-theme=light]{color-scheme:light;--bg:#eef3f7;--panel:#fff;--panel-2:#f4f8fb;--line:#cddbe5;--line-soft:#e4edf3;--text:#0b1a26;--muted:#4b6274;--faint:#8197a8;--hud:#0b7fc0;--good:#16a34a;--warn:#b45309;--bad:#dc2626;--grid:rgba(11,127,192,.05);--shadow:rgba(15,40,60,.18)}
*{box-sizing:border-box}
body{margin:0;min-height:100dvh;display:grid;place-items:center;padding:24px 14px calc(24px + env(safe-area-inset-bottom));color:var(--text);
 font:15px/1.5 -apple-system,BlinkMacSystemFont,"Inter","Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased;
 background-color:var(--bg);background-image:radial-gradient(900px 500px at 70% -10%,color-mix(in srgb,var(--hud) 8%,transparent),transparent 60%),linear-gradient(var(--grid) 1px,transparent 1px),linear-gradient(90deg,var(--grid) 1px,transparent 1px);background-size:auto,32px 32px,32px 32px}
.mono,.label,.state{font-family:ui-monospace,"SF Mono","JetBrains Mono",Menlo,monospace}
.label{font-size:10.5px;text-transform:uppercase;letter-spacing:.14em;color:var(--muted)}
main{position:relative;width:100%;max-width:420px;border:1px solid var(--line);border-radius:14px;background:color-mix(in srgb,var(--panel) 88%,transparent);
 padding:18px 18px 16px;box-shadow:inset 0 1px 0 color-mix(in srgb,var(--hud) 6%,transparent),0 20px 40px -20px var(--shadow)}
main:before,main:after{content:"";position:absolute;width:12px;height:12px;border-color:var(--hud);opacity:.6;pointer-events:none}
main:before{top:-1px;left:-1px;border-top:1.5px solid;border-left:1.5px solid;border-top-left-radius:12px}
main:after{bottom:-1px;right:-1px;border-bottom:1.5px solid;border-right:1.5px solid;border-bottom-right-radius:12px}
.top{display:flex;align-items:center;gap:8px;color:var(--hud)}.top .label{color:var(--hud)}.top .where{margin-left:auto;color:var(--muted);max-width:55%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.coil{position:relative;width:132px;height:132px;margin:14px auto 6px;display:grid;place-items:center}
.coil i{position:absolute;inset:22px;border:1.5px solid var(--hud);border-radius:50%;opacity:0}
.busy .coil i{animation:wave 1.8s ease-out infinite}.busy .coil i:nth-child(2){animation-delay:.6s}.busy .coil i:nth-child(3){animation-delay:1.2s}
.coil b{position:absolute;inset:26px;border-radius:22px;border:1.5px solid color-mix(in srgb,var(--c,var(--hud)) 70%,transparent);background:color-mix(in srgb,var(--c,var(--hud)) 8%,var(--panel-2));
 box-shadow:0 0 24px -6px var(--c,var(--hud)),inset 0 0 18px -10px var(--c,var(--hud))}
.coil span{position:relative;font-size:46px;line-height:1}
@keyframes wave{from{transform:scale(.8);opacity:.8}to{transform:scale(1.9);opacity:0}}
h1{font-size:23px;line-height:1.2;margin:8px 0 2px;text-align:center;letter-spacing:-.01em;font-weight:600;word-break:break-word}
.sub{color:var(--muted);margin:0;text-align:center;font-size:14px}
.state{margin:14px 0 10px;display:flex;align-items:center;justify-content:center;gap:8px;font-size:13px;text-transform:uppercase;letter-spacing:.12em;font-weight:600}
.dot{width:8px;height:8px;border-radius:50%;background:currentColor;box-shadow:0 0 10px currentColor;flex:none}
.ok{color:var(--good)}.err{color:var(--bad)}.warn{color:var(--warn)}.run{color:var(--hud)}
ul{list-style:none;padding:0;margin:0;display:grid;gap:8px}
li{display:flex;gap:10px;align-items:flex-start;border:1px solid var(--line);border-left:2px solid var(--c);border-radius:8px;background:var(--panel-2);padding:10px 12px}
li .dot{margin-top:6px;color:var(--c)}li b{display:block;font-weight:600;font-size:14px;word-break:break-word}li small{display:block;color:var(--muted);font-size:13px;word-break:break-word}
.msg{text-align:center;color:var(--muted);font-size:13.5px;margin:0 0 10px}
.when{margin-top:12px;text-align:center;font-size:11px;color:var(--faint)}
.foot{margin:16px 0 0;padding-top:12px;border-top:1px solid var(--line-soft);text-align:center}
a{color:var(--hud);text-decoration:none}.foot a{font-family:ui-monospace,"SF Mono",Menlo,monospace;font-size:10.5px;letter-spacing:.14em;text-transform:uppercase}
@media (prefers-reduced-motion:reduce){.busy .coil i{animation:none;opacity:.4}}
`;

// thème : celui choisi dans NFC Manager sur cet appareil (même clé que l'interface), sinon celui du système
const THEME = `try{var p=localStorage.getItem('nfc-manager-theme');var k=p==='dark'||(p!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=k?'dark':'light';document.querySelector('meta[name="theme-color"]').content=k?'#05080d':'#eef3f7'}catch(e){}`;

function shell(title, body) {
  return `<!doctype html><html lang="fr" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#05080d"><title>${esc(title)}</title><link rel="icon" type="image/svg+xml" href="/icon.svg"><link rel="apple-touch-icon" href="/apple-touch-icon.png">
<script>${THEME}</script><style>${STYLE}</style></head><body><main>${body}</main></body></html>`;
}

const head = (where) => `<div class="top"><span class="dot"></span><span class="label">// Scan NFC</span>${where ? `<span class="label where">${esc(where)}</span>` : ''}</div>`;

export function unknownTagPage(id) {
  return shell('Tag inconnu', `${head('NFC Manager')}<div class="coil" style="--c:var(--warn)"><b></b><span>❓</span></div>
<h1>Tag inconnu</h1>
<p class="sub">Aucun tag « <span class="mono">${esc(id)}</span> » dans NFC Manager.</p>
<p class="foot"><a href="/tags/new?id=${encodeURIComponent(id)}">Le créer →</a></p>`);
}

export function scanPage(tag, doneEntry) {
  const data = JSON.stringify({ id: tag.id, done: doneEntry || null }).replace(/</g, '\\u003c');
  return shell(tag.name, `${head(tag.location || 'NFC Manager')}
<div id="box" class="busy"><div class="coil"><i></i><i></i><i></i><b></b><span>${esc(tag.emoji)}</span></div>
<h1>${esc(tag.name)}</h1>
<div id="out"><div class="state run"><span class="dot"></span>Exécution…</div></div></div>
<p class="foot"><a href="/tags/${encodeURIComponent(tag.id)}">Ouvrir dans NFC Manager →</a></p>
<script>
const D=${data};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const T={ok:['ok','Fait'],partial:['warn','En partie'],error:['err','Échec'],skipped:['warn','Déjà fait à l’instant'],disabled:['warn','Tag désactivé'],empty:['warn','Aucune action']};
const C={ok:'var(--good)',warn:'var(--warn)',err:'var(--bad)'};
const box=document.getElementById('box');
function show(e,again){const[c,l]=T[e.status]||['err',e.status];
 box.classList.remove('busy');box.querySelector('.coil').style.setProperty('--c',C[c]);
 let h='<div class="state '+c+'"><span class="dot"></span>'+esc(l)+'</div>';
 if(e.message)h+='<p class="msg">'+esc(e.message)+'</p>';
 if(e.results.length)h+='<ul>'+e.results.map(r=>'<li style="--c:'+(r.ok?C.ok:C.err)+'"><span class="dot"></span><div><b>'+esc(r.summary)+'</b><small>'+esc(r.message)+'</small></div></li>').join('')+'</ul>';
 if(again)h+='<p class="when mono">Scan du '+new Date(e.at).toLocaleString('fr-FR')+'</p>';
 document.getElementById('out').innerHTML=h;
 if(navigator.vibrate&&e.status==='ok'&&!again)navigator.vibrate(60);}
if(D.done){show(D.done,true)}else{
 fetch('/api/tags/'+encodeURIComponent(D.id)+'/fire',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({source:'nfc'})})
  .then(r=>r.json().then(j=>{if(!r.ok)throw new Error(j.error||r.status);return j}))
  .then(e=>{history.replaceState(null,'',location.pathname+'?done='+e.id);show(e)})
  .catch(err=>{box.classList.remove('busy');box.querySelector('.coil').style.setProperty('--c',C.err);document.getElementById('out').innerHTML='<div class="state err"><span class="dot"></span>Erreur</div><p class="msg">'+esc(err.message)+'</p>'});}
</script>`);
}
