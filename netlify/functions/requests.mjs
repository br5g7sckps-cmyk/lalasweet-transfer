const reply=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const fail=(m,s)=>new Response(m,{status:s,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});
const txt=(x,max=300)=>typeof x==='string'&&x.length<=max;
const pos=x=>Number.isSafeInteger(x)&&x>0;
export function clean(q){
 if(!q||!txt(q.id,100)||!q.id||!txt(q.basis)||!txt(q.createdAt,100)||!Number.isFinite(Date.parse(q.createdAt))||q.status!=='요청 확정'||!Array.isArray(q.trucks)||!q.trucks.length||q.trucks.length>100)throw Error('요청 형식 오류');
 const seen=new Set();const trucks=q.trucks.map(t=>{if(!pos(t.no)||seen.has(t.no)||!pos(t.total)||t.total>16||t.dir!=='이천 → 곤지암'||!Array.isArray(t.items)||!t.items.length||t.items.length>16)throw Error('차량 검증 실패');seen.add(t.no);const items=t.items.map(i=>{if(!['code','name','key','date','expiry'].every(k=>txt(i[k]))||!i.code||!i.name||!i.key||!pos(i.box)||!pos(i.plt)||!pos(i.pack)||Math.ceil(i.box/i.pack)!==i.plt||!pos(i.rank)||i.rank>4)throw Error('상품 검증 실패');const {code,name,key,date,expiry,box,plt,pack,rank}=i;return {code,name,key,date,expiry,box,plt,pack,rank}});if(items.reduce((n,i)=>n+i.plt,0)!==t.total)throw Error('PLT 합계 불일치');return {no:t.no,dir:t.dir,total:t.total,items}});
 return {id:q.id,basis:q.basis,createdAt:q.createdAt,status:q.status,trucks};
}
export default async function handler(req,context){
 const allowed=(process.env.APPROVED_EGRESS_IPS||'').split(',').map(s=>s.trim()).filter(Boolean);
 if(!allowed.length||!context?.ip||!allowed.includes(context.ip))return fail('승인된 사내 접속 환경이 아닙니다.',403);
 const role=req.headers.get('X-Center');if(!['g','i'].includes(role))return fail('사용 센터를 선택하세요.',400);
 const path=new URL(req.url).pathname.replace(/^\/(?:api|\.netlify\/functions\/requests)\//,'');
 if(req.method==='GET'&&path==='session')return reply({role});
 let action,payload={};
 try{if(req.method==='GET'&&path==='requests')action='list';else if(req.method==='POST'&&['requests','requests/status'].includes(path)){if(req.headers.get('origin')!==new URL(req.url).origin)return fail('동일 사이트에서 요청하세요.',403);const raw=await req.text();if(raw.length>1000000)return fail('요청 크기 초과',413);const q=JSON.parse(raw);if(path==='requests'){action='create';payload=clean(q)}else{action='status';if(!txt(q.id,100)||!['작업 확인','취소','배차 완료'].includes(q.status))throw Error('상태 형식 오류');payload={id:q.id,status:q.status}}}else return fail('지원하지 않는 요청',404)}catch(e){return fail(e.message,400)}
 const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!url||!key)return fail('공용 DB 미설정',503);
 try{const r=await fetch(url.replace(/\/$/,'')+'/rest/v1/rpc/lala_request_op',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({action,payload,center:role})});if(!r.ok)return fail(r.status===409?'동일 요청 또는 상태 충돌 · 새로고침하세요.':'공용 DB 처리 실패',r.status===409?409:502);return reply(await r.json())}catch{return fail('공용 DB 연결 실패',502)}
}
