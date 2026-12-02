'use strict';
const AccountStore = (() => {
  const prefix = 'smart-vocab-lite:';
  const adminEmail = 'admin@example.com';
  const adminId = 'demo-admin';
  const emailOf = value => String(value ?? '').trim().toLowerCase();
  const makeId = () => crypto.randomUUID();
  function create(storage, sessions, requiredRole) {
    const get = (key, fallback) => JSON.parse(storage.getItem(prefix + key) || 'null') ?? fallback;
    const put = (key, value) => storage.setItem(prefix + key, JSON.stringify(value));
    const users = () => get('members', []);
    const sessionKey = prefix + (requiredRole === 'admin' ? 'admin-session' : 'session');
    const find = id => users().find(user => user.id === id);
    const current = () => {
      const user = find(sessions.getItem(sessionKey));
      if (!user || (requiredRole && user.role !== requiredRole)) return null;
      return {id:user.id,name:user.name,email:user.email,role:user.role};
    };
    function enter(user) {
      if (requiredRole && user.role !== requiredRole) throw Error('หน้านี้สำหรับบัญชีผู้ดูแล');
      sessions.setItem(sessionKey,user.id);
      return current();
    }
    async function register(nameValue,emailValue,password,confirm) {
      if (requiredRole) throw Error('หน้านี้สำหรับบัญชีผู้ดูแล');
      const name = nameValue.trim();
      const email = emailOf(emailValue);
      if (!name || name.length > 60) throw Error('กรอกชื่อแสดงผลไม่เกิน 60 ตัวอักษร');
      if (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw Error('กรอกอีเมลให้ถูกต้อง');
      if (password.length < 8 || password.length > 128) throw Error('รหัสผ่านต้องมี 8–128 ตัวอักษร');
      if (password !== confirm) throw Error('รหัสผ่านทั้งสองช่องต้องตรงกัน');
      if (email === adminEmail || users().some(user => user.email === email)) throw Error('อีเมลนี้ถูกใช้แล้ว');
      const record = await VocabCore.password(password);
      const entries = users();
      if (entries.some(user => user.email === email)) throw Error('อีเมลนี้ถูกใช้แล้ว');
      const user = {id:makeId(),name,email,role:'member',record};
      put('members',[...entries,user]);
      return enter(user);
    }
    async function login(emailValue,password) {
      const email = emailOf(emailValue);
      const error = 'อีเมลหรือรหัสผ่านไม่ถูกต้อง';
      if (!password || password.length > 128) throw Error(error);
      let user = users().find(entry => entry.email === email);
      if (email === adminEmail && !user) {
        if (password !== 'Admin1234!') throw Error(error);
        const record = await VocabCore.password(password);
        user = find(adminId);
        if (!user) {
          user = {id:adminId,name:'ผู้ดูแล',email,role:'admin',record};
          put('members',[...users(),user]);
        }
        return enter(user);
      }
      if (!user || !(await VocabCore.verify(password,user.record))) throw Error(error);
      return enter(user);
    }
    function requireUser() {
      const user = current();
      if (!user) throw Error('กรุณาเข้าสู่ระบบก่อน');
      return user;
    }
    function requireAdmin() {
      const user = requireUser();
      if (user.role !== 'admin') throw Error('ส่วนนี้ใช้สำหรับผู้ดูแล');
    }
    function roomId(target) {
      const user = requireUser();
      if (!target && user.role === 'member') return user.id;
      requireAdmin();
      if (find(target)?.role !== 'member') throw Error('เลือกห้องสนทนาของสมาชิก');
      return target;
    }
    const roomKey = id => 'support:' + id;
    const room = id => get(roomKey(id),[]);
    const message = (role,text,mode = '') => ({
      id:makeId(),role,text,mode,time:new Date().toISOString(),read:false
    });
    function support(target) { return room(roomId(target)); }
    function sendSupport(value,target) {
      const text = value.trim();
      if (!text || text.length > 1200) throw Error('กรอกข้อความไม่เกิน 1,200 ตัวอักษร');
      const id = roomId(target);
      const role = requireUser().role;
      put(roomKey(id),[...room(id),message(role,text)].slice(-150));
    }
    function markSupport(target) {
      const id = roomId(target);
      const role = requireUser().role;
      const messages = room(id);
      if (messages.some(item => item.role !== role && !item.read)) {
        put(roomKey(id),messages.map(item => item.role === role ? item : {...item,read:true}));
      }
    }
    function inbox() {
      requireAdmin();
      return users().filter(user => user.role === 'member').flatMap(user => {
        const messages = room(user.id);
        return messages.length ? [{
          id:user.id,name:user.name,latest:messages.at(-1),unread:messages.filter(item => item.role === 'member' && !item.read).length
        }] : [];
      }).sort((first,second) => second.latest.time.localeCompare(first.latest.time));
    }
    function unread() {
      const user = current();
      if (user?.role === 'admin') return inbox().reduce((count,entry) => count + entry.unread,0);
      return user ? room(user.id).filter(item => item.role === 'admin' && !item.read).length : 0;
    }
    function history() { return get('ai:' + requireUser().id,[]); }
    function addAI(userId,role,text,mode) {
      if (!find(userId)) return;
      const key = 'ai:' + userId;
      put(key,[...get(key,[]),message(role,text,mode)].slice(-60));
    }
    return {
      current, login, register, logout:() => sessions.removeItem(sessionKey),
      support, sendSupport, markSupport, inbox, unread, history, addAI
    };
  }
  return {prefix,create};
})();
