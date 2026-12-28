(() => {
  const local = location.hostname === "localhost";
  const api = local ? "http://localhost:8787" : document.currentScript.dataset.worker;
  if (!api) return;

  const sender = "adam@mail.adamredeemed.com";
  const subject = "Tap to get tomorrow's verse";
  const providers = [
    [/^(gmail|googlemail)\.com$/, "Gmail", "https://mail.google.com/mail/u/0/#search/from%3A" + sender],
    [/^(outlook|hotmail|live)\.com$/, "Outlook", "https://outlook.live.com/mail/0/"],
    [/^yahoo\.com$/, "Yahoo Mail", "https://mail.yahoo.com/"],
    [/^(icloud|me|mac)\.com$/, "iCloud Mail", "https://www.icloud.com/mail/"]
  ];

  function count(event, source) {
    fetch(api + "/form-event", {
      method: "POST",
      body: JSON.stringify({ event, source }),
      keepalive: true
    }).catch(() => {});
  }

  // Contact keeps its opt-in counter and never loads the signup popup.
  const tapsOnly = document.currentScript.hasAttribute("data-taps-only");
  document.addEventListener("click", event => {
    const link = event.target.closest("[data-tap]");
    if (!link || (tapsOnly && !document.querySelector("#count-consent")?.checked)) return;
    count("tap-" + link.dataset.tap, "site");
  });
  if (tapsOnly) return;

  async function request(path, body, signal) {
    const options = body ? {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
    } : {};
    const response = await fetch(api + path, { ...options, signal });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Something went wrong. Please try again.");
    return result;
  }

  function connectForm(container, placement, selectedPlan, onState, onEdit) {
    const form = container.querySelector("form");
    const email = form.querySelector("[type=email]");
    const submit = form.querySelector("button");
    const error = form.querySelector(".bread-error");
    const result = document.createElement("section");
    result.className = "bread-result";
    result.hidden = true;
    result.innerHTML = `
      <h3 tabindex="-1"></h3>
      <p>From <strong>Adam Redeemed</strong> · “${subject}”</p>
      <a class="bread-cta" target="_blank" rel="noopener noreferrer" hidden></a>
      <a class="bread-preview" target="_blank" rel="noopener noreferrer" hidden>Open local confirmation</a>
      <p class="bread-wait" role="status"></p>
      <div class="bread-recovery">
        <p class="bread-muted">Check Promotions or Spam if it hasn’t arrived.</p>
        <button class="bread-link" type="button">Send it again</button>
        <button class="bread-link" type="button">Wrong email?</button>
      </div>`;
    container.append(result);
    const heading = result.querySelector("h3");
    const inbox = result.querySelector(".bread-cta");
    const preview = result.querySelector(".bread-preview");
    const waiting = result.querySelector(".bread-wait");
    const [resend, wrong] = result.querySelectorAll("button");
    let session;

    function reset() {
      session?.controller.abort();
      session?.polling?.abort();
      clearTimeout(session?.timer);
      clearTimeout(session?.deadline);
      session = undefined;
      result.hidden = true;
      error.textContent = "";
    }

    function poll(current) {
      current.timer = setTimeout(async () => {
        if (session !== current) return;
        try {
          const status = await request("/status?t=" + encodeURIComponent(current.token), null, current.polling.signal);
          if (session !== current) return;
          if (status.status === "confirmed") {
            clearTimeout(current.deadline);
            heading.textContent = "You're in ✓";
            waiting.textContent = `Add ${sender} to your contacts.`;
            result.dataset.confirmed = "yes";
            onState?.(4);
            return;
          }
        } catch {}
        if (session === current && !current.polling.signal.aborted) poll(current);
      }, 4_000);
    }

    wrong.addEventListener("click", () => {
      reset();
      form.hidden = false;
      onEdit?.();
      email.focus();
      email.select();
    });

    resend.addEventListener("click", async () => {
      const current = session;
      resend.disabled = true;
      try {
        await request("/resend", { t: current.token }, current.controller.signal);
        if (session === current && !result.dataset.confirmed) waiting.textContent = "Check your inbox for a fresh link.";
      } catch (failure) {
        if (session === current && !result.dataset.confirmed) waiting.textContent = failure.message;
      } finally {
        resend.disabled = false;
      }
    });

    form.addEventListener("submit", async event => {
      event.preventDefault();
      error.textContent = "";
      submit.disabled = true;
      const controller = new AbortController();
      const current = { controller };
      session = current;
      try {
        const submittedEmail = email.value.trim();
        const response = await request("/signup", {
          email: submittedEmail, plan: selectedPlan(), source: placement(), website: form.elements.website.value
        }, controller.signal);
        if (session !== current || !response.token) return;
        current.token = response.token;
        current.polling = new AbortController();
        current.deadline = setTimeout(() => {
          clearTimeout(current.timer);
          current.polling.abort();
          waiting.textContent = "You can still confirm using the link in your email.";
        }, 600_000);
        const domain = submittedEmail.toLowerCase().split("@").pop();
        const provider = providers.find(([pattern]) => pattern.test(domain));
        inbox.hidden = !provider;
        if (provider) {
          inbox.href = provider[2];
          inbox.textContent = `Open ${provider[1]} →`;
        }
        preview.hidden = !local || !response.preview;
        if (!preview.hidden) preview.href = response.preview;
        delete result.dataset.confirmed;
        heading.textContent = 'Tap "Yes, send it" in your email';
        waiting.textContent = preview.hidden ? "Waiting for your tap…" : "Sending is off in this preview.";
        form.hidden = true;
        onState?.(3);
        result.hidden = false;
        heading.focus();
        poll(current);
      } catch (failure) {
        if (session === current) error.textContent = failure instanceof TypeError ?
          "Couldn’t connect. Please try again." : failure.message;
      } finally {
        submit.disabled = false;
      }
    });
    return reset;
  }

  if (/^\/privacy(?:\/|$)/.test(location.pathname)) return;
  const inline = document.querySelector(".bread-card");
  let inlineEngaged = false;
  let observer;
  if (inline) {
    const trigger = inline.querySelector("[data-bread]");
    const placement = trigger.dataset.bread;
    inline.querySelector(".bread-muted").remove();
    trigger.insertAdjacentHTML("afterend", `
    <form>
      <fieldset class="bread-options">
        <legend class="bread-trap">How often do you want it?</legend>
        <label><input type="radio" name="plan" value="daily" checked><span>Every morning + Sunday</span></label>
        <label><input type="radio" name="plan" value="sundays"><span>Sundays only</span></label>
      </fieldset>
      <div class="bread-fields">
        <input aria-label="Your email" type="email" autocomplete="email" maxlength="254" placeholder="Your email" required>
        <input class="bread-trap" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
        <button class="bread-cta">Send my first verse</button>
      </div>
      <p class="bread-error" role="alert"></p>
      <p class="bread-muted">No spam. One tap to leave anytime.</p>
    </form>`);
    trigger.remove();
    const form = inline.querySelector("form");
    const shown = () => {
      if (inlineEngaged) return;
      inlineEngaged = true;
      count("shown", placement);
      observer?.disconnect();
    };
    observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) shown();
    });
    observer.observe(inline);
    connectForm(inline, () => placement, () => form.elements.plan.value);
    let chosePlan = false;
    form.addEventListener("change", event => {
      if (event.target.name !== "plan") return;
      chosePlan = true;
      count("choice", placement);
    });
    form.addEventListener("submit", () => {
      shown();
      if (!chosePlan) count("choice", placement);
      chosePlan = false;
    });
  }

  const dialog = document.createElement("dialog");
  dialog.className = "bread-dialog";
  dialog.setAttribute("aria-labelledby", "bread-title");
  dialog.innerHTML = `
    <div class="bread-progress" aria-hidden="true"><i></i><i></i></div>
    <h2 id="bread-title">Start your morning with a verse that hits home</h2>
    <p class="bread-summary">Free from Adam Redeemed. One short verse in your inbox. How often?</p>
    <div class="bread-picks">
      <button class="bread-pick" type="button" value="daily">Every morning + Sunday<small>A verse Mon–Sat, the weekly email Sunday</small></button>
      <button class="bread-pick" type="button" value="sundays">Sundays only<small>Just the weekly email</small></button>
    </div>
    <form hidden>
      <label for="bread-email">Your email</label>
      <input id="bread-email" type="email" autocomplete="email" maxlength="254" placeholder="you@email.com" required>
      <input class="bread-trap" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
      <p class="bread-error" role="alert"></p>
      <button class="bread-cta">Send my first verse</button>
      <p class="bread-muted">No spam. One tap to leave anytime.</p>
    </form>
    <button class="bread-dismiss" type="button">No thanks</button>`;
  document.body.append(dialog);
  const title = dialog.querySelector("h2");
  const summary = dialog.querySelector(".bread-summary");
  const picks = dialog.querySelector(".bread-picks");
  const form = dialog.querySelector("form");
  const dismiss = dialog.querySelector(".bread-dismiss");
  const storageKey = "adam_bread_seen";
  let source = "direct";
  let plan;
  let step = 1;
  let timer;
  let opener;

  function show(next) {
    step = next;
    dialog.dataset.step = next;
    title.textContent = next === 1 ? "Start your morning with a verse that hits home" : "Where should we send your verse?";
    summary.textContent = next === 1 ? "Free from Adam Redeemed. One short verse in your inbox. How often?" : "Enter your email to get Daily Bread.";
    title.classList.toggle("bread-trap", next >= 3);
    summary.hidden = next >= 3;
    picks.hidden = next !== 1;
    form.hidden = next !== 2;
    dismiss.textContent = next >= 3 ? "Back to the page" : "No thanks";
  }

  const reset = connectForm(dialog, () => source, () => plan, show, () => show(2));
  dialog.append(dismiss);
  function stopPopup() {
    clearTimeout(timer);
    window.removeEventListener("scroll", onScroll);
  }

  function open(placement) {
    if (dialog.open) return;
    stopPopup();
    try { localStorage.setItem(storageKey, "yes"); } catch {}
    source = placement;
    opener = document.activeElement;
    reset();
    form.reset();
    show(1);
    dialog.showModal();
    document.documentElement.classList.add("bread-open");
    count("shown", source);
  }

  dialog.addEventListener("close", () => {
    if (step < 3) count("close" + step, source);
    reset();
    document.documentElement.classList.remove("bread-open");
    opener?.focus();
  });
  dismiss.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
  picks.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    plan = button.value;
    count("choice", source);
    show(2);
    form.querySelector("[type=email]").focus();
  });

  inline?.addEventListener("focusin", stopPopup);
  document.querySelectorAll("[data-bread]").forEach(button => {
    button.addEventListener("click", event => {
      event.preventDefault();
      open(button.dataset.bread);
    });
  });

  function onScroll() {
    const height = document.documentElement.scrollHeight - innerHeight;
    if (height > 0 && scrollY >= height / 2) open("popup");
  }

  count("visit", location.pathname.startsWith("/questions") ? "questions" : "home");
  if (new URLSearchParams(location.search).get("form") === "now") {
    open("direct");
    return;
  }
  let seen = false;
  try { seen = Boolean(localStorage.getItem(storageKey)); } catch {}
  // Never cover the membership offer: a member tap or link stops the automatic popup.
  document.querySelectorAll('a[href$="#members"], [data-tap="member-checkout"]').forEach(link => link.addEventListener("click", stopPopup));
  if (!seen && location.hash !== "#members") {
    timer = setTimeout(() => open("popup"), 6000);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }
})();
