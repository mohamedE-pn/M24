const MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
function getKeys(){const keys=[];for(let i=1;i<=15;i++){const k=process.env['GEMINI_API_KEY_'+i];if(k&&k.trim())keys.push(k.trim())}if(process.env.GEMINI_API_KEY)keys.unshift(process.env.GEMINI_API_KEY.trim());return keys}
let preferred=0,cursor=0;
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({error:'استخدم POST'});
 let body;try{body=typeof req.body==='string'?JSON.parse(req.body||'{}'):(req.body||{})}catch{return res.status(400).json({error:'JSON غير صالح'})}
 const prompt=String(body.prompt||'').slice(0,60000);
 if(!prompt)return res.status(400).json({error:'الطلب فارغ'});
 const keys=getKeys();if(!keys.length)return res.status(503).json({error:'no_keys',message:'لم يتم ضبط مفاتيح Gemini على Vercel.'});
 const gen={temperature:body.json?0.3:0.7,maxOutputTokens:Math.min(Number(body.maxTokens)||8192,8192)};
 if(body.json)gen.responseMimeType='application/json';
 const payload=JSON.stringify({contents:[{role:'user',parts:[{text:prompt}]}],generationConfig:gen});
 const endpoints=[k=>({url:`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,headers:{'Content-Type':'application/json','x-goog-api-key':k}}),k=>({url:`https://aiplatform.googleapis.com/v1/publishers/google/models/${MODEL}:generateContent?key=${encodeURIComponent(k)}`,headers:{'Content-Type':'application/json'}})];
 const order=preferred===1?[1,0]:[0,1],start=cursor++%keys.length;let lastStatus=0,authFailures=0;
 for(let n=0;n<keys.length;n++){const key=keys[(start+n)%keys.length];let authOnly=true;for(const ei of order){try{const e=endpoints[ei](key);const r=await fetch(e.url,{method:'POST',headers:e.headers,body:payload});lastStatus=r.status;if(r.ok){const j=await r.json();const out=(j.candidates?.[0]?.content?.parts||[]).map(p=>p.text||'').join('');if(out){preferred=ei;return res.status(200).json({text:out})}authOnly=false;break}if(r.status===429||r.status>=500){authOnly=false;break}}catch{authOnly=false;break}}if(authOnly)authFailures++}
 const message=authFailures===keys.length?'كل مفاتيح Gemini مرفوضة.':lastStatus===429?'تم تجاوز حد الاستخدام مؤقتًا.':'تعذّر الاتصال بخدمة Gemini.';
 return res.status(502).json({error:'upstream',message});
};