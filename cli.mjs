import {writeFileSync,mkdirSync,openSync,closeSync,fstatSync,readSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {parse,complete,validate} from './engine.mjs'
import {readNumber,build,scan,branches,downloads} from './io.mjs'

function read(path) {
  const fd=openSync(path,'r')
  try {
    const stat=fstatSync(fd)
    if(!stat.isFile() || stat.size>16384) throw Error('profile file must be at most 16 KiB')
    const buf=Buffer.alloc(16385)
    const n=readSync(fd,buf)
    if(n!==stat.size) throw Error('profile changed while reading')
    return parse(buf.subarray(0,n).toString('utf8'))
  } finally {closeSync(fd)}
}
function main([cmd,path,amount,order,dir,...extra]) {
  if(cmd==='demo' && path===undefined) {
    const job=read(new URL('examples/club.txt',import.meta.url))
    return {...scan(build(job),4),replay:complete(job,'EBDCA',4).rounds}
  }
  const allow=extra.length===1 && extra[0]==='--hypothetical' && dir && ['export','check'].includes(cmd)
  if((!extra.length||allow) && amount!==undefined) {
    const k=readNumber(amount), job=read(path)
    if(cmd==='scan' && dir===undefined) {
      const data=build(job)
      const result=scan(data,k)
      if(order!==undefined) {
        const next=branches(data.live,order,k)
        const winners=[...new Set(next.flatMap(x=>x.winners))].sort()
        result.conditioned={prefix:order,paths:next.reduce((a,x)=>a+x.paths,0),winners,next}
      }
      return result
    }
    if(cmd==='show' && order && dir===undefined) return {job,...complete(job,order,k)}
    if((cmd==='export'||cmd==='check') && dir) {
      const files=downloads(job,build(job),k,order)
      const replay=JSON.parse(files['replay.json']())
      if(!allow && replay.k!==k) throw Error('unreachable')
      if(cmd==='export') mkdirSync(dir)
      else if (readdirSync(dir).length!==Object.keys(files).length) throw Error('file count')
      for(const [file,render] of Object.entries(files)) {
        const data=Buffer.from(render()), dest=join(dir,file)
        if(cmd==='export') writeFileSync(dest,data,{flag:'wx'})
        else {
          const fd=openSync(dest,'r')
          try {
            const stat=fstatSync(fd)
            if(!stat.isFile() || stat.size!==data.length) throw Error('size '+file)
            const tmp=Buffer.alloc(data.length)
            if(readSync(fd,tmp)!==tmp.length || !tmp.equals(data)) throw Error('content '+file)
          } finally {closeSync(fd)}
        }
      }
      return {cmd,known:validate(job),missing:k,order,replayMissing:replay.k,outsideBudget:replay.k>k,files:Object.keys(files)}
    }
  }
  throw Error('node cli.mjs demo | scan FILE K [PREFIX] | show FILE K ORDER | export FILE K ORDER NEW_DIR [--hypothetical] | check FILE K ORDER DIR [--hypothetical]')
}
try { console.log(JSON.stringify(main(process.argv.slice(2)),null,2)) }
catch(err) { console.error(err.code||err.message); process.exitCode=1 }
