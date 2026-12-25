import {table, fmt, esc, icon, regions, regionColors} from './shared.js';

const profileSections = ['Anatomy', 'Age & weight', 'Clinical outcomes'];
const measure = v => v === 'Volume' ? 'Muscle volume' : 'Muscle rFF';
const count = n => fmt(n, 0);
const interval = (r, digits = 2) => fmt(r.CI_low, digits) + ' to ' + fmt(r.CI_high, digits);
const qvalue = v => v == null ? '—' : v < 0.001 ? v.toExponential(2) : fmt(v, 3);
const source = text => '<p class="note">' + text + '</p>';

function detailTable(headers, rows) {
  const th = headers.map(col => '<th scope="col">' + esc(col) + '</th>').join('');
  const body = rows.map(row => '<tr>' + row.map((v, i) => i === 0 ? '<th scope="row">' + esc(v) + '</th>' : '<td>' + esc(v) + '</td>').join('') + '</tr>').join('');
  return '<div class="table-wrap"><table class="data-table"><thead><tr>' + th + '</tr></thead><tbody>' + body + '</tbody></table></div>';
}

function dictionary(rows) {
  return '<dl class="dictionary">' + rows.map(([key,value]) => '<dt>' + esc(key) + '</dt><dd>' + esc(value) + '</dd>').join('') + '</dl>';
}

function anatomyProfile(norm, a, repeat) {
  const matched = a['WHUH primary comparison'];
  return '<div class="profile-stats">' +
    '<div><span>Muscle volume ICC(C,1)</span><strong>' + fmt(norm.Repeat_ICC_Vol, 3) + '</strong></div>' +
    '<div><span>Muscle rFF ICC(C,1)</span><strong>' + fmt(norm.Repeat_ICC_rFF, 3) + '</strong></div></div>' +
    source('Repeat-MRI reliability in the UK Biobank series of 4,769 eligible pairs · Table S20') +
    dictionary([
      ['Anatomical region', norm.Region],
      ['Segmentation model', norm.Segmentation_Model],
      ['UK Biobank laterality', norm.Laterality],
      ['WHUH domain', a['WHUH anatomical domain']],
      ['WHUH comparison', matched + (a['WHUH n'] == null ? '' : ' · n = ' + count(a['WHUH n']))],
      ['Surface-to-volume ratio', fmt(repeat.Erosion640_Baseline_SV_per_mm, 3) + ' mm⁻¹'],
      ['Boundary voxels', fmt(repeat.Erosion640_Boundary_Voxels_pct, 1) + '%']
    ]) + '<h4>One-voxel erosion sensitivity</h4>' +
    detailTable(['Annual muscle rFF change', 'Percentage points / year'],[
      ['Native mask',fmt(repeat.Erosion640_Native_rFF_pp_yr, 3)],
      ['Eroded mask',fmt(repeat.Erosion640_Eroded_rFF_pp_yr, 3) + ' (' + fmt(repeat.Erosion640_Eroded_CI_low, 3) + ' to ' + fmt(repeat.Erosion640_Eroded_CI_high, 3) + ')']
    ]) + source('UK Biobank erosion subsample, 640 repeat pairs. Parentheses give the 95% CI. Sources include Extended Data Table 1 and Tables S4 and S20.');
}

function agingProfile(age, weight, repeat) {
  return '<h4>Age 75 versus 55</h4>' +
    detailTable(['Cross-sectional difference','Volume (%)','rFF-adjusted volume (%)','Muscle rFF (pp)'],age.map(r => [r.Sex === 'Female' ? 'Women':'Men',fmt(r.UKB_age75v55_AnatVol_pct),fmt(r.UKB_age75v55_rFFAdjVol_pct),fmt(r.UKB_age75v55_rFF_pp)])) +
    source('UK Biobank modeled age-group differences · Table S3') +
    '<h4>Within-person annual change</h4>' +
    detailTable(['Measure','Change','95% CI'],[
      ['Muscle volume (log %/yr)',fmt(repeat.Annual_AnatVol_logpct_yr,3),fmt(repeat.AnatVol_CI_low,3)+' to '+fmt(repeat.AnatVol_CI_high,3)],
      ['Muscle rFF (pp/yr)',fmt(repeat.Annual_rFF_pp_yr,3),fmt(repeat.rFF_CI_low,3)+' to '+fmt(repeat.rFF_CI_high,3)]
    ]) + source('UK Biobank · n = ' + count(repeat.N_pairs) + ' repeat pairs · Table S4') +
    '<h4>Weight change versus stable weight</h4>' +
    detailTable(['Contrast','Measure','Excess annual change','95% CI','n'],weight.map(r=>[r.Contrast.includes('gain')?'≥5% gain':'≥5% loss',measure(r.Measure),fmt(r.Excess_Annual_Change,3),interval(r,3),count(r.N)])) +
    source('Table S5 reports excess annual change on the fitted measure scale. The sheet does not specify a separate unit for this coefficient. pp = percentage points.');
}

// S10 uses risk-set SDs for the dedicated incident diabetes endpoint.
function incidentPlot(rows) {
  const unit='HR per SD of log muscle volume or muscle rFF';
  const lower=Math.min(1,...rows.map(r=>r.IncT2D_CI_low));
  const upper=Math.max(1,...rows.map(r=>r.IncT2D_CI_high));
  const a=Math.log(lower)-.025, b=Math.log(upper)+.025;
  const x=v=>112+(Math.log(v)-a)/(b-a)*250;
  return `<svg class="incident-mini" viewBox="0 0 400 96" role="img" aria-label="Incident T2D hazard ratios and 95% confidence intervals per risk-set SD">
    <line x1="${x(1)}" x2="${x(1)}" y1="4" y2="53" stroke="#737f85" stroke-dasharray="4 3"/>
    ${rows.map((r,i)=>{
      const y=15+24*i, metric=measure(r.Measure), color=r.Measure==='Volume'?'#1D618D':'#BF5028';
      const title=metric+' · HR per SD '+fmt(r.Incident_T2D_HR,3)+' · 95% CI '+fmt(r.IncT2D_CI_low,3)+' to '+fmt(r.IncT2D_CI_high,3);
      return `<g><title>${esc(title)}</title><text x="2" y="${y+4}">${metric}</text><line x1="${x(r.IncT2D_CI_low)}" x2="${x(r.IncT2D_CI_high)}" y1="${y}" y2="${y}" stroke="${color}"/><circle cx="${x(r.Incident_T2D_HR)}" cy="${y}" r="4" stroke="${color}" fill="${r.IncT2D_BH_q64<.05?color:'white'}"/></g>`;
    }).join('')}
    <line x1="112" x2="362" y1="53" y2="53" stroke="#1a1a1a"/>
    <text x="112" y="67">${fmt(Math.exp(a))}</text><text x="362" y="67" text-anchor="end">${fmt(Math.exp(b))}</text>
    <text x="200" y="88" text-anchor="middle">${unit} (log scale)</text></svg>`;
}

function clinicalProfile(risk, diabetes) {
  return '<h4>Incident falls and hip fracture</h4>' +
    detailTable(['Endpoint','Exposure (per SD)','HR (95% CI)','BH q'], risk.map(r => [r.Endpoint,r.Exposure_per_SD,fmt(r.HR,3)+' ('+interval(r,3)+')',qvalue(r.BH_q)])) +
    source('UK Biobank one-year landmark Cox models. The primary 32-muscle screen adjusts jointly for volume and rFF of the same muscle · Table S7') +
    '<h4>Prevalent type 2 diabetes</h4>' +
    detailTable(['Measure','Base contrast','VAT-adjusted contrast'],diabetes.map(r=>[measure(r.Measure)+(r.Measure === 'Volume' ? ' (%)' : ' (pp)'),fmt(r.PrevT2D_Base_pct_or_pp),fmt(r.PrevT2D_VATAdj_pct_or_pp)])) +
    '<h4 title="Hazard ratio per risk-set SD of log muscle volume or muscle rFF">Incident type 2 diabetes</h4>' +
    incidentPlot(diabetes) + detailTable(['Measure','HR per SD (95% CI)','BH q'],diabetes.map(r=>[measure(r.Measure),fmt(r.Incident_T2D_HR,3)+' ('+fmt(r.IncT2D_CI_low,3)+' to '+fmt(r.IncT2D_CI_high,3)+')',qvalue(r.IncT2D_BH_q64)])) +
    source('VAT = visceral adipose tissue. Table S10 gives the incident HR per risk-set SD of log muscle volume or muscle rFF. Filled markers indicate BH q &lt; 0.05 across 64 tests.');
}

export async function renderOverview(host) {
  const [anatomies,norms,ages,repeats,weights,risks,diabetes] = await Promise.all(['anatomy','s20','s3','s4','s5','s7','s10'].map(table));
  let region = 'Gluteal', selected = 'Gluteus minimus', section = 'Anatomy', search = '';
  host.innerHTML = `<div id="atlas-3d"></div><section aria-labelledby="muscle-title"><div class="section-heading"><div><h2 id="muscle-title">Muscle explorer</h2><p>Browse seven anatomical regions and inspect the evidence for each muscle.</p></div><span class="cohort-tag">UK Biobank + WHUH</span></div>
    <div class="explore-layout" id="muscle-explorer"><aside class="directory region-dir"><h3>Anatomical regions</h3><div class="region-list"></div></aside>
    <aside class="directory muscle-dir"><h3>Muscles <span class="region-count" id="shown-muscles"></span></h3><label class="searchbox">${icon('search')}<input type="search" aria-label="Search all muscles" placeholder="Find a muscle…"></label><div class="muscle-list"></div></aside>
    <article class="profile" aria-label="Selected muscle profile"></article></div></section>
    <section class="cohort-summary" aria-label="Cohort scope"><div><h3>UK Biobank reference atlas</h3><p>94,121 baseline adults, 3,788 repeat pairs and 32 muscles. Sex-specific research bands apply to predominantly European volunteers aged 55–83 at 170 cm. Bilateral bands average side-specific quantile curves. Quantiles of participant-level bilateral averages would require a different calculation.</p></div><div><h3>Independent WHUH validation</h3><p>Wuhan Union Hospital contributed 14,817 baseline patients and 125 repeat pairs. Comparisons use 24 homologous clinical domains. Pooling UK Biobank and WHUH measurements requires scanner calibration.</p></div></section>`;
  const get = selector => host.querySelector(selector);
  const regionButton = (label, n, index) => '<button type="button" data-region="'+esc(label)+'" aria-pressed="'+(label===region)+'"><span class="dot" style="--region:'+(regionColors[index]||'#74828A')+'"></span>'+esc(label)+'<span class="region-count">'+n+'</span></button>';
  function drawRegions() {
    get('.region-list').innerHTML = regionButton('All regions',anatomies.length,-1) + regions.map((name,i) => (i === 0 ? '<p class="region-group">Trunk</p>' : i === 2 ? '<p class="region-group">Hip and thigh</p>' : '') + regionButton(name,anatomies.filter(r=>r.Region===name).length,i)).join('');
  }
  function drawProfile() {
    const a = anatomies.find(r=>r.Muscle===selected);
    if (!a) {
      get('.profile').innerHTML = '<div class="panel-body"><h3>No matching muscles</h3><p class="note">Change the search text or choose another region.</p></div>';
      return;
    }
    const rows = data => data.filter(r=>r.Muscle===selected);
    get('.profile').dataset.location = regions.indexOf(a.Region)<2 ? 'trunk' : 'hip-thigh';
    const tint = regions.indexOf(a.Region)<2 ? '#f1ecf2' : '#edf4ef';
    const repeat = rows(repeats)[0];
    const views = {
      Anatomy: () => anatomyProfile(rows(norms)[0],a,repeat),
      'Age & weight': () => agingProfile(rows(ages),rows(weights),repeat),
      'Clinical outcomes': () => clinicalProfile(rows(risks).filter(r=>r.Analysis_tier.startsWith('32-muscle screen')),rows(diabetes))
    };
    get('.profile').innerHTML = '<div class="profile-heading" style="--region:'+regionColors[regions.indexOf(a.Region)]+';--tint:'+tint+'"><div><div class="eyebrow">Muscle profile · '+esc(a.Region)+'</div><h3>'+esc(a.Muscle)+'</h3></div><a class="text-link" href="#centiles?muscle='+encodeURIComponent(a.Muscle)+'">Centiles '+icon('arrow')+'</a></div><nav class="profile-nav" aria-label="Muscle profile sections">'+profileSections.map(item=>'<button type="button" data-profile="'+esc(item)+'" aria-pressed="'+(item===section)+'">'+esc(item)+'</button>').join('')+'</nav><div class="profile-body">'+views[section]()+'</div>';
  }
  function draw() {
    const filtered = anatomies.filter(r=>(region==='All regions'||r.Region===region)&&r.Muscle.toLowerCase().includes(search.trim().toLowerCase()));
    if (!filtered.some(r=>r.Muscle===selected)) selected=filtered[0]?.Muscle ?? '';
    drawRegions();
    get('#shown-muscles').textContent = '('+filtered.length+')';
    get('.muscle-list').innerHTML = filtered.map(r=>'<button type="button" data-muscle="'+esc(r.Muscle)+'" aria-pressed="'+(r.Muscle===selected)+'">'+esc(r.Muscle)+icon('chevron')+'</button>').join('');
    drawProfile();
    get('#atlas-3d').dispatchEvent(new CustomEvent('atlas-viewer-select',{detail:{muscle:selected}}));
  }
  get('.searchbox input').addEventListener('input',e=>{search=e.target.value;region='All regions';draw()});
  host.addEventListener('click',e=>{
    const button=e.target.closest('button');
    if(!button) return;
    if(button.hasAttribute('data-region')) {region=button.dataset.region;search='';get('.searchbox input').value='';draw();get('.region-list [aria-pressed=true]').focus({preventScroll:true});}
    if(button.hasAttribute('data-muscle')) {selected=button.dataset.muscle;draw();get('.muscle-list [aria-pressed=true]').focus({preventScroll:true});}
    if(button.hasAttribute('data-profile')) {section=button.dataset.profile;drawProfile();get('.profile-nav [aria-pressed=true]').focus({preventScroll:true});}
  });
  host.addEventListener('atlas-muscle-select', e=>{
    const a=anatomies.find(r=>r.Muscle===e.detail?.muscle);
    if (!a) return;
    region=a.Region; selected=a.Muscle; search=''; get('.searchbox input').value=''; draw();
  });
  draw();
}
