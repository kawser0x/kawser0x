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
const heatmapOnly = process.argv.includes('--heatmap-only');
const activity = heatmapOnly ? null : json(endpoint);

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
  const items = [label(24,34,'GitHub',21,mint,'start',700),
    label(676,33,'Jan 2024 – ' + today,16,muted,'end')];
  const duration = n => n + (n === 1 ? ' day' : ' days');
  [[total,'Total contributions'],[duration(current),'Current streak'],[duration(longest),'Longest streak']]
    .forEach(([value,name],i) => {
      const x = 120 + i*230;
      items.push(label(x,84,value,30,i===1 ? mint : '#f4f8ff','middle',700),
        label(x,108,name,17,muted,'middle'));
    });
  items.push(bar(24,130,652,1,'#314452'),label(24,160,'Monthly contributions',17,'#f4f8ff'));
  const months = new Map();
  for (const {date,count} of days) {
    const key = date.slice(0,7);
    months.set(key,(months.get(key) || 0) + count);
  }
  const recent = [...months].slice(-12);
  const max = Math.max(1,...recent.map(([,n])=>n));
  recent.forEach(([month,n],i)=>{
    const x = 53 + i*54, h = Math.round(n/max*94);
    const name = new Date(month + '-01').toLocaleString('en',{month:'short', timeZone:'UTC'});
    items.push(bar(x-16,284-h,32,h || 2,n ? mint : '#415568'),
      label(x,275-h,n,15,'#f4f8ff','middle'),label(x,310,name,15,muted,'middle'));
  });
  return card(700,332,`GitHub · ${total} contributions · Current streak ${duration(current)} · Longest streak ${duration(longest)}`,items);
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

// Read the public profile's rolling window, including its partial first week.
async function publicCalendar() {
  const response = await fetch('https://github.com/users/kawser0x/contributions', {
    headers: {'Accept-Language':'en-US', 'Cache-Control':'no-cache'},
    signal: AbortSignal.timeout(30000)
  });
  if (!response.ok) throw new Error('GitHub calendar HTTP ' + response.status);
  return parseCalendar(await response.text());
}

function parseCalendar(html) {
  const heading = html.match(/<h2\b[^>]*id="js-contribution-activity-description"[^>]*>\s*([\d,]+)\s+contributions?\s+in the last year/i);
  if (!heading) throw new Error('Missing GitHub calendar total');
  const total = Number(heading[1].replaceAll(',',''));
  const counts = new Map();
  for (const [,id,value] of html.matchAll(/<tool-tip\b[^>]*\bfor="([^"]+)"[^>]*>\s*(No|[\d,]+) contributions? on /gi)) {
    counts.set(id, value === 'No' ? 0 : Number(value.replaceAll(',','')));
  }
  const days = [];
  for (const [cell,date] of html.matchAll(/<td\b[^>]*\bdata-date="(\d{4}-\d{2}-\d{2})"[^>]*>/g)) {
    const id = cell.match(/\bid="([^"]+)"/)?.[1];
    const level = Number(cell.match(/\bdata-level="([0-4])"/)?.[1]);
    days.push({date,count:counts.get(id),level});
  }
  days.sort((a,b)=>a.date.localeCompare(b.date));
  return {days,total};
}

async function heatmap() {
  const {days,total} = await publicCalendar();
  const start = Date.parse(days[0]?.date);
  const end = days.at(-1)?.date;
  const colors = ['#223745','#0e604c','#13956a','#32c78b','#74f5b4'];
  if (days.length < 365 || days.length > 371 ||
      end !== new Date().toISOString().slice(0,10) ||
      days.some(({date,count,level},i) => Date.parse(date) !== start + i*86400000 ||
        !Number.isInteger(count) || count < 0 || !Number.isInteger(level) || !colors[level]) ||
      days.reduce((sum,d)=>sum+d.count,0) !== total)
    throw new Error('Incomplete rolling GitHub calendar');

  const offset = new Date(start).getUTCDay();
  const weeks = Math.ceil((offset+days.length)/7);
  const step = 636/weeks;
  const title = total + ' contributions in the last year';
  const items = [label(20,32,title,19,mint,'start',700)];
  ['Mon','Wed','Fri'].forEach((day,i)=>items.push(label(11,89+i*24,day,12)));
  days.forEach(({date,level},i)=>{
    const week = Math.floor((offset+i)/7);
    const x = Math.round(47+week*step);
    const y = 68+((offset+i)%7)*12;
    if (date.endsWith('-01') && week < weeks-1) {
      const month = new Date(date).toLocaleString('en',{month:'short',timeZone:'UTC'});
      items.push(label(x,58,month,12));
    }
    items.push(`<rect x="${x}" y="${y}" width="10" height="10" rx="2" fill="${colors[level]}"/>`);
  });
  items.push(label(20,177,days[0].date+' – '+end,13),label(533,177,'Less',13),label(647,177,'More',13));
  colors.forEach((color,i)=>items.push(bar(571+i*14,167,11,11,color)));
  return card(700,194,title,items);
}

const jobs = heatmapOnly ? {heatmap} : {github, heatmap, languages:languageChart, codeforces};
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
