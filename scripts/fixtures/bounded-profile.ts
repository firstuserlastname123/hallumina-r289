// Opt-in disposable-runtime instrumentation. Inclusive nested timings; bounded
// rings and top slow calls only. Never records character names or game contents.
import fs from 'node:fs';
import {threadId} from 'node:worker_threads';
import {PerformanceObserver} from 'node:perf_hooks';
const output=process.env.HALLUMINA_PROFILE_OUTPUT;
type Row={count:number;totalMs:number;maxMs:number;values:number[]};
const rows=new Map<string,Row>();
let tick=0,depth=0,lastCycle=0;
const schedule={intervalCount:0,totalIntervalMs:0,maxIntervalMs:0,intervalsOver660ms:0,maxStartLagMs:0};
const slow:{name:string;tick:number;ms:number;cpuMs:number;depth:number;at:number;gcMs?:number}[]=[];
const gcSummary={count:0,totalMs:0,maxMs:0};
const recentGc:{at:number;ms:number;kind:number}[]=[];
export function profileBegin(name:string,nextTick?:number,scheduledAt?:number){if(nextTick!==undefined){tick=nextTick;const at=performance.now();if(lastCycle){const interval=at-lastCycle;schedule.intervalCount++;schedule.totalIntervalMs+=interval;schedule.maxIntervalMs=Math.max(schedule.maxIntervalMs,interval);if(interval>660)schedule.intervalsOver660ms++;}lastCycle=at;if(scheduledAt!==undefined)schedule.maxStartLagMs=Math.max(schedule.maxStartLagMs,Math.max(0,Date.now()-scheduledAt));}return {name,at:performance.now(),cpu:process.cpuUsage(),tick,depth:depth++};}
export function profileEnd(s:ReturnType<typeof profileBegin>){
 depth--;const ms=performance.now()-s.at,r=rows.get(s.name)??{count:0,totalMs:0,maxMs:0,values:[]};
 r.values[r.count%1024]=ms;r.count++;r.totalMs+=ms;r.maxMs=Math.max(r.maxMs,ms);rows.set(s.name,r);
 if(ms>=100){const cpu=process.cpuUsage(s.cpu);slow.push({name:s.name,tick:s.tick,ms,cpuMs:(cpu.user+cpu.system)/1000,depth:s.depth,at:s.at});slow.sort((a,b)=>b.ms-a.ms);if(slow.length>48)slow.length=48;}
}
const gc=new PerformanceObserver(list=>{for(const e of list.getEntries()){const d=e as unknown as {detail?:{kind:number};kind?:number};recentGc.push({at:e.startTime,ms:e.duration,kind:d.detail?.kind??d.kind??0});gcSummary.count++;gcSummary.totalMs+=e.duration;gcSummary.maxMs=Math.max(gcSummary.maxMs,e.duration);for(const call of slow)if(e.startTime<call.at+call.ms&&e.startTime+e.duration>call.at)call.gcMs=(call.gcMs??0)+e.duration;}if(recentGc.length>512)recentGc.splice(0,recentGc.length-512);});
gc.observe({entryTypes:['gc']});
function flush(){if(!output)return;const metrics=Object.fromEntries([...rows].map(([name,r])=>{const v=[...r.values].sort((a,b)=>a-b),p=(n:number)=>v[Math.max(0,Math.ceil(v.length*n)-1)]??0;return [name,{count:r.count,totalMs:r.totalMs,meanMs:r.totalMs/Math.max(1,r.count),maxMs:r.maxMs,p95WindowMs:p(.95),p99WindowMs:p(.99),window:v.length}];}));fs.writeFileSync(output+`.${process.pid}.${threadId}.json`,JSON.stringify({category:'bounded inclusive diagnostic timings; nested totals must not be added',pid:process.pid,threadId,tick,uptime:process.uptime(),schedule,metrics,slow,gcSummary,gc:recentGc,memory:process.memoryUsage()},null,2)+'\n',{mode:0o600});}
const timer=setInterval(flush,30000);timer.unref();process.on('exit',flush);

// Include real native save file operations, including login worker writes.
// Paths and contents are deliberately never captured. Exclude our own flush.
const syncFs=fs as unknown as Record<string,(...args:any[])=>any>;
for(const name of ['writeFileSync','renameSync','fsyncSync']){const original=syncFs[name];syncFs[name]=function(...args:any[]){if(output&&String(args[0]).startsWith(output))return original.apply(fs,args);const s=profileBegin('fs.'+name);try{return original.apply(fs,args);}finally{profileEnd(s);}};}
const asyncFs=fs.promises as unknown as Record<string,(...args:any[])=>Promise<any>>;
const write=asyncFs.writeFile;asyncFs.writeFile=async function(...args:any[]){const s=profileBegin('fs.promises.writeFile');try{return await write.apply(fs.promises,args);}finally{profileEnd(s);}};
