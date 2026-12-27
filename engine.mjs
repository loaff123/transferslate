// TransferSlate · exact single-winner IRV with censored ranking tails
export const alphabet = 'ABCDEFGHI'
export const limit = 10_000_000
export function requireThat(ok, code, line = 0) {
  if (!ok) throw new Error(code + (line ? ' ' + line : ''))
}
export function validOrder(tie, order) {
  return typeof order === 'string' && order.length === tie.length &&
    new Set(order).size === tie.length && [...order].every(x => tie.includes(x))
}
export function validate(job) {
  requireThat(job && typeof job.tie === 'string', 'tie')
  const {tie, rows} = job
  requireThat(tie.length >= 2 && tie.length <= 9 && validOrder(alphabet.slice(0,tie.length),tie), 'tie')
  requireThat(Array.isArray(rows) && rows.length >= 1 && rows.length <= 200, 'rows')
  let total = 0
  for (const [i, row] of rows.entries()) {
    requireThat(row && Number.isInteger(row.count) && row.count > 0 &&
      typeof row.open === 'boolean' && typeof row.rank === 'string' &&
      row.rank.length > 0 && row.rank.length <= tie.length - Number(row.open) &&
      new Set(row.rank).size === row.rank.length && [...row.rank].every(x => tie.includes(x)), 'row', i+2)
    total += row.count
  }
  requireThat(total <= limit, 'total')
  return total
}
export function parse(text) {
  requireThat(typeof text === 'string' && text.length <= 16384 && !/[^\x09\x0a\x0d\x20-\x7e]/.test(text), 'format')
  const [tie, ...lines] = text.trim().split(/\r?\n/).map(x=>x.trim())
  const rows = lines.map((line,i)=>{
    const m = /^([1-9]\d{0,7})[ \t]+([A-I]+)(\??)$/.exec(line)
    requireThat(m,'row',i+2)
    return {count:Number(m[1]),rank:m[2],open:!!m[3]}
  })
  const job = {tie,rows}
  validate(job)
  return job
}
export function format({tie,rows}) {
  return [tie,...rows.map(r=>r.count+' '+r.rank+(r.open?'?':''))].join('\n')+'\n'
}
export function budget(k) {
  requireThat(Number.isInteger(k) && k >= 0 && k <= limit, 'budget')
  return k
}
const index = c=>c.charCodeAt(0)-65
// A prefix remains bound to its highest surviving letter. Once all of
// them have gone, an open row contributes to the free supply.
function tables(job) {
  validate(job)
  const n=job.tie.length, full=(1<<n)-1
  const priority=Array.from(alphabet.slice(0,n),c=>job.tie.indexOf(c))
  const rows=job.rows.map(r=>({...r, ids:Array.from(r.rank,index)}))
  const base=[], released=[]
  for (let mask=1;mask<=full;mask++) {
    const t=new Int32Array(n)
    let pool=0
    for (const row of rows) {
      let i=0
      while(i<row.ids.length && !(mask & (1<<row.ids[i]))) i++
      if (i<row.ids.length) t[row.ids[i]]+=row.count
      else if (row.open) pool+=row.count
    }
    base.push(t)
    released.push(pool)
  }
  return {n,full,priority,base,released}
}
// Reserve forced votes on survivors. Recycled votes reduce the peak
// external supply needed, but are never available before their release.
function advance(ctx,mask,out,held,next) {
  const t=ctx.base[mask-1], p=ctx.priority
  const low=t[out]+held[out]
  let required=held[out]-ctx.released[mask-1]
  for(let bits=mask^(1<<out);bits;bits &= bits-1) {
    const x=31-Math.clz32(bits & -bits)
    next[x]=Math.max(held[x],low+(ctx.strict ?? Number(p[x]<p[out]))-t[x])
    required+=next[x]
  }
  return required
}
function walk(job,order) {
  const ctx=tables(job)
  requireThat(validOrder(job.tie,order),'order')
  let mask=ctx.full, minimum=0, held=new Int32Array(ctx.n)
  const ledger=[]
  for (const c of order.slice(0,-1)) {
    const out=index(c), next=new Int32Array(ctx.n)
    const net=advance(ctx,mask,out,held,next)
    const released=ctx.released[mask-1]
    minimum=Math.max(minimum,net)
    const add=Array.from(next,(v,i)=>Math.max(0,v-held[i]))
    ledger.push({out:c,base:[...ctx.base[mask-1]],low:ctx.base[mask-1][out]+held[out],
      add,reserved:net+released,released,minimum})
    mask^=1<<out
    held=next
  }
  return {minimum,ledger}
}
export const threshold=(job,order)=>walk(job,order).minimum
export function analyse(job,mode="fixed") {
  requireThat(["fixed","any","strict"].includes(mode),"mode")
  const ctx=tables(job), {n,full}=ctx
  if(mode!=="fixed") ctx.strict=Number(mode==="strict")
  const letters=alphabet.slice(0,n)
  let size=1
  for(let i=2;i<=n;i++) size*=i
  const costs=new Int32Array(size), orders=new Uint8Array(size*n)
  const stack=Array.from({length:n},()=>new Int32Array(n))
  const path=new Uint8Array(n)
  let pos=0
  function visit(mask,d,peak) {
    if (d===n-1) {
      path[d]=31-Math.clz32(mask)
      orders.set(path,pos*n)
      costs[pos++]=peak
      return
    }
    for(let bits=mask;bits;bits &= bits-1) {
      const bit=bits & -bits, x=31-Math.clz32(bit)
      path[d]=x
      const net=advance(ctx,mask,x,stack[d],stack[d+1])
      visit(mask^bit,d+1,Math.max(net,peak))
    }
  }
  visit(full,0,0)
  return {letters,costs,orders}
}
export function orderAt({letters,orders,costs},i) {
  requireThat(Number.isInteger(i) && i>=0 && i<costs.length,'order')
  const n=letters.length
  return Array.from(orders.subarray(i*n,(i+1)*n),x=>letters[x]).join('')
}
export function summary(data,k) {
  budget(k)
  const {letters,orders,costs}=data, n=letters.length
  const stages=Array.from(letters,()=>Array.from(letters,id=>({id,min:Infinity,paths:0,first:0})))
  let paths=0
  for(let i=0;i<costs.length;i++) {
    const value=costs[i], feasible=value<=k
    if(feasible) paths++
    for(let j=0;j<n;j++){
      const cell=stages[j][orders[n*i+j]]
      if(feasible) cell.paths++
      if(value<cell.min) {cell.min=value;cell.first=i}
    }
  }
  return {k,paths,total:costs.length,winners:stages.at(-1).filter(c=>c.paths).map(c=>c.id),stages}
}
export function replay(tie,ballots) {
  const rounds=[]
  let active=tie
  while(active.length>1) {
    const tally=Array.from(alphabet.slice(0,tie.length),c=>active.includes(c)?0:null)
    let exhausted=0
    for(const {rank,count} of ballots) {
      const c=[...rank].find(v=>active.includes(v))
      if(c) tally[index(c)]+=count
      else exhausted+=count
    }
    const low=Math.min(...tally.filter(x=>x!==null))
    const tied=[...active].filter(c=>tally[index(c)]===low).join('')
    const out=tied[0]
    rounds.push({out,tally,exhausted,tied})
    active=active.replace(out,'')
  }
  return {order:rounds.map(r=>r.out).join('')+active,rounds}
}
// Pieces wait in the pool only during construction. The final rankings
// send each piece to its next holder immediately, never into limbo.
export function complete(job,order,k) {
  const {minimum,ledger}=walk(job,order)
  requireThat(Number.isInteger(k) && k>=minimum && k<=Math.max(limit,minimum),'unreachable')
  const {tie,rows}=job
  const pool=k?[{source:0,count:k,rank:''}]:[]
  const held=Object.fromEntries([...tie].map(c=>[c,[]]))
  const ballots=[]
  rows.forEach(({rank,count,open},i)=>{
    const piece={source:i+1,count,rank}
    if(open) held[[...order].reverse().find(c=>rank.includes(c))].push(piece)
    else ballots.push(piece)
  })
  for(const {out,add} of ledger) {
    add.forEach((amount,i)=>{
      while(amount>0) {
        const piece=pool.at(-1)
        requireThat(piece,'supply')
        const count=Math.min(amount,piece.count)
        held[alphabet[i]].push({source:piece.source,count,rank:piece.rank+alphabet[i]})
        piece.count-=count
        if(!piece.count) pool.pop()
        amount-=count
      }
    })
    pool.push(...held[out])
  }
  const winner=order.at(-1)
  for(const piece of [...held[winner],...pool]) {
    let rank=piece.rank
    if(!rank.includes(winner)) rank+=winner
    for(const x of tie) if(!rank.includes(x)) rank+=x
    ballots.push({...piece,rank})
  }
  ballots.sort((a,b)=>a.source-b.source)
  const result=replay(tie,ballots)
  requireThat(result.order===order,'replay')
  return {order,k,minimum,ledger,ballots,rounds:result.rounds}
}

// Fixed-budget baseline. Reuse exactly the same cached tallies and
// transition arithmetic, but stop at the first unaffordable step.
export function fixedBudgetTest(job) {
  const ctx=tables(job)
  const stack=Array.from({length:ctx.n},()=>new Int32Array(ctx.n))
  let checked=null
  return (order,k)=>{
    if(typeof order!=='string' || order!==checked){
      requireThat(validOrder(job.tie,order),'order')
      checked=order
    }
    requireThat(Number.isSafeInteger(k) && k>=0,'budget')
    let mask=ctx.full
    for(let d=0;d<ctx.n-1;d++){
      const x=index(order[d])
      if(advance(ctx,mask,x,stack[d],stack[d+1])>k)return false
      mask^=1<<x
    }
    return true
  }
}
