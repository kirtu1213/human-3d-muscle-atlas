const files = new Map();

async function readJSON(id) {
  const response = await fetch(new URL('./data/' + id + '.json', import.meta.url));
  if (!response.ok) throw new Error('Data file ' + id + ' returned HTTP ' + response.status);
  return response.json();
}

function cached(id, get) {
  if (!files.has(id)) files.set(id, get().catch(error => {
    files.delete(id);
    throw error;
  }));
  return files.get(id);
}

export function manifest() {
  return cached('manifest', () => readJSON('manifest'));
}

export function table(id) {
  return cached(id, async () => {
    const {columns, rows} = await readJSON(id);
    return rows.map(row => Object.fromEntries(columns.map((column, i) => [column, row[i]])));
  });
}

export function fmt(value, digits = 2) {
  return value == null || value === '' || !Number.isFinite(Number(value)) ? '—' :
    Number(value).toLocaleString('en-US', {minimumFractionDigits: digits, maximumFractionDigits: digits});
}

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
}

export const regions = ['Posterior trunk','Abdominal core','Gluteal','Deep hip','Anterior thigh','Medial thigh','Posterior thigh'];
export const regionColors = ['#765B88','#9A6B8E','#4E8875','#2F867F','#779455','#5C997E','#3F7765'];

const paths = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.3"/><rect x="14" y="3" width="7" height="7" rx="1.3"/><rect x="3" y="14" width="7" height="7" rx="1.3"/><rect x="14" y="14" width="7" height="7" rx="1.3"/>',
  curves: '<path d="M3 18C9 18 9 7 21 4M3 20C12 20 12 13 21 10M3 14C7 14 8 5 15 3"/>',
  pulse: '<path d="M2 13h5l3-8 4 15 3-8h5"/>',
  dna: '<path d="M7 2c-1 9 11 10 10 20M17 2c1 9-11 10-10 20m.5-18h9m-7 3h5m-5 10h5m-7 3h9"/>',
  network: '<circle cx="5" cy="12" r="2.5"/><circle cx="17" cy="5" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m7 11 8-5m-8 8 9 4m1-10 1 8"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  down: '<path d="M12 4v15m-6-6 6 6 6-6"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>'
};
export function icon(name) {
  return '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (paths[name] || '') + '</svg>';
}
