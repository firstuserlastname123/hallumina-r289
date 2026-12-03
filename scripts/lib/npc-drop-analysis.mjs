// Restricted RuneScript source analysis. No game execution or source rewriting.
// Lexing recognizes comments/strings; the parser preserves ordered control flow.
import assert from 'node:assert/strict';
export function tokens(source) {
 const out=[];let i=0;
 while(i<source.length){const tail=source.slice(i);let m;
  if((m=/^\s+/.exec(tail))){i+=m[0].length;continue;}
  if(tail.startsWith('//')){const end=source.indexOf('\n',i);i=end<0?source.length:end;continue;}
  if(tail.startsWith('/*')){const end=source.indexOf('*/',i+2);assert(end>=0,'unterminated_comment');i=end+2;continue;}
  if((m=/^"(?:\\.|[^"\\])*"/.exec(tail))||(m=/^(?:[$%^]?[a-zA-Z_0-9][a-zA-Z_0-9:]*|>=|<=|!=|==|[\s\S])/.exec(tail))){out.push(m[0]);i+=m[0].length;}else throw Error('unlexable');
 }return out;
}
export class Parser {
 constructor(input){this.t=Array.isArray(input)?input:tokens(input);this.i=0;}
 peek(){return this.t[this.i];} take(value){const t=this.t[this.i++];if(value!==undefined)assert.equal(t,value,'syntax_expected_'+value);return t;}
 list(end=')'){const out=[];if(this.peek()===end){this.take();return out;}do{out.push(this.expr());if(this.peek()!==',')break;this.take();}while(true);this.take(end);return out;}
 expr(min=0){let first=this.take(),e;
  if(first==='('){e=this.expr();this.take(')');}
  else if(first==='-'){e={op:'neg',args:[this.expr(9)]};}
  else if(first==='~'){const name=this.take();e={call:name,args:this.peek()==='('?(this.take(),this.list()):[],proc:true};}
  else if(this.peek()==='('){this.take();e={call:first,args:this.list()};}
  else e={value:first};
  const ranks={'|':1,'&':2,'=':3,'!':3,'!=':3,'==':3,'<':3,'>':3,'<=':3,'>=':3,'+':4,'-':4,'*':5,'/':5};
  while((ranks[this.peek()]??-1)>=min){const op=this.take(),right=this.expr(ranks[op]+1);e={op,args:[e,right]};}return e;
 }
 statement(){const start=this.i,t=this.peek();
  if(t==='{'){this.take();const body=[];while(this.peek()!=='}'){assert(this.peek()!==undefined,'unclosed_block');body.push(this.statement());}this.take();return {kind:'block',body,site:start};}
  if(t==='if'){this.take();this.take('(');const test=this.expr();this.take(')');const yes=this.statement();let no;if(this.peek()==='else'){this.take();no=this.statement();}return {kind:'if',test,yes,no,site:start};}
  if(t?.startsWith('switch_')){this.take();this.take('(');const test=this.expr();this.take(')');this.take('{');const cases=[];while(this.peek()!=='}'){this.take('case');const value=this.take()==='default'?null:this.t[this.i-1];this.take(':');const body=[];while(this.peek()!=='case'&&this.peek()!=='}')body.push(this.statement());cases.push({value,body});}this.take();return {kind:'switch',test,cases,site:start};}
  if(t==='while'){this.take();this.take('(');const test=this.expr();this.take(')');return {kind:'unsupported',test,body:[this.statement()],site:start};}
  if(t==='@'){this.take();const name=this.take();const args=this.peek()==='('?(this.take(),this.list()):[];this.take(';');return {kind:'jump',name,args,site:start};}
  if(t==='return'){this.take();const args=this.peek()==='('?(this.take(),this.list()):[];this.take(';');return {kind:'return',args,site:start};}
  let declared=false;if(t?.startsWith('def_')){this.take();declared=true;}
  const left=this.expr(4); // assignment is a statement, comparisons stay in conditions
  if(this.peek()==='='){this.take();const right=this.expr();this.take(';');return {kind:'assign',left,right,site:start};}
  this.take(';');return {kind:declared?'declare':'expr',expr:left,site:start};
 }
 parse(){const body=[];while(this.i<this.t.length)body.push(this.statement());return body;}
}
export const expressionText=e=>e?.value??(e?.call?(e.proc?'~':'')+e.call+'('+e.args.map(expressionText).join(',')+')':e?.op==='neg'?'-'+expressionText(e.args[0]):'('+e.args.map(expressionText).join(' '+e?.op+' ')+')');
export function sections(source,file){
 // Header discovery operates on comment-free tokens, not probability patterns.
 const ts=tokens(source),out=[];let i=0;
 while(i<ts.length){if(ts[i]!=='['){i++;continue;}const trigger=ts[i+1];if(ts[i+2]!==','){i++;continue;}let j=i+3;while(j<ts.length&&ts[j]!==']')j++;const name=ts.slice(i+3,j).join('');j++;
  const parameters=[];
  for(let n=0;n<2&&ts[j]==='(';n++){let depth=1,k=j+1;while(k<ts.length&&depth){if(ts[k]==='(')depth++;if(ts[k]===')')depth--;k++;}if(n===0)for(const token of ts.slice(j+1,k-1))if(token.startsWith('$'))parameters.push(token);j=k;}
  let k=j;while(k<ts.length&&ts[k]!=='[')k++;
  const bodyTokens=ts.slice(j,k);let body,error;try{body=new Parser(bodyTokens).parse();}catch(e){error=e.message;}
  out.push({trigger,name,file,parameters,tokens:bodyTokens,body,error});i=k;
 }return out;
}
const scalar=v=>[{value:v,p:1,conditions:[]}];
const unknown=text=>scalar({unknown:text});
const isUnknown=v=>v&&typeof v==='object'&&'unknown'in v;
export class Analyzer {
 constructor(scripts,constants,items){this.scripts=scripts;this.constants=constants;this.items=items;this.unresolved=new Set();this.unsafeSources=new Set();this.emissions=[];this.stack=[];this.helperCache=new Map();this.resolvedHelpers=new Set();this.usedResolvedHelpers=new Set();}
 note(s,reason){if(reason.startsWith('unsupported_statement:')||['unsupported_loop','unknown_switch','external_assignment'].includes(reason))this.unsafeSources.add(s.file+':'+s.trigger+','+s.name);this.unresolved.add(s.file+' ['+s.trigger+','+s.name+']: '+reason);}
 value(e,state,ctx){
  if(!e)return unknown('missing_expression');
  if(e.value!==undefined){const v=e.value;if(/^\d+$/.test(v))return scalar(Number(v));if(v.startsWith('"'))return scalar(v.slice(1,-1));if(v==='true')return scalar(1);if(v==='false')return scalar(0);if(v==='npc_findhero')return scalar(1);if(v==='map_members')return scalar(ctx.members?1:0);if(v==='npc_type')return scalar(ctx.npc.name);if(v==='npc_category')return scalar(ctx.npc.category??'null');if(v==='npc_name')return scalar(ctx.npc.displayName);if(v.startsWith('$'))return state.env[v]??unknown(v);if(v.startsWith('%'))return unknown(v);if(v.startsWith('^'))return scalar(this.constants.get(v.slice(1))??{unknown:v});return scalar(v);}
  if(e.op){let values=[{args:[],p:1,conditions:[]}];for(const arg of e.args){values=values.flatMap(v=>this.value(arg,state,ctx).map(a=>({args:[...v.args,a.value],p:v.p*a.p,conditions:[...v.conditions,...a.conditions]})));}return values.map(v=>{let [a,b]=v.args,result;const text=expressionText(e);if(e.op==='&'&&(!isUnknown(a)&&!a||!isUnknown(b)&&!b))result=0;else if(e.op==='|'&&(!isUnknown(a)&&a||!isUnknown(b)&&b))result=1;else if(isUnknown(a)||isUnknown(b))result={unknown:text};else switch(e.op){case 'neg':result=-a;break;case '|':result=Number(Boolean(a)||Boolean(b));break;case '&':result=Number(Boolean(a)&&Boolean(b));break;case '=':case '==':result=Number(a===b);break;case '!':case '!=':result=Number(a!==b);break;case '<':result=Number(a<b);break;case '>':result=Number(a>b);break;case '<=':result=Number(a<=b);break;case '>=':result=Number(a>=b);break;case '+':result=a+b;break;case '-':result=a-b;break;case '*':result=a*b;break;case '/':result=Math.trunc(a/b);break;}return {...v,value:result};});}
  const name=e.call;
  if(name==='npc_param'&&e.args[0]?.value==='death_drop')return scalar(ctx.npc.deathDrop);
  if(name==='random'||name==='randominc'){
   const n=this.value(e.args[0],state,ctx);if(n.length!==1||!Number.isInteger(n[0].value))return unknown(expressionText(e));const total=n[0].value+(name==='randominc'?1:0);if(total<1||total>512)return unknown(expressionText(e));return Array.from({length:total},(_,value)=>({value,p:1/total,conditions:[]}));
  }
  if(name==='random_range'&&e.proc){const a=this.value(e.args[0],state,ctx)[0].value,b=this.value(e.args[1],state,ctx)[0].value;if(Number.isInteger(a)&&Number.isInteger(b)&&b>=a&&b-a<=512)return Array.from({length:b-a+1},(_,i)=>({value:a+i,p:1/(b-a+1),conditions:[]}));}
  if(name==='compare'){const a=this.value(e.args[0],state,ctx)[0].value,b=this.value(e.args[1],state,ctx)[0].value;if(!isUnknown(a)&&!isUnknown(b))return scalar(a===b?0:1);}
  if(name==='calc')return this.value(e.args[0],state,ctx);
  if(e.proc){
   const proc=this.scripts.get('proc,'+name);if(!proc||!proc.body||this.stack.includes(name)||this.stack.length>8){if(proc)this.note(proc,'unresolved_return');return unknown(expressionText(e));}
   // Only pure, structured item/quantity helpers are executed for exact rates.
   if(!['randomherb','randomjunk','random_range','megararetable','ultrarare_getitem','randomjewel'].includes(name)){this.note(proc,'unsupported_return_procedure');return unknown(expressionText(e));}
   const key=name+':'+ctx.members;
   if(this.helperCache.has(key)){if(this.resolvedHelpers.has(name))this.usedResolvedHelpers.add(name);return this.helperCache.get(key);}
   this.stack.push(name);const output=this.run(proc,[{env:{},p:1,conditions:[]}],ctx,true).filter(s=>s.returned).map(s=>({value:s.returned,p:s.p,conditions:s.conditions}));this.stack.pop();
   if(output.length&&Math.abs(output.reduce((n,v)=>n+v.p,0)-1)<1e-10&&output.every(v=>v.conditions.length===0&&Array.isArray(v.value)&&v.value.length===2&&typeof v.value[0]==='string'&&this.items.has(v.value[0])&&Number.isInteger(v.value[1]))){this.resolvedHelpers.add(name);this.usedResolvedHelpers.add(name);}
   this.helperCache.set(key,output.length?output:unknown(expressionText(e)));return this.helperCache.get(key);
  }
  return unknown(expressionText(e));
 }
 args(args,s,ctx){let values=[{value:[],p:1,conditions:[]}];for(const e of args)values=values.flatMap(v=>this.value(e,s,ctx).map(a=>({value:[...v.value,...(Array.isArray(a.value)?a.value:[a.value])],p:v.p*a.p,conditions:[...v.conditions,...a.conditions]})));return values;}
 run(script,states,ctx,returnMode=false){if(!script.body){this.note(script,'parse: '+script.error);return states;}if(this.stack.length>10){this.note(script,'recursion_limit');return states;}return this.block(script.body,states,ctx,script,returnMode);}
 block(body,states,ctx,script,returnMode){for(const node of body){const next=[];for(const s of states){if(s.done){next.push(s);continue;}next.push(...this.node(node,s,ctx,script,returnMode));}states=next;if(states.length>4096)throw Error('analysis_state_budget');}return states;}
 node(n,s,ctx,script,returnMode){
  if(n.kind==='block')return this.block(n.body,[s],ctx,script,returnMode);
  if(n.kind==='if'){const result=[];for(const v of this.value(n.test,s,ctx)){const base={...s,p:s.p*v.p,conditions:[...s.conditions,...v.conditions]};if(isUnknown(v.value)){const test=expressionText(n.test);for(const [yes,branch]of [[true,n.yes],[false,n.no]]){const st={...base,conditions:[...base.conditions,yes?test:'!'+test]};result.push(...(branch?this.node(branch,st,ctx,script,returnMode):[st]));}}else{const branch=v.value?n.yes:n.no;result.push(...(branch?this.node(branch,base,ctx,script,returnMode):[base]));}}return result;}
  if(n.kind==='switch'){return this.value(n.test,s,ctx).flatMap(v=>{if(isUnknown(v.value)){this.note(script,'unknown_switch');return [s];}const branch=n.cases.find(c=>c.value===String(v.value))??n.cases.find(c=>c.value===null);return branch?this.block(branch.body,[{...s,p:s.p*v.p}],ctx,script,returnMode):[s];});}
  if(n.kind==='assign'){const key=n.left.value;if(!key?.startsWith('$')){this.note(script,'external_assignment');return [s];}return [{...s,env:{...s.env,[key]:this.value(n.right,s,ctx)}}].flatMap(st=>st.env[key].map(v=>({...st,p:st.p*v.p,conditions:[...st.conditions,...v.conditions],env:{...st.env,[key]:scalar(v.value)}})));}
  if(n.kind==='declare'){if(n.expr.value?.startsWith('$'))return [{...s,env:{...s.env,[n.expr.value]:scalar(0)}}];return [s];}
  if(n.kind==='return')return this.args(n.args,s,ctx).map(v=>({...s,p:s.p*v.p,conditions:[...s.conditions,...v.conditions],done:true,returned:v.value}));
  if(n.kind==='jump'){const target=this.scripts.get('label,'+n.name);if(!target){this.note(script,'missing_label:'+n.name);return [{...s,done:true}];}if(this.stack.includes('label:'+n.name)){this.note(script,'recursive_label');return [{...s,done:true}];}this.stack.push('label:'+n.name);const out=this.run(target,[s],ctx,returnMode);this.stack.pop();return out.map(st=>({...st,done:true}));}
  if(n.kind==='unsupported'){this.note(script,'unsupported_loop');return [s];}
  const e=n.expr;
  if(e?.call==='obj_add'){
   if(returnMode){this.note(script,'side_effect_in_return_helper');return [s];}
   for(const v of this.args(e.args,s,ctx)){
    const [,item,quantity]=v.value;
    if(typeof item!=='string'||!this.items.has(item)||!Number.isInteger(quantity)||quantity<1){this.note(script,'unresolved_obj_add:'+expressionText(e));continue;}
    if(this.items.get(item).members&&!ctx.members)continue;
    this.emissions.push({item,quantity,p:s.p*v.p,conditions:[...s.conditions,...v.conditions],file:script.file,entryPoint:script.trigger+','+script.name,site:n.site,members:ctx.members});
   }return [s];
  }
  const call=e?.call==='gosub'?e.args[0]?.value:e?.proc?e.call:null;
  if(call){if(call==='npc_death')return [s];const proc=this.scripts.get('proc,'+call);if(!proc){this.note(script,'missing_proc:'+call);return [s];}if(this.stack.includes(call)||this.stack.length>=8||!proc.body){this.note(proc,'unresolved_side_effect_procedure');return [s];}this.stack.push(call);try{let env={};for(let i=0;i<proc.parameters.length;i++)env[proc.parameters[i]]=this.value((e.call==='gosub'?e.args.slice(1):e.args)[i],s,ctx);this.run(proc,[{env,p:s.p,conditions:[...s.conditions]}],ctx,returnMode);}finally{this.stack.pop();}return [s];}
  if(e?.value&&['npc_del','npc_arrivedelay','if_close'].includes(e.value))return [s];
  if(e?.call&&['session_log','npc_anim','npc_delay','npc_walk','npc_setmode'].includes(e.call))return [s];
  this.note(script,'unsupported_statement:'+expressionText(e));return [s];
 }
}
