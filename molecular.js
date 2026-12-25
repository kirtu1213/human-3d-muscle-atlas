import {pgsPanel,pathwaysPanel} from './evidence.js';
import { table, esc, manifest } from './shared.js';

const blue = '#1D618D';
const orange = '#BF5028';
const panel = (source, heading, body) => `<section class="panel mol-panel"><header class="panel-head"><p class="eyebrow">${source}</p><h3>${heading}</h3></header><div class="panel-body">${body}</div></section>`;
const options = values => values.map(v => `<option>${esc(v)}</option>`).join('');
const field = (name, inner) => `<label class="field"><span>${name}</span>${inner}</label>`;
const select = (name, list, any = '') => field(name, `<select aria-label="${esc(name)}">${any ? `<option value="">${esc(any)}</option>` : ''}${options(list)}</select>`);
const search = (name, placeholder) => field(name, `<input type="search" aria-label="${esc(name)}" placeholder="${esc(placeholder)}" autocomplete="off">`);
const check = label => `<label class="mol-checkbox"><input type="checkbox"> ${label}</label>`;
const keys = (rows, key) => [...new Set(rows.map(row => row[key]).filter(v => v != null))];
const matches = (needle, ...values) => values.some(v => String(v ?? '').toLowerCase().includes(needle.trim().toLowerCase()));
const finite = Number.isFinite;
const count = n => n.toLocaleString('en-US');
const num = (v, digits = 3) => finite(v) ? v.toFixed(digits).replace('-', '−') : '—';
const prob = v => !finite(v) ? '—' : (v > 0 && v < 0.001 ? v.toExponential(2) : v.toPrecision(3)).replace('e-', 'e−');
const ci = r => `[${num(r.CI_low)}, ${num(r.CI_high)}]`;
const chartText = (x, y, label, anchor = 'start', extra = '') => `<text x="${x}" y="${y}" text-anchor="${anchor}" ${extra}>${esc(String(label))}</text>`;
const line = (x1,y1,x2,y2,style='grid') => `<line class="mol-${style}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
const wrapSvg = (w, h, label, body) => `<svg class="mol-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
const uniqOptions = (rows, key) => keys(rows, key).sort((a,b) => String(a).localeCompare(String(b), 'en', {numeric:true}));

function pageTable(host, columns, rows, itemName, pageSize = 8) {
  let page = 0;
  function render() {
    const start = page * pageSize;
    const end = Math.min(start + pageSize, rows.length);
    const pageRows = rows.slice(start, end);
    host.innerHTML = `<div class="table-wrap"><table class="data-table mol-table"><thead><tr>${columns.map(c=>`<th scope="col">${esc(c[0])}</th>`).join('')}</tr></thead><tbody>${pageRows.map(r => `<tr>${columns.map(([,read])=>`<td>${esc(String(read(r) ?? '—'))}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${columns.length}">No matching ${esc(itemName)}.</td></tr>`}</tbody></table></div>
    <div class="mol-pagination"><span role="status">${rows.length ? `${count(start+1)}–${count(end)} of ${count(rows.length)}` : '0'} ${esc(itemName)}</span><div><button type="button" aria-label="Previous page of ${esc(itemName)}" ${page === 0 ? 'disabled' : ''}>Previous</button><button type="button" aria-label="Next page of ${esc(itemName)}" ${end >= rows.length ? 'disabled' : ''}>Next</button></div></div>`;
    const [prev,next] = host.querySelectorAll('button');
    function turn(delta, which) {
      page += delta; render();
      const buttons = host.querySelectorAll('button');
      (buttons[which].disabled ? buttons[1-which] : buttons[which]).focus();
    }
    prev.onclick = () => turn(-1, 0);
    next.onclick = () => turn(1, 1);
  }
  render();
}

function drawSignalBrowser(host, signals, pairs) {
  const view = host.querySelector('.mol-gen-view');
  const filters = host.querySelector('.mol-gen-filters');
  const results = host.querySelector('.mol-gen-results');
  function controls() {
    const eqtl = view.value === 'pairs';
    const data = eqtl ? pairs : signals;
    filters.innerHTML = search(eqtl ? 'Search eQTL pairs' : 'Search GWAS signals', eqtl ? 'Gene, ID or window' : 'Gene, rsID or variant') +
      select('Muscle score', uniqOptions(data, 'Muscle_Score'), 'All scores') +
      (eqtl ? '' : select('Chromosome', uniqOptions(data, 'Chr'), 'All chromosomes')) +
      check(eqtl ? 'Primary PP(H4) ≥ 0.80' : 'With colocalized eQTL gene annotation');
    function filter() {
      const text = filters.querySelector('input[type=search]').value;
      const [score, chr] = filters.querySelectorAll('select');
      const supported = filters.querySelector('input[type=checkbox]').checked;
      const subset = data.filter(r => {
        if (score.value && score.value !== r.Muscle_Score) return false;
        if (!eqtl && chr.value && chr.value !== String(r.Chr)) return false;
        if (eqtl) return (!supported || r['Supported_PP_ge_0.80'] === true) && matches(text,r.Gene_Symbol,r.Ensembl_Gene,r.Candidate_Window,r.eQTL_Lead_GRCh38);
        return (!supported || !!r.Colocalized_Muscle_eQTL_Gene) && matches(text,r.Verified_NFIB_rsID,r.GWAS_Catalog_rsID,r.Variant_ID_GRCh37,r.Nearest_Gene_GENCODEv19,r.Colocalized_Muscle_eQTL_Gene,r.Candidate_Window);
      });
      const columns = eqtl ? [
        ['Gene', r=>r.Gene_Symbol ?? r.Ensembl_Gene],['Muscle score',r=>r.Muscle_Score],['Window',r=>r.Candidate_Window],
        ['MRI component',r=>r.MRI_SuSiE_Component],['eQTL lead (GRCh38)',r=>r.eQTL_Lead_GRCh38],
        ['Shared variants',r=>count(r.Shared_Variants_N)],['Primary PP(H4)',r=>num(r.PP_H4_Primary_p12_5e6,4)],
        ['Strict PP(H4)',r=>num(r.PP_H4_Strict_p12_1e6,4)],['Relaxed PP(H4)',r=>num(r.PP_H4_Relaxed_p12_1e5,4)]
      ] : [
        ['Lead variant (GRCh37)',r=>r.Variant_ID_GRCh37],['GWAS Catalog rsID at position',r=>r.GWAS_Catalog_rsID],['Verified rsID for NFIB signal',r=>r.Verified_NFIB_rsID],['Muscle score',r=>r.Muscle_Score],
        ['Chr',r=>r.Chr],['Position (GRCh37)',r=>count(r.Position_GRCh37)],['Nearest gene',r=>r.Nearest_Gene_GENCODEv19],
        ['Muscle eQTL gene',r=>r.Colocalized_Muscle_eQTL_Gene],['SuSiE',r=>r.SuSiE_Component],['Effect allele',r=>r.Effect_Allele],
        ['β (SD)',r=>num(r.Beta_SD,4)],['SE',r=>num(r.SE,4)],['P',r=>prob(r.P_value)]
      ];
      pageTable(results, columns, subset, eqtl ? 'evaluable comparisons' : 'conditional signals');
    }
    filters.oninput = filter;
    host.querySelector('.mol-gen-note').textContent = eqtl
      ? 'GTEx and FUSION skeletal-muscle cis-eQTL meta-analysis. PP(H4) is the posterior probability of a shared variant under each prior. The 491 evaluable colocalization comparisons span 417 unique gene–score pairs. Nine supported pairs implicate eight genes at the primary prior.'
      : 'UK Biobank European discovery sample, n = 51,883. Colocalized muscle eQTL gene annotations are matched strictly by phenotype, candidate window, and SuSiE component. The GWAS Catalog column reports position-based annotations. The verified NFIB rsID identifies rs79474224 at 9:14082676_T_G (GRCh37).';
    filter();
  }
  view.onchange = controls;
  controls();
}

function drawAllelic(host, rows) {
  const controls = host.querySelector('.mol-allele-controls');
  controls.innerHTML = select('Locus', ['TSPAN9','FGF9','NFIB locus']) + select('Measure', ['Muscle rFF','Muscle volume']);
  function draw() {
    const [locus,metric] = controls.querySelectorAll('select');
    const volume = metric.value === 'Muscle volume';
    const subset = rows.filter(r=>r.Locus===locus.value && r.Measure===(volume?'Volume':'rFF')).sort((a,b)=>a.Order-b.Order);
    const limit = Math.ceil(Math.max(...rows.map(r=>Math.max(Math.abs(r.CI_low), Math.abs(r.CI_high)))) * 10) / 10;
    const color = volume ? blue : orange;
    function side(data) {
      const x = v => 206 + ((v+limit)/(2*limit))*225;
      const bottom = 24+data.length*26;
      let svg = [-limit,-limit/2,0,limit/2,limit].map(v=>line(x(v),8,x(v),bottom,v===0?'axis':'grid') + chartText(x(v),bottom+18,num(v,2),'middle')).join('');
      data.forEach((r,i)=>{
        const y = 20+i*26;
        const isTrunk = r.Region==='Posterior trunk' || r.Region==='Abdominal core';
        const fill = r.BH_q192 < 0.05 ? color : '#fff';
        svg += `<g><title>${esc(r.Muscle)} · ${esc(r.Region)} · β ${num(r.Beta_SD,4)}, 95% CI ${ci(r)}, BH q ${prob(r.BH_q192)}</title><rect x="1" y="${y-10}" width="3" height="17" fill="${isTrunk?'#765B88':'#3D7A5A'}"/>${chartText(11,y+4,r.Muscle)}<line x1="${x(r.CI_low)}" x2="${x(r.CI_high)}" y1="${y}" y2="${y}" stroke="${color}" stroke-width="1.7"/>${volume ? `<circle cx="${x(r.Beta_SD)}" cy="${y}" r="4" fill="${fill}" stroke="${color}" stroke-width="1.5"/>` : `<rect x="${x(r.Beta_SD)-3.5}" y="${y-3.5}" width="7" height="7" fill="${fill}" stroke="${color}" stroke-width="1.5"/>`}</g>`;
      });
      return wrapSvg(450,bottom+50,`${locus.value}, ${metric.value}, per-allele effects with 95% confidence intervals`,svg+line(x(-limit),bottom,x(limit),bottom,'axis')+chartText(x(0),bottom+39,'Per-effect-allele β (SD)','middle'));
    }
    const lead = subset[0];
    host.querySelector('.mol-allele-label').textContent = `${locus.value} · ${lead.Variant_ID_GRCh37} (GRCh37) · effect allele ${lead.Effect_Allele}, other allele ${lead.Other_Allele}`;
    host.querySelector('.mol-allele-chart').innerHTML = side(subset.slice(0,16))+side(subset.slice(16));
    host.querySelector('.mol-allele-table').innerHTML = '';
    pageTable(host.querySelector('.mol-allele-table'), [
      ['Muscle',r=>r.Muscle],['Region',r=>r.Region],['β (SD)',r=>num(r.Beta_SD,4)],['95% CI',r=>ci(r)],['P',r=>prob(r.P_value)],['BH q',r=>prob(r.BH_q192)]
    ],subset,'muscles');
  }
  controls.onchange = draw; draw();
}

const traitNames = {I9_CHD:'Coronary heart disease',WHRadjBMI:'Waist-to-hip ratio adjusted for BMI',heel_BMD:'Heel bone mineral density',pace:'Walking pace',grip:'Grip strength'};
const trait = s => traitNames[s] || s;

function drawLdsc(host, rows) {
  const h2 = rows.filter(r => r.Analysis.startsWith('Common'));
  const scores = keys(h2,'Trait_1');
  const mode = host.querySelector('.mol-ldsc-mode');
  function render() {
    const isH = mode.value==='h2';
    const internal = mode.value==='internal';
    const subset = rows.filter(r=>r.Analysis.startsWith(isH?'Common':internal?'Internal':'External'));
    const traits = isH ? ['SNP h2'] : internal ? scores : keys(subset,'Trait_2');
    const detail = host.querySelector('.mol-ldsc-detail');
    const grid = host.querySelector('.mol-ldsc-grid');
    function cell(r) {
      const frac = Math.min(1, Math.abs(r.Estimate)/(isH?0.4:1));
      const end = r.Estimate < 0 ? [120,169,195] : (isH ? [120,169,195] : [208,137,111]);
      const rgb = end.map(ch=>Math.round(250+(ch-250)*frac)).join(',');
      const name = `${trait(r.Trait_1)} · ${isH?'SNP heritability':trait(r.Trait_2)}`;
      return `<td><button style="background:rgb(${rgb})" data-cell="${subset.indexOf(r)}" aria-label="${esc(name)} ${num(r.Estimate)}">${num(r.Estimate,2)}</button></td>`;
    }
    grid.innerHTML = `<table class="mol-matrix"><caption>${isH?'Common-SNP heritability (h²)':internal?'Internal genetic correlations (rɡ)':'External genetic correlations (rɡ)'}</caption><thead><tr><th scope="col">Trait</th>${scores.map(s=>`<th scope="col">${esc(s)}</th>`).join('')}</tr></thead><tbody>${traits.map(t=>`<tr><th scope="row">${esc(isH?'SNP heritability':trait(t))}</th>${scores.map(s=>{
      const r=subset.find(a=>a.Trait_1===s&&a.Trait_2===t || internal && a.Trait_1===t && a.Trait_2===s);
      return r ? cell(r) : '<td class="mol-missing" aria-label="Same trait">—</td>';
    }).join('')}</tr>`).join('')}</tbody></table>`;
    function inspect(r, button) {
      grid.querySelector('[aria-pressed="true"]')?.removeAttribute('aria-pressed');
      button.setAttribute('aria-pressed','true');
      detail.textContent = `${r.Trait_1} · ${isH?'SNP heritability':trait(r.Trait_2)}  |  ${isH?'h²':'rɡ'} = ${num(r.Estimate,4)}   ·   95% CI ${ci(r)}   ·   SE ${num(r.SE,4)}${finite(r.BH_q)?'   ·   BH q '+prob(r.BH_q):''}`;
    }
    grid.onclick = e=>{
      const btn=e.target.closest('[data-cell]'); if(btn) inspect(subset[Number(btn.dataset.cell)],btn);
    };
    const first = grid.querySelector('[data-cell]');
    inspect(subset[Number(first.dataset.cell)],first);
    host.querySelector('.mol-ldsc-key').innerHTML = isH ? '<span class="mol-ramp h2"></span> h² scale 0 to 0.40' : '<span class="mol-ramp"></span> rɡ scale −1 through 0 to +1';
  }
  mode.onchange=render; render();
}

export async function renderGenetics(host) {
  const [signals,pairs,alleles,ldsc,pgs]=await Promise.all(['s12','s13','s14','s15','s16'].map(id=>table(id)));
  host.innerHTML = `<div class="mol-page"><header class="mol-title"><p class="eyebrow">UK Biobank · Genetic discovery</p><h2 class="section-title">Genetics &amp; eQTL explorer</h2><p>Explore the variants associated with four muscle scores, their skeletal-muscle expression evidence and their effects across the atlas.</p></header>` +
    panel('Supplementary Tables 12–13','GWAS signals and muscle eQTL comparisons',`<div class="mol-browse-mode">${field('Browse',`<select class="mol-gen-view"><option value="signals">Conditional GWAS signals (${signals.length})</option><option value="pairs">Evaluable eQTL comparisons (${pairs.length})</option></select>`)}<span>${new Set(signals.map(r=>r.Variant_ID_GRCh37)).size} distinct lead variants</span></div><div class="controls mol-gen-filters"></div><div class="mol-gen-results"></div><p class="note mol-gen-note"></p>`) +
    '<p class="note">9 supported gene–score pairs (8 genes) across 491 evaluable colocalization comparisons (417 unique gene–score pairs).</p>' +
    panel('Supplementary Table 14','Per-allele effects across 32 muscles',`<div class="controls mol-allele-controls"></div><p class="mol-subtitle mol-allele-label"></p><div class="mol-allele-chart"></div><p class="note">Points show per-allele effects in SD units with pointwise 95% confidence intervals. Filled markers indicate BH q &lt; 0.05 across 192 tests. Plum and green strips identify trunk and hip/thigh regions, respectively.</p><details class="mol-details"><summary>View per-muscle estimates</summary><div class="mol-allele-table"></div></details>`) +
    panel('Supplementary Table 15','Heritability and genetic correlations',`<div class="controls">${field('LDSC analysis','<select class="mol-ldsc-mode"><option value="h2">Common-SNP heritability</option><option value="internal">Internal genetic correlations</option><option value="external">External genetic correlations</option></select>')}<span class="mol-ldsc-key"></span></div><div class="table-wrap mol-ldsc-grid"></div><p class="mol-readout mol-ldsc-detail" role="status"></p>`) + '</div>';
  drawSignalBrowser(host,signals,pairs); drawAllelic(host,alleles); drawLdsc(host,ldsc);
  const panelHost=document.createElement('div');
  panelHost.id='pgs-panel';
  host.querySelector('.mol-page').append(panelHost);
  pgsPanel(panelHost,pgs);
  const linked=new URLSearchParams(location.hash.split('?')[1]).get('muscle');
  if(alleles.some(r=>r.Muscle===linked)){
    const note=document.createElement('p');note.className='e-selected';note.id='allele-muscle';
    host.querySelector('.mol-allele-chart').before(note);
    function readAllele(){
      const [locus,metric]=host.querySelectorAll('.mol-allele-controls select');
      const row=alleles.find(r=>r.Muscle===linked&&r.Locus===locus.value&&r.Measure===(metric.value==='Muscle rFF'?'rFF':'Volume'));
      if(row) note.textContent=linked+' · '+row.Locus+' · '+metric.value+' β '+num(row.Beta_SD,4)+' SD ('+ci(row)+') per '+row.Effect_Allele+' allele';
    }
    host.querySelector('.mol-allele-controls').addEventListener('change',readAllele);readAllele();
  }
}

const associations = {
  'Trunk − hip/thigh volume contrast score': 'Trunk_minus_hip_thigh_volume_contrast_score',
  'High global muscle-rFF score': 'High_global_muscle_rFF_score',
  'Low global muscle-volume score': 'Low_global_muscle_volume_score'
};

function drawAssays(host, nmr, proteins) {
  const assay = host.querySelector('.mol-assay-mode');
  const filters = host.querySelector('.mol-assay-controls');
  function controls() {
    const isProtein = assay.value === 'olink';
    const rows = isProtein ? proteins : nmr;
    const group = isProtein ? 'Olink_Panel' : 'group';
    const categories = uniqOptions(rows,group);
    if (rows.some(r=>r[group] == null)) categories.push('Unreported');
    const models = Object.keys(associations);
    if (isProtein) models.push('T2D volume pattern','T2D rFF pattern');
    filters.innerHTML = search(isProtein?'Search Olink proteins':'Search NMR biomarkers', isProtein?'Protein symbol or UniProt ID':'Biomarker name, code or group') +
      select('Muscle phenotype', models) + select(isProtein?'Olink panel':'Biomarker group', categories, isProtein?'All panels':'All groups');
    function filter() {
      const q = filters.querySelector('input').value;
      const [model, category] = filters.querySelectorAll('select');
      const rffPattern = model.value === 'T2D rFF pattern';
      const t2d = rffPattern || model.value === 'T2D volume pattern';
      const base = associations[model.value];
      const prefix = t2d ? (rffPattern ? 'T2D_rFFPattern_CovEnriched' : 'T2D_VolPattern_CovEnriched') :
        (isProtein ? 'Full_' + base : base);
      const beta = prefix + '_beta';
      const padj = prefix + (t2d?'_q5844':'_q_BH');
      const subset = rows.filter(r => {
        if (category.value && category.value !== (r[group] ?? 'Unreported')) return false;
        return isProtein ? matches(q,r.Protein,r.UniProt,r.Olink_Panel) : matches(q,r.description,r['NMR biomarker'],r.group,r.subgroup);
      });
      const cols = isProtein ? [['Protein',r=>r.Protein],['UniProt',r=>r.UniProt],['Panel',r=>r.Olink_Panel]] :
        [['NMR biomarker',r=>r.description],['Assay ID',r=>r['NMR biomarker']],['Group',r=>r.group],['Assay unit',r=>r.unit],['N',r=>count(r[base+'_n'])]];
      if(t2d) cols.push(['Holdout N', r=>{
        const n=rffPattern?r.Holdout_rFF_N:r.Holdout_N;
        return finite(n)?count(n):'—';
      }]);
      cols.push(['Association β',r=>num(r[beta],4)]);
      if(t2d) cols.push(['SE',r=>num(r[prefix+'_SE'],5)],['P',r=>prob(r[prefix+'_P'])]);
      cols.push(['BH q',r=>t2d&&finite(r[padj])&&r[padj]>=0.001?Number(r[padj].toPrecision(4)):prob(r[padj])]);
      pageTable(host.querySelector('.mol-assay-results'), cols, subset, isProtein?'proteins':'biomarkers');
      host.querySelector('.mol-assay-note').textContent = isProtein
        ? (t2d?`Covariate-enriched holdout screen (n = 1,956 nested within n = 9,794). Across 5,844 tests, 94 volume-pattern proteins and one rFF-pattern protein (PIGR) met BH q < 0.05. The table reports the available sample for each assay.`:'Full-sample UK Biobank plasma proteomics (n = 9,794). Each coefficient and BH q correspond to the selected muscle phenotype.')
        : 'UK Biobank plasma NMR, collected a median of 12.8 years before MRI. Assay units describe the original biomarker. β and BH q refer to the selected association model.';
    }
    filters.oninput = filter; filter();
  }
  assay.onchange=controls; controls();
}

// Round outward to encompassing axis ticks without modifying the underlying measurements.
function ticksFor(values, target) {
  let lo = Math.min(0,...values);
  let hi = Math.max(0,...values);
  if(lo===hi) {lo-=1;hi+=1;}
  const rough=(hi-lo)/target;
  const power=10**Math.floor(Math.log10(rough));
  const step=[1,2,2.5,5,10].find(x=>x*power>=rough)*power;
  const first=Math.floor(lo/step);
  const last=Math.ceil(hi/step);
  const ticks=Array.from({length:last-first+1},(_,i)=>+(step*(first+i)).toPrecision(9));
  return {min:ticks[0],max:ticks.at(-1),ticks};
}

function drawClamp(host, proteins) {
  const rows=proteins.filter(r=>finite(r.HoldoutBase_T2D_VolPattern_beta) && finite(r.External_LowSens_Z));
  const xAxis=ticksFor(rows.map(r=>r.HoldoutBase_T2D_VolPattern_beta),7);
  const yAxis=ticksFor(rows.map(r=>r.External_LowSens_Z),7);
  const width=620, height=354, left=66, right=width-20, top=19, bottom=height-57;
  const x=v=>left+(v-xAxis.min)*(right-left)/(xAxis.max-xAxis.min);
  const y=v=>bottom-(v-yAxis.min)*(bottom-top)/(yAxis.max-yAxis.min);
  const info=host.querySelector('.mol-protein-readout');
  const searchBox=host.querySelector('.mol-clamp-search input');
  const suggestions=host.querySelector('.mol-protein-suggestions');
  const plot=host.querySelector('.mol-clamp-plot');
  const exampleList=host.querySelector('.mol-protein-examples');
  const bySymbol=new Map(rows.map(r=>[r.Protein.toLowerCase(),r]));
  const allSymbols=new Map(proteins.map(r=>[r.Protein.toLowerCase(),r]));
  const examples=['LEP','IGFBP1','IGFBP2','LPL','APCS','ORM1','C3'];
  plot.innerHTML=wrapSvg(width,height,`Holdout base-model T2D volume-pattern association versus external clamp low-sensitivity Z score for ${count(rows.length)} matched proteins`,
    xAxis.ticks.map(v=>line(x(v),top,x(v),bottom,v===0?'zero':'grid')+chartText(x(v),bottom+19,String(v).replace('-','−'),'middle')).join('')+
    yAxis.ticks.map(v=>line(left,y(v),right,y(v),v===0?'zero':'grid')+chartText(left-10,y(v)+4,String(v).replace('-','−'),'end')).join('')+
    line(left,bottom,right,bottom,'axis')+line(left,top,left,bottom,'axis')+
    chartText((left+right)/2,height-8,'UK Biobank holdout base-model T2D volume-pattern association (β)','middle')+
    chartText(17,(top+bottom)/2,'External clamp low-sensitivity score (Z)','middle',`transform="rotate(-90 17 ${(top+bottom)/2})"`)+
    `<g fill="${blue}" opacity=".48">${rows.map(r=>`<circle cx="${x(r.HoldoutBase_T2D_VolPattern_beta).toFixed(2)}" cy="${y(r.External_LowSens_Z).toFixed(2)}" r="2.1"/>`).join('')}</g><g class="mol-active-protein"></g>`);
  function choose(r) {
    if(!r) return;
    searchBox.value = r.Protein;
    suggestions.innerHTML = '';
    const xx=x(r.HoldoutBase_T2D_VolPattern_beta), yy=y(r.External_LowSens_Z);
    const leftLabel = xx>right-85;
    plot.querySelector('.mol-active-protein').innerHTML=`<circle cx="${xx}" cy="${yy}" r="6.5" fill="${orange}" stroke="#fff" stroke-width="2"/>${chartText(xx+(leftLabel?-9:9),yy<top+18?yy+14:yy-8,r.Protein,leftLabel?'end':'start','class="mol-point-label"')}`;
    info.innerHTML = `<div class="mol-protein-name">${esc(r.Protein)} <small>${esc(r.UniProt ?? '')}</small></div><dl><dt>Holdout base T2D β</dt><dd>${num(r.HoldoutBase_T2D_VolPattern_beta,4)}</dd><dt>Low-sensitivity Z</dt><dd>${num(r.External_LowSens_Z,4)}</dd><dt>Fasting clamp ρ</dt><dd>${num(r.External_Clamp_Fasting_rho,4)}</dd></dl>`;
    exampleList.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.textContent===r.Protein)));
  }
  function buttons(el, items) {
    el.innerHTML=items.map(r=>`<button type="button" data-protein="${esc(r.Protein)}">${esc(r.Protein)}</button>`).join('');
    el.onclick=e=>{
      const btn=e.target.closest('[data-protein]'); if(btn) choose(bySymbol.get(btn.dataset.protein.toLowerCase()));
    };
  }
  buttons(exampleList,examples.map(s=>bySymbol.get(s.toLowerCase())).filter(Boolean));
  function findProtein() {
    const query=searchBox.value.trim().toLowerCase();
    const exact=bySymbol.get(query);
    if(exact) {choose(exact);return;}
    plot.querySelector('.mol-active-protein').innerHTML='';
    exampleList.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed','false'));
    const hits=query ? rows.filter(r=>matches(query,r.Protein,r.UniProt)) : [];
    buttons(suggestions, hits.slice(0,8));
    if(!hits.length && allSymbols.has(query)) {
      const unmatched=allSymbols.get(query);
      info.innerHTML=`<strong>${esc(unmatched.Protein)}</strong><p>No matched external clamp weight. The UK Biobank holdout base-model T2D volume-pattern β is ${num(unmatched.HoldoutBase_T2D_VolPattern_beta,4)}.</p>`;
    } else {
      info.textContent=query?(hits.length ? `${count(hits.length)} matched proteins. Select a symbol to highlight it.`:'No matched protein found.'):'Enter a protein symbol or select a point.';
    }
  }
  searchBox.oninput=findProtein;
  searchBox.onkeydown=e=>{
    if(e.key==='Enter'){
      const first=suggestions.querySelector('button'); if(first){e.preventDefault();first.click();}
    }
  };
  // Transform client coordinates through the SVG matrix to preserve hit testing at all widths.
  const svg=plot.querySelector('svg');
  svg.addEventListener('click',e=>{
    const point=svg.createSVGPoint(); point.x=e.clientX; point.y=e.clientY;
    const at=point.matrixTransform(svg.getScreenCTM().inverse());
    let nearest=null, best=13**2;
    for(const r of rows) {
      const d=(x(r.HoldoutBase_T2D_VolPattern_beta)-at.x)**2+(y(r.External_LowSens_Z)-at.y)**2;
      if(d<best){best=d;nearest=r;}
    }
    if(nearest) choose(nearest);
  });
  choose(bySymbol.get('lep') ?? rows[0]);
}

function downloads(host, metadata) {
  const files=metadata.tables;
  const searchBox=host.querySelector('.mol-resource-search input');
  const target=host.querySelector('.mol-resource-list');
  function render() {
    const selected=files.filter(t=>matches(searchBox.value,t.id,t.title,t.source));
    target.innerHTML=`<table class="data-table mol-table"><thead><tr><th scope="col">Summary table</th><th scope="col">Rows</th><th scope="col">Download</th></tr></thead><tbody>${selected.map(t=>`<tr><td><small class="mol-source">${esc(t.source)}</small>${esc(t.title)}<details class="e-metadata"><summary>Study design &amp; reuse</summary><dl>${[['Sample',t.sample],['Covariates',t.covariates],['Effect unit',t.effect_unit],['Multiple testing',t.multiple_testing],['License',t.license]].map(([name,value])=>`<dt>${name}</dt><dd>${esc(value)}</dd>`).join('')}</dl></details></td><td>${count(t.rows)}</td><td><div class="mol-file-links"><a href="${esc(t.json)}" download aria-label="Download ${esc(t.id)} as JSON">JSON</a><a href="${esc(t.csv)}" download aria-label="Download ${esc(t.id)} as CSV">CSV</a></div></td></tr>`).join('') || '<tr><td colspan="3">No matching resources.</td></tr>'}</tbody></table>`;
    host.querySelector('.mol-resource-count').textContent=`${selected.length} of ${files.length} tables`;
  }
  searchBox.oninput=render; render();
}

export async function renderOmics(host) {
  const [nmr,proteins,pathways,metadata]=await Promise.all([table('s17'),table('s18'),table('s19'),manifest()]);
  const matched=proteins.filter(r=>finite(r.HoldoutBase_T2D_VolPattern_beta)&&finite(r.External_LowSens_Z)).length;
  host.innerHTML=`<div class="mol-page"><header class="mol-title"><p class="eyebrow">UK Biobank · Plasma biomarkers</p><h2 class="section-title">Multi-omics &amp; clamp benchmark</h2><p>Compare circulating biomarkers with muscle phenotypes and explore an external insulin-sensitivity benchmark.</p></header>`+
    panel('Supplementary Table 18','T2D volume pattern and clamp insulin resistance',`<p class="mol-intro">Each point represents one of ${count(matched)} matched proteins. Higher external Z scores indicate lower insulin sensitivity in the clamp study (n = 75).</p><div class="mol-clamp-layout"><div class="mol-clamp-plot"></div><aside class="mol-clamp-aside"><div class="mol-clamp-search">${search('Highlight protein','Symbol or UniProt ID')}</div><div class="mol-protein-suggestions" aria-label="Search matches"></div><div class="mol-protein-readout" aria-live="polite"></div><small>Example proteins</small><div class="mol-protein-examples"></div></aside></div>`)+
    panel('Supplementary Tables 17–18','Plasma biomarker browser',`<div class="mol-browse-mode">${field('Platform',`<select class="mol-assay-mode"><option value="nmr">NMR biomarkers (${nmr.length})</option><option value="olink">Olink proteins (${count(proteins.length)})</option></select>`)}</div><div class="controls mol-assay-controls"></div><div class="mol-assay-results"></div><p class="note mol-assay-note"></p>`)+
    `<div id="pathway-panel"></div><section class="panel mol-panel" id="resource-downloads" tabindex="-1"><header class="panel-head"><p class="eyebrow">Summary data</p><h3>Resource downloads</h3></header><div class="panel-body"><div class="mol-browse-mode mol-resource-search">${search('Find a table','Table number or topic')}<span class="mol-resource-count" role="status"></span></div><div class="mol-resource-list table-wrap"></div><p class="note">Files contain summary estimates only. Individual-level records and MRI scans are excluded. Participant data access remains governed by UK Biobank and Wuhan Union Hospital agreements. Aggregate tables are licensed under CC BY 4.0, portal code under MIT, and the adapted anatomy under CC BY-SA 2.1 Japan.</p></div></section>
    <section class="panel mol-panel" id="citation" tabindex="-1"><header class="panel-head"><p class="eyebrow">Manuscript</p><h3>Citation</h3></header><div class="panel-body"><blockquote>Zhang, G. et al. Three-dimensional muscle MRI reveals distinct spatial signatures of aging and cardiometabolic disease.</blockquote><p class="note">Companion resource: <i>Human 3D Skeletal Muscle Phenotypic Atlas</i> (v1.0). Cite the manuscript, dataset table and release version for each downloaded estimate.</p><p class="note">Interactive portal: <a href="https://kirtu1213.github.io/human-3d-muscle-atlas/" target="_blank" rel="noopener">https://kirtu1213.github.io/human-3d-muscle-atlas/</a> · Analysis code &amp; Zenodo archive: released upon publication.</p></div></section></div>`;
  drawClamp(host,proteins);drawAssays(host,nmr,proteins);pathwaysPanel(host.querySelector('#pathway-panel'),pathways);downloads(host,metadata);
}
