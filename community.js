'use strict';
const community = (() => {
  const query = new URLSearchParams(location.search);
  const adminRoute = location.pathname === '/admin' || query.get('admin') === '1';
  const tabSession = adminRoute || query.get('session') === 'tab';
  const store = AccountStore.create(localStorage,tabSession ? sessionStorage : localStorage,adminRoute ? 'admin' : undefined);
  const account = document.querySelector('#account');
  const authPage = document.querySelector('#auth-page');
  const learningShell = document.querySelector('#learning-shell');
  const dialog = document.querySelector('#account-dialog');
  const panel = document.querySelector('#chat-panel');
  const launcher = document.querySelector('#chat-launch');
  const alert = document.querySelector('#chat-count');
  const main = document.querySelector('#main');
  const clock = new Intl.DateTimeFormat('th-TH',{dateStyle:'short',timeStyle:'short'});
  const activeRequests = new Set();
  let mode = '';
  let room = '';
  let authMode = 'login';
  let activeId;

  if (adminRoute) {
    document.title = 'กล่องข้อความผู้ดูแล · Smart Vocabulary';
    launcher.hidden = true;
    main.classList.add('admin-main');
    panel.classList.add('admin-panel');
    const brand = document.querySelector('.site-header .brand');
    brand.removeAttribute('data-action');
    brand.addEventListener('click',()=>location.assign('index.html'));
  }

  const ui = (label,action,style='small-button') =>
    '<button type="button" class="'+style+'" data-ui="'+action+'">'+label+'</button>';

  function refreshAccount(user) {
    account.innerHTML = user
      ? '<button type="button" class="account-button" data-ui="account" aria-label="บัญชี '+esc(user.name)+'"><span class="account-avatar" aria-hidden="true">'+esc(Array.from(user.name)[0])+'</span><span class="account-name">'+esc(user.name)+'</span></button>'
      : '';
  }

  function accountForm(next,focus=true) {
    authMode = next;
    const register = !adminRoute && next === 'register';
    const label = adminRoute ? 'เข้าสู่ระบบผู้ดูแล' : register ? 'สมัครสมาชิก' : 'เข้าสู่ระบบ';
    const memberName = '<label>ชื่อแสดงผล<input name="name" autocomplete="name" required maxlength="60"></label>';
    const confirm = '<label>ยืนยันรหัสผ่าน<input type="password" name="confirm" autocomplete="new-password" required minlength="8" maxlength="128"></label>';
    authPage.innerHTML = '<section class="auth-card" aria-labelledby="auth-title"><div class="brand auth-brand"><span class="brand-mark" aria-hidden="true"><i></i></span><span>Smart Vocabulary</span></div>'+
      '<h1 id="auth-title" tabindex="-1">'+label+'</h1>'+
      '<form class="account-form" data-community="account">'+(register?memberName:'')+
      '<label>อีเมล<input name="email" type="email" autocomplete="email" required maxlength="120"></label>'+
      '<label>รหัสผ่าน<input name="password" type="password" autocomplete="'+(register?'new-password':'current-password')+'" required '+(register?'minlength="8" ':'')+'maxlength="128"></label>'+
      (register?'<p class="form-hint">ใช้รหัสผ่านอย่างน้อย 8 ตัวอักษร</p>'+confirm:'')+
      '<p class="community-error" role="alert" hidden></p><button class="primary" type="submit">'+label+'</button></form>'+
      (adminRoute?'<a class="text-action admin-entry" href="index.html">← กลับหน้าเรียน</a>':
        ui(register?'มีบัญชีแล้ว · เข้าสู่ระบบ':'ยังไม่มีบัญชี · สมัครสมาชิก',register?'login':'register','text-action'))+'</section>';
    if (focus) authPage.querySelector('h1').focus();
  }

  function accountDetails() {
    const user = store.current();
    if (!user) return;
    dialog.innerHTML = '<div class="dialog-head"><h2 id="account-title">บัญชีของฉัน</h2>'+ui('×','close-account','square-button close-button')+'</div>'+
      '<div class="account-details"><strong>'+esc(user.name)+'</strong><p>'+esc(user.email)+'</p>'+
      (user.role==='admin'?'<p class="chat-note">บัญชีผู้ดูแลสำหรับสาธิต</p>':'')+ui('ออกจากระบบ','logout','secondary')+'</div>';
    dialog.querySelector('[data-ui=close-account]').setAttribute('aria-label','ปิดหน้าต่างบัญชี');
    dialog.showModal();
  }

  function messageList(entries,isMine) {
    return entries.map(item => {
      const mine = isMine(item);
      const caption = item.role==='assistant' ? ({demo:'โหมดตัวอย่าง',fallback:'โหมดตัวอย่างสำรอง',gemini:'Gemini'}[item.mode] || 'AI')
        : item.role==='admin' ? 'ผู้ดูแล' : mine ? 'คุณ' : 'สมาชิก';
      return '<article class="chat-message '+(mine?'own':'')+'"><p>'+esc(item.text)+'</p><small>'+caption+' · '+esc(clock.format(new Date(item.time)))+'</small></article>';
    }).join('');
  }

  function compose(placeholder) {
    return '<form class="chat-compose" data-community="message"><div class="compose-row"><label><span class="sr-only">ข้อความ</span><input name="text" placeholder="'+placeholder+'" required maxlength="1200" autocomplete="off"></label>'+
      '<button class="primary" type="submit">ส่ง</button></div><p class="community-error" role="alert" hidden></p></form>';
  }

  function supportThread(user) {
    const entries = store.support(room || undefined);
    return '<div class="chat-history" role="log" aria-label="ประวัติแชทกับผู้ดูแล">'+
      (entries.length?messageList(entries,item=>item.role===user.role):'<p class="chat-empty">พิมพ์คำถามหรือแจ้งปัญหาที่พบ</p>')+'</div>'+
      compose(user.role==='admin'?'พิมพ์คำตอบ':'พิมพ์ข้อความถึงผู้ดูแล');
  }

  function adminInbox(user,inbox) {
    if (!inbox.length) return '<p class="chat-empty">ยังไม่มีข้อความจากสมาชิก</p>';
    const selected = inbox.find(entry=>entry.id===room);
    if (!selected) room = '';
    const list = inbox.map(entry=>{
      const preview = entry.latest.text.slice(0,100) + (entry.latest.text.length>100?'…':'');
      return '<button type="button" class="admin-room" data-ui="select-room" data-room="'+esc(entry.id)+'" aria-pressed="'+(entry.id===room)+'">'+
        '<span class="admin-room-head"><strong>'+esc(entry.name)+'</strong>'+
        (entry.unread?'<span class="admin-unread">'+entry.unread+' ใหม่</span>':'')+'</span>'+
        '<small>'+esc(clock.format(new Date(entry.latest.time)))+'</small><span class="admin-preview">'+esc(preview)+'</span></button>';
    }).join('');
    return '<div class="admin-inbox"><div class="admin-rooms" aria-label="รายชื่อสมาชิกที่ส่งข้อความ">'+list+'</div>'+
      '<div class="admin-thread">'+(selected?'<h2>'+esc(selected.name)+'</h2>'+supportThread(user):
        '<p class="chat-empty">เลือกชื่อสมาชิกเพื่อเปิดบทสนทนา</p>')+'</div></div>';
  }

  function supportBody(user) {
    let rooms = '';
    if (user.role==='admin') {
      const inbox = store.inbox();
      if (!inbox.length) return '<p class="chat-empty">ยังไม่มีข้อความจากสมาชิก</p>';
      if (!inbox.some(entry=>entry.id===room)) room = '';
      rooms = '<label class="room-picker">ห้องสนทนา<select id="support-room"><option value="">เลือกสมาชิก</option>'+
        inbox.map(entry=>'<option value="'+esc(entry.id)+'" '+(entry.id===room?'selected':'')+'>'+esc(entry.name)+(entry.unread?' ('+entry.unread+' ใหม่)':'')+'</option>').join('')+'</select></label>';
      if (!room) return rooms+'<p class="chat-empty">เลือกสมาชิกเพื่ออ่านข้อความและตอบกลับ</p>';
    }
    return '<p class="chat-note">แชทในเบราว์เซอร์นี้</p>'+rooms+supportThread(user);
  }

  function aiBody(user) {
    const entries = store.history();
    return '<p class="chat-note">'+(VocabAI.configured?'เชื่อมต่อ Gemini ผ่านพร็อกซี':'โหมดตัวอย่าง · ค้นคำศัพท์จากบทเรียน')+'</p>'+
      '<div class="chat-history" role="log" aria-label="ประวัติแชท AI">'+
      (entries.length?messageList(entries,item=>item.role==='member'):'<p class="chat-empty">ลองพิมพ์ “Breadth แปลว่าอะไร” หรือ “สร้างคำศัพท์อาหาร 5 คำ”</p>')+
      (activeRequests.has(user.id)?'<p class="chat-empty" role="status">กำลังเตรียมคำตอบ…</p>':'')+'</div>'+compose('ถามเกี่ยวกับภาษาอังกฤษ');
  }

  function renderChat(preserve=false) {
    const user = store.current();
    const inbox = adminRoute && user ? store.inbox() : null;
    const unread = inbox ? inbox.reduce((sum,entry)=>sum+entry.unread,0) : store.unread();
    if (inbox) {
      const reply = main.querySelector('[data-ui=quick-reply]');
      reply.disabled = !inbox.length;
      reply.innerHTML = 'ตอบแชท'+(unread?'<span class="admin-unread">'+(unread>99?'99+':unread)+'</span>':'');
      reply.setAttribute('aria-label',unread?'ตอบแชท · '+unread+' ข้อความใหม่':'ตอบแชท');
    }
    alert.hidden = !unread;
    alert.textContent = unread>99?'99+':String(unread);
    launcher.setAttribute('aria-label',unread?'เปิดแชท · '+unread+' ข้อความใหม่':'เปิดแชท');
    launcher.setAttribute('aria-expanded',String(!!mode));
    panel.hidden = !mode;
    if (!mode || !user) { panel.innerHTML = ''; return; }
    const old = panel.querySelector('[name=text]');
    const draft = old?.value;
    const focused = old && old===document.activeElement;
    const ai = mode==='ai';
    const support = mode==='support';
    const live = ai || support;
    const title = ai?'แชท AI':support?(user.role==='admin'?'กล่องข้อความผู้ดูแล':'แชทกับผู้ดูแล'):'เลือกช่องทางแชท';
    const menu = '<div class="channel-choices">'+ui('<strong>แชท AI</strong><small>ถามความหมายและฝึกภาษาอังกฤษ</small>','ai','channel')+
      ui('<strong>'+(user.role==='admin'?'กล่องข้อความผู้ดูแล':'แชทกับผู้ดูแล')+'</strong><small>'+(user.role==='admin'?'อ่านข้อความและตอบสมาชิก':'แจ้งปัญหาหรือส่งข้อเสนอแนะ')+'</small>','support','channel')+'</div>';
    const heading = adminRoute ? '' : '<div class="chat-head">'+(live?ui('←','chat-back','square-button chat-back'):'')+
      '<h2 id="chat-title">'+title+'</h2>'+ui('×','close-chat','square-button chat-close')+'</div>';
    const body = inbox ? adminInbox(user,inbox) : live ? (ai?aiBody(user):supportBody(user)) : menu;
    panel.innerHTML = heading+'<div class="chat-body">'+body+'</div>';
    panel.querySelector('.chat-close')?.setAttribute('aria-label','ปิดแชท');
    panel.querySelector('.chat-back')?.setAttribute('aria-label','กลับไปเลือกช่องแชท');
    const entry = panel.querySelector('[name=text]');
    if (preserve && entry && draft) entry.value = draft;
    if (preserve && entry && focused) entry.focus();
    if (ai && activeRequests.has(user.id)) panel.querySelector('button[type=submit]').disabled = true;
    const history = panel.querySelector('.chat-history');
    if (history) history.scrollTop = history.scrollHeight;
  }

  function markVisibleRoom() {
    const user = store.current();
    if (mode === 'support' && user && (user.role==='member' || room)) store.markSupport(room || undefined);
  }
  function openChat(next) {
    mode = next;
    markVisibleRoom();
    renderChat();
    (panel.querySelector('[name=text],select,.channel') || panel.querySelector('.chat-close'))?.focus();
  }
  function syncSession(focus=false) {
    const user = store.current();
    const nextId = user?.id || null;
    if (nextId === activeId) return;
    activeId = nextId;
    mode = adminRoute && user ? 'support' : '';
    room = '';
    if (dialog.open) dialog.close();
    authPage.hidden = !!user;
    learningShell.hidden = !user;
    if (user) authPage.replaceChildren();
    refreshAccount(user);
    if (adminRoute) {
      if (user && !main.contains(panel)) {
        main.innerHTML = '<header class="admin-title"><div><h1 id="chat-title" tabindex="-1">กล่องข้อความผู้ดูแล</h1>'+
          '<p>แชทในเบราว์เซอร์นี้</p></div>'+ui('ตอบแชท','quick-reply','primary admin-reply')+'</header>';
        main.append(panel);
      }
      if (user && focus) main.querySelector('h1').focus();
    } else {
      lesson.home();
      render(user && focus ? 'h1' : null,true);
    }
    renderChat();
    if (!user) accountForm('login',focus);
  }

  function selectRoom(next) {
    const preserve = room === next;
    room = next;
    markVisibleRoom();
    renderChat(preserve);
    panel.querySelector('[name=text]')?.focus();
  }

  const clicks = {
    account:accountDetails,
    login:()=>accountForm('login'),
    register:()=>accountForm('register'),
    'close-account':()=>dialog.close(),
    logout() { store.logout(); syncSession(true); },
    'toggle-chat'() { if (mode) clicks['close-chat'](); else openChat('menu'); },
    'chat-back':()=>openChat('menu'),
    'close-chat'() { mode=''; renderChat(); launcher.focus(); },
    ai:()=>openChat('ai'),
    support:()=>openChat('support'),
    'select-room':button=>selectRoom(button.dataset.room),
    'quick-reply'() {
      const inbox = store.inbox();
      const target = inbox.find(entry=>entry.unread) || inbox.find(entry=>entry.id===room) || inbox[0];
      if (target) selectRoom(target.id);
    }
  };

  async function submitAccount(values) {
    const user = authMode==='register'
      ? await store.register(values.get('name'),values.get('email'),values.get('password'),values.get('confirm'))
      : await store.login(values.get('email'),values.get('password'));
    if (!user) return;
    syncSession(true);
  }

  async function submitMessage(values) {
    const user = store.current();
    const text = String(values.get('text') || '').trim();
    if (!user || !text) throw Error('กรุณาพิมพ์ข้อความ');
    if (mode==='support') {
      store.sendSupport(text,room || undefined);
      renderChat();
      panel.querySelector('[name=text]')?.focus();
      return;
    }
    if (mode!=='ai' || activeRequests.has(user.id)) return;
    const history = store.history().slice(-8).map(item=>({
      role:item.role==='assistant'?'model':'user',text:item.text.slice(0,1500)
    }));
    const currentWord = lesson.stage==='cards' ? lesson.word : null;
    const word = currentWord ? Object.fromEntries(VocabCore.fields.filter(field=>field!=='note').map(field=>[field,currentWord[field]])) : null;
    store.addAI(user.id,'member',text);
    activeRequests.add(user.id);
    try {
      renderChat();
      panel.querySelector('[name=text]')?.focus();
      const result = await VocabAI.ask('chat',text,{word},SEED_WORDS,history);
      const items = VocabCore.generated(result.words);
      const list = items.length ? '\n\n'+items.map(item=>item.word+' — '+item.thai).join('\n') : '';
      const reason = result.reason ? result.reason+'\n\n' : '';
      store.addAI(user.id,'assistant',reason+result.text+list,result.mode);
    } finally {
      activeRequests.delete(user.id);
      if (store.current()?.id===user.id) renderChat(true);
    }
  }

  function showError(root,message) {
    const slot = root.querySelector('.community-error');
    if (slot) {
      slot.textContent = message;
      slot.hidden = false;
    }
  }
  document.addEventListener('click',event=>{
    const button = event.target.closest('[data-ui]');
    const click = clicks[button?.dataset.ui];
    if (typeof click==='function' && !button.disabled) click(button);
  });
  document.addEventListener('submit',async event=>{
    const form = event.target;
    if (!form.dataset.community) return;
    event.preventDefault();
    if (form.dataset.busy) return;
    const type = form.dataset.community;
    const submit = form.querySelector('button[type=submit]');
    const values = new FormData(form);
    form.dataset.busy = 'true';
    submit.disabled = true;
    try {
      await (type==='account' ? submitAccount(values) : submitMessage(values));
    } catch (error) {
      showError(type==='account'?authPage:panel,error.message);
    } finally {
      delete form.dataset.busy;
      submit.disabled = false;
    }
  });
  panel.addEventListener('change',event=>{
    if (event.target.id!=='support-room') return;
    selectRoom(event.target.value);
  });
  document.addEventListener('keydown',event=>{
    if (!adminRoute && !dialog.open && mode && event.key==='Escape') clicks['close-chat']();
  });
  window.addEventListener('storage',event=>{
    const key = event.key;
    if (key && !key.startsWith(AccountStore.prefix)) return;
    if (key===AccountStore.prefix+'session' && tabSession) return;
    if (!key || key===AccountStore.prefix+'session' || key===AccountStore.prefix+'members') syncSession(true);
    if (!key || key.startsWith(AccountStore.prefix+'support:')) markVisibleRoom();
    renderChat(true);
  });
  syncSession();
})();
