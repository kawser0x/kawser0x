import { writeFileSync } from 'node:fs';

async function json(url, headers = {}) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(response.status + ' from ' + url);
  return response.json();
}

async function languages() {
  const headers = process.env.GITHUB_TOKEN ? { Authorization: 'Bearer ' + process.env.GITHUB_TOKEN } : {};
  const counts = new Map();
  for (let page = 1; ; page++) {
    const repos = await json('https://api.github.com/users/kawser0x/repos?type=owner&per_page=100&page=' + page, headers);
    for (const { fork, language } of repos) {
      if (fork || !language) continue;
      counts.set(language, (counts.get(language) || 0) + 1);
    }
    if (repos.length < 100) break;
  }
  if (!counts.size) throw new Error('Missing language data');
  return [...counts].sort((a,b) => b[1] - a[1]).slice(0,3);
}

const mint = '#56e4c4', blue = '#82baff', muted = '#b0c4d5';
const escape = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const label = (x,y,s,size=14,color=muted,anchor='start',weight=500) =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" text-anchor="${anchor}" font-weight="${weight}">${escape(s)}</text>`;
const bar = (x,y,w,h,color) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="${color}"/>`;
function card(w,h,title,content) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${escape(title)}">
<title>${escape(title)}</title>
<rect width="100%" height="100%" rx="16" fill="#0e1d2a"/>
<g font-family="Arial, sans-serif">
${content.join('\n')}
</g>
</svg>\n`;
}

const endpoint = 'https://portfolio-k-five.vercel.app/api/activity';
const activity = json(endpoint);

function streaks(days) {
  let run = 0, longest = 0, total = 0, current = 0;
  for (const day of days) {
    const {count} = day;
    total += count;
    run = count ? run + 1 : 0;
    longest = Math.max(longest,run);
    if (count || days.at(-1) !== day) current = run;
  }
  return {total, current, longest};
}

async function github() {
  const years = [...(await activity).years].sort();
  const days = (await Promise.all(years.map(async year => {
    const {calendar} = await json(endpoint + '?year=' + year);
    if (calendar.stale) throw new Error('Stale calendar');
    return calendar.data.days;
  }))).flat();
  const today = new Date().toISOString().slice(0,10);
  const start = Date.parse('2024-01-01');
  if (days.at(-1)?.date !== today || days.some(({date,count},i) =>
      Date.parse(date) !== start + i*86400000 || !Number.isInteger(count) || count < 0))
    throw new Error('Incomplete calendar');

  const {total,current,longest} = streaks(days);
  const duration = n => n + (n === 1 ? ' day' : ' days');
  const title = `GitHub · ${total} contributions · Current streak ${duration(current)} · Longest streak ${duration(longest)}`;
  const stamp = new Date(today).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
  const items = [`<defs>
    <linearGradient id="night" x2="1" y2=".65"><stop stop-color="#13273a"/><stop offset="1" stop-color="#091520"/></linearGradient>
    <linearGradient id="active" x2=".9" y2="1"><stop stop-color="#153f43"/><stop offset="1" stop-color="#0d2933"/></linearGradient>
    <linearGradient id="bars" x2="0" y2="1"><stop stop-color="#7bbaff"/><stop offset="1" stop-color="#346bc4"/></linearGradient>
    <linearGradient id="latest" x2="0" y2="1"><stop stop-color="#82ffda"/><stop offset="1" stop-color="#0fa997"/></linearGradient>
  </defs>
  <rect x=".5" y=".5" width="699" height="411" rx="16" fill="url(#night)" stroke="#263c50"/>
  <g transform="translate(24 18)" fill="none" stroke="${mint}" stroke-width="2.5" stroke-linecap="round">
    <path d="M5 5v14M5 15Q18 15 18 6"/><circle cx="5" cy="4" r="3" fill="#112638"/><circle cx="18" cy="4" r="3" fill="#112638"/><circle cx="5" cy="20" r="3" fill="#112638"/>
  </g>`, label(58,38,'GitHub activity',23,'#f3f8ff','start',700),
    label(676,37,'Jan 2024 – '+stamp,17,muted,'end')];

  const stats = [
    ['Total contributions',total.toLocaleString('en-US'),blue,'<circle cx="12" cy="12" r="5"/><path d="M1 12h6m10 0h6"/>'],
    ['Current streak',duration(current),mint,'<path d="M13 2c0 6-5 6-5 11-2-1-2-3-2-4-6 8 1 13 6 13s9-4 8-10c-1-4-4-7-7-10Z"/><path d="M10 21c-3-3 2-5 2-8 5 5 3 7 2 8"/>'],
    ['Longest streak',duration(longest),'#ffcb75','<path d="M6 3h12v6a6 6 0 0 1-12 0ZM6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 3v6m-5 0h10"/>']
  ];
  stats.forEach(([name,value,color,icon],i)=>{
    const x = 130 + i*220;
    items.push(`<rect x="${x-106}" y="60" width="212" height="134" rx="14" fill="${i===1?'url(#active)':'#122638'}" stroke="${color}" stroke-opacity="${i === 1 ? 0.65 : 0.22}"/>
      <circle cx="${x}" cy="88" r="19" fill="${color}" fill-opacity=".1"/>
      <g transform="translate(${x-12} 76)" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${icon}</g>`,
      label(x,146,value,35,color,'middle',700),label(x,176,name,18,'#deebf7','middle'));
  });

  const months = new Map();
  for (const {date,count} of days) {
    const key = date.slice(0,7);
    months.set(key,(months.get(key) || 0) + count);
  }
  const recent = [...months].slice(-12);
  const max = Math.max(1,...recent.map(([,n])=>n));
  items.push(label(24,232,'Monthly contributions',20,'#f3f8ff','start',700),
    label(676,232,'Last 12 months',16,muted,'end'));
  for (const y of [270,302,334,366]) {
    items.push(`<path d="M24 ${y}H676" stroke="#203446" stroke-dasharray="${y===366?'none':'3 5'}"/>`);
  }
  recent.forEach(([month,n],i)=>{
    const x = 53 + i*54, h = Math.round(n/max*96);
    const name = new Date(month + '-01').toLocaleString('en',{month:'short', timeZone:'UTC'});
    const latest = i === recent.length-1;
    items.push(bar(x-15,366-h,30,h,latest?'url(#latest)':'url(#bars)'),
      label(x,358-h,n,17,latest?mint:'#e1eeff','middle',700),
      label(x,392,name,17,latest?mint:muted,'middle',latest?700:500));
  });
  return card(700,412,title,items);
}

async function languageChart() {
  const top = await languages();
  const items = [label(20,31,'Primary languages',18,mint,'start',700),
    label(20,53,'Public repositories excluding forks',13)];
  top.forEach(([name,count],i)=>{
    const y = 85 + i*44;
    items.push(label(20,y,name,15,'#f4f8ff'),label(325,y,count,15,'#f4f8ff','end'),
      bar(20,y+9,305,8,'#253b4c'),bar(20,y+9,Math.round(305*count/top[0][1]),8,[mint,blue,'#b9a4ff'][i]));
  });
  return card(345,212,top.map(row=>row.join(' ')).join(', '),items);
}

async function codeforces() {
  const {codeforces} = await activity;
  const {solved, ratings} = codeforces.data;
  if (codeforces.stale || !Number.isInteger(solved) || !ratings.length || !ratings.every(Number.isInteger))
    throw new Error('Incomplete contest history');
  const peak = Math.max(...ratings), low = Math.min(...ratings);
  const points = ratings.map((r,i)=>[20+Math.round(305*i/Math.max(1,ratings.length-1)),
    161-Math.round(62*(r-low)/Math.max(1,peak-low))]);
  return card(345,212,`Codeforces · ${solved} solved · Rating ${ratings.at(-1)} · Peak ${peak}`,[
    label(20,31,'Codeforces',18,blue,'start',700),label(20,53,solved+' problems solved',14),
    label(20,81,'Rating '+ratings.at(-1),16,'#f4f8ff'),label(325,81,'Peak '+peak,15,muted,'end'),
    `<polyline points="${points.join(' ')}" stroke="${blue}" stroke-width="3" fill="none" stroke-linejoin="round"/>`,
    ...points.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="3" fill="${blue}"/>`),
    label(20,194,'First contest',13),label(325,194,'Latest',13,muted,'end')
  ]);
}

const jobs = {github, languages:languageChart, codeforces};
const results = await Promise.allSettled(Object.entries(jobs).map(async ([name,render])=>{
  const svg = await render();
  writeFileSync('charts/'+name+'.svg',svg);
}));
results.forEach((result,i)=>{
  if (result.status === 'rejected') {
    console.warn('Keeping previous '+Object.keys(jobs)[i]+' chart:', result.reason.message);
    process.exitCode = 1;
  }
});
