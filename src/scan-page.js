// Page ouverte par le téléphone quand on scanne un tag (URL /t/<id>).
// Elle déclenche le tag en JavaScript puis remplace l'URL par /t/<id>?done=<scan> : si Safari recharge
// l'onglet plus tard, la page affiche ce scan au lieu de refaire les actions.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const STYLE = `
:root{color-scheme:light dark;--bg:#f6f5f2;--card:#fff;--fg:#1d1c1a;--muted:#6f6b64;--ok:#1f8a4c;--err:#c0392b;--warn:#b7791f;--line:#e6e2da}
@media (prefers-color-scheme:dark){:root{--bg:#141413;--card:#1f1e1c;--fg:#f1efe9;--muted:#9c978d;--ok:#3fbf75;--err:#e5655a;--warn:#e0a948;--line:#2e2c29}}
*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;background:var(--bg);color:var(--fg);font:16px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;padding:24px 16px}
main{width:100%;max-width:420px;text-align:center}
.emoji{font-size:64px;line-height:1}h1{font-size:24px;margin:12px 0 4px}.sub{color:var(--muted);margin:0 0 24px}
.state{font-size:18px;font-weight:600;margin-bottom:16px}.ok{color:var(--ok)}.err{color:var(--err)}.warn{color:var(--warn)}
ul{list-style:none;padding:0;margin:0;text-align:left}li{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin-bottom:8px;display:flex;gap:10px}
li b{display:block;font-weight:600}li span{color:var(--muted);font-size:14px;word-break:break-word}
a{color:var(--muted);font-size:14px}.foot{margin-top:24px}
.spin{width:28px;height:28px;border:3px solid var(--line);border-top-color:var(--fg);border-radius:50%;animation:s .8s linear infinite;margin:0 auto 16px}@keyframes s{to{transform:rotate(360deg)}}
`;

function shell(title, body) {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title><link rel="icon" href="/icon.svg"><style>${STYLE}</style></head><body><main>${body}</main></body></html>`;
}

export function unknownTagPage(id) {
  return shell('Tag inconnu', `<div class="emoji">❓</div><h1>Tag inconnu</h1>
<p class="sub">Aucun tag « ${esc(id)} » dans NFC Manager.</p>
<p><a href="/#/tags/new?id=${encodeURIComponent(id)}">Le créer</a></p>`);
}

export function scanPage(tag, doneEntry) {
  const head = `<div class="emoji">${esc(tag.emoji)}</div><h1>${esc(tag.name)}</h1><p class="sub">${esc(tag.location || 'NFC Manager')}</p>`;
  const data = JSON.stringify({ id: tag.id, done: doneEntry || null }).replace(/</g, '\\u003c');
  return shell(tag.name, `${head}<div id="out"><div class="spin"></div><p class="sub">Exécution…</p></div>
<p class="foot"><a href="/#/tags/${encodeURIComponent(tag.id)}">Ouvrir dans NFC Manager</a></p>
<script>
const D=${data};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const T={ok:['ok','✓ Fait'],partial:['warn','⚠︎ En partie'],error:['err','✗ Échec'],skipped:['warn','Déjà fait à l\\'instant'],disabled:['warn','Tag désactivé'],empty:['warn','Aucune action']};
function show(e,again){const[c,l]=T[e.status]||['err',e.status];
 let h='<div class="state '+c+'">'+l+'</div>';
 if(e.message)h+='<p class="sub">'+esc(e.message)+'</p>';
 h+='<ul>'+e.results.map(r=>'<li><div>'+(r.ok?'✅':'❌')+'</div><div><b>'+esc(r.summary)+'</b><span>'+esc(r.message)+'</span></div></li>').join('')+'</ul>';
 if(again)h+='<p class="sub" style="margin-top:16px">Scan du '+new Date(e.at).toLocaleString('fr-FR')+'</p>';
 document.getElementById('out').innerHTML=h;
 if(navigator.vibrate&&e.status==='ok')navigator.vibrate(60);}
if(D.done){show(D.done,true)}else{
 fetch('/api/tags/'+encodeURIComponent(D.id)+'/fire',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({source:'nfc'})})
  .then(r=>r.json().then(j=>{if(!r.ok)throw new Error(j.error||r.status);return j}))
  .then(e=>{history.replaceState(null,'',location.pathname+'?done='+e.id);show(e)})
  .catch(err=>{document.getElementById('out').innerHTML='<div class="state err">✗ Erreur</div><p class="sub">'+esc(err.message)+'</p>'});}
</script>`);
}
