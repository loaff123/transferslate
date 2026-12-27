import {format,parse,validate,limit} from './engine.mjs'
import {readNumber,scan,branches,demonstrate,downloads} from './io.mjs'
import {chart,tone} from './flow.mjs'
import {samples,sources,provenance} from './samples.mjs'
import {words} from './words.mjs'

const $=id=>document.getElementById(id)
let zh=false, key='club', data, job, worker, failed=false
let request=0, originKey=null
let k=4, order='', stage=0, svg='', output
const t=id=>words[id][Number(zh)]
const tr=(en,cn)=>zh?cn:en
const fmt=x=>x.toLocaleString('en-US')
const howMany=n=>fmt(n)+' '+t(n===1?'path':'pathsN')
const list=arr=>arr.join(' · ')
const cell=(row,tag='td')=>'<tr>'+row.map(x=>'<'+tag+'>'+x+'</'+tag+'>').join('')+'</tr>'
const table=(heads,rows)=>'<table><thead>'+cell(heads,'th')+'</thead><tbody>'+rows.map(r=>cell(r)).join('')+'</tbody></table>'
function staticText(){
  document.documentElement.lang=zh?'zh-Hans':'en'
  document.title='TransferSlate · '+t('tag')
  $('lang').textContent=zh?'English':'简体中文'
  $('lang').lang=zh?'en':'zh-Hans'
  document.querySelectorAll('[data-i]').forEach(el=>el.textContent=t(el.dataset.i))
  for(const [id,word] of Object.entries({samples:'example',up:'plus',down:'minus',figure:'flow',metrics:'editor'}))
    $(id).setAttribute('aria-label',t(word))
  $('guide').innerHTML=[1,2,3,4].map(i=>'<p>'+t('guide'+i)+'</p>').join('')
  $('samples').replaceChildren(...[...Object.keys(samples),...(key==='custom'?['custom']:[])].map(id=>new Option(t(id),id,false,id===key)))
}
function reportError(){
  failed=true
  $('results').hidden=true
  $('alert').textContent=t('workError')
}
function start(j,name,value){
  request++
  if(name!=='custom')originKey=sources[name]?name:null
  key=name;job=j;data=null;failed=false;order='';stage=0
  $('budget').value=value
  staticText()
  render()
  try {
    if(!worker){
      worker=new Worker('./worker.mjs',{type:'module'})
      worker.onmessage=e=>{
        if(e.data.request!==request)return
        data=e.data.result
        render()
      }
      worker.onerror=()=>{worker.terminate();worker=null;reportError()}
    }
    worker.postMessage({job,request})
  } catch {reportError()}
}
function select(id){
  const [text,value]=samples[id]
  start(parse(text),id,value)
}
function render(){
  $('status').textContent=''
  const known=validate(job), partial=job.rows.filter(r=>r.open).reduce((a,r)=>a+r.count,0)
  $('recorded').textContent=fmt(known)
  $('partial').textContent=fmt(partial)
  $('budget').removeAttribute('aria-invalid')
  $('alert').textContent=''
  $('count').textContent=$('winners').textContent='—'
  $('results').hidden=true
  $('down').disabled=$('up').disabled=false
  if(failed)return reportError()
  try {k=readNumber($('budget').value)} catch{
    $('down').disabled=$('up').disabled=true
    $('budget').setAttribute('aria-invalid','true')
    $('alert').textContent=t('invalid')
    return
  }
  $('down').disabled=!k
  $('up').disabled=k===limit
  if(!data){$('status').textContent=t('busy');$('count').textContent='…';return}
  const info=scan(data,k)
  if(!order)order=info.options.find(row=>key==='macnamara'?row.id==='C':row.min<=k).example
  $('count').textContent=fmt(info.paths)+' / '+fmt(info.total)
  $('winners').textContent=list(info.winners)
  const origin=key==='custom'?t('custom'):key==='classroom'?t('sourceClass'):key==='macnamara'?t('sourceAus'):t('synth')
  $('origin').textContent=origin+'  ·  '+t('tieOrder')+'  '+[...job.tie].join(' → ')
  $('credit').hidden=!originKey
  if(originKey)$('creditLink').href=sources[originKey]
  if(key==='custom' && originKey)$('origin').textContent+=tr(' · Edited from ',' · 基于以下案例编辑 ')+t(originKey)
  const largest=Math.max(1,...info.options.map(row=>row.min))
  $('options').innerHTML=info.options.map(({id,min,paths,example})=>{
    const label=paths?t('ok'):tr(fmt(min-k)+' short','还差 '+fmt(min-k)+' 票')
    return `<button class="pick" style="--tone:${tone(id)}" data-path="${example}" aria-pressed="${order.endsWith(id)}">
      <span class="badge">${id}</span><span>${fmt(min)} <small> · ${howMany(paths)}</small>
      <span class="track"><i style="width:${100*min/largest}%"></i></span></span>
      <span class="flag ${paths?'yes':''}">${label}</span></button>`
  }).join('')
  const picked=info.options.find(x=>order.endsWith(x.id))
  $('note').textContent=partial?tr(
    'If all hidden tails ended here, possible winners would be '+list(info.endedWinners)+'. The minimum for '+picked.id+' would be '+fmt(picked.endedMin)+' instead of '+fmt(picked.min)+'.',
    '若把所有未知后续偏好视为截止，可能胜出的是 '+list(info.endedWinners)+'。'+picked.id+' 的最低未报票数会是 '+fmt(picked.endedMin)+'，当前为 '+fmt(picked.min)+'。'):
    tr('No hidden tails. Every recorded ranking ends exactly as entered.','没有未知后续偏好。已登记的排序均按输入位置截止。')
  if(partial && picked.min===picked.endedMin) $('note').textContent=tr(
    'If all hidden tails ended here, possible winners would be '+list(info.endedWinners)+'. The minimum for '+picked.id+' stays at '+fmt(picked.min)+'.',
    '若把所有未知后续偏好视为截止，可能胜出的是 '+list(info.endedWinners)+'。'+picked.id+' 的最低未报票数仍为 '+fmt(picked.min)+'。')
  $('priority').innerHTML='<h3>'+tr('Tie sensitivity for ','平票影响 · ')+picked.id+'</h3>'+
    table([tr('Best priority','最有利顺序'),tr('As entered','当前顺序'),tr('No low tie','无末位平票')],
      [[picked.anyPriority.min,picked.min,picked.noLowTie.min].map(fmt)])+
    '<p class="muted">'+tr('Minimum missing ballots to win across all orders. The last column excludes any tie for last place.',
      '所有路径中胜出所需的最低未报票数。最后一列要求每轮末位唯一。')+'</p>'
  $('results').hidden=false
  draw()
  output=downloads(job,data,k,order,info)
  $('files').innerHTML=Object.keys(output).map(name=>'<button>↓ '+name+'</button>').join('')
  $('status').textContent=t('possible')+' '+list(info.winners)+'. '+$('scenario').textContent
}
function draw(){
  const w=demonstrate(job,order,k)
  const sequence=[...order].join(' → ')
  const warn=w.k>k
  $('scenario').className=warn?'warning':''
  $('scenario').textContent=(warn?
    tr('Outside budget. Showing '+fmt(w.k)+' missing ballots, not '+fmt(k)+'. ','超过当前票数。按 '+fmt(w.k)+' 张未报票演示，当前为 '+fmt(k)+' 张。'):
    tr('At '+fmt(k)+' missing · ','未报 '+fmt(k)+' 票 · '))+sequence+tr(' wins',' 胜出')
  svg=chart(w,zh,$('figure').clientWidth<490)
  if(originKey)svg=svg.replace('<title>', '<metadata>'+provenance.join(' ')+'</metadata><title>')
  $('figure').innerHTML=svg
  $('caption').textContent=tr('↓ leaves · × exhausted. Dark bands transfer from the departing option. Thickness follows votes.','↓ 表示淘汰，× 表示耗尽。深色带表示淘汰后的转移，带宽与票数成正比。')
  if($('figure').scrollWidth>$('figure').clientWidth+1)$('caption').textContent=tr('Scroll sideways to see later rounds. ','左右滑动查看更多轮次。')+$('caption').textContent
  $('table').innerHTML=table([tr('Round','轮次'),...data.live.letters,'×',tr('Lowest','最低'),tr('Out','淘汰')],
    w.rounds.map(({out,tied,exhausted,tally},i)=>[i+1,...tally.map(v=>v===null?'–':fmt(v)),fmt(exhausted),tied,out]))
  const max=w.ledger.findIndex(r=>r.minimum===w.minimum)
  $('explain').textContent=tr('For '+order+', at least '+fmt(w.minimum)+' missing ballots are needed. Each round subtracts released tails from required flexible votes. Keep the largest gap, at least zero.',
    order+' 至少需要 '+fmt(w.minimum)+' 张完全未报票。用每轮必需的灵活票数减去已释放的偏好票数，取最大缺口且不低于零。')
  $('ledger').innerHTML=table([tr('Out','淘汰'),tr('Required','必需'),tr('Released','已释放'),tr('Gap','缺口'),tr('Peak','峰值')],
    w.ledger.map(r=>[r.out,fmt(r.reserved),fmt(r.released),fmt(Math.max(0,r.reserved-r.released)),fmt(r.minimum)]))
  $('ledger').querySelectorAll('tbody tr')[max].className='peak'
  $('ballots').innerHTML=table([tr('Row','行号'),tr('Input','输入'),tr('Votes','票数'),tr('Ranking','排序')],
    w.ballots.map(({source,count,rank})=>{
      const row=job.rows[source-1]
      return [source||'–',row?row.rank+(row.open?'?':''):tr('Missing','未报'),fmt(count),rank]
    }))
  $('downloadNote').textContent=tr('Profile, summary and all orders use your settings. Replay and SVG show '+order+' with '+fmt(w.k)+' missing ballots. Order counts are not probabilities.',
    '输入、摘要和全部顺序按当前设置导出。复算文件与 SVG 演示 '+order+'，使用 '+fmt(w.k)+' 张未报票。路径数量不表示概率。')
  drawBranches()
}
function drawBranches(){
  const prefix=order.slice(0,stage)
  $('steps').innerHTML=[...order.slice(0,-1)].map((id,i)=>
    `<button aria-pressed="${stage===i}" aria-label="${tr('Round ','第 ')}${i+1}${tr(', out ',' 轮，淘汰 ')}${id}" data-index="${i}">${id}</button> →`).join('')+' <b>'+order.at(-1)+'</b>'
  $('choices').innerHTML=branches(data.live,prefix,k).map(b=>{
    const label=b.paths?howMany(b.paths)+' · '+tr('Wins ','可胜 ')+list(b.winners):tr('Needs ','最低 ')+fmt(b.min)
    return `<button data-path="${b.example}" aria-pressed="${order[stage]===b.id}" class="${order[stage]===b.id?'chosen':''}"><span>${tr('Out ','淘汰 ')}${b.id}</span><span>${label}</span></button>`
  }).join('')
}
for(const id of ['steps','options','choices']) $(id).onclick=e=>{
  const el=e.target.closest('button')
  if(!el)return
  const slot=[...$(id).children].indexOf(el)
  if(id==='steps'){stage=Number(el.dataset.index);drawBranches()}
  else {
    order=el.dataset.path
    if(id==='options')stage=0
    render()
  }
  $(id).children[slot].focus({preventScroll:true})
}
$('lang').onclick=()=>{zh=!zh;staticText();render()}
$('help').onclick=()=>$('method').showModal()
$('samples').onchange=e=>{if(e.target.value!=='custom')select(e.target.value)}
$('budget').oninput=render
for(const [id,inc] of [['down',-1],['up',1]])$(id).onclick=()=>{
  $('budget').value=Math.max(0,Math.min(limit,k+inc));render()
}
for(const b of document.querySelectorAll('.close'))b.onclick=()=>b.closest('dialog').close()
$('edit').onclick=()=>{
  $('raw').value=format(job);$('file').value='';$('error').textContent=''
  $('dialog').showModal()
}
let revision=0
$('raw').oninput=()=>{revision++;$('error').textContent=''}
$('dialog').onclose=()=>{revision++;$('apply').disabled=false}
$('file').onchange=async()=>{
  const file=$('file').files[0]
  if(!file)return
  const gen=++revision
  $('error').textContent=''
  $('apply').disabled=true
  try{
    if(file.size>16384)throw Error()
    const text=await file.text()
    if(gen===revision)$('raw').value=text
  }catch{if(gen===revision){$('raw').value='';$('error').textContent=t('large')}}
  finally{$('apply').disabled=false}
}
$('apply').onclick=()=>{
  let j
  try{j=parse($('raw').value)}catch(e){
    const line=e.message.split(' ')[1]
    $('error').textContent=(e.message==='format'?t('large'):t('invalidProfile'))+(line?tr(' Line ',' 行号 ')+line:'')
    return
  }
  $('dialog').close()
  const match=Object.keys(samples).find(x=>samples[x][0]===format(j))
  if($('file').files.length)originKey=null
  start(j,match||'custom',$('budget').value)
}
function save(name,body,type){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([body],{type}));a.download=name
  document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
$('svg').onclick=()=>save('rounds.svg',svg,'image/svg+xml')
$('files').onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  const name=b.textContent.slice(2)
  save(name,output[name](),name.endsWith('.json')?'application/json':name.endsWith('.csv')?'text/csv':'text/plain')
}
window.addEventListener('resize',()=>{if(data && !$('results').hidden)draw()})
select('club')
