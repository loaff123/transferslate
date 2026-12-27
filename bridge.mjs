import {readFileSync} from 'node:fs'
import {threshold} from './engine.mjs'
const queries=JSON.parse(readFileSync(0,'utf8'))
console.log(JSON.stringify(queries.map(({job,order})=>threshold(job,order))))
