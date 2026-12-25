import {icon, table} from './shared.js';

const routes = {
  overview: async host => (await import('./overview.js')).renderOverview(host),
  centiles: async host => (await import('./clinical.js')).renderCentiles(host),
  clinical: async host => (await import('./clinical.js')).renderClinical(host),
  genetics: async host => (await import('./molecular.js')).renderGenetics(host),
  omics: async host => (await import('./molecular.js')).renderOmics(host)
};
const screen = document.querySelector('#screen');
const study = document.querySelector('#study-dialog');
let routeNumber = 0;

document.querySelectorAll('[data-icon]').forEach(el=>{el.innerHTML=icon(el.dataset.icon)});
document.querySelectorAll('#study-info, #footer-details').forEach(el=>el.addEventListener('click',()=>study.showModal()));
study.querySelector('.close').addEventListener('click',()=>study.close());
study.querySelector('a').addEventListener('click',()=>study.close());
study.addEventListener('click',event=>{
  if (event.target !== study) return;
  const box = study.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) study.close();
});
document.querySelector('.skip').addEventListener('click',e=>{e.preventDefault();document.querySelector('main').focus();document.querySelector('main').scrollIntoView()});

async function openScreen() {
  const serial = ++routeNumber;
  const [path, query] = location.hash.slice(1).split('?');
  const route = Object.hasOwn(routes,path) ? path : 'overview';
  const section = new URLSearchParams(query).get('section');
  document.querySelector('#intro').hidden=route!=='overview';
  const links = [...document.querySelectorAll('[data-route]')];
  for (const link of links) {
    if(link.dataset.route===route) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  const active=links.find(link=>link.dataset.route===route);
  const scroller=active.parentElement;
  if(active.offsetLeft+active.offsetWidth>scroller.offsetLeft+scroller.clientWidth+scroller.scrollLeft || active.offsetLeft<scroller.offsetLeft+scroller.scrollLeft) scroller.scrollLeft=active.offsetLeft-scroller.offsetLeft;
  document.title=active.textContent.trim()+' | Human 3D Skeletal Muscle Phenotypic Atlas';
  screen.setAttribute('aria-busy','true');
  const previousY = window.scrollY;
  const page=document.createElement('div');
  screen.innerHTML='<p role="status">Loading atlas…</p>';
  if(serial>1) window.scrollTo(0,0);
  try {
    await routes[route](page);
    if(serial!==routeNumber) return;
    screen.replaceChildren(page);
    if (route==='overview') {
      const {mountViewer}=await import('./viewer3d.js');
      if(serial!==routeNumber) return;
      await mountViewer(page.querySelector('#atlas-3d'));
      if(serial!==routeNumber) return;
    }
    const targetId = {atlas:'atlas-3d',muscles:'muscle-title',downloads:'resource-downloads',citation:'citation'}[section];
    const muscleLink=new URLSearchParams(query).has('muscle');
    if(muscleLink && route==='genetics') document.getElementById('allele-muscle')?.scrollIntoView({block:'center'});
    if(targetId) {
      const target=document.getElementById(targetId);
      if(target){target.style.scrollMarginTop='74px';target.setAttribute('tabindex','-1');target.focus({preventScroll:true});target.scrollIntoView({block:'start'});}
    } else if(serial === 1 && previousY) window.scrollTo(0,previousY);
  } catch(error) {
    if(serial!==routeNumber) return;
    console.error(error);
    screen.innerHTML='<section class="panel"><div class="panel-body"><h2>Atlas data could not be opened</h2><p>Serve the complete portal folder over HTTP and check the data directory.</p><button type="button">Try again</button></div></section>';
    screen.querySelector('button').addEventListener('click',openScreen);
  } finally {
    if(serial===routeNumber) screen.setAttribute('aria-busy','false');
  }
}

let previewRows, previewMeasure='rFF';
function plotPreview() {
  if(!previewRows) return;
  const volume=previewMeasure==='Volume';
  const rows=previewRows.filter(r=>r.Measure===previewMeasure);
  const color=volume?'#1D618D':'#BF5028';
  const W=430,H=142,left=30,right=391,top=19,bottom=111;
  const rough=(Math.max(...rows.map(r=>r.P90))-Math.min(...rows.map(r=>r.P10)))/3;
  const pow=10**Math.floor(Math.log10(rough));
  const step=([1,2,2.5,5,10].find(n=>n*pow>=rough)||10)*pow;
  const min=Math.floor(Math.min(...rows.map(r=>r.P10))/step)*step;
  const max=Math.ceil(Math.max(...rows.map(r=>r.P90))/step)*step;
  const x=age=>left+(age-55)/28*(right-left);
  const y=v=>bottom-(v-min)/(max-min)*(bottom-top);
  const line=(arr,key)=>arr.map(r=>x(r.Age_yr).toFixed(2)+','+y(r[key]).toFixed(2)).join(' ');
  const band=(low,high,opacity)=>'<polygon fill="'+color+'" opacity="'+opacity+'" points="'+line(rows,high)+' '+line([...rows].reverse(),low)+'"/>';
  let grid='';
  for(let value=min;value<=max+step/100;value+=step) grid+='<line x1="'+left+'" x2="'+right+'" y1="'+y(value)+'" y2="'+y(value)+'" stroke="#dde4e5"/><text x="'+(left-5)+'" y="'+(y(value)+3)+'" text-anchor="end">'+value+'</text>';
  for(const age of [55,65,75,83]) grid+='<line x1="'+x(age)+'" x2="'+x(age)+'" y1="'+top+'" y2="'+bottom+'" stroke="#dbe2e3" stroke-dasharray="2 4"/><text x="'+x(age)+'" y="'+(bottom+14)+'" text-anchor="middle">'+age+'</text>';
  const last=rows[rows.length-1];
  const curves=['P10','P25','P50','P75','P90'].map(key=>'<polyline points="'+line(rows,key)+'" fill="none" stroke="'+color+'" stroke-opacity="'+(key==='P50'?1:.62)+'" stroke-width="'+(key==='P50'?2.7:1)+'"/>').join('');
  const labels=['P10','P50','P90'].map(key=>'<text x="'+(right+5)+'" y="'+(y(last[key])+3)+'" font-weight="'+(key==='P50'?700:500)+'">'+key+'</text>').join('');
  document.getElementById('preview-plot').innerHTML='<svg role="img" aria-label="Gluteus minimus, UK Biobank women at 170 cm. '+(volume?'Volume':'Muscle rFF')+' P10–P90 and P25–P75 bands with median, ages 55 to 83." viewBox="0 0 '+W+' '+H+'" fill="#16202a" font-size="9.5" font-family="DM Sans, sans-serif"><text x="'+left+'" y="11">'+(volume?'Muscle volume (mL)':'Muscle rFF (%)')+'</text>'+grid+band('P10','P90',.10)+band('P25','P75',.24)+curves+labels+'<text x="'+((left+right)/2)+'" y="140" text-anchor="middle">Age (years)</text></svg>';
  for(const button of document.querySelectorAll('[data-preview]')) button.setAttribute('aria-pressed',String(button.dataset.preview===previewMeasure));
}
async function initPreview() {
  if(previewRows) return;
  try {
    previewRows=(await table('centiles')).filter(r=>r.Muscle==='Gluteus minimus' && r.Sex==='Female').sort((a,b)=>a.Age_yr-b.Age_yr);
    plotPreview();
  } catch(error) {document.querySelector('#preview-plot').textContent='Reference centiles could not be loaded.';}
}
document.querySelectorAll('[data-preview]').forEach(button=>button.addEventListener('click',()=>{previewMeasure=button.dataset.preview;plotPreview()}));
function navigate(){openScreen();if(!document.querySelector('#intro').hidden)initPreview();}
document.addEventListener('click',event=>{
  const link=event.target.closest('a[href^="#"]');
  if(link && link.hash===location.hash && (link.hash.includes('?section=') || link.classList.contains('brand'))) {
    event.preventDefault();
    navigate();
  }
});
window.addEventListener('hashchange',navigate);
navigate();
