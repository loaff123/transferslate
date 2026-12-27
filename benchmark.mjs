import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {parse,analyse,orderAt,complete,validate,fixedBudgetTest} from './engine.mjs'
import {build,scan,downloads} from './io.mjs'

let state=209835
function int(n) {
  state=(Math.imul(1664525,state)+1013904223)>>>0
  return Math.floor(state/4294967296*n)
}
export function generate(n,rows,maxCount=200) {
  const perm=()=>{
    let rest=[...'ABCDEFGHI'.slice(0,n)], s=''
    while(rest.length) s+=rest.splice(int(rest.length),1)[0]
    return s
  }
  const tie=perm()
  return {tie,rows:Array.from({length:rows},()=>{
    const rank=perm().slice(0,1+int(n))
    return {count:int(maxCount)+1,rank,open:rank.length<n && int(2)===0}
  })}
}
// Identical transition implementation. Both methods cover all permutations.
function queries(job) {
  const letters=[...job.tie].sort().join('')
  const fits=fixedBudgetTest(job)
  const n=letters.length, maximum=n*(n-1)*(1+validate(job))
  let calls=0
  const costs=[]
  function visit(order,rest){
    if(!rest) {
      let lo=-1,hi=maximum
      while(hi-lo>1) {
        const q=Math.floor((lo+hi)/2)
        calls++
        if(fits(order,q)) hi=q
        else lo=q
      }
      costs.push(hi)
      return
    }
    for(const x of rest)visit(order+x,rest.replace(x,''))
  }
  visit('',letters)
  return {costs,calls}
}
function timed(f){
  const t=performance.now(), result=f()
  return [result,+(performance.now()-t).toFixed(3)]
}
function compare() {
  const jobs=['club','classroom','late','tie'].map(n=>parse(readFileSync('examples/'+n+'.txt','utf8')))
  for(let i=0;i<40;i++)jobs.push(generate(3+i%4,5+i))
  const records=[]
  let missed=0,extra=0,different=0,changed=0,replays=0,worst=0,total=0,calls=0
  for(const [i,job] of jobs.entries()){
    const k=i===0?4:i<=3?0:int(80)
    const repeats=process.argv.includes('--times')?5:1
    const fast=[],slow=[]
    let a,b
    for(let rep=0;rep<repeats;rep++){
      const [[direct,u],[search,v]]=(i+rep)%2?[timed(()=>analyse(job)),timed(()=>queries(job))]:
        [timed(()=>queries(job)),timed(()=>analyse(job))].reverse()
      a=direct
      b=search
      assert.deepEqual([...a.costs],b.costs)
      fast.push(u)
      slow.push(v)
    }
    const ended=analyse({tie:job.tie,rows:job.rows.map(r=>({...r,open:false}))})
    const abridged=scan({live:a,frozen:ended},k)
    const lost=abridged.winners.filter(x=>!abridged.endedWinners.includes(x))
    missed+=lost.length
    extra+=abridged.endedWinners.filter(x=>!abridged.winners.includes(x)).length
    different+=Number(lost.length>0)
    for(let idx=0;idx<a.costs.length;idx++){
      const value=a.costs[idx], order=orderAt(a,idx)
      assert.ok(value<=ended.costs[idx])
      changed+=Number(value<ended.costs[idx])
      worst=Math.max(worst,ended.costs[idx]-value)
      for(const size of [value,value+13]){
        const w=complete(job,order,size)
        assert.equal(w.minimum,value)
        assert.equal(w.order,order)
        replays++
      }
    }
    const row={i,n:job.tie.length,groups:job.rows.length,k,orders:a.costs.length,queries:b.calls,lost}
    if(process.argv.includes('--times')) {
      const median=x=>[...x].sort((a,b)=>a-b)[2]
      Object.assign(row,{direct_ms:median(fast),search_ms:median(slow),fast,slow})
    }
    records.push(row)
    total+=a.costs.length
    calls+=b.calls
  }
  return {seed:209835,jobs:jobs.length,orders:total,queries:calls,replays,different,missed,extra,changed,worst,records}
}
function stress(){
  const records=[]
  for(let i=0;i<4;i++){
    const job=generate(9,200,49000)
    if(i===1)job.rows.forEach(r=>r.open=false)
    if(i===2)job.rows.forEach(r=>{r.rank=r.rank[0]; r.open=true; r.count=50000})
    if(i===3)job.rows=[{count:10000000,rank:'ABCDEFGHI',open:false}]
    const k=100000
    const [{data,s},ms]=timed(()=>{const data=build(job);return {data,s:scan(data,k)}})
    const rss=process.resourceUsage().maxRSS
    assert.equal(s.total,362880)
    if(process.argv.includes("--verbose")) console.error({i,ms,rss})
    assert.ok(ms<5000 && rss<256*1024)
    const order=s.options.find(x=>x.min<=k).example
    const [csv,exportMs]=timed(()=>downloads(job,data,k,order)['paths.csv']())
    assert.ok(csv.endsWith('\n') && csv.startsWith('order,minimum,if_tails_ended,possible\n'))
    let lines=0
    for(let at=csv.indexOf("\n");at>=0;at=csv.indexOf("\n",at+1)) lines++
    assert.equal(lines,362881)
    const peak=process.resourceUsage().maxRSS
    assert.ok(peak<384*1024 && exportMs<15000)
    records.push({i,known:validate(job),groups:job.rows.length,k,paths:s.paths,ms,rssKiB:rss,exportMs,csvBytes:csv.length,peakKiB:peak})
  }
  return {seed:209835,node:process.version,records}
}
if(import.meta.main){
  const result=process.argv.includes('--stress')?stress():compare()
  assert.ok(process.resourceUsage().maxRSS<384*1024)
  for(const key of ['direct_ms','search_ms'])if(result.records[0][key]!==undefined){
    result[key]=+result.records.reduce((a,r)=>a+r[key],0).toFixed(3)
    assert.ok(result[key]<15000)
  }
  if(result.direct_ms!==undefined) {
    for(const seq of ['fast','slow']) {
      const elapsed=result.records.reduce((sum,r)=>sum+r[seq].reduce((a,b)=>a+b,0),0)
      assert.ok(elapsed<15000)
    }
  }
  console.log(JSON.stringify(result,null,2))
}
