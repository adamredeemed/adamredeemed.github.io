/* /ask and /pray: one big box, then how to reach you, then what happens next. Posts to Steward's Care inbox. */
(function () {
  var f = document.getElementById("care"), kind = f.dataset.kind, steps = f.querySelectorAll(".step");
  var URL = "https://steward-hosting.pages.dev/api/care/in"; // public, origin-checked; Steward sorts and stores it
  function show(n) { steps.forEach(function (s, i) { s.hidden = i !== n; }); var x = steps[n].querySelector("textarea,input,button"); if (x) x.focus(); }
  var box = f.querySelector("textarea"), err = f.querySelectorAll(".err");
  f.querySelector("[data-next]").onclick = function () {
    if (box.value.trim().length < 3) { err[0].textContent = "Write as much or as little as you like, then tap Next."; return; }
    err[0].textContent = ""; show(1);
  };
  f.querySelector("[data-back]").onclick = function () { show(0); };
  f.onsubmit = function (e) {
    e.preventDefault();
    var email = f.email.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { err[1].textContent = "That email doesn't look right."; return; }
    var go = f.querySelector(".go[type=submit]"); go.disabled = true; err[1].textContent = "";
    var body = { kind: kind, text: box.value.trim().slice(0, 5000), name: f.name.value.trim().slice(0, 80), email: email,
      on_show: !!(f.on_show && f.on_show.checked), wants_reply: !!(f.wants_reply && f.wants_reply.checked), website: f.website.value, page: location.pathname };
    fetch(URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { if (!r.ok) throw 0; show(2); })
      .catch(function () { err[1].innerHTML = 'Something went wrong. You can also email it to <a href="mailto:' + (kind === "prayer" ? "prayer" : "hello") + '@adamredeemed.com">' + (kind === "prayer" ? "prayer" : "hello") + '@adamredeemed.com</a>.'; })
      .then(function () { go.disabled = false; });
  };
})();
