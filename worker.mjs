import {build} from './io.mjs'
self.onmessage=({data:{job,request}})=>{
  const result=build(job)
  const buffers=[result.live,result.frozen].flatMap(a=>[a.costs.buffer,a.orders.buffer])
  self.postMessage({request,result},[...new Set(buffers)])
}
