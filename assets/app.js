{
const API = 'https://abualiexpress.com/wp-json/wp/v2/posts';
const FLASH = 192, FEATURES = 9937, PER = 40, POLL = 60000, PLACEHOLDER_IMG = 2160;
const COLORS = ['red', 'blue', 'amber', 'green'];
const TOPICS = [
  ['עזה', /עזה|חמאס|רפיח|ח.אן יונס|ג.באליא|ג'האד|הג.האד/],
  ['לבנון', /לבנון|חזבאללה|ביירות|יוניפי|נסראללה|קאסם/],
  ['איראן', /איראן|איראני|טהרן|חמינאי|משמרות המהפכה/],
  ['סוריה', /סוריה|סורי|דמשק|א-שרע|ג.ולאני|דרוז/],
  ['יהודה ושומרון', /יהודה ושומרון|יו"ש|יו”ש|שכם|ג.נין|רמאללה|חברון|טול כרם|הרשות הפלסטינית|הרש"פ|הרש”פ/],
  ['תימן', /תימן|חות.ים|צנעא/],
  ['עיראק', /עיראק|בגדאד/],
  ['מצרים', /מצרים|מצרי|קהיר|א-סיסי/],
  ['טורקיה', /טורקיה|טורקי|ארדואן/],
  ['קטר', /קטר|קטרי|דוחה/],
];

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const tz = 'Asia/Jerusalem';
const hhmm = new Intl.DateTimeFormat('he-IL', {timeZone: tz, hour: '2-digit', minute: '2-digit'});
const dshort = new Intl.DateTimeFormat('he-IL', {timeZone: tz, day: 'numeric', month: 'short', year: 'numeric'});

// WordPress HTML -> plain text. Never inserted as HTML; always passed through esc().
function text(html) {
  const doc = new DOMParser().parseFromString(
    (html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n\n'), 'text/html');
  return (doc.body.textContent || '').replace(/^\s*##\s*$/gm, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
const clip = (s, n) => s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s;
const safeLink = u => /^https:\/\/abualiexpress\.com\//.test(u || '') ? u : 'https://abualiexpress.com/';
function rel(d) {
  const s = (Date.now() - d) / 1000;
  if (s < 60) return 'עכשיו';
  if (s < 3600) { const m = Math.round(s / 60); return m === 1 ? 'לפני דקה' : `לפני ${m} דק׳`; }
  if (s < 86400) { const h = Math.round(s / 3600); return h === 1 ? 'לפני שעה' : h === 2 ? 'לפני שעתיים' : `לפני ${h} שעות`; }
  return dshort.format(d);
}
function gem(n){const L=[[400,'ת'],[300,'ש'],[200,'ר'],[100,'ק'],[90,'צ'],[80,'פ'],[70,'ע'],[60,'ס'],[50,'נ'],[40,'מ'],[30,'ל'],[20,'כ'],[10,'י'],[9,'ט'],[8,'ח'],[7,'ז'],[6,'ו'],[5,'ה'],[4,'ד'],[3,'ג'],[2,'ב'],[1,'א']];let r='';
  for(const [v,c] of L)while(n>=v){if(n===15||n===16){r+=n===15?'טו':'טז';n=0;break}r+=c;n-=v}
  return r.length>1?r.slice(0,-1)+'"'+r.slice(-1):r+"'"}
function dateLine(d) {
  const p = new Intl.DateTimeFormat('en-GB', {timeZone: tz, day: '2-digit', month: '2-digit', year: '2-digit'}).format(d).replace(/\//g, '.');
  let heb = '';
  try {
    const pr = new Intl.DateTimeFormat('he-u-ca-hebrew', {timeZone: tz, day: 'numeric', month: 'long', year: 'numeric'}).formatToParts(d), g = k => pr.find(x => x.type === k)?.value;
    heb = `${gem(+g('day'))} ב${g('month')} ה${gem(+g('year') % 1000)}`;
  } catch (e) {}
  return heb ? `${p}  |  ${heb}` : p;
}

// The source server sends a broken CORS header to other origins, so the
// WordPress REST API is loaded as JSONP (a script tag) instead of fetch().
function jsonp(params) {
  const u = new URL(API);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  const cb = '__aae' + Date.now() + Math.floor(Math.random() * 1e6);
  u.searchParams.set('_jsonp', cb);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    const done = (fn, v) => { clearTimeout(timer); delete window[cb]; s.remove(); fn(v); };
    const timer = setTimeout(() => done(reject, new Error('timeout')), 15000);
    window[cb] = d => done(resolve, d);
    s.addEventListener('error', () => done(reject, new Error('load')));
    s.src = u.toString();
    document.head.append(s);
  });
}
const FIELDS = 'id,date_gmt,link,title,content,featured_media,_links,_embedded';
function norm(p) {
  const m = p._embedded && p._embedded['wp:featuredmedia'] && p._embedded['wp:featuredmedia'][0];
  let img = null;
  if (p.featured_media !== PLACEHOLDER_IMG && m && m.source_url) {
    const s = (m.media_details && m.media_details.sizes) || {};
    const u = (s.medium_large || s.large || s.full || m).source_url || m.source_url;
    if (/^https:\/\//.test(u)) img = u;
  }
  let title = text(p.title && p.title.rendered);
  let body = text(p.content && p.content.rendered);
  if (body === title) body = '';
  // Many flashes put only a lead-in in the title ("דרום לבנון:") and the news
  // itself in the body. Join them so every headline says what happened.
  if (body && (/[:：]\s*$/.test(title) || title.length < 25)) {
    const paras = body.split(/\n\s*\n/);
    title = (title + ' ' + paras[0].replace(/\s*\n\s*/g, ' ')).trim();
    body = paras.slice(1).join('\n\n').trim();
  }
  return {id: p.id, d: new Date(p.date_gmt + 'Z'), title, body, img, link: safeLink(p.link)};
}
async function posts(cat, page, per, extra) {
  const d = await jsonp(Object.assign({categories: cat, per_page: per, page, _embed: 'wp:featuredmedia', _fields: FIELDS}, extra || {}));
  if (!Array.isArray(d)) { if (page > 1) return []; throw new Error('bad'); }
  return d.map(norm);
}

/* ---------- rendering ---------- */
let all = [], page = 1, shown = new Set(), pendingTop = null, colorI = 0;
const timeTag = p => `${hhmm.format(p.d)} · ${rel(p.d)}`;
const mediaHtml = (p, eager) => `<div class="media">${p.img ? `<img src="${esc(p.img)}" alt="" loading="${eager ? 'eager' : 'lazy'}" onerror="this.remove()">` : '<span class="mmark">מבזק</span>'}</div>`;
const cardHtml = p => {
  const c = COLORS[colorI++ % COLORS.length];
  return `<article class="card ${c}">${mediaHtml(p)}<div class="body"><span><span class="tag">${esc(hhmm.format(p.d))}</span></span><h3><a href="${esc(p.link)}" target="_blank" rel="noopener">${esc(clip(p.title, 160))}</a></h3>${p.body ? `<p>${esc(clip(p.body, 260))}</p>` : ''}<p class="by">${esc(hhmm.format(p.d))} · ${esc(rel(p.d))}</p></div></article>`;
};
const hitHtml = p => `<a class="hit ${COLORS[colorI++ % COLORS.length]}" href="${esc(p.link)}" target="_blank" rel="noopener"><b>${esc(clip(p.title, 140))}</b><span>${esc(timeTag(p))}${p.body ? ' · ' + esc(clip(p.body.replace(/\n+/g, ' '), 120)) : ''}</span></a>`;

function renderTop(list) {
  all = list; shown = new Set(list.map(p => p.id)); colorI = 0;
  const lead = list.find(p => p.img) || list[0];
  const rest = list.filter(p => p !== lead);
  $('state').hidden = true; $('leadwrap').hidden = false;
  $('leadmedia').innerHTML = mediaHtml(lead, true);
  $('date').textContent = dateLine(lead.d) + '  |  ' + hhmm.format(lead.d);
  $('headline').textContent = clip(lead.title, 200);
  $('sub').textContent = clip(lead.body, 300);
  $('byl').textContent = 'מקור: אבו עלי אקספרס · ' + rel(lead.d);
  $('leadlinks').innerHTML = `<div class="links"><a class="v" href="${esc(lead.link)}" target="_blank" rel="noopener">לפוסט המלא</a></div>`;
  $('hot').innerHTML = rest.slice(0, 3).map(p => `<li><a href="${esc(p.link)}" target="_blank" rel="noopener">${esc(clip(p.title, 110))}</a></li>`).join('');
  hi = 0; showHot();
  const fl = list.slice(0, 15).map(p => `<a class="fi" href="${esc(p.link)}" target="_blank" rel="noopener"><span class="fwho">${esc(hhmm.format(p.d))} <span>· ${esc(rel(p.d))}</span></span><span class="ft">${esc(clip(p.title, 120))}</span></a>`).join('');
  $('flash').innerHTML = fl + fl.replace(/<a /g, '<a aria-hidden="true" tabindex="-1" ');
  requestAnimationFrame(() => { const w = $('flash').scrollWidth / 2; $('flash').style.animationDuration = Math.max(30, w / 35) + 's'; });
  $('stories').innerHTML = rest.filter(p => p.img).map(cardHtml).join('');
  $('quick').innerHTML = rest.filter(p => !p.img).map(hitHtml).join('');
  stamp();
}
function appendPage(list) {
  const fresh = list.filter(p => !shown.has(p.id));
  fresh.forEach(p => shown.add(p.id));
  $('stories').insertAdjacentHTML('beforeend', fresh.filter(p => p.img).map(cardHtml).join(''));
  $('quick').insertAdjacentHTML('beforeend', fresh.filter(p => !p.img).map(hitHtml).join(''));
}
function stamp() { $('upd').innerHTML = `<span>עודכן ${esc(hhmm.format(new Date()))}</span>`; }

let hi = 0;
function showHot() { const l = [...document.querySelectorAll('#hot li')]; l.forEach((e, k) => e.classList.toggle('on', k === hi % l.length)); }
document.addEventListener('click', e => { if (e.target.closest('#hnext')) { hi++; showHot(); } });
setInterval(() => { if (matchMedia('(max-width:700px)').matches && !document.hidden) { hi++; showHot(); } }, 6000);

let fpaused = false; try { fpaused = localStorage.getItem('fpaused') === '1'; } catch (e) {}
function setFP() {
  const b = $('fpause');
  document.querySelector('.ftrack').classList.toggle('paused', fpaused);
  b.setAttribute('aria-pressed', fpaused); b.setAttribute('aria-label', fpaused ? 'המשך' : 'עצור');
  b.innerHTML = fpaused ? '<span class="fpi play"></span><span class="fpt">המשך</span>' : '<span class="fpi"></span><span class="fpt">עצור</span>';
}
$('fpause').addEventListener('click', () => { fpaused = !fpaused; try { localStorage.setItem('fpaused', fpaused ? '1' : '0'); } catch (e) {} setFP(); });
setFP();

/* ---------- side panels ---------- */
async function loadFeatures() {
  try {
    const f = await posts(FEATURES, 1, 4);
    $('features').innerHTML = f.map(p => `<a class="ivc" href="${esc(p.link)}" target="_blank" rel="noopener">${p.img ? `<span class="ivpic"><img src="${esc(p.img)}" alt="" loading="lazy" onerror="this.parentNode.remove()"></span>` : ''}<span class="ivwho">${esc(dshort.format(p.d))}</span><span class="ivti">${esc(clip(p.title, 140))}</span><span class="ivgo">לקריאת הכתבה</span></a>`).join('');
  } catch (e) { document.querySelector('.iv').hidden = true; }
}
async function loadStats() {
  try {
    const since = Date.now() - 864e5;
    let got = [];
    for (let pg = 1; pg <= 3; pg++) {
      const d = await jsonp({categories: FLASH, per_page: 100, page: pg, _fields: 'id,date_gmt,title'});
      if (!Array.isArray(d) || !d.length) break;
      got = got.concat(d.map(p => ({d: new Date(p.date_gmt + 'Z'), t: text(p.title.rendered)})));
      if (got[got.length - 1].d < since) break;
    }
    const day = got.filter(p => p.d >= since);
    $('dgx').textContent = day.length;
    const hrs = Array(24).fill(0);
    day.forEach(p => { const h = Math.min(23, Math.floor((Date.now() - p.d) / 36e5)); hrs[23 - h]++; });
    const mx = Math.max(1, ...hrs);
    $('bars').innerHTML = hrs.map((n, i) => `<i${i === 23 ? ' class="now"' : ''} style="height:${Math.max(2, n / mx * 100)}%" title="${n}"></i>`).join('');
    const counts = TOPICS.map(([name, re]) => [name, day.filter(p => re.test(p.t)).length]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const tm = Math.max(1, ...counts.map(x => x[1]));
    $('topics').innerHTML = counts.map(([n, c]) => `<li><b>${esc(n)}</b><span>${c}</span><i style="width:${Math.max(6, c / tm * 100)}%"></i></li>`).join('') || '<li><b>אין מספיק נתונים</b></li>';
  } catch (e) {}
}

/* ---------- search ---------- */
$('sform').addEventListener('submit', async e => {
  e.preventDefault();
  const q = $('q').value.trim();
  if (!q) { $('sres').innerHTML = ''; return; }
  $('sres').innerHTML = '<li><a>מחפש…</a></li>';
  try {
    const r = await jsonp({categories: FLASH, per_page: 6, search: q, _fields: 'id,date_gmt,link,title'});
    const list = Array.isArray(r) ? r.map(p => ({d: new Date(p.date_gmt + 'Z'), title: text(p.title.rendered), link: safeLink(p.link)})) : [];
    $('sres').innerHTML = list.length ? list.map(p => `<li><a href="${esc(p.link)}" target="_blank" rel="noopener"><small>${esc(dshort.format(p.d))}</small>${esc(clip(p.title, 120))}</a></li>`).join('') : '<li><a>לא נמצאו תוצאות</a></li>';
  } catch (err) { $('sres').innerHTML = '<li><a>החיפוש נכשל, נסו שוב</a></li>'; }
});

/* ---------- loading + live updates ---------- */
async function loadTop() {
  try {
    const list = await posts(FLASH, 1, PER);
    if (!list.length) throw new Error('empty');
    page = 1; renderTop(list); $('more').hidden = list.length < PER; $('newbar').hidden = true; pendingTop = null;
  } catch (e) {
    if (!all.length) $('state').textContent = 'לא הצלחנו לטעון את המבזקים. ננסה שוב בעוד דקה.';
  }
}
$('more').addEventListener('click', async () => {
  const b = $('more'); b.disabled = true;
  try { const l = await posts(FLASH, page + 1, PER); page++; appendPage(l); b.hidden = l.length < PER; } catch (e) {}
  b.disabled = false;
});
$('refresh').addEventListener('click', () => { loadTop(); loadStats(); });
$('newbar').addEventListener('click', () => { if (pendingTop) { renderTop(pendingTop); page = 1; pendingTop = null; } $('newbar').hidden = true; window.scrollTo({top: 0, behavior: 'smooth'}); });

async function poll() {
  if (document.hidden) return;
  try {
    const list = await posts(FLASH, 1, PER);
    const fresh = list.filter(p => !shown.has(p.id));
    if (!all.length) { loadTop(); return; }
    if (fresh.length) {
      if (window.scrollY < 300 && page === 1) renderTop(list);
      else { pendingTop = list; $('newbar').textContent = `${fresh.length} מבזקים חדשים ↑`; $('newbar').hidden = false; }
    }
    stamp();
  } catch (e) {}
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
setInterval(poll, POLL);
setInterval(() => { if (!document.hidden) loadStats(); }, 10 * POLL);

loadTop(); loadFeatures(); loadStats();
}
