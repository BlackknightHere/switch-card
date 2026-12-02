'use strict';
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const C = require('./core.js');
const assets = new Set(['index.html','admin.html','style.css','community.css','config.js','core.js','words.js','lesson.js','accounts.js','ai.js','app.js','community.js']);
const type = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8'};
const modelPattern = /^[a-z0-9][a-z0-9.-]{0,75}$/i;
const tutor = 'เป็นครูภาษาอังกฤษสำหรับคนไทย ตอบเป็นภาษาไทยที่เข้าใจง่าย ยกตัวอย่างอังกฤษพร้อมคำแปล ช่วยแปล อธิบายไวยากรณ์ สนทนา แก้ประโยค สร้างแบบทดสอบ และแนะนำการทบทวนตามบริบท หากขอสร้างรายการคำศัพท์ให้คืน words ที่ตรวจสอบได้ เขียนภาษาอังกฤษลง word และภาษาไทยลง thai หากไม่ใช่รายการคำศัพท์ให้คืน words ว่าง แสดงแบบทดสอบและเฉลยใน text';
const string = {type:'string'};
const schema = {
  type:'object',required:['text','words'],
  properties:{text:string,words:{type:'array',items:{type:'object',required:['word','thai'],properties:Object.fromEntries(C.fields.map(key=>[key,string]))}}}
};
function send(response,status,content){
  response.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  response.end(JSON.stringify(content));
}
async function readBody(request){
  if (Number(request.headers['content-length'])>48000) throw Error('body too large');
  const chunks=[];
  let bytes=0;
  for await (const chunk of request) {
    bytes+=chunk.length;
    if(bytes>48000) throw Error('body too large');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
function createServer({
  key=process.env.GEMINI_API_KEY,
  models=(process.env.GEMINI_MODELS || 'gemini-3.8-flash').split(',').map(value=>value.trim()).filter(value=>modelPattern.test(value)),
  allowedOrigin=process.env.GEMINI_ALLOWED_ORIGIN || '',
  upstream=fetch
}={}){
  const recent=new Map();
  return http.createServer(async (request,response)=>{
    response.setHeader('X-Content-Type-Options','nosniff');
    const origin=request.headers.origin;
    const address=request.url?.split('?')[0];
    if(address==='/api/gemini'){
      response.setHeader('Vary','Origin');
      const localOrigin='http://'+request.headers.host;
      if (origin && origin!==localOrigin && origin!==allowedOrigin) return send(response,403,{error:'Origin denied'});
      if (origin && (origin===allowedOrigin || origin===localOrigin)) response.setHeader('Access-Control-Allow-Origin',origin);
      if (request.method==='OPTIONS') {
        response.writeHead(204,{'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type'});
        return response.end();
      }
      if (request.method!=='POST') return send(response,405,{error:'Method not allowed'});
      if (!key) return send(response,503,{error:'Gemini not configured'});
      if (!/^application\/json(?:;|$)/i.test(request.headers['content-type'] || '')) return send(response,415,{error:'Expected JSON'});
      const now=Date.now();
      for(const [ip,slot] of recent) if(now>slot.reset) recent.delete(ip);
      const ip=request.socket.remoteAddress;
      const slot=recent.get(ip) || {reset:now+60000,count:0};
      if (slot.count>=12) {
        response.setHeader('Retry-After','60');
        return send(response,429,{error:'Too many requests'});
      }
      recent.set(ip,slot);
      slot.count++;
      let body;
      try { body=await readBody(request); } catch { return send(response,400,{error:'Invalid request'}); }
      const model=body?.model || models[0];
      if (!models.includes(model) || !['chat','explain'].includes(body?.kind) || typeof body.message!=='string' || !body.message.trim() || body.message.length>1500) return send(response,400,{error:'Invalid request'});
      const word=C.generated([body.context?.word])[0];
      if (word) delete word.note;
      const weak=Array.isArray(body.context?.study?.weak)?body.context.study.weak.filter(w=>typeof w==='string').slice(0,8).map(w=>w.slice(0,100)):[];
      const history=Array.isArray(body.history)?body.history.slice(-8).filter(m=>['user','model'].includes(m?.role) && typeof m.text==='string').map(m=>({role:m.role,parts:[{text:m.text.slice(0,1500)}]})):[];
      const contents=[...history,{role:'user',parts:[{text:'คำขอ '+body.kind+'\n'+body.message+'\nข้อมูลประกอบ (ใช้เมื่อเกี่ยวข้อง) '+JSON.stringify({word,weak})}]}];
      try {
        const result=await upstream('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{
          method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},
          signal:AbortSignal.timeout(12000),
          body:JSON.stringify({systemInstruction:{parts:[{text:tutor}]},contents,generationConfig:{responseMimeType:'application/json',responseJsonSchema:schema,maxOutputTokens:3600}})
        });
        if (!result.ok) return send(response,result.status===429?429:502,{error:'Gemini unavailable'});
        const payload=await result.json();
        const raw=payload.candidates?.[0]?.content?.parts?.filter(part=>!part.thought).map(part=>part.text || '').join('');
        const object=JSON.parse(raw);
        if (typeof object.text!=='string' || !object.text.trim() || object.text.length>16000) return send(response,502,{error:'Invalid AI response'});
        return send(response,200,{text:object.text,words:C.generated(object.words)});
      } catch { return send(response,502,{error:'Gemini unavailable'}); }
    }
    if (!['GET','HEAD'].includes(request.method)) return send(response,405,{error:'Method not allowed'});
    if (address==='/admin/') {
      response.writeHead(302,{Location:'/admin'});
      return response.end();
    }
    const asset=address==='/' || address==='/admin'?'index.html':address?.slice(1);
    if (!assets.has(asset)) return send(response,404,{error:'Not found'});
    try {
      const file=await fs.readFile(path.join(__dirname,asset));
      response.writeHead(200,{'Content-Type':type[path.extname(asset)],'Cache-Control':'no-cache'});
      response.end(request.method==='HEAD'?undefined:file);
    } catch { send(response,404,{error:'Not found'}); }
  });
}
if(require.main===module){
  const port=Number(process.env.PORT || 8080);
  createServer().listen(port,'127.0.0.1',()=>console.log('Smart Vocabulary: http://localhost:'+port));
}
module.exports={createServer};
