import { table, regions, regionColors, esc } from './shared.js';

const states = new Map([
  ['region','Anatomical regions'], ['Age75v55_SD','Aging · 75 vs 55 years'], ['T2D_SD','Type 2 diabetes'],
  ['LiverPDFF_per5pp_SD','Liver PDFF · +5 pp'], ['ChronicIHD_SD','Chronic ischemic heart disease'],
  ['CKD_SD','Chronic kidney disease'], ['Osteoporosis_SD','Osteoporosis'], ['baseline','Baseline muscle rFF']
]);
const poses = {Anterior:0, Posterior:Math.PI, 'Left lateral':Math.PI/2, 'Right lateral':-Math.PI/2};
const negative = [59,102,146], neutral = [239,239,239], positive = [198,74,61], baselineHigh = [155,60,28];
const missing = [153,158,166], bone = [184,189,191];
const regionRGB = regionColors.map(hex => [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)));
const mix = (a,b,t) => a.map((v,i)=>v+(b[i]-v)*Math.min(1,Math.max(0,t)));
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const option = (value,label) => '<option value="'+esc(value)+'">'+esc(label)+'</option>';
const isEffect = key => key!=='region' && key!=='baseline';
const formatted = (value,unit,digits) => Number.isFinite(value) ? (digits==null?String(value):value.toFixed(digits)).replace('-','−')+' '+unit : 'Unavailable';

let meshResource;
function meshData() {
  if (!meshResource) meshResource = (async()=>{
    const get = async name => {
      const response=await fetch(new URL('./assets/'+name,import.meta.url));
      if (!response.ok) throw new Error('Anatomy asset unavailable: '+name);
      return response;
    };
    const [index,bin] = await Promise.all([get('atlas3d.json').then(r=>r.json()),get('atlas3d.bin').then(r=>r.arrayBuffer())]);
    const {min,max}=index.bounds;
    const origin=min.map((v,i)=>(v+max[i])/2);
    const halfHeight=(max[2]-min[2])/2;
    const meshes=index.meshes.map(item=>{
      const q=new Int16Array(bin,item.posOffset,item.vertexCount*3);
      const positions=new Float32Array(q.length);
      for (let i=0;i<q.length;i++) {
        const j=i%3;
        positions[i]=(item.center[j]+q[i]/32767*item.scale[j]-origin[j])/halfHeight;
      }
      const center=item.center.map((v,i)=>(v-origin[i])/halfHeight);
      const extent=item.scale.map(v=>v/halfHeight);
      return {...item,center,lo:center.map((v,i)=>v-extent[i]),hi:center.map((v,i)=>v+extent[i]),
        positions, normals:new Int8Array(bin,item.normOffset,item.vertexCount*3),
        indices:new Uint16Array(bin,item.indexOffset,item.indexCount)};
    });
    return {meshes,scopeNotes:index.scopeNotes,layerNotes:index.displayLayers,
      horizontalRadius:Math.hypot(max[0]-min[0],max[1]-min[1])/(2*halfHeight)};
  })().catch(error=>{meshResource=null;throw error});
  return meshResource;
}

// Camera basis in original BodyParts3D axes: left, posterior, superior.
function basis(camera) {
  const c=Math.cos(camera.yaw),s=Math.sin(camera.yaw),h=Math.cos(camera.pitch),v=Math.sin(camera.pitch);
  const right=[c,s,0], up=[-s*v,c*v,h], toward=[s*h,-c*h,v];
  return {right,up,toward,matrix:new Float32Array([right[0],up[0],toward[0],right[1],up[1],toward[1],right[2],up[2],toward[2]])};
}
function projection(camera,aspect,radius) {
  const vertical=0.93*camera.zoom*Math.min(1,aspect/Math.max(.10,radius));
  return [vertical/aspect,vertical];
}

// Orthographic ray hit in model coordinates. Bounding boxes reject distant meshes first.
function intersectsBox(origin,dir,mesh) {
  let near=0,far=Infinity;
  for(let axis=0;axis<3;axis++){
    if(Math.abs(dir[axis])<1e-8){
      if(origin[axis]<mesh.lo[axis]||origin[axis]>mesh.hi[axis])return false;
    } else {
      const a=(mesh.lo[axis]-origin[axis])/dir[axis],b=(mesh.hi[axis]-origin[axis])/dir[axis];
      near=Math.max(near,Math.min(a,b));far=Math.min(far,Math.max(a,b));
      if(far<near)return false;
    }
  }
  return true;
}
function pickMesh(meshes,origin,dir) {
  let best=Infinity, hit=null;
  const [dx,dy,dz]=dir;
  for(const mesh of meshes){
    if(mesh.kind!=='muscle'||!intersectsBox(origin,dir,mesh))continue;
    const p=mesh.positions,indices=mesh.indices;
    for(let i=0;i<indices.length;i+=3){
      const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
      const ex=p[b]-p[a],ey=p[b+1]-p[a+1],ez=p[b+2]-p[a+2];
      const fx=p[c]-p[a],fy=p[c+1]-p[a+1],fz=p[c+2]-p[a+2];
      const px=dy*fz-dz*fy,py=dz*fx-dx*fz,pz=dx*fy-dy*fx;
      const det=ex*px+ey*py+ez*pz;
      if(Math.abs(det)<1e-12)continue;
      const tx=origin[0]-p[a],ty=origin[1]-p[a+1],tz=origin[2]-p[a+2];
      const u=(tx*px+ty*py+tz*pz)/det;
      if(u<0||u>1)continue;
      const qx=ty*ez-tz*ey,qy=tz*ex-tx*ez,qz=tx*ey-ty*ex;
      const v=(dx*qx+dy*qy+dz*qz)/det;
      if(v<0||u+v>1)continue;
      const distance=(fx*qx+fy*qy+fz*qz)/det;
      if(distance>0&&distance<best){best=distance;hit=mesh}
    }
  }
  return hit;
}

const vertexSource=`
  attribute vec3 aPosition;
  attribute vec3 aNormal;
  uniform mat3 uView;
  uniform vec2 uProjection;
  varying vec3 normal;
  void main(){
    vec3 view=uView*aPosition;
    gl_Position=vec4(view.xy*uProjection,-view.z*0.4,1.);
    normal=uView*aNormal;
  }`;
const fragmentSource=`
  precision mediump float;
  varying vec3 normal;
  uniform vec4 uColor;
  uniform float uSelected;
  void main(){
    vec3 n=normalize(normal);
    if(n.z<0.)n=-n;
    vec3 sun=normalize(vec3(-.55,.65,1.));
    float shade=.67+.30*max(dot(n,sun),0.)+.09*n.y;
    float spec=.10*pow(max(dot(n,normalize(sun+vec3(0.,0.,1.))),0.),28.);
    vec3 color=uColor.rgb*shade+vec3(spec);
    color=mix(color,vec3(.13,.21,.25),uSelected*.52*pow(1.-max(n.z,0.),3.));
    gl_FragColor=vec4(color,uColor.a);
  }`;
function renderer(canvas,geometry) {
  const gl=canvas.getContext('webgl',{alpha:true,antialias:true,preserveDrawingBuffer:false});
  if(!gl) return null;
  const program=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,vertexSource],[gl.FRAGMENT_SHADER,fragmentSource]]){
    const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const locations=Object.fromEntries(['uView','uProjection','uColor','uSelected'].map(k=>[k,gl.getUniformLocation(program,k)]));
  const vertex=gl.getAttribLocation(program,'aPosition'),normal=gl.getAttribLocation(program,'aNormal');
  gl.enableVertexAttribArray(vertex);gl.enableVertexAttribArray(normal);
  const buffers=geometry.meshes.map(mesh=>{
    function buffer(target,data){const b=gl.createBuffer();gl.bindBuffer(target,b);gl.bufferData(target,data,gl.STATIC_DRAW);return b}
    return {mesh,position:buffer(gl.ARRAY_BUFFER,mesh.positions),normals:buffer(gl.ARRAY_BUFFER,mesh.normals),faces:buffer(gl.ELEMENT_ARRAY_BUFFER,mesh.indices)};
  });
  function drawItem(item,color,alpha,focused) {
    gl.uniform4f(locations.uColor,color[0]/255,color[1]/255,color[2]/255,alpha);
    gl.uniform1f(locations.uSelected,focused?1:0);
    gl.bindBuffer(gl.ARRAY_BUFFER,item.position);gl.vertexAttribPointer(vertex,3,gl.FLOAT,false,0,0);
    gl.bindBuffer(gl.ARRAY_BUFFER,item.normals);gl.vertexAttribPointer(normal,3,gl.BYTE,true,0,0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,item.faces);gl.drawElements(gl.TRIANGLES,item.mesh.indexCount,gl.UNSIGNED_SHORT,0);
  }
  return {
    draw(state,colors,visible){
      const dpr=Math.min(2,window.devicePixelRatio||1);
      const width=Math.round(canvas.clientWidth*dpr),height=Math.round(canvas.clientHeight*dpr);
      if(!width||!height)return;
      if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
      gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
      const view=basis(state);
      gl.uniformMatrix3fv(locations.uView,false,view.matrix);
      const muscles=buffers.filter(i=>i.mesh.kind==='muscle'&&visible(i.mesh));
      const bones=buffers.filter(i=>i.mesh.kind==='bone').sort((a,b)=>dot(a.mesh.center,view.toward)-dot(b.mesh.center,view.toward));
      const panes=state.split?2:1;
      for(let pane=0;pane<panes;pane++){
        const x=Math.floor(pane*width/panes),w=Math.floor((pane+1)*width/panes)-x;
        gl.viewport(x,0,w,height);
        gl.uniform2fv(locations.uProjection,projection(state,w/height,geometry.horizontalRadius));
        for(const item of muscles)drawItem(item,colors[pane].get(item.mesh.muscle)||missing,1,item.mesh.muscle===state.highlight);
        if(state.boneOpacity){
          gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
          gl.depthMask(false);gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);
          for(const item of bones)drawItem(item,bone,state.boneOpacity,false);
          gl.disable(gl.CULL_FACE);gl.depthMask(true);gl.disable(gl.BLEND);
        }
      }
    },
    dispose(){
      for(const item of buffers) for(const b of [item.position,item.normals,item.faces]) gl.deleteBuffer(b);
      gl.deleteProgram(program);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  };
}

function legend(key,limit) {
  if(key==='region')return '<div class="v3-region-key">'+regions.map((r,i)=>'<span><i style="background:'+regionColors[i]+'"></i>'+esc(r)+'</span>').join('')+'</div>';
  const baseline=key==='baseline';
  return '<div class="v3-scale"><div class="v3-ramp '+(baseline?'v3-sequential':'')+'"></div><div><span>'+
    (baseline?'0%':'−'+limit+' SD')+'</span><span>'+(baseline?'': '0')+'</span><span>'+
    (baseline?limit+'%':'+'+limit+' SD')+'</span></div></div>';
}
function mapQ(row,key) {
  const q=row?.[key+'_q64'];
  return Number.isFinite(q)?q.toPrecision(3):'Unavailable';
}
function labelEffect(key,metric,row,norm) {
  if(key==='region')return norm.Region;
  if(key==='baseline')return formatted(norm.rFF_P50_pct,'%');
  return formatted(row?.[key+'_full'],'SD',3);
}
const selector=(name,options)=>'<label>'+name+'<select>'+options+'</select></label>';
const mapOptions=[...states].map(([key,label])=>option(key,label)).join('');
function layout(muscles) {
  return `<section class="v3-panel" aria-label="Interactive 3D muscle atlas">
    <header class="v3-head"><div><p class="eyebrow">Anatomical atlas</p><h2>Explore muscle phenotypes in 3D</h2></div>
    <button type="button" class="v3-compare" aria-pressed="false">Compare aging &amp; type 2 diabetes</button></header>
    <div class="v3-controls">
      <div class="v3-map-a">${selector('Color by',mapOptions)}</div>
      <div class="v3-map-b" hidden>${selector('Right map',mapOptions)}</div>
      <div class="v3-metric">${selector('Measurement',option('Volume','Muscle volume')+option('rFF','Muscle rFF'))}</div>
      <div class="v3-layers">${selector('Muscle layer',option('all','All 32 muscles')+option('superficial','Superficial')+option('deep','Deep stabilizers')+option('isolated','Selected muscle only'))}</div>
      <label class="v3-bones">Skeletal context<input type="range" min="0" max="100" step="5" value="35" aria-label="Bone opacity"></label>
    </div>
    <div class="v3-workbench"><div class="v3-left"><div class="v3-stage">
      <canvas tabindex="0" aria-label="3D muscle atlas. Use arrow keys to rotate, plus or minus to zoom. Select any muscle in the inspector."></canvas>
      <div class="v3-view-labels"></div><div class="v3-tip" hidden></div>
      <div class="v3-fallback" hidden>Interactive anatomy requires WebGL. The muscle inspector contains the same mapped estimates.</div>
    </div>
    <div class="v3-tools"><div class="v3-presets" aria-label="Camera presets">${Object.keys(poses).map(label=>'<button type="button" data-pose="'+label+'">'+label+'</button>').join('')}</div>
      <div class="v3-zoom"><button type="button" aria-label="Zoom out">−</button><button type="button" aria-label="Zoom in">+</button><button type="button" aria-label="Reset camera">Reset</button></div>
    </div><div class="v3-legend"></div></div>
    <aside class="v3-inspector"><div class="eyebrow">Muscle inspector</div><label class="v3-select-muscle">Study muscle<select>${muscles.map(m=>option(m,m)).join('')}</select></label><div class="v3-details"></div></aside></div>
    <footer class="v3-credit"><span>Drag to rotate. Scroll or pinch to zoom. Click a muscle to inspect it.</span><span>Cohort-level effects are mapped onto BodyParts3D reference anatomy. These surfaces do not depict an average UK Biobank or WHUH MRI shape or an individual segmentation. BodyParts3D 3.0, DBCLS · CC BY-SA 2.1 Japan. <a href="./assets/atlas3d.json">Mesh sources</a></span></footer>
  </section>`;
}

export async function mountViewer(host) {
  const [effects,reference,geometry]=await Promise.all([table('s10'),table('s20'),meshData()]);
  if(!host.isConnected)return;
  const norms=new Map(reference.filter(r=>r.Sex==='Female'&&r.Age_yr===65).map(r=>[r.Muscle,r]));
  const muscles=[...norms.keys()];
  const estimates=new Map(effects.map(r=>[r.Measure+'|'+r.Muscle,r]));
  const state={yaw:0,pitch:0,zoom:1,pose:'Anterior',boneOpacity:.35,metric:'Volume',layer:'all',
    left:'region',right:'T2D_SD',split:false,selected:'Gluteus minimus',highlight:null};
  const model=key=>estimates.get(state.metric+'|'+key);
  host.innerHTML=layout(muscles);
  const get=css=>host.querySelector(css);
  const control=name=>get('.v3-'+name+' select');
  const canvas=get('canvas'),stage=get('.v3-stage'),tip=get('.v3-tip');
  const abort=new AbortController();
  const on=(el,type,fn,options={})=>el.addEventListener(type,fn,{...options,signal:abort.signal});
  let engine=renderer(canvas,geometry),drawFrame=0,hoverFrame=0,hoverEvent=null,limits=new Map(),colors=[],disposed=false;
  get('.v3-fallback').hidden=Boolean(engine);
  const visible=m=>state.layer==='all'||state.layer===m.layer||(state.layer==='isolated'&&m.muscle===state.selected);
  const paneKeys=()=>state.split?[state.left,state.right]:[state.left];
  function schedule(){
    if(disposed||!engine||drawFrame)return;
    drawFrame=requestAnimationFrame(()=>{drawFrame=0;engine?.draw(state,colors,visible)});
  }
  function clearTip(){
    cancelAnimationFrame(hoverFrame);hoverFrame=0;hoverEvent=null;
    tip.hidden=true;state.highlight=state.selected;schedule();
  }
  function appearance(){
    const keys=paneKeys();
    const effectsShown=keys.filter(isEffect);
    const maximum=Math.max(0,...effectsShown.flatMap(k=>muscles.map(m=>Math.abs(model(m)?.[k+'_full']??0))));
    const effectLimit=Math.max(.01,Number((Math.ceil(maximum*100)/100).toFixed(2)));
    const baselineLimit=Math.ceil(Math.max(...[...norms.values()].map(r=>r.rFF_P50_pct))/5)*5;
    limits=new Map(keys.map(key=>[key,key==='baseline'?baselineLimit:effectLimit]));
    colors=keys.map(key=>{
      const colorsForMap=new Map();
      for(const m of muscles){
        const ref=norms.get(m), row=model(m), value=key==='baseline'?ref.rFF_P50_pct:row?.[key+'_full'];
        let color=missing;
        if(key==='region')color=regionRGB[regions.indexOf(ref.Region)]||missing;
        else if(Number.isFinite(value))color=key==='baseline'?mix(neutral,baselineHigh,value/baselineLimit):
          mix(neutral,value<0?negative:positive,Math.abs(value)/effectLimit);
        colorsForMap.set(m,color);
      }
      return colorsForMap;
    });
    stage.classList.toggle('v3-split',state.split);
    get('.v3-view-labels').innerHTML=keys.map(key=>'<span>'+esc(states.get(key))+'<small>'+
      (key==='region'?'Seven study regions':key==='baseline'?'Women · age 65 · 170 cm':(state.metric==='Volume'?'Muscle volume':'Muscle rFF')+' · standardized contrast')+'</small></span>').join('');
    get('.v3-map-b').hidden=!state.split;
    const primaryLabel=control('map-a').parentNode.firstChild;
    primaryLabel.nodeValue=state.split?'Left map':'Color by';
    control('map-a').value=state.left;control('map-b').value=state.right;
    get('.v3-metric').hidden=!keys.some(isEffect);
    const legendKeys=[...new Set(keys.map(k=>isEffect(k)?'effects':k))];
    get('.v3-legend').innerHTML=legendKeys.map(type=>{
      const key=type==='effects'?effectsShown[0]:type;
      const caption=key==='region'?'Study regions':key==='baseline'?'Reference median rFF':'Muscle '+(state.metric==='Volume'?'volume':'rFF')+' difference (SD)';
      return '<div class="v3-legend-block"><span>'+caption+'</span>'+legend(key,limits.get(key))+'</div>';
    }).join('');
    const compare=get('.v3-compare');
    compare.setAttribute('aria-pressed',String(state.split));
    compare.textContent=state.split?'Return to single view':'Compare aging & type 2 diabetes';
    clearTip();inspector();schedule();
  }
  function inspector(){
    const m=state.selected, ref=norms.get(m), row=model(m);
    const tr=(name,value)=>'<tr><th scope="row">'+esc(name)+'</th><td>'+esc(value)+'</td></tr>';
    control('select-muscle').value=m;
    const scales=paneKeys().filter(isEffect);
    let values=paneKeys().filter(k=>k!=='region').map(k=>tr(states.get(k),labelEffect(k,state.metric,row,ref))).join('');
    for(const key of scales) values+=tr(states.get(key)+' · BH q (64 tests)',mapQ(row,key));
    const hash=encodeURIComponent(m);
    get('.v3-details').innerHTML='<p class="v3-meta"><i style="background:'+regionColors[regions.indexOf(ref.Region)]+'"></i>'+esc(ref.Region)+' · '+esc(ref.Laterality)+'</p>'+
      (values?'<table class="v3-stats"><caption>Mapped estimates</caption><tbody>'+values+'</tbody></table>':'')+
      '<table class="v3-stats"><caption>UK Biobank reference</caption><tbody>'+
      tr('Volume P10–P90',ref.Vol_P10_mL+'–'+ref.Vol_P90_mL+' mL')+tr('Muscle rFF P10–P90',ref.rFF_P10_pct+'–'+ref.rFF_P90_pct+'%')+
      tr('Volume ICC(C,1)',ref.Repeat_ICC_Vol)+tr('Muscle rFF ICC(C,1)',ref.Repeat_ICC_rFF)+'</tbody></table>'+
      '<p class="v3-inspector-note">Centiles for women aged 65 at 170 cm. Repeat-MRI ICCs from Table S20.</p>'+
      '<details class="v3-source-details"><summary>Endpoint &amp; anatomical details</summary><table class="v3-stats"><caption>Incident T2D · Table S10</caption><tbody>'+
      tr('HR per risk-set SD',row.Incident_T2D_HR+' ('+row.IncT2D_CI_low+'–'+row.IncT2D_CI_high+')')+
      tr('BH q · 64 tests',Number.isFinite(row.IncT2D_BH_q64)?row.IncT2D_BH_q64.toPrecision(3):'Unavailable')+
      '</tbody></table><p class="v3-inspector-note">Per SD of '+(state.metric==='Volume'?'log muscle volume':'muscle rFF')+' with 95% CI. This q applies to subsequent onset of type 2 diabetes.</p>'+
      (geometry.scopeNotes[m]?'<p>'+esc(geometry.scopeNotes[m])+'</p>':'')+'<p>'+esc(geometry.layerNotes)+'</p></details>'+
      '<nav aria-label="Selected muscle links" class="v3-links"><a href="#centiles?muscle='+hash+'">Normative centiles ↗</a><a href="#clinical?muscle='+hash+'">Clinical contrasts ↗</a><a href="#genetics?muscle='+hash+'">Per-allele effects ↗</a></nav>';
  }
  function selectMuscle(name,notify=true){
    if(!norms.has(name))return;
    state.selected=name;
    if(state.layer==='superficial'||state.layer==='deep'){
      if(!geometry.meshes.some(m=>m.muscle===name&&m.layer===state.layer)){state.layer='isolated';control('layers').value='isolated'}
    }
    clearTip();inspector();
    if(notify)host.dispatchEvent(new CustomEvent('atlas-muscle-select',{bubbles:true,detail:{muscle:name}}));
  }
  on(host,'atlas-viewer-select',e=>selectMuscle(e.detail?.muscle,false));
  on(control('select-muscle'),'change',e=>selectMuscle(e.target.value));
  on(control('map-a'),'change',e=>{state.left=e.target.value;appearance()});
  on(control('map-b'),'change',e=>{state.right=e.target.value;appearance()});
  on(control('metric'),'change',e=>{state.metric=e.target.value;appearance()});
  on(control('layers'),'change',e=>{state.layer=e.target.value;clearTip();schedule()});
  on(get('.v3-bones input'),'input',e=>{state.boneOpacity=Number(e.target.value)/100;schedule()});
  on(get('.v3-compare'),'click',()=>{
    state.split=!state.split;
    if(state.split){state.left='Age75v55_SD';state.right='T2D_SD'}
    appearance();
  });
  const updatePose=()=>host.querySelectorAll('[data-pose]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pose===state.pose)));
  const zoom=factor=>{state.zoom=Math.max(.52,Math.min(3.5,state.zoom*factor));clearTip()};
  function rotate(dx,dy){
    state.yaw-=dx*.01;state.pitch=Math.max(-1.32,Math.min(1.32,state.pitch+dy*.008));
    state.pose='';updatePose();clearTip();
  }
  function setPose(pose,reset=false){
    state.pose=pose;state.yaw=poses[pose];state.pitch=0;
    if(reset)state.zoom=1;
    updatePose();clearTip();
  }
  on(get('.v3-presets'),'click',e=>{const button=e.target.closest('button');if(button)setPose(button.dataset.pose)});
  const [less,more,reset]=host.querySelectorAll('.v3-zoom button');
  on(less,'click',()=>zoom(1/1.18));on(more,'click',()=>zoom(1.18));on(reset,'click',()=>setPose('Anterior',true));
  on(canvas,'keydown',e=>{
    const moves={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-10],ArrowDown:[0,10]};
    if(moves[e.key]){e.preventDefault();rotate(...moves[e.key])}
    else if(['+','=','-','Home'].includes(e.key)){
      e.preventDefault();if(e.key==='Home')setPose('Anterior',true);else zoom(e.key==='-'?1/1.18:1.18);
    }
  });
  on(canvas,'wheel',e=>{e.preventDefault();const units=e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1;zoom(Math.exp(-Math.max(-160,Math.min(160,e.deltaY*units))*.002))},{passive:false});
  function hitAt(point){
    const box=canvas.getBoundingClientRect(), panes=state.split?2:1, w=box.width/panes;
    const localX=point.x-box.left,localY=point.y-box.top;
    if(localX<0||localX>=box.width||localY<0||localY>=box.height)return null;
    const pane=Math.min(panes-1,Math.floor(localX/w)), view=basis(state);
    const [sx,sy]=projection(state,w/box.height,geometry.horizontalRadius);
    const x=((localX-pane*w)/w*2-1)/sx,y=(1-2*localY/box.height)/sy;
    const origin=view.right.map((v,i)=>v*x+view.up[i]*y+view.toward[i]*3);
    const mesh=pickMesh(geometry.meshes.filter(visible),origin,view.toward.map(v=>-v));
    return mesh?{mesh,pane,localX,localY}:null;
  }
  function hover(point){
    hoverEvent=point;
    if(hoverFrame)return;
    hoverFrame=requestAnimationFrame(()=>{
      hoverFrame=0;
      if(!hoverEvent||!engine)return;
      const hit=hitAt(hoverEvent);
      if(!hit){clearTip();return}
      const {mesh,pane,localX,localY}=hit;
      const key=paneKeys()[pane], m=mesh.muscle;
      tip.innerHTML='<strong>'+esc(m)+'</strong><span>'+esc(mesh.region)+' · '+esc(mesh.side)+'</span>'+
        (key==='region'?'':'<span>'+esc(states.get(key))+' · '+esc(labelEffect(key,state.metric,model(m),norms.get(m)))+'</span>')+
        (isEffect(key)?'<span>Within-state BH q · '+mapQ(model(m),key)+'</span>':'');
      tip.hidden=false;
      const tx=localX+12+tip.offsetWidth<=stage.clientWidth?localX+12:localX-12-tip.offsetWidth;
      tip.style.left=Math.max(4,tx)+'px';tip.style.top=Math.max(4,Math.min(stage.clientHeight-tip.offsetHeight-4,canvas.offsetTop+localY+12))+'px';
      state.highlight=m;schedule();
    });
  }
  const pointers=new Map();
  let dragged=false,start=null,startDistance=0;
  const pinch=()=>{const [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y)};
  on(canvas,'pointerdown',e=>{
    if(e.button!==0||!engine)return;
    const pt={x:e.clientX,y:e.clientY};
    if(!pointers.size){start=pt;dragged=false}
    pointers.set(e.pointerId,pt);canvas.setPointerCapture(e.pointerId);
    if(pointers.size===2){dragged=true;startDistance=pinch()}
    clearTip();
  });
  on(canvas,'pointermove',e=>{
    const pt={x:e.clientX,y:e.clientY},last=pointers.get(e.pointerId);
    if(!last){if(!pointers.size&&e.pointerType!=='touch')hover(pt);return}
    pointers.set(e.pointerId,pt);
    if(pointers.size===2){const d=pinch();if(startDistance>0&&d>0)zoom(d/startDistance);startDistance=d}
    else if(pointers.size===1){
      if(!dragged&&Math.hypot(pt.x-start.x,pt.y-start.y)>3)dragged=true;
      if(dragged)rotate(pt.x-last.x,pt.y-last.y);
    }
  });
  on(canvas,'pointerup',e=>{
    if(!pointers.has(e.pointerId))return;
    pointers.delete(e.pointerId);
    if(!dragged&&pointers.size===0){
      const hit=hitAt({x:e.clientX,y:e.clientY});
      if(hit)selectMuscle(hit.mesh.muscle);
    }
  });
  on(canvas,'pointercancel',e=>{dragged=true;pointers.delete(e.pointerId);clearTip()});
  on(canvas,'pointerleave',()=>{if(!pointers.size)clearTip()});
  on(canvas,'webglcontextlost',e=>{e.preventDefault();engine=null;get('.v3-fallback').hidden=false});
  on(canvas,'webglcontextrestored',()=>{engine=renderer(canvas,geometry);get('.v3-fallback').hidden=Boolean(engine);schedule()});
  const resize=new ResizeObserver(schedule);resize.observe(stage);
  const detach=new MutationObserver(()=>{if(!host.isConnected)dispose()});
  detach.observe(document.body,{subtree:true,childList:true});
  function dispose(){
    if(disposed)return;disposed=true;abort.abort();resize.disconnect();detach.disconnect();
    cancelAnimationFrame(drawFrame);cancelAnimationFrame(hoverFrame);engine?.dispose();engine=null;
  }
  appearance();updatePose();
  return dispose;
}


