import { readFileSync, writeFileSync } from 'node:fs';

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
  return [...counts].sort((a,b) => b[1] - a[1]).slice(0,3)
    .map(([name,count]) => name + ' (' + count + ')').join(', ') + ' by primary language of public, non-fork repositories';
}

const activity = json('https://portfolio-k-five.vercel.app/api/activity');
const metrics = {
  GitHub: async () => {
    const { calendar } = await activity;
    const days = calendar.data.days.slice(-56);
    if (calendar.stale || days.length !== 56 || days.some(d => !Number.isInteger(d.count))) throw new Error('Incomplete calendar');
    const sum = list => list.reduce((n,d) => n + d.count, 0);
    return '**' + sum(days.slice(28)) + '** contributions in the last 28 days through ' + days.at(-1).date +
      ' · ' + sum(days.slice(0,28)) + ' in the previous 28 days';
  },
  Languages: languages,
  Codeforces: async () => {
    const { codeforces } = await activity;
    const { solved, ratings } = codeforces.data;
    if (codeforces.stale || !Number.isInteger(solved) || !ratings.length || !ratings.every(Number.isInteger)) throw new Error('Incomplete contest data');
    return '**' + solved + '** problems solved · ' + ratings.at(-1) + ' current rating · ' + Math.max(...ratings) + ' peak rating';
  }
};

const original = readFileSync('README.md', 'utf8');
const results = await Promise.allSettled(Object.values(metrics).map(fn => fn()));
let updated = original;
results.forEach((result, index) => {
  const label = Object.keys(metrics)[index];
  if (result.status === 'rejected') {
    console.warn('Keeping previous ' + label + ' figures:', result.reason.message);
    return;
  }
  const prefix = '- **' + label + '** · ';
  updated = updated.split('\n').map(line => line.startsWith(prefix) ? prefix + result.value : line).join('\n');
});
if (results.every(r => r.status === 'rejected')) throw new Error('No data available');
if (original !== updated) writeFileSync('README.md', updated);
