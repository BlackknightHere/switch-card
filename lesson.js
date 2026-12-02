'use strict';
window.Lesson = {
  create(words, random = Math.random) {
    const decks = new Map();
    for (const word of words) {
      if (!decks.has(word.category)) decks.set(word.category, []);
      decks.get(word.category).push(word);
    }
    const topics = [...decks].map(([name, deck]) => ({name, total:deck.length}));

    function shuffle(items) {
      const copy = [...items];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    }

    function buildQuiz(deck) {
      const meanings = [...new Set(deck.map(word => word.thai))];
      return shuffle(deck).slice(0, 5).map(word => ({
        word,
        options: shuffle([word.thai, ...shuffle(meanings.filter(value => value !== word.thai)).slice(0, 3)]),
        selected: null
      }));
    }

    const state = {
      topics, topic:'', stage:'topics', deck:[], position:0, questions:[], questionIndex:0,
      get word() { return this.deck[this.position]; },
      get question() { return this.questions[this.questionIndex]; },
      get mistakes() {
        return this.questions.filter(q => q.selected !== null && q.selected !== q.word.thai);
      },
      get score() { return this.questions.filter(q => q.selected === q.word.thai).length; },
      start(topic) {
        if (!decks.has(topic)) return false;
        Object.assign(this, {
          topic, stage:'cards', deck:decks.get(topic), position:0, questions:[], questionIndex:0
        });
        return true;
      },
      home() { this.stage = 'topics'; },
      restart() { return this.start(this.topic); },
      nextCard() {
        if (this.stage !== 'cards') return false;
        if (this.position === this.deck.length - 1) this.stage = 'ready';
        else this.position++;
        return true;
      },
      previousCard() {
        if (this.stage === 'ready') {
          this.stage = 'cards';
          return true;
        }
        if (this.stage !== 'cards' || this.position === 0) return false;
        this.position--;
        return true;
      },
      startQuiz() {
        if (this.stage !== 'ready') return false;
        this.questions = buildQuiz(this.deck);
        this.questionIndex = 0;
        this.stage = 'quiz';
        return true;
      },
      answer(value) {
        if (this.stage !== 'quiz' || this.question.selected !== null || !this.question.options.includes(value)) return false;
        this.question.selected = value;
        return true;
      },
      nextQuestion() {
        if (this.stage !== 'quiz' || this.question.selected === null) return false;
        if (this.questionIndex === this.questions.length - 1) this.stage = 'result';
        else this.questionIndex++;
        return true;
      }
    };
    return state;
  }
};