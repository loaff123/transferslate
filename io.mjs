import {provenance} from './samples.mjs'
import {budget,analyse,summary,requireThat,orderAt,validOrder,threshold,complete,format,limit} from './engine.mjs'

export function readNumber(s) {
  requireThat(typeof s==='string' && /^(0|[1-9]\d{0,7})$/.test(s) && Number(s)<=limit,'budget')
  return Number(s)
}
export function build(job) {
  const live=analyse(job)
  const frozen=job.rows.some(r=>r.open)
    ? analyse({tie:job.tie,rows:job.rows.map(r=>({...r,open:false}))}) : live
  function extremes(mode) {
    const a=analyse(job,mode)
    return summary(a,0).stages.at(-1).map(c=>({min:c.min,order:orderAt(a,c.first)}))
  }
  return {live,frozen,any:extremes('any'),strict:extremes('strict')}
}
export function scan({live,frozen,any,strict},k) {
  const s=summary(live,k)
  const f=live===frozen?s:summary(frozen,k)
  return {missing:k,paths:s.paths,total:s.total,winners:s.winners,
    endedWinners:f.winners,options:s.stages.at(-1).map(({id,min,paths,first},i)=>
      ({id,min,paths,example:orderAt(live,first),endedMin:f.stages.at(-1)[i].min,anyPriority:any?.[i],noLowTie:strict?.[i]}))}
}
// The path array is in lexicographic order. A prefix occupies one
// contiguous interval, including paths above the current budget.
export function branches(data,prefix,k) {
  budget(k)
  const {letters,costs,orders}=data,n=letters.length
  requireThat(typeof prefix==='string' && prefix.length<n &&
    new Set(prefix).size===prefix.length && [...prefix].every(x=>letters.includes(x)),'prefix')
  let start=0, width=costs.length, rest=[...letters]
  for(const c of prefix) {
    width/=rest.length
    start+=rest.indexOf(c)*width
    rest.splice(rest.indexOf(c),1)
  }
  width/=rest.length
  return rest.map((id,j)=>{
    const begin=start+j*width
    let first=begin, paths=0
    const winners=new Set()
    for(let i=begin;i<begin+width;i++) {
      if(costs[i]<=k) { paths++; winners.add(letters[orders[n*i+n-1]]) }
      if(costs[i]<costs[first]) first=i
    }
    return {id,paths,min:costs[first],example:orderAt(data,first),winners:[...winners].sort()}
  })
}
export function demonstrate(job,order,k) {
  budget(k)
  const min=threshold(job,order)
  return {job,...complete(job,order,Math.max(k,min))}
}
const json=v=>JSON.stringify(v,null,2)+'\n'
export function downloads(job,data,k,order,info=scan(data,k)) {
  requireThat(validOrder(job.tie,order),'order')
  const example=demonstrate(job,order,k)
  return {
    'profile.txt':()=>format(job),
    'summary.json':()=>json({...info,replayOrder:order,replayMissing:example.k,outsideBudget:example.k>k,exampleNotes:provenance}),
    'replay.json':()=>json(example),
    'paths.csv':()=>{
      // At most nine letters and two nine-digit costs per row.
      const {live,frozen}=data, n=live.letters.length
      const bytes=new Uint8Array(64+32*live.costs.length)
      let pos=0
      function emit(s) {
        for(let j=0;j<s.length;j++)bytes[pos++]=s.charCodeAt(j)
      }
      emit('order,minimum,if_tails_ended,possible\n')
      for(let i=0;i<live.costs.length;i++) {
        const a=live.costs[i]
        for(let j=0;j<n;j++)bytes[pos++]=65+live.orders[i*n+j]
        bytes[pos++]=44
        emit(String(a))
        bytes[pos++]=44
        emit(String(frozen.costs[i]))
        bytes[pos++]=44
        bytes[pos++]=a<=k?49:48
        bytes[pos++]=10
      }
      requireThat(pos<=bytes.length,'capacity')
      return new TextDecoder().decode(bytes.subarray(0,pos))
    }
  }
}
