'use strict';
const VocabAI = (() => {
  const config=window.SMART_VOCAB_CONFIG || {};
  const explanation=word=>{
    const extra=word.word.toLowerCase()==='breadth' ? '\nThe course covers a great breadth of topics. — หลักสูตรนี้ครอบคลุมหัวข้อหลากหลาย\nMeasure the breadth of the table. — วัดความกว้างของโต๊ะ\nBreadth ใช้กับความกว้างและขอบเขต ส่วน breath หมายถึงลมหายใจ' : '';
    return word.word+' — '+word.thai+'\nประเภทคำ: '+(word.pos || 'ยังไม่มีข้อมูล')+'\nคำอ่าน: '+(word.pron || 'กดไอคอนลำโพงเพื่อฟัง')+(word.example?'\nตัวอย่าง: '+word.example+'\n'+word.exampleThai:'')+extra+(word.syn?'\nคำพ้อง: '+word.syn:'')+(word.ant?'\nคำตรงข้าม: '+word.ant:'')+'\nลองจำจากประโยค แล้วพูดประโยคสั้น ๆ ที่เกี่ยวกับตัวเอง';
  };
  function demo(kind,message,context,words) {
    const C=VocabCore;
    const query=C.normalize(message);
    if (kind==='explain' && context?.word) return {text:explanation(context.word)};
    const matchingCategory=[...new Set(words.map(w=>w.category))].find(cat=>query.includes(C.normalize(cat)));
    const category=matchingCategory || (/อาหาร|food/.test(query)?'อาหารและเครื่องดื่ม':/เที่ยว|travel/.test(query)?'การเดินทาง':'');
    const target=category?words.filter(w=>w.category===category):words;
    if (/แบบทดสอบ|quiz/.test(query)) {
      const batch=C.shuffle(target).slice(0,5);
      return {text:'ฝึกแปลคำเหล่านี้เป็นภาษาไทย แล้วตรวจคำตอบด้านล่าง\n\n'+batch.map((w,i)=>(i+1)+'. '+w.word).join('\n')+'\n\nเฉลย\n'+batch.map((w,i)=>(i+1)+'. '+w.thai).join('\n')};
    }
    if (/สุ่ม|สร้างคำศัพท์|รายการคำศัพท์|คำศัพท์.*\d|แนะนำคำศัพท์/.test(query)) {
      const amount=Math.max(1,Math.min(20,Number(query.match(/\d+/)?.[0] || 10)));
      const weak=context?.study?.weak || [];
      const pool=/ทบทวน|จุดอ่อน/.test(query)?[...new Set([...words.filter(w=>weak.includes(w.word)),...target])]:C.shuffle(target);
      const vocabulary=pool.slice(0,amount);
      return {text:'ลองอ่านคำและความหมายชุดนี้',words:vocabulary};
    }
    if (/grammar|ไวยากรณ์/.test(query)) return {text:'ฝึก Present Simple สำหรับกิจวัตร\nI/You/We/They + กริยารูปเดิม: I study every day. (ฉันเรียนทุกวัน)\nHe/She/It + กริยาเติม -s หรือ -es: She studies every day. (เธอเรียนทุกวัน)\nลองเติมคำ: He ___ (read) before bed. คำตอบคือ reads'};
    if (/สนทนา/.test(query)) return {text:'Let’s practice! What do you usually do on weekends?\nลองตอบด้วย “I usually…” แล้วตามด้วยกิจกรรม เช่น I usually read a book.'};
    if (/เทคนิค|วิธีจำ/.test(query)) return {text:'อ่านคำและประโยคออกเสียง จากนั้นปิดคำแปลแล้วลองนึกความหมาย ทบทวนคำเดิมอีกครั้งในวันถัดไป'};
    if (/จุดอ่อน|ควรทบทวน/.test(query)) return {text:context?.study?.weak?.length?'เริ่มจากคำที่ตอบผิดบ่อย: '+context.study.weak.join(', '):'ลองทำแบบทดสอบก่อน ระบบจะมีข้อมูลคำที่ควรทบทวน'};
    const exact=words.find(w=>C.normalize(w.word)===query || C.normalize(w.thai)===query);
    const escaped=query.replace(/[^\p{L}\p{N}\s-]/gu,' ');
    const found=exact || [...words].sort((a,b)=>b.word.length-a.word.length).find(w=>(' '+escaped+' ').includes(' '+C.normalize(w.word)+' ') || query.includes(C.normalize(w.thai)));
    const word=found || (/คำนี้|คำศัพท์ที่กำลังเรียน|อธิบาย|ประโยคตัวอย่าง/.test(query)?context?.word:null);
    if (word) return {text:explanation(word)};
    return {text:'โหมดตัวอย่างค้นคำจากคลังของคุณได้ ลองพิมพ์ Breadth, ขนมปัง, “สอน Grammar” หรือ “สร้างแบบทดสอบ 5 ข้อ” การแปลประโยคและตรวจไวยากรณ์แบบอิสระต้องเชื่อมต่อ Gemini'};
  }
  async function ask(kind,message,context,words,history=[]) {
    if (!config.proxyUrl) return {...demo(kind,message,context,words),mode:'demo'};
    let rate=0;
    try {
      rate=Number(sessionStorage.getItem('smart-vocab-ai-last') || 0);
      if (Date.now()-rate<1200) throw Error('ส่งคำขอถี่เกินไป');
      sessionStorage.setItem('smart-vocab-ai-last',String(Date.now()));
      const response=await fetch(config.proxyUrl,{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({kind,message,model:config.model,context,history:history.slice(-8)}),
        signal:AbortSignal.timeout(config.timeoutMs || 15000)
      });
      if (!response.ok) throw Error(response.status===429?'โควตา AI เต็มหรือส่งคำขอถี่เกินไป':'เชื่อมต่อ Gemini ไม่สำเร็จ');
      const result=await response.json();
      const items=VocabCore.generated(result.words);
      if (typeof result.text!=='string' || !result.text.trim() || result.text.length>16000) throw Error('รูปแบบคำตอบ AI ไม่ถูกต้อง');
      return {text:result.text,words:items,mode:'gemini'};
    } catch(error) {
      const messageText=error.name==='TimeoutError'?'Gemini ใช้เวลาตอบนานเกินไป':error instanceof TypeError?'ติดต่อพร็อกซีไม่ได้':error.message;
      return {...demo(kind,message,context,words),mode:'fallback',reason:messageText};
    }
  }
  return {ask,configured:!!config.proxyUrl,cacheKey:(config.proxyUrl || 'demo')+'|'+(config.model || '')};
})();
