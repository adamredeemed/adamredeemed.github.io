const routes = {
  jesus: { total: 4, to: "hello", subject: "Question for the show", label: "What would you like Adam to answer?", next: "Adam reads questions while planning upcoming episodes. If he picks yours, you’ll hear it in a future episode." },
  prayer: { total: 2, to: "prayer", subject: "Prayer request", label: "What can Adam pray for? (optional)", next: "Once you send it, it goes straight to Adam. He reads prayer requests personally and aims to read yours the day it arrives." },
  guest: { total: 4, to: "guests", subject: "Guest idea for the show", label: "Anything else Adam should know? (optional)", next: "Adam looks through guest ideas when planning episodes. If there’s a fit, he’ll reply by email before scheduling." },
  other: { total: 2, to: "hello", subject: "A note for Adam", label: "What would you like Adam to know?", next: "Adam checks the inbox during the week and replies by email when he can." }
};

const reasons = [
  ["jesus", "✝", "I have a question about Jesus"],
  ["prayer", "♡", "I’d like prayer"],
  ["guest", "🎙", "I’d like to be a guest"],
  ["other", "✉", "Something else"]
];
const topics = {
  jesus: ["Who is Jesus?", "/episodes/who-is-jesus-really/", "Who is Jesus, really?", "Jesus is God who came as a man. Through His death on the cross, He made a way for us to come back to God."],
  heaven: ["How do I get to heaven?", "/questions/can-being-a-good-person-get-you-into-heaven/", "Can being a good person get you into heaven?", "Heaven is a gift God gives through Jesus. Being good enough can’t earn it."],
  grace: ["Can God forgive me?", "/questions/why-did-jesus-save-the-thief-on-the-cross/", "Why did Jesus save the thief on the cross?", "The thief turned to Jesus in faith. He had no time to make things right, and Jesus still promised him paradise."]
};
const guestRoles = [["story", "♡", "I have a personal story"], ["work", "✦", "I lead a ministry or project"], ["other", "…", "Something else"]];
const guestIdeas = [["faith", "✝", "How I came to faith"], ["hard", "◇", "Faith through a hard season"], ["work", "✦", "What God is doing through my work"], ["other", "…", "Something else"]];

export function chooseReason(reason) {
  if (!Object.hasOwn(routes, reason)) return { step: "start" };
  const step = { jesus: "topic", guest: "guestRole" }[reason] || "compose";
  return { reason, step };
}

export function advance(state, answer) {
  switch (state.step) {
    case "start": return chooseReason(answer);
    case "topic":
      if (answer === "other") return { ...state, step: "compose", topic: "other" };
      if (Object.hasOwn(topics, answer)) return { ...state, step: "answer", topic: answer };
      break;
    case "answer":
      if (answer === "fixed") return { ...state, step: "resolved" };
      if (answer === "help") return { ...state, step: "compose" };
      break;
    case "guestRole":
      if (guestRoles.some(([key]) => key === answer)) return { ...state, step: "guestIdea", role: answer };
      break;
    case "guestIdea":
      if (guestIdeas.some(([key]) => key === answer)) return { ...state, step: "compose", idea: answer };
      break;
  }
  return state;
}

export function draft(state, message) {
  const route = routes[state.reason];
  const lines = [];
  if (state.topic) lines.push("Topic: " + (topics[state.topic]?.[0] || "Something else"));
  if (state.role) lines.push("About me: " + guestRoles.find(([key]) => key === state.role)[2]);
  if (state.idea) lines.push("What I’d like to talk about: " + guestIdeas.find(([key]) => key === state.idea)[2]);
  if (message.trim()) lines.push(message.trim());
  const body = lines.join("\r\n\r\n").toWellFormed();
  return `mailto:${route.to}@adamredeemed.com?subject=${encodeURIComponent(route.subject)}&body=${encodeURIComponent(body)}`;
}

function card([id, icon, label]) {
  return `<button class="contact-card" type="button" data-answer="${id}"><span class="contact-icon" aria-hidden="true">${icon}</span><span>${label}</span><span class="contact-arrow" aria-hidden="true">→</span></button>`;
}

function options(choices) {
  return '<div class="contact-options">' + choices.map(card).join("") + "</div>";
}

function panel(state) {
  const route = routes[state.reason];
  switch (state.step) {
    case "start": return ["What brings you here?", "Whatever brought you here, you’re welcome.", options(reasons)];
    case "topic": return ["What are you wondering about?", "You might find an answer right here.", options([
      ["jesus", "✝", topics.jesus[0]], ["heaven", "✦", topics.heaven[0]], ["grace", "♡", topics.grace[0]], ["other", "…", "Something else"]
    ])];
    case "answer": {
      const [, url, title, summary] = topics[state.topic];
      return ["Does this answer your question?", summary, `<a class="contact-topic" href="${url}" target="_blank" rel="noopener">${title} ↗<span class="contact-sr"> (opens in a new tab)</span></a>` +
        options([["fixed", "✓", "That fixed it"], ["help", "→", "Still need help"]])];
    }
    case "guestRole": return ["Tell us a little about yourself", "Pick what feels closest to you.", options(guestRoles)];
    case "guestIdea": return ["What would you like to talk about?", "", options(guestIdeas)];
    case "compose": {
      const copy = {
        jesus: ["Still asking?", "Write your question for the show. Your email app will open with a draft you can review and send."],
        prayer: ["Would you like to share a prayer request?", "Share as much as you feel comfortable with. Your request goes straight to Adam. He reads it himself."],
        guest: ["Ready to tell Adam about yourself?", "Your two answers are ready to go in an email draft. Add a little more if you’d like."],
        other: ["What’s on your mind?", "Your email app will open with a draft you can review and send."]
      }[state.reason];
      const required = ["jesus", "other"].includes(state.reason) ? " required" : "";
      return [...copy, `<form class="contact-form"><label for="message">${route.label}</label>
        <textarea id="message" maxlength="600"${required}></textarea>
        <button class="btn primary" type="submit">Open my email draft →</button></form>`];
    }
    case "draft": return ["Your email draft is ready", "Hit Send in your email app when you’re ready. " + route.next,
      '<a class="btn primary" id="retry">Open my email draft again</a>'];
    case "resolved": return ["Glad you found an answer", "You can come back to the questions hub anytime.",
      '<a class="btn primary" href="/questions/">Explore more questions</a>'];
  }
}

function mount() {
  const chooser = document.querySelector("#chooser");
  const screen = document.querySelector("#screen");
  const back = document.querySelector("#back");
  const consent = document.querySelector("#count-consent");
  const progress = document.querySelector("#step-progress");
  let state = chooseReason(new URLSearchParams(location.search).get("reason"));
  const trail = state.reason ? [{ step: "start" }] : [];

  function count(event) {
    if (!consent.checked) return;
    fetch(chooser.dataset.counter, {
      method: "POST", body: JSON.stringify({ source: "contact", event }), keepalive: true,
      credentials: "omit", referrerPolicy: "no-referrer"
    }).catch(() => {});
  }

  function stepNumber() {
    return { start: 1, topic: 2, answer: 3, guestRole: 2, guestIdea: 3,
      compose: routes[state.reason]?.total, resolved: 3, draft: routes[state.reason]?.total }[state.step];
  }

  function countView() {
    count(state.step === "draft" || state.step === "resolved" ? "complete" : "step-" + stepNumber());
  }

  function render(direction = "") {
    const done = ["draft", "resolved"].includes(state.step);
    const step = stepNumber();
    progress.max = routes[state.reason]?.total || 4;
    progress.value = done ? progress.max : step;
    document.querySelector("#step-label").textContent = done ? "Finished" : `Step ${step} of ${progress.max}`;
    document.querySelector(".contact-bar").hidden = false;
    document.querySelector("#crisis").hidden = state.reason !== "prayer";
    back.hidden = trail.length === 0;

    const [heading, copy, content] = panel(state);
    screen.innerHTML = `${done ? '<div class="contact-win" aria-hidden="true">✓</div>' : ""}
      <h1 tabindex="-1">${heading}</h1>${copy ? `<p>${copy}</p>` : ""}${content}`;
    const message = screen.querySelector("#message");
    if (message) message.value = state.message || "";
    if (state.step === "draft") screen.querySelector("#retry").href = state.mail;
    if (direction) {
      screen.className = "";
      void screen.offsetWidth;
      screen.className = "contact-enter " + direction;
      screen.querySelector("h1").focus({ preventScroll: true });
      if (direction === "reverse") window.scrollTo(0, state.scroll || 0);
      else if (chooser.getBoundingClientRect().top < 70) window.scrollTo(0, 0);
    }
    countView();
  }

  function go(next) {
    trail.push({ ...state, scroll: window.scrollY });
    state = next;
    render("forward");
  }

  consent.parentElement.hidden = false;
  consent.addEventListener("change", () => { if (consent.checked) countView(); });
  back.addEventListener("click", () => {
    count("back");
    state = trail.pop();
    render("reverse");
  });
  screen.addEventListener("click", event => {
    const button = event.target.closest("[data-answer]");
    if (button) {
      count("tap-" + stepNumber());
      go(advance(state, button.dataset.answer));
    }
    if (event.target.closest(".contact-topic")) count("read-answer");
  });
  screen.addEventListener("submit", event => {
    event.preventDefault();
    const input = screen.querySelector("#message");
    const message = input.value.trim();
    if (input.required && !message) {
      input.setCustomValidity("Write a few words to include in your email.");
      input.reportValidity();
      input.addEventListener("input", () => input.setCustomValidity(""), { once: true });
      return;
    }
    state = { ...state, message };
    const mail = draft(state, message);
    count("tap-" + stepNumber());
    go({ ...state, step: "draft", mail });
    location.href = mail;
  });
  render();
}

if (typeof document !== "undefined") mount();
