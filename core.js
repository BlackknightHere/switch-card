(function (root) {
  'use strict';
  const normalize = value => String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const day = (date = new Date()) => [date.getFullYear(), date.getMonth()+1, date.getDate()].map(n => String(n).padStart(2,'0')).join('-');
  const moveDay = (offset, from = new Date()) => {
    const date = new Date(from);
    date.setDate(date.getDate()+offset);
    return day(date);
  };
  function shuffle(items) {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }
  const hex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2,'0')).join('');
  async function derive(value, salt, engine) {
    const key = await engine.subtle.importKey('raw', new TextEncoder().encode(value), 'PBKDF2', false, ['deriveBits']);
    const bits = await engine.subtle.deriveBits({name:'PBKDF2', salt, iterations:310000, hash:'SHA-256'}, key, 256);
    return hex(new Uint8Array(bits));
  }
  async function password(value, engine = root.crypto) {
    if (!engine?.subtle) throw Error('เปิดเว็บผ่าน localhost หรือ HTTPS เพื่อใช้งานระบบรหัสผ่าน');
    const salt = engine.getRandomValues(new Uint8Array(16));
    return {salt:hex(salt), hash:await derive(value,salt,engine)};
  }
  async function verify(value, record, engine = root.crypto) {
    if (!record?.salt || !record.hash) return false;
    if (!engine?.subtle) throw Error('เปิดเว็บผ่าน localhost หรือ HTTPS เพื่อใช้งานระบบรหัสผ่าน');
    const salt = Uint8Array.from(record.salt.match(/../g), byte => parseInt(byte,16));
    return (await derive(value,salt,engine)) === record.hash;
  }
  const progress = () => ({words:{}, days:{}, xp:0, quizzes:[]});
  function wordProgress(p,id) {
    return p.words[id] ??= {status:'unseen', reviews:0, right:0, wrong:0, last:null, due:null, favorite:false};
  }
  function activity(p) {
    return p.days[day()] ??= {cards:[], activity:0, goalAwarded:false};
  }
  function rate(p,id,status,goal) {
    const entry = wordProgress(p,id);
    entry.status = status;
    entry.reviews++;
    entry.last = day();
    entry.due = moveDay(status === 'known' ? Math.min(14, entry.reviews * 2) : 0);
    const today = activity(p);
    today.activity++;
    if (!today.cards.includes(id)) {
      today.cards.push(id);
      p.xp += 5;
    }
    if (!today.goalAwarded && today.cards.length >= goal) {
      p.xp += 30;
      today.goalAwarded = true;
    }
  }
  function outcome(p,id,correct) {
    const entry = wordProgress(p,id);
    entry[correct ? 'right' : 'wrong']++;
    if (!correct) {
      entry.status = 'learning';
      entry.due = day();
    }
  }
  function streak(p) {
    let offset = p.days[day()]?.activity ? 0 : -1;
    let total = 0;
    while (p.days[moveDay(offset--)]?.activity) total++;
    return total;
  }
  function count(words,p) {
    const total = {known:0,learning:0,unseen:0};
    for (const word of words) total[p.words[word.id]?.status || 'unseen']++;
    return total;
  }
  function priority(entry) {
    if (entry?.wrong > entry?.right) return 0;
    if (entry?.status === 'learning') return 1;
    if (entry?.due && entry.due <= day()) return 2;
    if (!entry || entry.status === 'unseen') return 3;
    return 4;
  }
  function deck(words,p,filter) {
    if (filter === 'shuffle') return shuffle(words);
    if (filter === 'adaptive') return [...words].sort((a,b) => priority(p.words[a.id])-priority(p.words[b.id]) || (p.words[b.id]?.wrong || 0)-(p.words[a.id]?.wrong || 0));
    if (filter === 'favorites') return words.filter(w => p.words[w.id]?.favorite);
    if (['unseen','learning','known'].includes(filter)) return words.filter(w => (p.words[w.id]?.status || 'unseen') === filter);
    return [...words];
  }
  function choices(word,pool) {
    const options = [...new Set(pool.map(item=>item.thai))].filter(thai=>thai!==word.thai);
    return shuffle([word.thai,...shuffle(options).slice(0,3)]);
  }
  const levels = ['Beginner','Common','Intermediate','Advanced'];
  const fields = ['word','thai','pron','pos','category','level','example','exampleThai','syn','ant','note'];
  function generated(items) {
    if (!Array.isArray(items)) return [];
    const seen = new Set();
    return items.slice(0,30).flatMap(item => {
      if (!item || typeof item !== 'object' || typeof item.word !== 'string' || typeof item.thai !== 'string') return [];
      const word = item.word.trim().slice(0,100);
      const thai = item.thai.trim().slice(0,200);
      if (!word || !thai || seen.has(normalize(word))) return [];
      seen.add(normalize(word));
      const result = Object.fromEntries(fields.map(key => [key, typeof item[key] === 'string' ? item[key].trim().slice(0,500) : '']));
      return [{...result,word,thai,category:result.category || 'ทั่วไป',level:levels.includes(result.level) ? result.level : 'Beginner'}];
    });
  }
  const api = {normalize,day,moveDay,shuffle,password,verify,progress,wordProgress,activity,rate,outcome,streak,count,deck,choices,generated,levels,fields};
  if (typeof module !== 'undefined') module.exports = api;
  else root.VocabCore = api;
})(globalThis);