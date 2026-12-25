import {geometryPanel} from './evidence.js';
import { table, esc, manifest } from './shared.js'

const regions = ['Posterior trunk','Abdominal core','Gluteal','Deep hip','Anterior thigh','Medial thigh','Posterior thigh']
const color = {Volume:'#1D618D',rFF:'#BF5028',trunk:'#765B88',hip:'#3D7A5A'}
const centileNames = ['P10','P25','P50','P75','P90']
const number = (v, dp=2) => Number.isFinite(v) ? v.toFixed(dp).replace(/^-/, '−') : 'Unavailable'
const unit = measure => measure === 'Volume' ? 'mL' : '%'
const measureName = measure => measure === 'Volume' ? 'Muscle volume' : 'Muscle rFF'
const sexName = sex => sex === 'Female' ? 'Women' : 'Men'
const byId = (host,id) => host.querySelector('#'+id)
const distinct = array => [...new Set(array)]
const options = (values, selected) => values.map(item => {
  const [value,label] = Array.isArray(item) ? item : [item,item]
  return `<option value="${esc(value)}"${value === selected ? ' selected' : ''}>${esc(label)}</option>`
}).join('')
const select = (id,label,items,selected) => `<label class="cl-field" for="${id}"><span>${label}</span><select id="${id}">${options(items,selected)}</select></label>`
const segment = (id,label,items,selected) => `<fieldset class="cl-segment" id="${id}"><legend>${label}</legend><div>${items.map(([v,l])=>`<label><input type="radio" name="${id}" value="${esc(v)}"${v===selected?' checked':''}><span>${l}</span></label>`).join('')}</div></fieldset>`
const segmentValue = (host,id) => byId(host,id).querySelector('input:checked').value
const heading = (title,description) => `<header class="cl-page-head"><h2 class="section-title">${title}</h2><p>${description}</p></header>`
const panelHead = (title,source) => `<div class="panel-head cl-panel-head"><h3>${title}</h3><span class="cl-source">${source}</span></div>`
const textSVG = (x,y,label,attrs='') => `<text x="${x}" y="${y}" ${attrs}>${esc(String(label))}</text>`
const line = (x1,y1,x2,y2,attrs='') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${attrs}/>`
const bounds = (values, minZero=false) => {
  let min=Math.min(...values), max=Math.max(...values)
  const padding = (max-min || Math.abs(max) || 1) * 0.07
  return [minZero ? Math.max(0,min-padding) : min-padding,max+padding]
}
function ticks(min,max,target=5) {
  const raw=(max-min)/target, power=10**Math.floor(Math.log10(raw)), ratio=raw/power
  const step=[1,2,2.5,5,10].reduce((a,b)=> Math.abs(a-ratio)<Math.abs(b-ratio)?a:b) * power
  const values=[]
  for(let i=Math.ceil(min/step-1e-8); i<=Math.floor(max/step+1e-8); i++) values.push(Number((i*step).toPrecision(10)))
  return values
}
const tickLabel = v => Number(v.toPrecision(5)).toLocaleString('en-US',{maximumFractionDigits:6}).replace(/^-/, '−')
function frame(width,height,inset,xd,yd,xTicks,yTicks,xLabel,yLabel) {
  const l=inset.left, r=width-inset.right, t=inset.top, b=height-inset.bottom
  const x=v=>l+(v-xd[0])/(xd[1]-xd[0])*(r-l)
  const y=v=>b-(v-yd[0])/(yd[1]-yd[0])*(b-t)
  const axes=yTicks.map(v=>line(l,y(v),r,y(v),`class="cl-grid"`) + textSVG(l-9,y(v)+4,tickLabel(v),'text-anchor="end"')).join('')
    + line(l,b,r,b,'class="cl-axis"')+line(l,t,l,b,'class="cl-axis"')
    +xTicks.map(v=>line(x(v),b,x(v),b+4,'class="cl-axis"')+textSVG(x(v),b+19,tickLabel(v),'text-anchor="middle"')).join('')
    +textSVG((l+r)/2,height-6,xLabel,'text-anchor="middle" class="cl-axis-title"')
    +textSVG(l,t-15,yLabel,'class="cl-axis-title"')
  return {axes,x,y,l,r,t,b}
}
function chartWidth(node, cap=1050) {
  return Math.max(260,Math.round(Math.min(cap,node.clientWidth || window.innerWidth-72)))
}
function axisChart(w,h,title,inner) {
  return `<svg class="cl-svg" role="img" aria-label="${esc(title)}" viewBox="0 0 ${w} ${h}" style="max-width:${w}px"><title>${esc(title)}</title>${inner}</svg>`
}
function responsive(node,callback) {
  let width = Math.round(node.getBoundingClientRect().width)
  let pendingFrame = null
  const obs = new ResizeObserver(([entry])=>{
    if (pendingFrame !== null) cancelAnimationFrame(pendingFrame)
    // Redraw outside resize notification delivery, using the latest observed width.
    pendingFrame = requestAnimationFrame(()=>{
      pendingFrame = null
      if (!node.isConnected) {
        obs.disconnect()
        return
      }
      const updated = Math.round(entry.contentRect.width)
      if (updated > 0 && updated !== width) {
        width = updated
        callback()
      }
    })
  })
  obs.observe(node)
}
function centileBand(row,value) {
  for(let i=0;i<centileNames.length;i++) {
    const key=centileNames[i]
    if(value===row[key]) return `At ${key}`
    if(value<row[key]) return i===0?'Below P10':`${centileNames[i-1]}–${key}`
  }
  return 'Above P90'
}
function fanSVG(width,series,yDomain,measure,sex,age,marker) {
  const h=265, {axes,x,y,b,t} = frame(width,h,{left:53,right:17,top:35,bottom:49},[55,83],yDomain,
    width<420 ? [55,65,75,83] : [55,60,65,70,75,80,83],ticks(...yDomain,5),'Age (years)',`${measureName(measure)} (${unit(measure)})`)
  const path=(rows,key) => rows.map((r,i)=>`${i?'L':'M'}${x(r.Age_yr).toFixed(2)},${y(r[key]).toFixed(2)}`).join('')
  const patch=(rows,lo,hi)=>path(rows,hi)+path([...rows].reverse(),lo).replace(/^M/,'L')+'Z'
  const hatch=`cl-hatch-${sex}`, primary=color[measure], secondary=measure==='Volume'?'#14354e':'#79371e'
  const defs=`<defs><pattern id="${hatch}" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M-1,1 L1,-1 M0,7 L7,0 M6,8 L8,6" stroke="${secondary}" stroke-width=".9" opacity=".26"/></pattern></defs>`
  let fills='',curves=''
  for(const [i,s] of series.entries()) {
    const rows=s.rows, clr=i===0?primary:secondary, point=rows.find(r=>r.Age_yr===age)
    fills+=`<path d="${patch(rows,'P10','P90')}" fill="${i===0?clr:`url(#${hatch})`}" fill-opacity="${i===0?.13:1}"/><path d="${patch(rows,'P25','P75')}" fill="${clr}" fill-opacity="${i===0?.24:.14}"/>`
    curves+=`<path d="${path(rows,'P50')}" fill="none" stroke="${clr}" stroke-width="2.2" ${sex==='Male'?'stroke-dasharray="7 4"':''}/>`
    if(i===0) curves+=`<circle cx="${x(age)}" cy="${y(point.P50)}" r="4" fill="${clr}" stroke="white" stroke-width="1.5"/>`
    else curves+=`<rect x="${x(age)-3.6}" y="${y(point.P50)-3.6}" width="7.2" height="7.2" fill="white" stroke="${clr}" stroke-width="1.5"/>`
  }
  const markerShape=marker&&marker.sex===sex ? `<g><title>${esc(`${marker.muscle}, ${sexName(sex)}, age ${marker.age}, ${marker.value} ${unit(measure)}`)}</title><circle cx="${x(marker.age)}" cy="${y(marker.value)}" r="6.5" fill="white" stroke="#141c24" stroke-width="2.2"/><circle cx="${x(marker.age)}" cy="${y(marker.value)}" r="2.3" fill="#141c24"/></g>`:''
  const svg=axisChart(width,h,`${sexName(sex)}: ${measureName(measure)} reference centiles at 170 cm`,defs+axes+fills+line(x(age),t,x(age),b,'class="cl-guide"')+curves+markerShape)
  return `<div class="cl-fan-unit"><h4>${sexName(sex)}</h4>${svg}</div>`
}
export async function renderCentiles(host) {
  const rows=await table('centiles'), muscles=distinct(rows.map(r=>r.Muscle))
  const linkedMuscle=new URLSearchParams(location.hash.split('?')[1] || '').get('muscle')
  const primary=muscles.includes(linkedMuscle)?linkedMuscle:'Gluteus minimus'
  const secondary=primary==='Rectus femoris'?'Gluteus minimus':'Rectus femoris'
  const sexOptions=[['Female','Women'],['Male','Men'],['Both','Compare both']]
  const ageOptions=Array.from({length:29},(_,i)=>String(i+55))
  host.innerHTML=`<div class="cl-page">${heading('Normative centiles','Explore muscle volume and muscle relative fat fraction (rFF) across ages 55–83 in the UK Biobank reference population.')}
  <section class="panel">${panelHead('Age-specific reference curves','UK Biobank · Table S20')}
    <div class="panel-body cl-body">
      <div class="cl-controls">${select('cl-primary','Muscle 1',muscles,primary)}${select('cl-secondary','Muscle 2',[['','No comparison'],...muscles],secondary)}
      ${segment('cl-sex','Sex',sexOptions,'Female')}${segment('cl-measure','Measurement',[['Volume','Volume (mL)'],['rFF','rFF (%)']],'Volume')}</div>
      <div class="cl-fans" id="cl-fans"></div>
      <div class="cl-fan-key" id="cl-fan-key"></div>
      <div class="cl-age-inspect"><div class="cl-age-controls"><label for="cl-age-view">Inspect age <output for="cl-age-view" id="cl-age-label">65 years</output></label>
      <input id="cl-age-view" type="range" min="55" max="83" value="65" step="1"></div><div class="cl-table-scroll"><table class="cl-table" id="cl-centile-values" aria-label="Centile values at selected age"></table></div></div>
      <p class="cl-caption">Conditional centiles at a reference height of 170 cm. The outer band spans P10–P90 and the inner band spans P25–P75. The line shows the median (P50). Each bilateral band averages the left and right quantile curves. Quantiles calculated after averaging each participant’s two sides describe a different distribution. Use these sex-specific bands for research comparisons within the UK Biobank reference population.</p>
    </div></section>
    <section class="panel">${panelHead('UKB reference position lookup','170 cm reference')}<div class="panel-body cl-body"><form id="cl-lookup" class="cl-controls cl-lookup">
      ${select('cl-lookup-muscle','Muscle',muscles,primary)}${select('cl-lookup-sex','Sex',sexOptions.slice(0,2),'Female')}${select('cl-lookup-age','Age (years)',ageOptions,'65')}
      <label class="cl-field"><span id="cl-value-label">Muscle volume (mL)</span><input id="cl-value" aria-labelledby="cl-value-label" type="number" min="0" step="any" required placeholder="Enter value"></label>
      <button class="cl-action" type="submit">Plot reference position</button></form><div class="cl-result" id="cl-result" role="status"></div>
      <p class="cl-caption">This benchmark describes the predominantly European UK Biobank volunteer cohort. Clinical interpretation requires a population- and protocol-specific reference. These centiles do not define diagnostic cutoffs.</p></div></section></div>`
  const field=id=>byId(host,id), fan=field('cl-fans')
  let marker
  function chart() {
    const measure=segmentValue(host,'cl-measure'), first=field('cl-primary').value, second=field('cl-secondary').value
    const musclesShown=distinct([first,second].filter(Boolean)), chosenSex=segmentValue(host,'cl-sex')
    const sexes=chosenSex==='Both'?['Female','Male']:[chosenSex], age=Number(field('cl-age-view').value)
    const series=sexes.map(sex=>musclesShown.map(muscle=>({muscle,rows:rows.filter(r=>r.Muscle===muscle&&r.Sex===sex&&r.Measure===measure).sort((a,b)=>a.Age_yr-b.Age_yr)})))
    if(series.flat().some(s=>s.rows.length!==29)) throw Error('Incomplete annual centile series.')
    const extents=series.flat().flatMap(s=>s.rows.flatMap(r=>[r.P10,r.P90]))
    if(marker) extents.push(marker.value)
    const domain=bounds(extents,true), width=chartWidth(fan)
    fan.innerHTML=sexes.map((s,i)=>fanSVG(width,series[i],domain,measure,s,age,marker)).join('')
    field('cl-fan-key').innerHTML=musclesShown.map((m,i)=>`<span><i class="cl-series-key ${i?'hatched':''}" style="--cl-c:${color[measure]}"></i>${esc(m)}</span>`).join('')+(marker?'<span><i class="cl-marker-key"></i>Entered value</span>':'')
    field('cl-age-label').textContent=`${age} years`
    field('cl-centile-values').innerHTML=`<thead><tr><th scope="col">Muscle · sex</th>${centileNames.map(s=>`<th scope="col">${s} (${unit(measure)})</th>`).join('')}</tr></thead><tbody>${sexes.map((sex,i)=>series[i].map(s=>{
      const row=s.rows.find(r=>r.Age_yr===age)
      return `<tr><th scope="row">${esc(s.muscle)} · ${sexName(sex)}</th>${centileNames.map(k=>`<td>${number(row[k],measure==='Volume'?1:2)}</td>`).join('')}</tr>`
    }).join('')).join('')}</tbody>`
  }
  function clearResult() { marker=undefined; field('cl-result').replaceChildren() }
  function sourceChanged(event) {
    if(event.target.name==='cl-measure') {
      const measure=segmentValue(host,'cl-measure')
      field('cl-value-label').textContent=`${measureName(measure)} (${unit(measure)})`
      field('cl-value').value=''
      if(measure==='rFF') field('cl-value').max='100'
      else field('cl-value').removeAttribute('max')
    }
    clearResult()
    if(field('cl-primary').value===field('cl-secondary').value) field('cl-secondary').value=''
    field('cl-lookup-muscle').value=field('cl-primary').value
    const sex=segmentValue(host,'cl-sex')
    if(sex!=='Both') field('cl-lookup-sex').value=sex
    chart()
  }
  for(const id of ['cl-primary','cl-secondary','cl-sex','cl-measure']) field(id).addEventListener('change',sourceChanged)
  field('cl-age-view').addEventListener('input',chart)
  field('cl-lookup').addEventListener('submit',ev=>{
    ev.preventDefault()
    const sex=field('cl-lookup-sex').value, muscle=field('cl-lookup-muscle').value, age=Number(field('cl-lookup-age').value)
    const measure=segmentValue(host,'cl-measure'), value=field('cl-value').valueAsNumber
    if(!Number.isFinite(value)) return
    const row=rows.find(r=>r.Measure===measure&&r.Sex===sex&&r.Muscle===muscle&&r.Age_yr===age)
    const band=centileBand(row,value)
    marker={sex,muscle,age,value}; field('cl-primary').value=muscle
    if(field('cl-secondary').value===muscle) field('cl-secondary').value=''
    if(segmentValue(host,'cl-sex')!=='Both') field('cl-sex').querySelector(`input[value="${sex}"]`).checked=true
    field('cl-age-view').value=age
    field('cl-result').innerHTML=`<strong>${esc(band)}</strong> <span>${esc(muscle)} · ${sexName(sex)} · ${age} years · ${esc(String(value))} ${unit(measure)}</span>`
    chart()
  })
  chart()
  responsive(fan,chart)
}


const clinicalStates = [
  ['Age75v55_SD','Age 75 vs 55'],
  ['T2D_SD','Type 2 diabetes'], ['LiverPDFF_per5pp_SD','Liver PDFF (+5 pp)'],
  ['ChronicIHD_SD','Chronic ischemic heart disease'], ['CKD_SD','Chronic kidney disease'],
  ['Osteoporosis_SD','Osteoporosis']
]
const organName = s => ({'Endocrine/Metab':'Endocrine / metabolic','Blood/Immune':'Blood / immune'}[s] || s)
const prob = p => !Number.isFinite(p)?'Unavailable':p===0?'0':p<.001?p.toExponential(2):p.toPrecision(3)
function ranks(values) {
  const order=values.map((v,i)=>({v,i})).sort((a,b)=>a.v-b.v), rank=Array(values.length)
  for(let i=0;i<order.length;) {
    let end=i+1
    while(end<order.length && order[end].v===order[i].v) end++
    for(let j=i;j<end;j++) rank[order[j].i]=(i+1+end)/2
    i=end
  }
  return rank
}
function spearman(xs,ys) {
  const rx=ranks(xs), ry=ranks(ys), mean=(rx.length+1)/2
  let cross=0, xx=0, yy=0
  rx.forEach((x,i)=>{ const a=x-mean,b=ry[i]-mean; cross+=a*b; xx+=a*a; yy+=b*b })
  return xx&&yy?cross/Math.sqrt(xx*yy):null
}
function stateCorrelation(rows,xKey,yKey) {
  return spearman(rows.map(r=>r[xKey+'_full']), rows.map(r=>r[yKey+'_full']))
}
function scatterSVG(w,rows,xKey,xLabel,key,stateLabel) {
  const h=335, xd=bounds(rows.map(r=>r[xKey])), yd=bounds(rows.map(r=>r[key]))
  const {axes,x,y,t,b,l,r}=frame(w,h,{left:59,right:17,top:38,bottom:50},xd,yd,ticks(...xd,5),ticks(...yd,4),
    `${xLabel} (SD)`, `${stateLabel} (SD)`)
  let inner=axes
  if(xd[0]<0&&xd[1]>0) inner+=line(x(0),t,x(0),b,'class="cl-guide"')
  if(yd[0]<0&&yd[1]>0) inner+=line(l,y(0),r,y(0),'class="cl-guide"')
  for(const row of rows) {
    const trunk=regions.indexOf(row.Region)<2, clr=trunk?color.trunk:color.hip
    const label=`${row.Muscle} · ${xLabel} ${number(row[xKey],3)} SD · ${stateLabel} ${number(row[key],3)} SD`
    inner+=`<g data-point="${row.Order}" class="cl-point" role="button" tabindex="0" aria-label="${esc(label)}" transform="translate(${x(row[xKey])},${y(row[key])})"><title>${esc(label)}</title><circle r="10" fill="transparent"/><circle class="cl-point-ring" r="8.5" stroke="#17202a" fill="none" stroke-width="1.4"/>${trunk?`<rect x="-4.4" y="-4.4" width="8.8" height="8.8" fill="${clr}" stroke="white"/>`:`<circle r="5" fill="${clr}" stroke="white"/>`}</g>`
  }
  return `<svg role="group" class="cl-svg" aria-label="Interactive scatter plot of age and clinical-state contrasts" viewBox="0 0 ${w} ${h}" style="max-width:${w}px">${inner}</svg>`
}
function forestSVG(w,rows) {
  const l=w<450?109:133,r=w-14,t=31,rowHeight=37,b=t+regions.length*rowHeight
  const range=rows.flatMap(r=>[Math.log(r.CI_low),Math.log(r.CI_high)]).concat(0)
  const [min,max]=bounds(range), x=value=>l+(Math.log(value)-min)/(max-min)*(r-l)
  const tickCandidates=ticks(Math.exp(min),Math.exp(max),w<450?3:6)
  const tickValues=tickCandidates.includes(1)?tickCandidates:[...tickCandidates.filter(n=>Math.abs(x(n)-x(1))>33),1].sort((a,b)=>a-b)
  let inner=regions.map((_,i)=>i%2===0
    ? `<rect class="cl-forest-band" x="0" y="${t+i*rowHeight}" width="${w}" height="${rowHeight}"/>` : '').join('')
  inner+=line(0,1,w,1,'class="cl-forest-rule"')
    +textSVG(6,21,'Muscle region','class="cl-axis-title"')
    +textSVG(l,21,'HR (95% CI)','class="cl-axis-title"')
  inner+=tickValues.map(v=>line(x(v),t,x(v),b,v===1?'class="cl-forest-null" stroke-dasharray="4 3"':'class="cl-grid"')+textSVG(x(v),b+18,tickLabel(v),'text-anchor="middle"')).join('')
  inner+=line(0,t,w,t,'class="cl-forest-divider"')+line(l,b,r,b,'class="cl-forest-rule"')
    +textSVG((l+r)/2,b+41,'Hazard ratio (log scale)','text-anchor="middle" class="cl-axis-title"')
  for(const [i,region] of regions.entries()) {
    const center=t+(i+.5)*rowHeight
    inner+=textSVG(6,center+4,region)
    for(const row of rows.filter(r=>r.Region===region)) {
      const isVol=row.Measure.startsWith('Volume'), clr=isVol?color.Volume:color.rFF
      const yy=center+(isVol?-6:6), xx=x(row.HR), fill=row.BH_q3232<.05?clr:'white'
      const label=`${region}, ${isVol?'volume −10%':'rFF +1 pp'}, HR ${number(row.HR,4)}, 95% CI ${number(row.CI_low,4)} to ${number(row.CI_high,4)}, BH q ${prob(row.BH_q3232)}`
      inner+=`<g><title>${esc(label)}</title>`+line(x(row.CI_low),yy,x(row.CI_high),yy,`stroke="${clr}" stroke-width="1.7"`)+(isVol?
        `<circle cx="${xx}" cy="${yy}" r="4.3" fill="${fill}" stroke="${clr}" stroke-width="1.6"/>`:
        `<rect x="${xx-3.7}" y="${yy-3.7}" width="7.4" height="7.4" fill="${fill}" stroke="${clr}" stroke-width="1.6"/>`)+'</g>'
    }
  }
  return axisChart(w,b+49,'Seven-region hazard ratios with 95% confidence intervals',inner)
}
function diseaseBrowser(host,master,regional) {
  const field=id=>byId(host,id), list=field('cl-disease-list'), detail=field('cl-disease-detail')
  const systems=distinct(master.map(r=>r.Organ_System)).sort((a,b)=>organName(a).localeCompare(organName(b)))
  field('cl-organs').innerHTML=options([['','All organ systems'],...systems.map(s=>[s,organName(s)])],'')
  let selected=master.find(r=>r.Disease.toLowerCase()==='type 2 diabetes')?.PhecodeX || master[0].PhecodeX
  function renderDetail() {
    const source=master.find(r=>r.PhecodeX===selected)
    if(!source) { detail.innerHTML='<p class="cl-empty">Select a matching disease to view regional hazard ratios.</p>'; return }
    const rows=regional.filter(r=>r.PhecodeX===selected && regions.includes(r.Region))
    const valid=rows.filter(r=>[r.HR,r.CI_low,r.CI_high].every(v=>Number.isFinite(v)&&v>0))
    const scope=source.Sex_Scope==='male_only'?'Men only':'Women and men'
    const plot=valid.length?forestSVG(chartWidth(detail),valid):'<p class="cl-empty">Regional hazard ratios are unavailable for this disease.</p>'
    const sorted=[...rows].sort((a,b)=>regions.indexOf(a.Region)-regions.indexOf(b.Region)||b.Measure.localeCompare(a.Measure))
    detail.innerHTML=`<div class="cl-detail-head"><span>${esc(source.PhecodeX)} · ${esc(organName(source.Organ_System))}</span><h4>${esc(source.Disease)}</h4></div>
    <div class="cl-stat-line"><span>${source.At_Risk_N.toLocaleString('en-US')} at risk</span><span>${source.Incident_Events.toLocaleString('en-US')} events</span><span>${scope}</span><span>Joint BH <i>q</i> ${prob(source.Joint_8Feature_BH_q)}</span></div>
    <div class="cl-forest-legend"><span><i class="cl-volume-dot"></i>Muscle volume (−10%)</span><span><i class="cl-rff-square"></i>Muscle rFF (+1 pp)</span></div>
    ${plot}<p class="cl-caption">Intervals show 95% CIs. Filled markers indicate BH <i>q</i> &lt; 0.05 across the 3,232 directional tests.</p>
    <details class="cl-details"><summary>Total-muscle associations and three-year discrimination</summary><dl class="cl-master-values">
    <dt>Joint eight-feature Wald <i>P</i></dt><dd>${prob(source.Joint_8Feature_Wald_P)}</dd>
    <dt>Total anatomical volume (−10%)</dt><dd>HR ${number(source.Total_Vol_minus10pct_HR,3)} · BH <i>q</i> ${prob(source.Total_Vol_q3232)}</dd>
    <dt>Volume-weighted rFF (+1 pp)</dt><dd>HR ${number(source.Total_rFF_plus1pp_HR,3)} · BH <i>q</i> ${prob(source.Total_rFF_q3232)}</dd>
    <dt>Seven-region three-year AUC</dt><dd>${number(source.ThreeYr_7Region_AUC,4)}</dd>
    <dt>AUC difference, seven regions minus total muscle MRI</dt><dd>${Number.isFinite(source.DeltaAUC_7Reg_vs_Total)? number(source.DeltaAUC_7Reg_vs_Total,4)+' (95% CI '+number(source.DeltaAUC_CI_low,4)+' to '+number(source.DeltaAUC_CI_high,4)+')':'Unavailable'}</dd>
    <dt>AUC difference, BH <i>q</i> across 197 outcomes</dt><dd>${prob(source.DeltaAUC_BH_q197)}</dd></dl></details>
    <details class="cl-details"><summary>View regional estimates</summary><div class="cl-table-scroll"><table class="cl-table"><thead><tr><th>Region</th><th>Measure</th><th>HR</th><th>95% CI</th><th>BH <i>q</i></th></tr></thead><tbody>${sorted.map(r=>`<tr><th scope="row">${esc(r.Region)}</th><td>${r.Measure.startsWith('Volume')?'Volume (−10%)':'rFF (+1 pp)'}</td><td>${number(r.HR,4)}</td><td>${number(r.CI_low,4)}–${number(r.CI_high,4)}</td><td>${prob(r.BH_q3232)}</td></tr>`).join('')}</tbody></table></div></details>`
  }
  function renderList() {
    const query=field('cl-search-diseases').value.trim().toLowerCase(), organ=field('cl-organs').value, pass=field('cl-joint-q').checked
    const filtered=master.filter(r=>(!organ||r.Organ_System===organ)&&(!pass||(Number.isFinite(r.Joint_8Feature_BH_q)&&r.Joint_8Feature_BH_q<.05))&&
      [r.Disease,r.PhecodeX,organName(r.Organ_System)].join(' ').toLowerCase().includes(query))
    if(!filtered.some(r=>r.PhecodeX===selected)) selected=filtered[0]?.PhecodeX
    field('cl-disease-count').textContent=`${filtered.length} of ${master.length} diseases`
    list.innerHTML=filtered.length?filtered.map(r=>`<button type="button" class="cl-disease-item" data-code="${esc(r.PhecodeX)}" aria-pressed="${r.PhecodeX===selected}"><span><strong>${esc(r.Disease)}</strong><small>${esc(r.PhecodeX)} · ${esc(organName(r.Organ_System))}</small></span><span aria-hidden="true">›</span></button>`).join(''):'<p class="cl-empty">No matching diseases. Try another search or organ system.</p>'
    renderDetail()
  }
  list.addEventListener('click',ev=>{
    const btn=ev.target.closest('button[data-code]')
    if(!btn) return
    selected=btn.dataset.code
    list.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed','false')
    btn.setAttribute('aria-pressed','true')
    renderDetail()
    if(window.matchMedia('(max-width: 700px)').matches) detail.scrollIntoView({block:'start',behavior:'instant'})
  })
  field('cl-search-diseases').addEventListener('input',renderList)
  field('cl-organs').addEventListener('change',renderList)
  field('cl-joint-q').addEventListener('change',renderList)
  renderList()
  responsive(detail,renderDetail)
}
export async function renderClinical(host) {
  const [effects,diseases,hazards,geometry,catalog]=await Promise.all([table('s10'),table('s8'),table('s9'),table('s11'),manifest()])
  const figureIntervals=catalog.tables.find(entry=>entry.id==='s10').fig5b_intervals
  host.innerHTML=`<div class="cl-page">${heading('Aging and clinical phenotypes','Compare the distribution of muscle MRI differences across age and clinical states, then explore associations with subsequent disease.')}
    <section class="panel">${panelHead('Age and clinical-state contrasts','UK Biobank · Table S10')}<div class="panel-body cl-body">
    <div class="cl-controls">${select('cl-x','X-axis state',clinicalStates,'Age75v55_SD')}${select('cl-condition','Y-axis state',clinicalStates,'T2D_SD')}${segment('cl-clinical-measure','Measurement',[['Volume','Muscle volume'],['rFF','Muscle rFF']],'Volume')}
    <div class="cl-rho"><span>Spearman ρ</span><output id="cl-rho" aria-live="polite"></output><small id="cl-rho-interval"></small></div></div>
    <div id="cl-presets" class="e-presets" aria-label="Comparison presets"></div>
    <div class="cl-comparison"><div class="cl-plot-col"><div id="cl-scatter"></div><div class="cl-forest-legend"><span><i class="cl-trunk-square"></i>Trunk muscle regions</span><span><i class="cl-hip-dot"></i>Hip and thigh muscle regions</span></div><p id="cl-scatter-focus" class="cl-point-focus" aria-live="polite"></p></div>
    <div class="cl-comparison-table cl-table-scroll"><table class="cl-table" id="cl-comparison-table" aria-label="Sortable muscle comparison table"></table></div></div>
    <p class="cl-caption">Each point represents one muscle. Both axes show cross-sectional contrasts in SD units (32,204 UK Biobank participants). Spearman ρ uses the full-precision Figure 5a effects. The table shows the rounded S10 estimates. Figure 5b uses HC3 influence perturbation intervals (1,500 draws). S11 reports participant-level bootstrap intervals from 2,000 resamples of 32,204 adults.</p></div></section>
    <div id="geometry-panel"></div>
    <section class="panel">${panelHead('Incident disease browser','UK Biobank · Tables S8–S9')}<div class="panel-body cl-body">
    <div class="cl-controls"><label class="cl-field cl-search"><span>Search PhecodeX</span><input id="cl-search-diseases" type="search" placeholder="Disease name or code"></label>
    ${select('cl-organs','Organ system',[],'')}<label class="cl-check"><input type="checkbox" id="cl-joint-q"><span>Joint BH <i>q</i> &lt; 0.05</span></label></div>
    <aside class="e-callout"><strong>Three diabetes endpoints</strong><p>PhecodeX EM_202.2 recorded 584 events among 39,257 participants after the one-year post-MRI landmark. The dedicated ICD-10 E11 analysis recorded 262 events among 38,147 after the same landmark, excluding prior records and self-reported diabetes. The non-discovery European PGS holdout recorded 9,221 events among 206,633 after a one-year post-recruitment landmark.</p></aside><div class="cl-phenome"><div class="cl-disease-col"><p class="cl-list-count" id="cl-disease-count" role="status"></p><div class="cl-disease-list" id="cl-disease-list" role="group" aria-label="Choose an incident disease"></div></div>
    <div class="cl-disease-detail" id="cl-disease-detail"></div></div>
    <p class="cl-caption">One-year landmark Cox models. The joint test summarizes eight features for each outcome. The regional forest chart shows separate directional estimates. Three outcomes have unavailable joint tests.</p></div></section></div>`
  const field=id=>byId(host,id), plot=field('cl-scatter'), tbl=field('cl-comparison-table')
  let sortedBy='Order', ascending=true, selectedOrder=effects.find(r=>r.Muscle===new URLSearchParams(location.hash.split('?')[1]).get('muscle'))?.Order ?? 10
  const current=()=> {
    const measure=segmentValue(host,'cl-clinical-measure'), key=field('cl-condition').value, xKey=field('cl-x').value
    return {rows:effects.filter(r=>r.Measure===measure&&Number.isFinite(r[xKey])&&Number.isFinite(r[key])),key,xKey,xLabel:clinicalStates.find(s=>s[0]===xKey)[1],label:clinicalStates.find(s=>s[0]===key)[1]}
  }
  function highlight(id) {
    selectedOrder=Number(id)
    plot.querySelectorAll('[data-point]').forEach(el=>el.classList.toggle('active',Number(el.dataset.point)===selectedOrder))
    tbl.querySelectorAll('[data-order]').forEach(el=>el.closest('tr').classList.toggle('active',Number(el.dataset.order)===selectedOrder))
    const {rows,key,label,xKey,xLabel}=current(), row=rows.find(r=>r.Order===selectedOrder)
    if(row) field('cl-scatter-focus').innerHTML=`<strong>${esc(row.Muscle)}</strong><span>${esc(xLabel)} ${number(row[xKey],3)} SD · ${esc(label)} ${number(row[key],3)} SD</span>`
  }
  function drawTable() {
    const {rows,key,label,xKey,xLabel}=current()
    const actualKey=sortedBy==='state'?key:sortedBy==='x'?xKey:sortedBy
    rows.sort((a,b)=>{
      const x=a[actualKey], y=b[actualKey]
      const comparison=typeof x==='string'?x.localeCompare(y):x-y
      return (ascending?comparison:-comparison)||a.Order-b.Order
    })
    const header=(k,name)=>`<th scope="col" ${k===sortedBy?`aria-sort="${ascending?'ascending':'descending'}"`:''}><button type="button" data-sort="${k}">${esc(name)} <span aria-hidden="true">${k===sortedBy?(ascending?'↑':'↓'):'↕'}</span></button></th>`
    tbl.innerHTML=`<thead><tr>${header('Muscle','Muscle')}${header('x',xLabel+' (SD)')}${header('state',label+' (SD)')}</tr></thead><tbody>${rows.map(r=>`<tr><th scope="row"><button type="button" data-order="${r.Order}">${esc(r.Muscle)}</button></th><td>${number(r[xKey],3)}</td><td>${number(r[key],3)}</td></tr>`).join('')}</tbody>`
    highlight(selectedOrder)
  }
  function drawScatter() {
    const {rows,key,label,xKey,xLabel}=current()
    plot.innerHTML=scatterSVG(chartWidth(plot),rows,xKey+'_full',xLabel,key+'_full',label)
    field('cl-rho').textContent=number(stateCorrelation(rows,xKey,key),3)
    const interval=figureIntervals.find(r=>r.measure===rows[0]?.Measure && r.x===xKey && r.y===key)
    field('cl-rho-interval').textContent=Number.isFinite(interval?.low)&&Number.isFinite(interval?.high)
      ? 'Fig. 5b HC3 interval '+number(interval.low,3)+' to '+number(interval.high,3) : ''
    highlight(selectedOrder)
  }
  const presets = ['Age75v55_SD','LiverPDFF_per5pp_SD','ChronicIHD_SD']
  const presetNav = field('cl-presets')
  function draw() {
    drawScatter(); drawTable()
    const rows=effects.filter(r=>r.Measure===segmentValue(host,'cl-clinical-measure'))
    presetNav.innerHTML=presets.map((key,i)=>{
      const rho=stateCorrelation(rows,'T2D_SD',key)
      return `<button type="button" data-axis="${key}">T2D vs ${['aging','liver PDFF','chronic IHD'][i]} · ρ ${number(rho,3)}</button>`
    }).join('')
  }
  presetNav.onclick=e=>{
    if(!e.target.dataset.axis) return
    field('cl-x').value='T2D_SD'
    field('cl-condition').value=e.target.dataset.axis
    draw()
  }
  field('cl-x').addEventListener('change',draw)
  geometryPanel(field('geometry-panel'),geometry)
  for(const event of ['pointerover','focusin','click']) plot.addEventListener(event,ev=>{ const el=ev.target.closest('[data-point]'); if(el) highlight(el.dataset.point) })
  plot.addEventListener('keydown',ev=>{ if(ev.target.matches('[data-point]')&&['Enter',' '].includes(ev.key)) {ev.preventDefault(); highlight(ev.target.dataset.point)} })
  tbl.addEventListener('click',ev=>{
    const button=ev.target.closest('button')
    if(!button) return
    if(button.dataset.sort) {
      ascending=button.dataset.sort===sortedBy?!ascending:true
      sortedBy=button.dataset.sort
      drawTable()
      tbl.querySelector(`[data-sort="${sortedBy}"]`).focus()
    } else highlight(button.dataset.order)
  })
  field('cl-condition').addEventListener('change',draw)
  field('cl-clinical-measure').addEventListener('change',draw)
  draw(); responsive(plot,drawScatter)
  diseaseBrowser(host,diseases,hazards)
}

