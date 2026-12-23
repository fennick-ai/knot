const K=require('../core.js');
let bad=0,tot=0,t=Date.now();
for(const id of ['3_1','4_1','5_1']) for(let seed=1;seed<=12;seed++){
 const S=K.scramble(K.catalogRope(id,64),seed,8,11,1200),st=K.stats(S);tot++;
 if(!st.id||!st.id.e||st.id.e.id!==id){bad++;console.log('BAD',id,seed,st.n,st.id&&st.id.name)}}
for(let seed=1;seed<=10;seed++){const S=K.scramble(K.circle(64,0.55,K.rng(seed)),seed,8,11,1200),st=K.stats(S);tot++;if(st.V && K.jonesKey(st.V)!==K.jonesKey({0:1})){bad++;console.log('BAD unknot',seed)}}
console.log('bad',bad,'/',tot,Date.now()-t,'ms');
