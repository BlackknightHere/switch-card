'use strict';
const lesson = Lesson.create(SEED_WORDS);
const main = document.querySelector('#main');
const restart = document.querySelector('.restart');
const esc = value => String(value).replace(/[&<>"']/g, char => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[char]);

const descriptions = {
  'ทั่วไป':'คำพื้นฐานที่ใช้ได้หลายสถานการณ์',
  'ชีวิตประจำวัน':'กิจวัตร ของใช้ และเรื่องใกล้ตัว',
  'อาหารและเครื่องดื่ม':'ส่วนผสม รสชาติ และการทำอาหาร',
  'การเดินทาง':'การเดินทาง ตั๋ว และจุดหมาย',
  'การศึกษา':'ห้องเรียน งานที่ได้รับมอบหมาย และการสอบ',
  'เทคโนโลยี':'อุปกรณ์ ซอฟต์แวร์ และโลกออนไลน์',
  'ธุรกิจ':'การทำงาน การค้า และการเงิน',
  'กีฬา':'การแข่งขัน ทีม และการฝึกซ้อม',
  'สัตว์':'สัตว์และถิ่นอาศัยตามธรรมชาติ',
  'สุขภาพ':'การดูแลตัวเองและอาการเจ็บป่วย',
  'คำศัพท์สำหรับการสอบ':'คำที่ใช้ในการอ่าน วิเคราะห์ และเขียนตอบ'
};

function topicView() {
  return '<section class="intro"><div class="intro-text"><h1 tabindex="-1">เลือกหัวข้อที่อยากเรียน</h1><p>พลิกการ์ดดูคำแปลทีละใบ แล้วลองทำแบบทดสอบท้ายบท</p></div><div class="card-stack" aria-hidden="true"><span></span><span></span><span>Aa</span></div></section>' +
    '<section class="topic-section" aria-labelledby="topics-title"><div class="section-head"><h2 id="topics-title">หัวข้อคำศัพท์</h2><span>'+lesson.topics.length+' หัวข้อ</span></div><div class="topic-grid">' +
    lesson.topics.map(({name,total}, i) =>
      '<button type="button" class="topic-tile" data-action="start" data-topic="'+esc(name)+'"><span class="topic-index tile-'+(i%4)+'" aria-hidden="true"></span><span class="topic-details"><strong>'+esc(name)+'</strong><span>'+esc(descriptions[name] || '')+'</span><small>'+total+' คำ</small></span><span class="tile-arrow" aria-hidden="true">→</span></button>'
    ).join('')+'</div></section>';
}
function lessonHeader(title, step) {
  return '<div class="lesson-heading"><button type="button" class="back-link" data-action="home">← หัวข้อทั้งหมด</button><h1 tabindex="-1">'+esc(title)+'</h1><p>'+esc(step)+'</p></div>';
}
function meter(text, label, current, total) {
  return '<div class="lesson-meter"><span>'+text+'</span><progress aria-label="'+label+'" value="'+current+'" max="'+total+'"></progress></div>';
}
function cardView() {
  const word = lesson.word;
  const end = lesson.position === lesson.deck.length - 1;
  const audio = window.speechSynthesis && window.SpeechSynthesisUtterance ?
    '<button type="button" class="audio" data-action="speak" aria-label="ฟังเสียงอ่าน '+esc(word.word)+'" title="ฟังเสียงอ่าน"><span aria-hidden="true">◖))</span></button>' : '';
  return '<section class="lesson-page">'+lessonHeader(lesson.topic,'แฟลชการ์ด')+
    meter('การ์ด '+(lesson.position+1)+' จาก '+lesson.deck.length,'ลำดับการ์ด',lesson.position+1,lesson.deck.length)+
    '<div class="flash-wrap"><button type="button" class="flash-card" data-action="flip" aria-pressed="false" aria-label="'+esc(word.word)+' · พลิกดูคำแปล"><span class="flash-inner">'+
    '<span class="face front"><span class="language">คำศัพท์ภาษาอังกฤษ</span><strong lang="en">'+esc(word.word)+'</strong><span class="flip-hint"><span aria-hidden="true">↻</span> แตะเพื่อดูคำแปล</span></span>'+
    '<span class="face back" aria-hidden="true"><span class="answer-word" lang="en">'+esc(word.word)+'</span><strong>'+esc(word.thai)+'</strong><span class="example"><span lang="en">'+esc(word.example)+'</span><span>'+esc(word.exampleThai)+'</span></span><span class="flip-hint"><span aria-hidden="true">↻</span> แตะเพื่อกลับ</span></span></span></button>'+audio+'</div>'+
    '<div class="controls"><button type="button" class="secondary" data-action="prev" '+(!lesson.position?'disabled':'')+'>← ก่อนหน้า</button><button type="button" class="primary" data-action="next">'+(end?'จบบทเรียน':'การ์ดถัดไป')+' <span aria-hidden="true">→</span></button></div></section>';
}
function readyView() {
  return '<section class="lesson-page">'+lessonHeader(lesson.topic,'แบบทดสอบท้ายบท')+
    '<div class="summary"><span class="summary-mark" aria-hidden="true">✓</span><h2>ดูครบ '+lesson.deck.length+' การ์ดแล้ว</h2><p>ลองเลือกคำแปลที่ถูกต้องจากคำศัพท์ในบทนี้ '+Math.min(lesson.deck.length,5)+' ข้อ</p>'+
    '<button type="button" class="primary" data-action="quiz">เริ่มแบบทดสอบ <span aria-hidden="true">→</span></button><button type="button" class="back-link" data-action="prev">← กลับไปการ์ดใบสุดท้าย</button></div></section>';
}
function quizView() {
  const q = lesson.question;
  const answered = q.selected !== null;
  const correct = q.selected === q.word.thai;
  const end = lesson.questionIndex === lesson.questions.length - 1;
  const options = q.options.map((choice,i) => {
    const isRight = answered && choice === q.word.thai;
    const isWrong = answered && choice === q.selected && !correct;
    const appearance = isRight ? ' correct' : isWrong ? ' incorrect' : '';
    return '<button type="button" class="choice'+appearance+'" data-action="answer" data-index="'+i+'" '+(answered?'disabled':'')+'><span class="choice-letter" aria-hidden="true">'+String.fromCharCode(65+i)+'</span><span>'+esc(choice)+'</span>'+(isRight?'<b aria-hidden="true">✓</b>':isWrong?'<b aria-hidden="true">×</b>':'')+'</button>';
  }).join('');
  return '<section class="lesson-page">'+lessonHeader(lesson.topic,'แบบทดสอบท้ายบท')+
    meter('ข้อ '+(lesson.questionIndex+1)+' จาก '+lesson.questions.length,'ลำดับข้อ',lesson.questionIndex+1,lesson.questions.length)+
    '<div class="quiz-panel"><p class="prompt">คำนี้แปลว่าอะไร?</p><h2 lang="en">'+esc(q.word.word)+'</h2><div class="choices">'+options+'</div>'+
    (answered?'<p class="feedback '+(correct?'right':'wrong')+'" role="status">'+(correct?'ถูกต้อง':'คำตอบคือ '+esc(q.word.thai))+'</p><button type="button" class="primary" data-action="advance">'+(end?'ดูคะแนน':'ข้อต่อไป')+' <span aria-hidden="true">→</span></button>':'')+'</div></section>';
}
function resultView() {
  const mistakes = lesson.mistakes.map(({word}) => '<li><strong lang="en">'+esc(word.word)+'</strong><span>'+esc(word.thai)+'</span></li>').join('');
  return '<section class="lesson-page">'+lessonHeader(lesson.topic,'ผลแบบทดสอบ')+
    '<div class="summary"><span class="score">'+lesson.score+'<span> / '+lesson.questions.length+'</span></span><h2>ทำแบบทดสอบเสร็จแล้ว</h2><p>'+(mistakes?'เลื่อนดูคำที่ควรทบทวนด้านล่าง':'ตอบถูกครบทุกข้อ')+'</p>'+
    '<div class="result-actions"><button type="button" class="primary" data-action="home">เลือกหัวข้อใหม่</button><button type="button" class="secondary" data-action="restart">↻ เรียนบทนี้ใหม่</button></div></div>'+
    (mistakes?'<section class="missed"><h2>คำที่ควรทบทวน</h2><ul>'+mistakes+'</ul></section>':'')+'</section>';
}

const views = {topics:topicView, cards:cardView, ready:readyView, quiz:quizView, result:resultView};
function render(focus, scroll = false) {
  restart.hidden = lesson.stage === 'topics';
  main.innerHTML = views[lesson.stage]();
  if (scroll) window.scrollTo(0, 0);
  if (focus) {
    const element = main.querySelector(focus) || main.querySelector('h1');
    element.focus({preventScroll:true});
  }
}
function flip(element) {
  const visible = element.getAttribute('aria-pressed') === 'false';
  element.setAttribute('aria-pressed', String(visible));
  element.setAttribute('aria-label', visible ? lesson.word.word+' · '+lesson.word.thai+' · พลิกกลับ' : lesson.word.word+' · พลิกดูคำแปล');
  element.querySelector('.front').setAttribute('aria-hidden', String(visible));
  element.querySelector('.back').setAttribute('aria-hidden', String(!visible));
}
let noticeTimer;
function speak() {
  const speech = new SpeechSynthesisUtterance(lesson.word.word);
  speech.lang = 'en-US';
  speech.rate = 0.86;
  speech.onerror = event => {
    if (event.error === 'interrupted' || event.error === 'canceled') return;
    const notice = document.querySelector('#notice');
    notice.textContent = 'เล่นเสียงไม่ได้ ลองตรวจสอบเสียงภาษาอังกฤษของอุปกรณ์';
    notice.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => notice.hidden = true, 3300);
  };
  speechSynthesis.cancel();
  speechSynthesis.speak(speech);
}
const actions = {
  home() { lesson.home(); render('h1',true); },
  start(el) { if (lesson.start(el.dataset.topic)) render('h1',true); },
  restart() { if (lesson.restart()) render('h1',true); },
  flip,
  speak,
  next() {
    if (lesson.nextCard()) render(lesson.stage === 'cards' ? '[data-action=flip]' : 'h1', true);
  },
  prev() { if (lesson.previousCard()) render('[data-action=flip]',true); },
  quiz() { if (lesson.startQuiz()) render('h1',true); },
  answer(el) {
    if (lesson.answer(lesson.question.options[Number(el.dataset.index)])) {
      render('[data-action=advance]');
      main.querySelector('[data-action=advance]').scrollIntoView({block:'nearest'});
    }
  },
  advance() { if (lesson.nextQuestion()) render('h1',true); }
};
document.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (button && !button.disabled) actions[button.dataset.action]?.(button);
});
document.addEventListener('keydown', event => {
  if (lesson.stage !== 'cards' || document.querySelector('#learning-shell').hidden ||
      event.altKey || event.ctrlKey || event.metaKey ||
      event.target.closest?.('input, textarea, select, #account-dialog, #chat-panel')) return;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    if (event.key === 'ArrowLeft') actions.prev();
    else actions.next();
  }
});
render();
