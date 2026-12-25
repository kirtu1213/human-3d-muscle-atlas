import {esc} from './shared.js';

const unique = items => [...new Set(items)];
const count = n => Number.isFinite(n) ? n.toLocaleString('en-US') : '—';
const number = n => Number.isFinite(n) ? Number(n.toPrecision(4)).toString().replace(/^-/, '−') : '—';
const short = s => s.replace(/^HALLMARK_/, '').replaceAll('_', ' ');
const options = values => values.map(v=>`<option value="${esc(v)}">${esc(short(v))}</option>`).join('');

function selectors(host, title, source, summary, inputs) {
  host.innerHTML = `<section class="panel e-panel"><header class="panel-head"><span class="eyebrow">${source}</span><h3>${title}</h3><p>${summary}</p></header><div class="panel-body"><div class="controls">${inputs.map(([id,label])=>`<label class="field">${label}<select data-control="${id}"></select></label>`).join('')}</div><div class="e-content"></div></div></section>`;
  return Object.fromEntries(inputs.map(([id])=>[id,host.querySelector(`[data-control="${id}"]`)]));
}

// Each group has one estimand, interval convention and unit, and shares one x-axis.
function estimates(items,unit,intervalType='95% CI',ratio=false,extraCountLabel='',axisDigits=4) {
  const estimate = v => axisDigits===6 && Number.isFinite(v) ? v.toFixed(6).replace(/^-/, '−') : number(v);
  const showFamily=items.some(r=>r.family);
  const numbers=items.flatMap(r=>[r.v,r.lo,r.hi]).filter(Number.isFinite);
  if(!numbers.length) return '<p>Estimates unavailable.</p>';
  const ref=ratio?1:0;
  const transform=ratio?Math.log:v=>v;
  const lo=transform(Math.min(ref,...numbers)), hi=transform(Math.max(ref,...numbers));
  const pad=(hi-lo || 1)*0.07;
  const x=v=>100*(transform(v)-lo+pad)/(hi-lo+2*pad);
  const refX=x(ref);
  const fixed=items.map(r=>{
    const point=Number.isFinite(r.v);
    const interval=Number.isFinite(r.lo)&&Number.isFinite(r.hi);
    const coordinates=point?`<circle cx="${x(r.v)}%" cy="10" r="3.5" fill="#1d618d"/>`:'';
    const whisker=interval?`<line x1="${x(r.lo)}%" x2="${x(r.hi)}%" y1="10" y2="10" stroke="#486578" stroke-width="1.6"/>`:'';
    const range=interval?` [${estimate(r.lo)}, ${estimate(r.hi)}]`:'';
    const extra = extraCountLabel ? `<td>${count(r.extraCount)}</td>` : '';
    const family=showFamily?`<td>${r.family?esc(r.family)+(r.familySize==null?'':' (m = '+count(r.familySize)+')'):'—'}</td>`:'';
    return `<tr><th scope="row">${esc(short(r.label))}${r.detail || ''}</th><td class="e-track"><svg width="100%" height="20" role="img" aria-label="${esc(r.label)} · ${estimate(r.v)}${range}"><line class="e-reference" data-null="${ref}" x1="${refX}%" x2="${refX}%" y2="20" stroke="#687780" stroke-dasharray="3 3"/>${whisker}${coordinates}</svg></td><td>${estimate(r.v)}${range}</td><td>${count(r.n)}</td>${extra}<td>${number(r.q)}</td>${family}</tr>`;
  }).join('');
  return `<h4>${esc(unit)}${ratio?' · log scale, reference = 1':''}</h4><div class="table-wrap"><table class="data-table e-matrix" data-scale="${ratio?'log':'linear'}"><thead><tr><th>Comparison</th><th><div class="e-axis"><span>${number(ratio?Math.exp(lo-pad):lo-pad)}</span><span>${number(ratio?Math.exp(hi+pad):hi+pad)}</span></div></th><th>Estimate${intervalType==='Point estimate'?'':' ['+esc(intervalType)+']'}</th><th>n</th>${extraCountLabel?'<th>'+esc(extraCountLabel)+'</th>':''}<th>Adjusted P / q</th>${showFamily?'<th>BH family (tests)</th>':''}</tr></thead><tbody>${fixed}</tbody></table></div>`;
}
function geometryDetail(row) {
  const summary=[['Control mean',row.Control_mean],['Control median',row.Control_median],
    ['Case mean',row.Case_mean],['Case median',row.Case_median]].filter(([,v])=>Number.isFinite(v));
  if(!summary.length && !row.Source_or_model_detail) return '';
  return `<details class="e-row-detail"><summary>Reference values &amp; model</summary>${summary.length?`<dl>${summary.map(([name,v])=>`<dt>${name} (${esc(row.Unit)})</dt><dd>${number(v)}</dd>`).join('')}</dl>`:''}${row.Source_or_model_detail?`<p>${esc(row.Source_or_model_detail)}</p>`:''}</details>`;
}
export function geometryPanel(host,rows) {
  const {analysis,family}=selectors(host,'Abdominal-wall geometry, cross-state patterns & sex interactions','Supplementary Table 11',
    'Compare 3D volume and mid-L3 geometry, explore spatial concordance, or inspect pooled sex-interaction tests. The largest analysis includes 206,633 participants in the non-discovery European-ancestry PGS diabetes cohort.',
    [['analysis','Analysis and adjustment'],['family','BH testing family']]);
  const groups=unique(rows.map(r=>r.Analysis));
  analysis.innerHTML=options(groups);
  analysis.value=groups.find(s=>s.startsWith('Same-scan')&&s.includes('MRI VAT'))||groups[0];
  function draw() {
    const selected=rows.filter(r=>r.Analysis===analysis.value && (!family.value||r.BH_Family===family.value));
    const result=[];
    for(const unit of unique(selected.map(r=>r.Unit))) {
      const slice=selected.filter(r=>r.Unit===unit);
      const domains=['Spearman rho','Delta Spearman rho'].includes(unit);
      for(const interval of unique(slice.map(r=>r.Interval_type))) {
        const items=slice.filter(r=>r.Interval_type===interval).map(r=>({
          label:r.Target, v:r.Estimate, lo:r.CI_low, hi:r.CI_high, n:r.N, extraCount:r.Cases_or_domains,
          q:r.Adjusted_q, family:r.BH_Family, familySize:r.Family_Size, detail:geometryDetail(r)
        }));
        const countLabel=items.some(r=>Number.isFinite(r.extraCount)) ? (domains?'Anatomical domains / muscles':'Cases') : '';
        result.push(estimates(items,unit,interval,/^HR\b|^ratio of HRs$/i.test(unit),countLabel));
      }
    }
    if(selected.some(r=>r.Interval_type==='95% bootstrap CI')){
      result.push('<p class="note">Table S11 intervals use 2,000 participant-level bootstrap resamples from the 32,204-adult analysis, with sex-specific samples where indicated. Figure 5b reports HC3 influence perturbation intervals from 1,500 draws.</p>');
    }
    host.querySelector('.e-content').innerHTML=result.join('');
  }
  function changeAnalysis(){
    const families=unique(rows.filter(r=>r.Analysis===analysis.value&&r.BH_Family).map(r=>r.BH_Family));
    family.innerHTML='<option value="">All families</option>'+options(families);
    family.closest('label').hidden=!families.length;
    draw();
  }
  family.onchange=draw;
  analysis.onchange=changeAnalysis;changeAnalysis();
}

export function pgsPanel(host,rows) {
  const {analysis,compare}=selectors(host,'Polygenic scores & developmental HOX enrichment','Supplementary Table 16',
    'Baseline validation includes 11,344 held-out adults. Repeat MRI separates first-scan levels from annual change. In the incident diabetes holdout, the global muscle-rFF PGS changes direction after BMI adjustment. The trunk–hip/thigh volume PGS retains a positive association (primary clinical HR 1.10 per SD PGS).',
    [['analysis','Analysis'],['compare','Score or outcome']]);
  const groups=unique(rows.map(r=>r.Analysis));
  analysis.innerHTML=options(groups);analysis.value=groups.find(s=>s.includes('stepwise'))||groups[0];
  function group() {
    const selected=rows.filter(r=>r.Analysis===analysis.value);
    const step=analysis.value.includes('stepwise');
    const key=step?'Score_or_Set':'Model_or_Target';
    const filters=unique(selected.map(r=>r[key]));
    compare.innerHTML=options(filters);
    if(step) compare.value=filters.find(s=>s.includes('rFF')&&!s.includes('hip'))||filters[0];
    function draw(){
      const subset=selected.filter(r=>r[key]===compare.value);
      const items=subset.map(r=>({label:step?r.Model_or_Target.replace(/ \(HR per SD PGS\)$/,''):r.Score_or_Set,v:r.Estimate,lo:r.CI_low,hi:r.CI_high,n:r.N,extraCount:r.Events_or_Genes,q:r.Adjusted_P_or_q}));
      const countLabel = step ? 'Events' : analysis.value.includes('MAGMA') ? 'Set genes' : '';
      host.querySelector('.e-content').innerHTML=estimates(items,step?'Incident T2D · HR per SD PGS':compare.value,'95% CI',step,countLabel) +
        (analysis.value.includes('MAGMA')?'<p class="note">n is the number of genes in the competitive analysis. The adjusted statistics cover the tested developmental gene sets.</p>':'');
    }
    compare.onchange=draw;draw();
  }
  analysis.onchange=group;group();
}

export function pathwaysPanel(host,rows) {
  const {analysis,compare,terms}=selectors(host,'Hallmark pathways & external clamp concordance','Supplementary Table 19',
    'Compare four muscle phenotypes across matched proteins or inspect Hallmark pathway enrichment in the full and held-out UK Biobank samples.',
    [['analysis','Analysis'],['compare','Phenotype or benchmark'],['terms','Pathways shown']]);
  terms.innerHTML=options(['Leading 10 by BH q','All pathways']);
  const groups=unique(rows.map(r=>r.Analysis));
  analysis.innerHTML=options(groups);analysis.value=groups.find(s=>s.includes('base clinical'))||groups[0];
  function group(){
    const subset=rows.filter(r=>r.Analysis===analysis.value);
    const hallmark=analysis.value.includes('Hallmark');
    terms.closest('label').hidden=!hallmark;
    const key=hallmark?'Muscle_Score':'Term_or_Tier';
    const comparisons=unique(subset.map(r=>r[key]));
    compare.innerHTML=options(comparisons);
    if(analysis.value.includes('Adiposity-protein exclusion')) compare.value=comparisons.find(s=>s.includes('FABP4'))||comparisons[0];
    function draw(){
      let selected=subset.filter(r=>r[key]===compare.value);
      const out=host.querySelector('.e-content');
      if(hallmark){
        selected.sort((a,b)=>(a.BH_q??Infinity)-(b.BH_q??Infinity));
        const top=terms.selectedIndex===0;
        if(top) selected=selected.slice(0,10);
        const caption=top?'Top 10 Hallmark terms by BH q':'All Hallmark terms by BH q';
        out.innerHTML=estimates(selected.map(r=>({label:r.Term_or_Tier,v:r.Estimate_beta,lo:r.CI_low,hi:r.CI_high,n:r.N_Assays,q:r.BH_q})),caption+' · enrichment β');
      }else{
        const parts=[];
        const scales=unique(selected.map(r=>r.Adjustment_and_coefficient_scale).filter(Boolean));
        if(analysis.value.includes('Adiposity-protein exclusion')) parts.push(`<p class="note e-exclusion">${esc(compare.value)}</p>`);
        if(scales.length) parts.push(`<p class="note e-scale-info">${scales.map(esc).join(' ')}</p>`);
        for(const differences of [false,true]) {
          const records=selected.filter(r=>r.Muscle_Score.includes(' minus ')===differences);
          if(!records.length) continue;
          const ranks=records.map(r=>({label:r.Muscle_Score,v:r.Spearman_rho,n:r.N_Assays,q:null}));
          const slopes=records.map(r=>({label:r.Muscle_Score,v:r.Estimate_beta,lo:r.CI_low,hi:r.CI_high,n:r.N_Assays,q:r.BH_q}));
          if(ranks.some(r=>Number.isFinite(r.v))) parts.push(estimates(ranks,differences?'Pairwise contrast · difference in Spearman ρ':'Across-protein concordance · Spearman ρ','Point estimate'));
          parts.push(estimates(slopes,differences?'Pairwise contrast · difference in regression β':'Clamp association · regression β','95% CI',false,'',6));
        }
        out.innerHTML=parts.join('')+'<p class="note">n counts protein assays. Confidence intervals and BH q apply to the regression coefficients or their pairwise differences.</p>';
      }
    }
    compare.onchange=draw;terms.onchange=draw;draw();
  }
  analysis.onchange=group;group();
}
