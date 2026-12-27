import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parse,format,threshold,analyse,summary,orderAt,complete,validate,replay} from './engine.mjs'
import {build,scan,branches,readNumber,downloads} from './io.mjs'
import {generate} from './benchmark.mjs'

const example=n=>parse(readFileSync('examples/'+n+'.txt','utf8'))
const club=example('club'),data=build(club)
test('136 recorded, 16 masked. Ended tails miss a possible winner',()=>{
  assert.equal(validate(club),136)
  const s=scan(data,4)
  assert.deepEqual(s.winners,['A','C','D'])
  assert.deepEqual(s.endedWinners,['C','D'])
  assert.deepEqual(s.options.map(x=>x.min),[4,57,0,0,38])
  assert.deepEqual(s.options.map(x=>x.endedMin),[7,57,1,0,38])
  assert.equal(s.paths,5)
  assert.deepEqual(scan(data,3).winners,['C','D'])
  assert.deepEqual(scan(data,0).winners,['C','D'])
  assert.deepEqual(scan(data,57).winners,[...'ABCDE'])
})
test('replay the published classroom totals with one compatible profile',()=>{
  const job=example('classroom')
  const s=summary(analyse(job),0)
  assert.deepEqual(s.winners,['D'])
  assert.equal(s.paths,1)
  const w=complete(job,'ABCD',0)
  assert.deepEqual(w.rounds.map(r=>r.tally),[[10,15,18,17],[null,19,22,19],[null,null,29,31]])
  assert.equal(w.rounds[1].tied,'BD')
})
test('strict tie priority can cost one extra missing ballot',()=>{
  const j=parse('ABC\n1 A\n1 B\n1 C')
  assert.equal(threshold(j,'ABC'),0)
  assert.equal(threshold(j,'BCA'),1)
  assert.equal(threshold(j,'BAC'),2)
  assert.equal(threshold(j,'CAB'),2)
  assert.equal(complete(example('tie'),'CBA',0).rounds[0].tied,'CBA')
})
test('an ended ballot leaves the continuing count',()=>{
  const w=complete(parse('ABC\n1 A\n2 B\n3 C'),'ABC',0)
  assert.deepEqual(w.rounds.map(r=>r.exhausted),[0,1])
})
test('release only after all prefix options leave',()=>{
  const w=complete(club,'EBDCA',4)
  assert.deepEqual(w.ledger.map(r=>r.released),[0,0,8,16])
  assert.deepEqual(w.ledger.map(r=>r.reserved),[0,4,7,7])
  assert.deepEqual(w.rounds.map(r=>r.tally[0]),[25,25,49,92])
  assert.throws(()=>complete(club,'EBDCA',3),/unreachable/)
})
test('10 million identical rankings, worst carry, compact witness',()=>{
  const j=parse('IHGFEDCBA\n10000000 ABCDEFGHI')
  const k=threshold(j,'ABCDEFGHI')
  // At stage r, the loser holds r−1 units and 9−r survivors need r each.
  assert.equal(k,Math.max(...Array.from({length:8},(_,i)=>i+(8-i)*(i+1)))*10000001)
  const w=complete(j,'ABCDEFGHI',k)
  assert.ok(w.ballots.length<=38)
  assert.equal(w.minimum,k)
})
test('round trip plain text and CRLF',()=>{
  for(const key of ['club','classroom','nine','tie','late']){
    const j=example(key)
    assert.deepEqual(parse(format(j).replaceAll('\n','\r\n')),j)
  }
})
test('invalid counts, control codes, incomplete files, no ambiguous grammar',()=>{
  for(const x of ['','A\n1 A','AC\n1 C','AAB\n1 B','ABC','AB\n01 B','AB\n0 B','AB\n1 AB?',
    'AB\n2 AA','AB\n1 a','AB\n1 D','AB\n1 A??','AB\n1+1 A','AB\n1\u0000 B','AB\n1 А',
    'AB\n-1 A','AB\n1.3 B','AB\n10000000 A\n1 B','AB\n1 A\n\n1 B','AB\n'+'1 B\n'.repeat(201),' '.repeat(16385)])assert.throws(()=>parse(x),x)
  for(const k of ['','-1','00',' 0','1.5','1e2','10000001',null])assert.throws(()=>readNumber(k))
  for(const k of [-1,1.2,NaN,'0',10000001])assert.throws(()=>summary(data.live,k))
  for(const o of ['A','ABCDEE','BBCDE','ABCDF',null,1])assert.throws(()=>threshold(club,o))
  for(const o of ['AA','Z','ABCDE',1])assert.throws(()=>branches(data.live,o,1))
})
test('a prefix query agrees with exhaustive filtering, even over budget',()=>{
  for(const key of ['club','tie','late']){
    const a=analyse(example(key)),n=a.letters.length
    const rows=Array.from(a.costs,(min,i)=>({min,o:orderAt(a,i)}))
    for(let d=0;d<n;d++){
      for(const prefix of new Set(rows.map(r=>r.o.slice(0,d)))){
        for(const b of branches(a,prefix,4)){
          const group=rows.filter(r=>r.o.startsWith(prefix+b.id))
          assert.equal(b.paths,group.filter(r=>r.min<=4).length)
          assert.equal(b.min,Math.min(...group.map(r=>r.min)))
          assert.equal(b.example,group.find(r=>r.min===b.min).o)
          assert.deepEqual(b.winners,[...new Set(group.filter(r=>r.min<=4).map(r=>r.o.at(-1)))].sort())
        }
      }
    }
  }
})
test('no order is counted twice. Stage totals match feasible paths',()=>{
  for(let n=2;n<=7;n++) {
    const a=analyse(generate(n,16)), s=summary(a,1000)
    const permutations=new Set(Array.from(a.costs,(_,i)=>orderAt(a,i)))
    assert.equal(permutations.size,s.total)
    for(const stage of s.stages)assert.equal(stage.reduce((a,x)=>a+x.paths,0),s.paths)
  }
})
test('row order and partitioning do not affect thresholds',()=>{
  const j=structuredClone(club)
  j.rows[0].count-=1
  j.rows.unshift({...j.rows[0],count:1})
  j.rows.reverse()
  assert.deepEqual(analyse(j).costs,data.live.costs)
})
test('CSV and replay reflect the minimum even for unattainable choices',()=>{
  const files=downloads(club,data,3,'EBDCA')
  const w=JSON.parse(files['replay.json']())
  assert.equal(w.k,4)
  assert.equal(JSON.parse(files['summary.json']()).missing,3)
  assert.match(files['paths.csv'](),/EBDCA,4,7,0\n/)
})
test('all 120 paths conserve every ballot at threshold and above',()=>{
  const a=data.live
  for(const [i,min] of a.costs.entries())for(const k of [min,min+17,10000000]){
    const o=orderAt(a,i)
    const w=complete(club,o,k)
    const left=[k,...club.rows.map(r=>r.count)]
    for(const b of w.ballots){
      left[b.source]-=b.count
      if(b.source)assert.ok(b.rank.startsWith(club.rows[b.source-1].rank))
    }
    assert.ok(left.every(x=>x===0))
    for(const r of w.rounds)assert.equal(r.tally.reduce((x,y)=>x+y,0)+r.exhausted,136+k)
    assert.equal(replay(club.tie,w.ballots).order,o)
  }
})
// Enumerate individual ballots independently. This search does not use
// thresholds, the production counter or the grouped construction.
const perms=s=>s?[...s].flatMap(c=>perms(s.replace(c,'')).map(p=>c+p)):['']
function brute(j,k) {
  const ballots=j.rows.flatMap(r=>Array.from({length:r.count},()=>r.open?
    perms([...j.tie].filter(c=>!r.rank.includes(c)).join('')).map(p=>r.rank+p):[r.rank]))
  for(let t=0;t<k;t++)ballots.push(perms(j.tie))
  const reachable=new Set()
  function visit(ranks){
    if(ranks.length<ballots.length) {
      for(const r of ballots[ranks.length])visit([...ranks,r])
      return
    }
    let active=[...j.tie], out=''
    while(active.length){
      const counts=active.map(x=>ranks.filter(r=>r[0]===x).length)
      const low=active.splice(counts.indexOf(Math.min(...counts)),1)[0]
      ranks=ranks.map(r=>r.replace(low,''))
      out+=low
    }
    reachable.add(out)
  }
  visit([])
  return [...reachable].sort()
}
test('exhaustive individual completions including partial releases and ties',()=>{
  for(let i=0;i<60;i++){
    const j=generate(i<40?3:4,3,1)
    const a=analyse(j)
    for(let k=0;k<=(i<40?3:1);k++){
      const predicted=Array.from(a.costs,(m,i)=>m<=k?orderAt(a,i):null).filter(Boolean)
      assert.deepEqual(predicted,brute(j,k))
    }
  }
})
test('tie extremes are attained by one priority list each',()=>{
  for(let i=0;i<24;i++){
    const j=generate(i<12?3:4,7,3)
    const orders=perms([...j.tie].sort().join(''))
    const optim=analyse(j,'any'), strict=analyse(j,'strict')
    for(const [idx,order] of orders.entries()){
      const values=orders.map(tie=>threshold({...j,tie},order))
      const lo=optim.costs[idx], hi=strict.costs[idx]
      assert.equal(lo,Math.min(...values))
      assert.equal(hi,Math.max(...values))
      const best=complete({...j,tie:order},order,lo)
      assert.equal(best.minimum,lo)
      const worst=complete({...j,tie:[...order].reverse().join('')},order,hi)
      assert.equal(worst.minimum,hi)
      assert.ok(worst.rounds.every(r=>r.tied.length===1))
    }
  }
})
test('ties can determine the classroom result',()=>{
  const s=scan(build(example('classroom')),0)
  assert.deepEqual(s.options.filter(x=>x.anyPriority.min===0).map(x=>x.id),['C','D'])
  assert.ok(s.options.every(x=>x.noLowTie.min>0))
})
test('reject bad budgets on imported helpers',()=>{
  assert.throws(()=>branches(data.live,'',-1),/budget/)
  assert.throws(()=>downloads(club,data,-1,'EBDCA'),/budget/)
})
test('browser samples match offline fixtures',async()=>{
  const {samples}=await import('./samples.mjs')
  for(const [key,[body]] of Object.entries(samples))assert.deepEqual(example(key),parse(body))
})
test('Macnamara 2022 partial disclosure recovers both rounds and keeps eventual winner possible',()=>{
  const job=example('macnamara'),a=build(job)
  assert.equal(validate(job),93031)
  const s=scan(a,0)
  assert.deepEqual(s.winners,['B','C','G'])
  assert.equal(s.paths,36)
  for(const [i,value] of a.live.costs.entries())if(value===0){
    const order=orderAt(a.live,i)
    assert.ok(order.startsWith('DF'))
    const w=complete(job,order,0)
    assert.deepEqual(w.rounds[0].tally,[1835,26976,29552,1349,1946,1724,27587,2062])
    assert.deepEqual(w.rounds[1].tally,[2023,27118,29616,null,2248,1793,27641,2592])
  }
})
test('the predicate agrees at the exact transition, including thresholds beyond the input cap',async()=>{
  const {fixedBudgetTest}=await import('./engine.mjs')
  for(const j of [club,example('nine'),parse('IHGFEDCBA\n10000000 ABCDEFGHI')]){
    const a=analyse(j), fits=fixedBudgetTest(j)
    for(let i=0;i<a.costs.length;i+=197){
      const path=orderAt(a,i), q=a.costs[i]
      assert.ok(fits(path,q))
      if(q)assert.ok(!fits(path,q-1))
    }
  }
})
test('CLI export is exclusive. Reject same-size damage to each file and record hypothetical scope',async t=>{
  const {spawnSync}=await import('node:child_process')
  const {mkdtempSync,writeFileSync,rmSync,readdirSync}=await import('node:fs')
  const {tmpdir}=await import('node:os')
  const {join}=await import('node:path')
  const root=mkdtempSync(join(tmpdir(),'slate-test-'))
  t.after(()=>rmSync(root,{recursive:true}))
  function cli(expected,...args){
    const r=spawnSync(process.execPath,['cli.mjs',...args],{encoding:'utf8'})
    assert.equal(r.status,expected,r.stderr)
    return expected===0?JSON.parse(r.stdout):r.stderr
  }
  const args=['examples/club.txt','4','EBDCA',join(root,'out')]
  cli(0,'export',...args)
  cli(1,'export',...args)
  cli(0,'check',...args)
  for(const name of readdirSync(args[3])){
    const path=join(args[3],name), raw=readFileSync(path)
    raw[0]^=1
    writeFileSync(path,raw)
    assert.match(cli(1,'check',...args),/content/)
    raw[0]^=1
    writeFileSync(path,raw)
  }
  args[1]='3';args[3]=join(root,'hypothetical')
  cli(1,'export',...args)
  cli(1,'show',...args.slice(0,3))
  assert.equal(cli(0,'export',...args,'--hypothetical').replayMissing,4)
  cli(1,'check',...args)
  cli(0,'check',...args,'--hypothetical')
  const s=cli(0,'scan',args[0],'0','EBD')
  assert.deepEqual(s.winners,['C','D'])
  assert.deepEqual(s.conditioned.winners,[])
  assert.equal(s.conditioned.paths,0)
  const big=join(root,'big.txt')
  writeFileSync(big,' '.repeat(16385))
  cli(1,'scan',big,'0')
})
test('typed CSV output is identical to the simple reference, including large integer fields',()=>{
  for(const job of [club,example('late'),parse('EDCBA\n10000000 ABCDE')]){
    const d=build(job), k=10
    const csv=downloads(job,d,k,job.tie)['paths.csv']().trim().split('\n')
    assert.equal(csv.length,d.live.costs.length+1)
    const ended={tie:job.tie,rows:job.rows.map(r=>({...r,open:false}))}
    for(const [i,cost] of d.live.costs.entries()){
      const order=orderAt(d.live,i)
      assert.equal(csv[i+1],[order,threshold(job,order),threshold(ended,order),Number(cost<=k)].join(','))
    }
  }
})
