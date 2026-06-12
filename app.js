const questions = Array.isArray(window.QUESTION_BANK) ? window.QUESTION_BANK : [];

const state = {
  query: "",
  type: "全部"
};

const clickFeedback = {
  audioContext: null,
  emojis: ["✨", "🧠", "💡", "⚡", "📚", "🔍", "🎯", "🫧"]
};

const elements = {
  input: document.querySelector("#search-input"),
  clear: document.querySelector("#clear-button"),
  results: document.querySelector("#results"),
  count: document.querySelector("#result-count"),
  filters: document.querySelector("#filters"),
  emptyTemplate: document.querySelector("#empty-template")
};

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function getTerms() {
  return state.query.trim().toLocaleLowerCase("zh-CN").split(/\s+/).filter(Boolean);
}

function searchableText(question) {
  const optionText = question.options.map((option) => `${option.label} ${option.text}`).join(" ");
  return [
    question.id,
    question.type,
    question.stem,
    optionText,
    question.answer.join(" "),
    question.answerText.join(" ")
  ].join(" ").toLocaleLowerCase("zh-CN");
}

function highlight(value, terms) {
  const source = String(value);
  if (!terms.length) return escapeHtml(source);

  const uniqueTerms = [...new Set(terms)].sort((a, b) => b.length - a.length);
  const pattern = uniqueTerms.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  if (!pattern) return escapeHtml(source);

  const regex = new RegExp(`(${pattern})`, "giu");
  return source.split(regex).map((part) => (
    uniqueTerms.some((term) => part.toLocaleLowerCase("zh-CN") === term)
      ? `<mark>${escapeHtml(part)}</mark>`
      : escapeHtml(part)
  )).join("");
}

function getQueryMatches() {
  const terms = getTerms();
  if (!terms.length) return [];

  return questions.filter((question) => {
    const haystack = searchableText(question);
    return terms.every((term) => haystack.includes(term));
  });
}

function getMatches(queryMatches = getQueryMatches()) {
  if (state.type === "全部") return queryMatches;
  return queryMatches.filter((question) => question.type === state.type);
}

function renderQuestion(question, terms, index) {
  const correct = new Set(question.answer);
  const answerCopy = question.answer.map((label, answerIndex) => {
    const text = question.answerText[answerIndex] || "";
    return `${label}. ${text}`;
  }).join("；");

  return `
    <article class="question-card" style="animation-delay:${Math.min(index * 24, 240)}ms">
      <div class="question-index"><span>QUESTION</span><strong>${question.id}</strong></div>
      <div class="question-body">
        <div class="question-meta"><span class="type-tag">${question.type}</span></div>
        <h2 class="question-stem">${highlight(question.stem, terms)}</h2>
        <div class="options">
          ${question.options.map((option) => `
            <div class="option ${correct.has(option.label) ? "correct" : ""}">
              <b>${option.label}</b><span>${highlight(option.text, terms)}</span>
            </div>
          `).join("")}
        </div>
        <div class="answer-box">
          <b>答案 ${question.answer.join("、")}</b>
          <p>${highlight(answerCopy, terms)}</p>
        </div>
      </div>
    </article>
  `;
}

function renderEmpty(title, copy) {
  const fragment = elements.emptyTemplate.content.cloneNode(true);
  fragment.querySelector("h2").textContent = title;
  fragment.querySelector("p").textContent = copy;
  elements.results.replaceChildren(fragment);
}

function render() {
  const terms = getTerms();
  updateTypeCounts();
  if (!terms.length) {
    elements.count.textContent = "请输入关键词开始检索";
    renderEmpty("检索你的题库", "支持搜索题干、所有选项、答案字母和正确答案内容；多个关键词用空格隔开。");
    return;
  }

  const matches = getMatches(getQueryMatches());
  elements.count.textContent = `找到 ${matches.length} 道相关题目`;

  if (!matches.length) {
    renderEmpty("没有找到相关题目", "尝试缩短关键词、检查文字，或切换到“全部”题型。");
    return;
  }

  elements.results.innerHTML = matches.map((question, index) => renderQuestion(question, terms, index)).join("");
}

function updateTypeCounts() {
  const source = getTerms().length ? getQueryMatches() : questions;
  const counts = source.reduce((result, question) => {
    result[question.type] = (result[question.type] || 0) + 1;
    return result;
  }, {});

  document.querySelector("#count-all").textContent = source.length;
  document.querySelector("#count-single").textContent = counts["单选题"] || 0;
  document.querySelector("#count-multiple").textContent = counts["多选题"] || 0;
  document.querySelector("#count-judgment").textContent = counts["判断题"] || 0;
}

function setQuery(value) {
  state.query = value;
  elements.input.value = value;
  render();
}

function playClickSound() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;

  if (!clickFeedback.audioContext) clickFeedback.audioContext = new AudioContextClass();
  const audioContext = clickFeedback.audioContext;
  if (audioContext.state === "suspended") audioContext.resume();

  const now = audioContext.currentTime;
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(760, now);
  oscillator.frequency.exponentialRampToValueAtTime(1320, now + 0.065);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.09, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  oscillator.start(now);
  oscillator.stop(now + 0.12);
}

function burstEmojis(button, event) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const bounds = button.getBoundingClientRect();
  const originX = event.clientX || bounds.left + bounds.width / 2;
  const originY = event.clientY || bounds.top + bounds.height / 2;
  const count = window.innerWidth < 600 ? 6 : 8;

  for (let index = 0; index < count; index += 1) {
    const angle = (Math.PI * 2 * index) / count + (Math.random() - 0.5) * 0.5;
    const distance = 42 + Math.random() * 54;
    const particle = document.createElement("span");
    particle.className = "emoji-burst";
    particle.setAttribute("aria-hidden", "true");
    particle.textContent = clickFeedback.emojis[Math.floor(Math.random() * clickFeedback.emojis.length)];
    particle.style.left = `${originX}px`;
    particle.style.top = `${originY}px`;
    particle.style.setProperty("--emoji-x", `${Math.cos(angle) * distance}px`);
    particle.style.setProperty("--emoji-y", `${Math.sin(angle) * distance - 18}px`);
    particle.style.setProperty("--emoji-r", `${-80 + Math.random() * 160}deg`);
    particle.style.setProperty("--emoji-size", `${17 + Math.random() * 8}px`);
    document.body.appendChild(particle);
    particle.addEventListener("animationend", () => particle.remove(), { once: true });
  }
}

document.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button || button.disabled) return;
  burstEmojis(button, event);
  playClickSound();
});

elements.input.addEventListener("input", (event) => {
  state.query = event.target.value;
  render();
});

elements.clear.addEventListener("click", () => {
  setQuery("");
  elements.input.focus();
});

elements.filters.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-type]");
  if (!button) return;
  state.type = button.dataset.type;
  elements.filters.querySelectorAll("button").forEach((item) => item.classList.toggle("active", item === button));
  render();
});

document.querySelector(".quick-links").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-query]");
  if (!button) return;
  setQuery(button.dataset.query);
  document.querySelector(".content").scrollIntoView({ behavior: "smooth" });
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    setQuery("");
    elements.input.focus();
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    elements.input.focus();
  }
});

render();
