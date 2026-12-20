/* TICES Log — minimalist self-monitoring tool.
 * Entries are stored only in this browser (localStorage) and can be
 * exported / imported as Markdown for backup and portability. */
(() => {
  "use strict";

  const STORAGE_KEY = "tices-log/entries";
  const DRAFT_KEY = "tices-log/draft";

  // Field definitions drive the form, rendering, and markdown round-trip.
  // `label` is the Markdown key; keep these stable so old exports keep importing.
  const FIELDS = [
    { key: "trigger", label: "Trigger", tag: "T" },
    { key: "image", label: "Image", tag: "I" },
    { key: "cognition", label: "Cognition", tag: "C" },
    { key: "emotion", label: "Emotion", tag: "E" },
    { key: "sensation", label: "Sensation", tag: "S" },
    { key: "window", label: "Window of Tolerance", tag: null },
    { key: "reflection", label: "Reflection", tag: null }
  ];
  // Prototype-less map so labels like "constructor" or "__proto__" in an
  // imported file never resolve to inherited Object properties.
  const FIELD_BY_LABEL = Object.create(null);
  FIELDS.forEach(f => { FIELD_BY_LABEL[f.label.toLowerCase()] = f; });

  let entries = [];

  // --- Elements -----------------------------------------------------------
  const form = document.getElementById("entry-form");
  const idInput = document.getElementById("entry-id");
  const dtInput = document.getElementById("f-datetime");
  const submitBtn = document.getElementById("submit-btn");
  const cancelEditBtn = document.getElementById("cancel-edit");
  const discardBtn = document.getElementById("discard-draft");
  const draftNote = document.getElementById("draft-note");
  const entriesEl = document.getElementById("entries");
  const emptyEl = document.getElementById("empty-state");
  const countEl = document.getElementById("entry-count");
  const searchEl = document.getElementById("search");
  const tpl = document.getElementById("entry-template");
  const announcer = document.getElementById("announcer");
  const noticeEl = document.getElementById("notice");
  const formError = document.getElementById("form-error");
  const dialog = document.getElementById("confirm-dialog");
  const triggerInput = document.getElementById("f-trigger");
  let dirty = false; // the form holds changes that haven't been saved

  // --- Announcements -------------------------------------------------------
  // One polite live region for the whole page. Clearing first makes a repeated
  // message ("Entry saved.") announce again.
  function announce(message) {
    announcer.textContent = "";
    setTimeout(() => { announcer.textContent = message; }, 50);
  }

  // Visible result message (import, export, storage problems), also announced.
  // Errors stay until the next message; confirmations fade after a while,
  // since the entry count already shows their effect.
  let noticeTimer;
  function notify(message, isError) {
    clearTimeout(noticeTimer);
    noticeEl.textContent = message;
    noticeEl.classList.toggle("is-error", !!isError);
    noticeEl.hidden = false;
    announce(message);
    if (!isError) noticeTimer = setTimeout(() => { noticeEl.hidden = true; }, 10000);
  }

  // Native modal confirmation. Resolves true only when the confirm button was
  // used; Esc, the back gesture and Cancel all resolve false.
  function confirmAction(title, message, confirmLabel) {
    if (typeof dialog.showModal !== "function") {
      return Promise.resolve(window.confirm(title + "\n\n" + message));
    }
    document.getElementById("confirm-title").textContent = title;
    document.getElementById("confirm-message").textContent = message;
    document.getElementById("confirm-ok").textContent = confirmLabel;
    dialog.returnValue = "";
    return new Promise(resolve => {
      dialog.addEventListener("close", () => {
        const ok = dialog.returnValue === "confirm";
        dialog.returnValue = ""; // Esc sets no value; don't let a stale one leak
        resolve(ok);
      }, { once: true });
      dialog.showModal();
    });
  }

  // --- Persistence --------------------------------------------------------
  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      entries = Array.isArray(parsed) ? parsed.map(sanitizeEntry).filter(Boolean) : [];
    } catch (e) {
      entries = [];
    }
  }

  // Keep only known keys as strings, so corrupted storage can't break rendering.
  function sanitizeEntry(raw) {
    if (!raw || typeof raw !== "object") return null;
    const str = v => typeof v === "string" ? v : "";
    const en = { id: str(raw.id) || uid(), datetime: str(raw.datetime) };
    FIELDS.forEach(f => { en[f.key] = str(raw[f.key]); });
    return en;
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    } catch (e) {
      notify("Couldn’t save to this browser’s storage, so this change may be lost when you close the app. Export your log to keep a copy.", true);
    }
    requestPersistence();
  }

  // Ask the browser not to evict the log under storage pressure (e.g. Safari
  // clears data of sites unused for 7 days). Asked once, after the first save,
  // so browsers that show a prompt do it at a meaningful moment.
  let persistenceAsked = false;
  function requestPersistence() {
    if (persistenceAsked || !entries.length) return;
    persistenceAsked = true;
    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persisted().then(already => {
        if (!already) return navigator.storage.persist();
      }).catch(() => {});
    }
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  // --- Draft --------------------------------------------------------------
  // What's being typed is kept in storage, so it survives the app being
  // closed or killed in the background (common on phones) before saving.
  function saveDraft() {
    if (!dirty) return;
    const draft = { id: idInput.value, datetime: dtInput.value };
    FIELDS.forEach(f => {
      const el = form.elements[f.key];
      draft[f.key] = el ? el.value : "";
    });
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch (e) { /* best effort */ }
  }

  function clearDraft() {
    clearTimeout(draftTimer);
    try { localStorage.removeItem(DRAFT_KEY); } catch (e) { /* ignore */ }
  }

  // Returns true when a draft was put back into the form.
  function restoreDraft() {
    let raw;
    try { raw = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null"); } catch (e) { raw = null; }
    if (!raw || typeof raw !== "object") return false;
    const str = v => typeof v === "string" ? v : "";
    const draft = { id: str(raw.id), datetime: str(raw.datetime) };
    FIELDS.forEach(f => { draft[f.key] = str(raw[f.key]); });
    const hasText = FIELDS.some(f => draft[f.key].trim());
    if (!hasText) { clearDraft(); return false; }
    // A draft of an edit whose entry no longer exists comes back as a new entry.
    const editing = draft.id && entries.some(e => e.id === draft.id);
    idInput.value = editing ? draft.id : "";
    dtInput.value = draft.datetime || nowLocalValue();
    FIELDS.forEach(f => {
      const el = form.elements[f.key];
      if (el) el.value = draft[f.key];
    });
    if (draft.window || draft.reflection) document.querySelector(".reflection").open = true;
    submitBtn.textContent = editing ? "Update entry" : "Save entry";
    cancelEditBtn.hidden = !editing;
    dirty = true;
    updateDiscardButton();
    // Said next to the form, where the restored text is, not in the log's notice area.
    draftNote.hidden = false;
    announce(draftNote.textContent);
    return true;
  }

  let draftTimer;
  function scheduleDraftSave() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(saveDraft, 400);
  }

  function updateDiscardButton() {
    discardBtn.hidden = !(dirty && !idInput.value);
  }

  // --- Date helpers -------------------------------------------------------
  // Entries store a local "YYYY-MM-DDTHH:MM" string (no timezone shifting).
  function nowLocalValue() {
    const d = new Date();
    const pad = n => String(n).padStart(2, "0");
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) +
      "T" + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }

  function formatWhen(value) {
    if (!value) return "Undated";
    const parts = value.split("T");
    const dateStr = parts[0];
    const timeStr = parts[1] || "";
    const d = new Date(dateStr + "T" + (timeStr || "00:00"));
    if (isNaN(d.getTime())) return value.replace("T", " ");
    const opts = { weekday: "short", year: "numeric", month: "short", day: "numeric" };
    let out = d.toLocaleDateString(undefined, opts);
    if (timeStr) {
      out += ", " + d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
    }
    return out;
  }

  function parseLocal(value) {
    if (!value) return null;
    const parts = value.split("T");
    const d = new Date(parts[0] + "T" + (parts[1] || "00:00"));
    return isNaN(d.getTime()) ? null : d;
  }

  function formatDay(value) {
    const d = parseLocal(value);
    if (!d) return "Undated";
    const opts = { weekday: "long", day: "numeric", month: "long" };
    if (d.getFullYear() !== new Date().getFullYear()) opts.year = "numeric";
    return d.toLocaleDateString(undefined, opts);
  }

  function formatTime(value) {
    const d = parseLocal(value);
    if (!d || !value.includes("T")) return "";
    return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  }

  // --- Rendering ----------------------------------------------------------
  function render() {
    const query = searchEl.value.trim().toLowerCase();
    const sorted = entries.slice().sort((a, b) => (b.datetime || "").localeCompare(a.datetime || ""));

    const visible = sorted.filter(en => {
      if (!query) return true;
      return FIELDS.some(f => (en[f.key] || "").toLowerCase().includes(query)) ||
        formatWhen(en.datetime).toLowerCase().includes(query);
    });

    const frag = document.createDocumentFragment();
    let lastDay = null;
    visible.forEach(en => {
      const node = buildEntryNode(en);
      // Entries are grouped by day: the first entry of each day carries the
      // day's heading.
      const day = formatDay(en.datetime);
      if (day !== lastDay) {
        const h = document.createElement("h3");
        h.className = "day";
        h.textContent = day;
        node.insertBefore(h, node.firstChild);
        lastDay = day;
      }
      frag.appendChild(node);
    });
    entriesEl.replaceChildren(frag);

    const total = entries.length;
    countEl.textContent = plural(total, "entry", "entries") +
      (query && visible.length !== total ? ", " + visible.length + " shown" : "");

    emptyEl.hidden = total !== 0;
    if (total !== 0 && visible.length === 0) {
      emptyEl.hidden = false;
      emptyEl.textContent = "No entries match “" + searchEl.value.trim() + "”.";
    } else if (total !== 0) {
      emptyEl.hidden = true;
    } else {
      emptyEl.textContent =
        "No entries yet. Note what’s happening when you notice a change in mood, " +
        "distress, or activation — try to fill it in soon after.";
    }
    return { total: total, shown: visible.length, query: query };
  }

  function plural(n, one, many) {
    return n + " " + (n === 1 ? one : many);
  }

  const WINDOW_LABELS = {
    Within: "Within my window",
    Edge: "At the edge",
    Outside: "Outside my window",
    Unsure: "Not sure"
  };

  // Three bands, top to bottom: hyperarousal, the window, hypoarousal.
  function windowGlyph(value) {
    const g = document.createElement("span");
    g.className = "wot " + String(value).toLowerCase();
    g.setAttribute("aria-hidden", "true");
    for (let i = 0; i < 3; i++) g.appendChild(document.createElement("i"));
    return g;
  }

  function buildEntryNode(en) {
    const node = tpl.content.firstElementChild.cloneNode(true);
    const when = formatWhen(en.datetime);
    node.dataset.id = en.id;
    const time = node.querySelector(".entry-when time");
    time.textContent = formatTime(en.datetime) || "—";
    if (en.datetime) time.dateTime = en.datetime;
    node.querySelector(".when-full").textContent = ", " + formatDay(en.datetime);
    node.querySelectorAll(".when-label").forEach(el => { el.textContent = when; });

    const content = node.querySelector(".entry-content");
    const tices = node.querySelector(".entry-tices");
    let after = null;
    FIELDS.forEach(f => {
      const value = (en[f.key] || "").trim();
      if (!value) return;

      const dt = document.createElement("dt");
      const dd = document.createElement("dd");
      if (f.tag) {
        // The letter is what you see; the full name is what screen readers hear.
        const letter = document.createElement("span");
        letter.setAttribute("aria-hidden", "true");
        letter.textContent = f.tag;
        const name = document.createElement("span");
        name.className = "visually-hidden";
        name.textContent = f.label;
        dt.appendChild(letter);
        dt.appendChild(name);
        dd.textContent = value;
        tices.appendChild(dt);
        tices.appendChild(dd);
        return;
      }
      if (!after) {
        after = document.createElement("dl");
        after.className = "entry-after";
        content.appendChild(after);
      }
      if (f.key === "window") {
        dt.textContent = "Window";
        dd.className = "window";
        dd.appendChild(windowGlyph(value));
        dd.appendChild(document.createTextNode(WINDOW_LABELS[value] || value));
      } else {
        dt.textContent = "What helped";
        dd.textContent = value;
      }
      after.appendChild(dt);
      after.appendChild(dd);
    });
    if (!tices.children.length) tices.remove();

    node.querySelector(".edit").addEventListener("click", () => { startEdit(en.id); });
    node.querySelector(".delete").addEventListener("click", () => { removeEntry(en.id); });
    return node;
  }

  // --- Form handling ------------------------------------------------------
  function showFormError(show) {
    formError.hidden = !show;
    triggerInput.setAttribute("aria-describedby", show ? "hint-trigger form-error" : "hint-trigger");
    if (show) triggerInput.setAttribute("aria-invalid", "true");
    else triggerInput.removeAttribute("aria-invalid");
  }

  function resetForm() {
    dirty = false;
    draftNote.hidden = true;
    clearDraft();
    showFormError(false);
    form.reset();
    idInput.value = "";
    dtInput.value = nowLocalValue();
    submitBtn.textContent = "Save entry";
    cancelEditBtn.hidden = true;
    updateDiscardButton();
    document.querySelector(".reflection").open = false;
  }

  // Loading another entry into the form would silently throw away what's
  // being typed, so ask first.
  function startEdit(id) {
    if (!dirty || idInput.value === id) return loadIntoForm(id);
    confirmAction("Discard your unsaved changes?",
      "What you’ve typed in the form will be lost.", "Discard")
      .then(ok => { if (ok) loadIntoForm(id); });
  }

  function loadIntoForm(id) {
    const en = entries.find(e => e.id === id);
    if (!en) return;
    showFormError(false);
    idInput.value = en.id;
    dtInput.value = en.datetime || nowLocalValue();
    FIELDS.forEach(f => {
      const el = form.elements[f.key];
      if (el) el.value = en[f.key] || "";
    });
    if (en.window || en.reflection) document.querySelector(".reflection").open = true;
    submitBtn.textContent = "Update entry";
    cancelEditBtn.hidden = false;
    dirty = false;
    draftNote.hidden = true;
    clearDraft();
    updateDiscardButton();
    form.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
    dtInput.focus();
  }

  function removeEntry(id) {
    const en = entries.find(e => e.id === id);
    const when = en ? formatWhen(en.datetime) : "this entry";
    confirmAction("Delete this entry?",
      "The entry from " + when + " will be removed. This can’t be undone.", "Delete")
      .then(ok => {
        if (!ok) return;
        // Remember where it sat, so focus can land on its neighbour instead
        // of being lost with the removed button.
        const items = Array.from(entriesEl.children);
        const index = items.findIndex(li => li.dataset.id === id);
        entries = entries.filter(e => e.id !== id);
        if (idInput.value === id) resetForm();
        save();
        render();
        focusEntryAt(index);
        announce("Entry deleted.");
      });
  }

  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function focusEntryAt(index) {
    const items = entriesEl.children;
    const target = items[Math.min(index, items.length - 1)];
    const heading = target ? target.querySelector(".entry-when") : document.getElementById("log-heading");
    heading.focus();
  }

  form.addEventListener("submit", e => {
    e.preventDefault();
    const data = { datetime: dtInput.value || nowLocalValue() };
    let hasContent = false;
    FIELDS.forEach(f => {
      const el = form.elements[f.key];
      const val = el ? el.value.trim() : "";
      data[f.key] = val;
      if (f.key !== "window" && val) hasContent = true;
    });

    if (!hasContent) {
      showFormError(true);
      triggerInput.focus();
      return;
    }

    const editingId = idInput.value;
    if (editingId) {
      const idx = entries.findIndex(en => en.id === editingId);
      if (idx !== -1) entries[idx] = Object.assign({}, entries[idx], data);
    } else {
      data.id = uid();
      entries.push(data);
    }
    save();
    render();
    resetForm();
    announce(editingId ? "Entry updated." : "Entry saved.");
  });

  cancelEditBtn.addEventListener("click", resetForm);
  form.addEventListener("input", () => {
    dirty = true;
    if (!formError.hidden) showFormError(false);
    updateDiscardButton();
    scheduleDraftSave();
  });
  discardBtn.addEventListener("click", () => {
    resetForm();
    triggerInput.focus();
    announce("Draft discarded.");
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      saveDraft(); // don't wait for the debounce if the app is being left
    } else if (!dirty && !idInput.value) {
      // Coming back to an untouched form (e.g. the installed app resumed hours
      // later): "When" should be now, not when the page was first opened.
      dtInput.value = nowLocalValue();
    }
  });
  window.addEventListener("pagehide", saveDraft);
  // Announce the number of matches once typing pauses, not on every keystroke.
  let searchTimer;
  searchEl.addEventListener("input", () => {
    const r = render();
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      announce(r.query ? r.shown + " of " + plural(r.total, "entry", "entries") + " match." : "Showing all entries.");
    }, 500);
  });

  // --- Markdown export ----------------------------------------------------
  function entryToMarkdown(en) {
    const lines = ["## " + (en.datetime ? en.datetime.replace("T", " ") : "Undated"), ""];
    FIELDS.forEach(f => {
      const val = (en[f.key] || "").trim();
      if (!val) return;
      // Extra lines become indented continuation lines of the same list item,
      // which the importer reads back into the field (blank lines collapse).
      const parts = val.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      lines.push("- **" + f.label + ":** " + parts[0]);
      parts.slice(1).forEach(p => { lines.push("  " + p); });
    });
    lines.push("");
    return lines.join("\n");
  }

  function buildMarkdown() {
    const sorted = entries.slice().sort((a, b) => (b.datetime || "").localeCompare(a.datetime || ""));
    const head = [
      "# 🧩 TICES Log",
      "",
      "Tracking Triggers, Images, Cognitions, Emotions & Sensations.",
      "",
      "_Exported " + nowLocalValue().replace("T", " ") + " · " + entries.length +
        (entries.length === 1 ? " entry_" : " entries_"),
      "",
      "---",
      ""
    ].join("\n");
    return head + sorted.map(entryToMarkdown).join("\n");
  }

  function exportMarkdown() {
    if (entries.length === 0) {
      notify("There are no entries to export yet.", true);
      return;
    }
    const name = "tices-log-" + nowLocalValue().slice(0, 10) + ".md";
    const text = buildMarkdown();
    const done = "Exported " + plural(entries.length, "entry", "entries") + " to " + name + ".";

    // On phones and tablets, the share sheet is the reliable way to save a
    // file (Files, Mail, Drive…), notably from an installed app on iOS.
    let file = null;
    try { file = new File([text], name, { type: "text/markdown" }); } catch (e) { /* old browsers */ }
    const touch = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    if (file && touch && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: "TICES Log" })
        .then(() => { notify(done); })
        .catch(err => {
          if (err && err.name === "AbortError") return; // the user closed the sheet
          download(text, name);
          notify(done);
        });
      return;
    }
    download(text, name);
    notify(done);
  }

  function download(text, name) {
    const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => { URL.revokeObjectURL(url); }, 1000);
  }

  // --- Markdown import ----------------------------------------------------
  // Parses entries written as "## <datetime>" headings followed by
  // "- **Label:** value" items. Tolerant of extra prose and unknown keys.
  function parseMarkdown(text) {
    const lines = text.replace(/\r\n/g, "\n").split("\n");
    const result = [];
    let current = null;
    let lastField = null;

    function pushCurrent() {
      if (current) result.push(current);
      current = null;
      lastField = null;
    }

    // At most one leading space: indented lines are continuations, so a value
    // line that happens to look like "- **Image:** …" can't start a new field.
    const fieldRe = /^ ?[-*]\s+\*\*([^:*]+):\*\*\s*(.*)$/;
    const headingRe = /^##\s+(.+?)\s*$/;

    lines.forEach(line => {
      const h = line.match(headingRe);
      if (h) {
        pushCurrent();
        current = { id: uid(), datetime: normalizeDate(h[1]) };
        return;
      }
      const m = line.match(fieldRe);
      if (m && current) {
        const field = FIELD_BY_LABEL[m[1].trim().toLowerCase()];
        if (field) {
          current[field.key] = m[2].trim();
          lastField = field.key;
        } else {
          lastField = null; // don't fold an unknown field's lines into the previous one
        }
        return;
      }
      // Continuation line for a multi-line field value.
      if (current && lastField && line.trim() && !/^#/.test(line) && !/^---/.test(line)) {
        current[lastField] += "\n" + line.trim();
      }
    });
    pushCurrent();

    // Keep only entries that carry at least one recognised field.
    return result.filter(en => FIELDS.some(f => (en[f.key] || "").trim()));
  }

  function normalizeDate(raw) {
    const s = raw.trim();
    if (/undated/i.test(s)) return "";
    // "2026-06-23 14:30" -> "2026-06-23T14:30"
    const m = s.match(/^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}))?/);
    if (m) return m[1] + (m[2] ? "T" + m[2] : "");
    const d = new Date(s);
    if (!isNaN(d.getTime())) {
      const pad = n => String(n).padStart(2, "0");
      return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) +
        "T" + pad(d.getHours()) + ":" + pad(d.getMinutes());
    }
    return "";
  }

  function importMarkdown(text) {
    const parsed = parseMarkdown(text);
    if (parsed.length === 0) {
      notify("No TICES entries were found in that file.", true);
      return;
    }
    // De-duplicate against existing entries by datetime + trigger.
    const existingKeys = {};
    entries.forEach(en => {
      existingKeys[(en.datetime || "") + "|" + (en.trigger || "")] = true;
    });
    let added = 0;
    parsed.forEach(en => {
      const key = (en.datetime || "") + "|" + (en.trigger || "");
      if (existingKeys[key]) return;
      existingKeys[key] = true;
      entries.push(sanitizeEntry(en));
      added++;
    });
    save();
    render();
    const skipped = parsed.length - added;
    notify("Imported " + plural(added, "entry", "entries") +
      (skipped ? "; " + plural(skipped, "duplicate", "duplicates") + " skipped" : "") + ".");
  }

  // --- Toolbar wiring ------------------------------------------------------
  document.getElementById("export-btn").addEventListener("click", exportMarkdown);

  const importInput = document.getElementById("import-input");
  document.getElementById("import-btn").addEventListener("click", () => {
    importInput.click();
  });
  importInput.addEventListener("change", () => {
    const file = importInput.files && importInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => { importMarkdown(String(reader.result || "")); };
    reader.onerror = () => { notify("Couldn’t read that file.", true); };
    reader.readAsText(file);
    importInput.value = "";
  });

  document.getElementById("clear-btn").addEventListener("click", () => {
    if (entries.length === 0) return;
    confirmAction("Delete all " + plural(entries.length, "entry", "entries") + "?",
      "Export first if you want a backup. This can’t be undone.", "Delete all")
      .then(ok => {
        if (!ok) return;
        entries = [];
        save();
        render();
        document.getElementById("log-heading").focus();
        announce("All entries deleted.");
      });
  });

  // --- App updates --------------------------------------------------------
  // The version comes from <html data-version>; tools/check-version.mjs keeps
  // it in step with the service worker and the changelog.
  const APP_VERSION = document.documentElement.getAttribute("data-version") || "";
  const SEEN_KEY = "tices-log/seen-version";
  const CHANGELOG_URL = "https://github.com/marcagba/tices-log/blob/main/CHANGELOG.md";
  const updateBox = document.getElementById("app-update");
  let reloading = false;

  function updateAction(label, onClick) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "text-btn";
    b.textContent = label;
    b.addEventListener("click", onClick);
    return b;
  }

  // Hiding the box with focus inside it would drop keyboard and screen
  // reader users at the top of the document; put them on the title instead.
  function hideUpdate() {
    const hadFocus = updateBox.contains(document.activeElement);
    updateBox.hidden = true;
    if (hadFocus) document.getElementById("app-title").focus();
  }

  function showUpdate(text, actions) {
    updateBox.querySelector(".app-update-text").textContent = text;
    const holder = updateBox.querySelector(".app-update-actions");
    holder.replaceChildren(...actions);
    updateBox.hidden = false;
    announce(text);
  }

  // Once, on the first launch of a new version. Not on a first visit: there
  // is nothing to compare with. People who used the app before this existed
  // have entries but no stored version, so they do get it.
  function noteUpdated() {
    if (!APP_VERSION) return;
    let seen = null;
    try { seen = localStorage.getItem(SEEN_KEY); } catch (e) { /* ignore */ }
    if (seen === APP_VERSION) return;
    try { localStorage.setItem(SEEN_KEY, APP_VERSION); } catch (e) { /* best effort */ }
    if (!seen && !entries.length) return;
    const link = document.createElement("a");
    link.href = CHANGELOG_URL;
    link.textContent = "What’s new";
    showUpdate("Updated to version " + APP_VERSION + ".", [link, updateAction("Dismiss", hideUpdate)]);
  }

  // A new version finished downloading while the app is open. It waits until
  // the person chooses Reload (or the next launch); nothing reloads on its own.
  // An unsaved entry is kept as a draft first. With no waiting worker (another
  // tab already switched to the new version), Reload just reloads.
  function offerReload(worker) {
    showUpdate("A new version is ready.", [
      updateAction("Reload", () => {
        saveDraft();
        reloading = true;
        if (worker && worker.state === "installed") worker.postMessage({ type: "SKIP_WAITING" });
        else location.reload();
      }),
      updateAction("Later", hideUpdate)
    ]);
  }

  // --- Init ---------------------------------------------------------------
  load();
  render();
  if (!restoreDraft()) resetForm(); // resetForm would clear a saved draft
  noteUpdated();

  // Offline support / installable app (needs http(s); skipped for file://).
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    // On a first visit nothing controls the page yet, and the first install
    // taking control is not an update.
    let hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (reloading) location.reload();
      // Another tab switched to the new version; this one still runs the old.
      else if (hadController) offerReload(null);
      hadController = true;
    });
    window.addEventListener("load", () => {
      // updateViaCache "none": update checks never get sw.js from the HTTP cache.
      navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(reg => {
        let watched = null;
        function watch(worker) {
          if (!worker || worker === watched) return;
          watched = worker;
          worker.addEventListener("statechange", () => {
            // No controller: this is the first install, not an update.
            if (worker.state === "installed" && navigator.serviceWorker.controller) offerReload(worker);
          });
        }
        if (reg.waiting && navigator.serviceWorker.controller) offerReload(reg.waiting);
        // A download may have started before register() resolved.
        watch(reg.installing);
        reg.addEventListener("updatefound", () => watch(reg.installing));
        // An installed app can stay open for days: look for a new version
        // when it comes back to the foreground.
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") reg.update().catch(() => {});
        });
      }).catch(() => {});
    });
  }
})();
