global.window=global;require('../baked.js');
const K=require('../core.js');
for(const id of process.argv.slice(2)){
 const B=BAKED[id];const ctrl=B.c.map(p=>({x:p[0],y:p[1],z:p[2]}));
 let S=K.state(ctrl,K.params(ctrl.length,B.len));const t=Date.now();let steps=0,fails=0;
 while(S.info.cr.length>0&&Date.now()-t<40000){
  const g=K.suggest(S,6000);
  if(!g){fails++;if(fails>3)break;continue;}
  if(g.mode===1)K.lift(S,g.idx,1);else if(g.mode===2)K.lift(S,g.idx,-1);
  K.dragTo(S,g.idx,g.tx,g.ty,S.prm,0.01);steps++;
 }
 const st=K.stats(S);
 require('fs').writeFileSync('/tmp/end_'+id+'.json',JSON.stringify({c:S.ctrl,len:S.prm.L0*S.ctrl.length}));
 console.log(id,'start',B.n,'-> end',S.info.cr.length,'in',steps,'moves',Date.now()-t,'ms',st.id&&st.id.name);
}
