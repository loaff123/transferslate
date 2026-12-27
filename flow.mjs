// A band's thickness is constant per vote across all rounds.
// Blank vertical space keeps even zero-count options readable.
const palette=['#00675c','#9b441b','#3757a2','#714386','#8a303b','#00657f','#596324','#65432b','#535568','#626f70']
export const tone=x=>palette[x==='×'?9:x.charCodeAt(0)-65]
export function chart(w,zh,small=false){
  const n=w.order.length, columns=w.rounds.length
  const total=w.ballots.reduce((a,b)=>a+b.count,0)
  const big=total>=100000
  const compact=small && total<1000
  const step=big?186:compact?68:148
  const width=Math.max((columns-1)*step+(big?160:compact?62:112),compact?266:290)
  const gap=27, margin=38
  const scale=182/total
  const height=margin+182+(n+1)*gap+45
  const title=zh?'逐轮得票与转移':'Tallies and transfers by round'
  const labels=[],lines=[],blocks=[]
  const rounds=w.rounds.map(({tally,exhausted,out},j)=>{
    const x=columns===1?width/2:(width-(columns-1)*step)/2+j*step
    const votes=tally.map((count,i)=>({id:String.fromCharCode(65+i),count})).filter(v=>v.count!==null)
    if(exhausted) votes.push({id:'×',count:exhausted})
    let y=margin+(n+2-votes.length)*gap/2
    labels.push('<text x="'+x+'" y="20">'+(zh?'第 '+(j+1)+' 轮':(compact?'R':'Round ')+(j+1))+'</text>')
    const nodes=new Map()
    for(const {id,count} of votes){
      const h=scale*count
      const marker=id===out?' ↓':''
      const cy=y+h/2
      nodes.set(id,{id,x,y,count,h})
      blocks.push(`<rect x="${x-6}" y="${y}" width="12" height="${h}" fill="${tone(id)}"/>`)
      const name=id+' '+count+marker
      labels.push(`<text x="${x}" y="${cy+5}" fill="${tone(id)}" stroke="#fff" stroke-width="5" stroke-linejoin="round" paint-order="stroke">${name}</text>`)
      y+=h+gap
    }
    return nodes
  })
  for(let j=1;j<columns;j++){
    const prev=rounds[j-1], next=rounds[j]
    const loser=prev.get(w.rounds[j-1].out)
    let sent=0
    for(const [id,b] of next){
      const a=prev.get(id)
      const carry=a?.count??0
      const moved=b.count-carry
      if(carry)lines.push(ribbon(a,b,0,0,carry,false))
      if(moved)lines.push(ribbon(loser,b,sent,carry,moved,true))
      sent+=moved
    }
    if(sent!==loser.count)throw Error('flow')
  }
  function ribbon(a,b,from,to,count,transfer){
    const l=a.x+6, r=b.x-6, mid=(l+r)/2
    const y=a.y+from*scale,z=b.y+to*scale,h=count*scale
    return `<path d="M${l} ${y} C${mid} ${y} ${mid} ${z} ${r} ${z} v${h} C${mid} ${z+h} ${mid} ${y+h} ${l} ${y+h}Z" fill="${tone(a.id)}" opacity="${transfer?0.73:0.21}"><title>${a.id} → ${b.id} · ${count}</title></path>`
  }
  const result=(zh?'胜出 ':'Winner ')+w.order.at(-1)+(zh?' · 未报票数 ':' · Missing ')+w.k
  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${title}" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="min-width:${width}px;max-width:${Math.ceil(width*1.32)}px;margin:auto;height:auto"><title>${title}</title><rect width="100%" height="100%" fill="#fff"/>${lines.join('')}${blocks.join('')}<g fill="#263d43" font-family="system-ui,sans-serif" font-size="${compact?12:14}" font-weight="650" text-anchor="middle">${labels.join('')}<text x="${width/2}" y="${height-27}">${result}</text><text x="${width/2}" y="${height-7}" font-size="12">${zh?'构造情景 · 非官方结果':'Hypothetical count · Unofficial'}</text></g></svg>`
}
