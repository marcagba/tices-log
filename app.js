/* TICES Log — minimalist self-monitoring tool.
 * Entries are stored only in this browser (localStorage) and can be
 * exported / imported as Markdown for backup and portability. */
(function () {
  "use strict";

  var STORAGE_KEY = "tices-log/entries";

  // Field definitions drive the form, rendering, and markdown round-trip.
  // `label` is the Markdown key; keep these stable so old exports keep importing.
  var FIELDS = [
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
  var FIELD_BY_LABEL = Object.create(null);
  FIELDS.forEach(function (f) { FIELD_BY_LABEL[f.label.toLowerCase()] = f; });

  var entries = [];

  // --- Elements -----------------------------------------------------------
  var form = document.getElementById("entry-form");
  var idInput = document.getElementById("entry-id");
  var dtInput = document.getElementById("f-datetime");
  var submitBtn = document.getElementById("submit-btn");
  var cancelEditBtn = document.getElementById("cancel-edit");
  var entriesEl = document.getElementById("entries");
  var emptyEl = document.getElementById("empty-state");
  var countEl = document.getElementById("entry-count");
  var searchEl = document.getElementById("search");
  var tpl = document.getElementById("entry-template");
  var announcer = document.getElementById("announcer");

  // --- Announcements -------------------------------------------------------
  // One polite live region for the whole page. Clearing first makes a repeated
  // message ("Entry saved.") announce again.
  function announce(message) {
    announcer.textContent = "";
    setTimeout(function () { announcer.textContent = message; }, 50);
  }

  // --- Persistence --------------------------------------------------------
  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      entries = Array.isArray(parsed) ? parsed.map(sanitizeEntry).filter(Boolean) : [];
    } catch (e) {
      entries = [];
    }
  }

  // Keep only known keys as strings, so corrupted storage can't break rendering.
  function sanitizeEntry(raw) {
    if (!raw || typeof raw !== "object") return null;
    var str = function (v) { return typeof v === "string" ? v : ""; };
    var en = { id: str(raw.id) || uid(), datetime: str(raw.datetime) };
    FIELDS.forEach(function (f) { en[f.key] = str(raw[f.key]); });
    return en;
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    } catch (e) {
      alert("Could not save to this browser's storage. Your changes may not persist.");
    }
    requestPersistence();
  }

  // Ask the browser not to evict the log under storage pressure (e.g. Safari
  // clears data of sites unused for 7 days). Asked once, after the first save,
  // so browsers that show a prompt do it at a meaningful moment.
  var persistenceAsked = false;
  function requestPersistence() {
    if (persistenceAsked || !entries.length) return;
    persistenceAsked = true;
    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persisted().then(function (already) {
        if (!already) return navigator.storage.persist();
      }).catch(function () {});
    }
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  // --- Date helpers -------------------------------------------------------
  // Entries store a local "YYYY-MM-DDTHH:MM" string (no timezone shifting).
  function nowLocalValue() {
    var d = new Date();
    var pad = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) +
      "T" + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }

  function formatWhen(value) {
    if (!value) return "Undated";
    var parts = value.split("T");
    var dateStr = parts[0];
    var timeStr = parts[1] || "";
    var d = new Date(dateStr + "T" + (timeStr || "00:00"));
    if (isNaN(d.getTime())) return value.replace("T", " ");
    var opts = { weekday: "short", year: "numeric", month: "short", day: "numeric" };
    var out = d.toLocaleDateString(undefined, opts);
    if (timeStr) {
      out += " · " + d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
    }
    return out;
  }

  // --- Rendering ----------------------------------------------------------
  function render() {
    var query = searchEl.value.trim().toLowerCase();
    var sorted = entries.slice().sort(function (a, b) {
      return (b.datetime || "").localeCompare(a.datetime || "");
    });

    var visible = sorted.filter(function (en) {
      if (!query) return true;
      return FIELDS.some(function (f) {
        return (en[f.key] || "").toLowerCase().indexOf(query) !== -1;
      }) || formatWhen(en.datetime).toLowerCase().indexOf(query) !== -1;
    });

    var frag = document.createDocumentFragment();
    visible.forEach(function (en) { frag.appendChild(buildEntryNode(en)); });
    entriesEl.replaceChildren(frag);

    var total = entries.length;
    countEl.textContent = plural(total, "entry", "entries") +
      (query && visible.length !== total ? " · " + visible.length + " shown" : "");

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

  function buildEntryNode(en) {
    var node = tpl.content.firstElementChild.cloneNode(true);
    var when = formatWhen(en.datetime);
    node.dataset.id = en.id;
    var time = node.querySelector(".entry-when time");
    time.textContent = when;
    if (en.datetime) time.dateTime = en.datetime;
    node.querySelectorAll(".when-label").forEach(function (el) { el.textContent = when; });

    var dl = node.querySelector(".entry-body");
    FIELDS.forEach(function (f) {
      var value = (en[f.key] || "").trim();
      if (!value) return;

      var dt = document.createElement("dt");
      if (f.tag) {
        var tag = document.createElement("span");
        tag.className = "tag";
        tag.textContent = f.tag;
        dt.appendChild(tag);
      }
      dt.appendChild(document.createTextNode(f.label));

      var dd = document.createElement("dd");
      if (f.key === "window") {
        var pill = document.createElement("span");
        pill.className = "pill";
        pill.textContent = value;
        dd.appendChild(pill);
      } else {
        dd.textContent = value;
      }
      dl.appendChild(dt);
      dl.appendChild(dd);
    });

    node.querySelector(".edit").addEventListener("click", function () { startEdit(en.id); });
    node.querySelector(".delete").addEventListener("click", function () { removeEntry(en.id); });
    return node;
  }

  // --- Form handling ------------------------------------------------------
  function resetForm() {
    form.reset();
    idInput.value = "";
    dtInput.value = nowLocalValue();
    submitBtn.textContent = "Save entry";
    cancelEditBtn.hidden = true;
    document.querySelector(".reflection").open = false;
  }

  function startEdit(id) {
    var en = entries.find(function (e) { return e.id === id; });
    if (!en) return;
    idInput.value = en.id;
    dtInput.value = en.datetime || nowLocalValue();
    FIELDS.forEach(function (f) {
      var el = form.elements[f.key];
      if (el) el.value = en[f.key] || "";
    });
    if (en.window || en.reflection) document.querySelector(".reflection").open = true;
    submitBtn.textContent = "Update entry";
    cancelEditBtn.hidden = false;
    form.scrollIntoView({ behavior: "smooth", block: "start" });
    dtInput.focus();
  }

  function removeEntry(id) {
    var en = entries.find(function (e) { return e.id === id; });
    var when = en ? formatWhen(en.datetime) : "this entry";
    if (!confirm("Delete the entry from " + when + "? This cannot be undone.")) return;
    entries = entries.filter(function (e) { return e.id !== id; });
    save();
    render();
    announce("Entry deleted.");
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var data = { datetime: dtInput.value || nowLocalValue() };
    var hasContent = false;
    FIELDS.forEach(function (f) {
      var el = form.elements[f.key];
      var val = el ? el.value.trim() : "";
      data[f.key] = val;
      if (f.key !== "window" && val) hasContent = true;
    });

    if (!hasContent) {
      alert("Add at least one of Trigger, Image, Cognition, Emotion or Sensation before saving.");
      return;
    }

    var editingId = idInput.value;
    if (editingId) {
      var idx = entries.findIndex(function (en) { return en.id === editingId; });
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
  // Announce the number of matches once typing pauses, not on every keystroke.
  var searchTimer;
  searchEl.addEventListener("input", function () {
    var r = render();
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () {
      announce(r.query ? r.shown + " of " + plural(r.total, "entry", "entries") + " match." : "Showing all entries.");
    }, 500);
  });

  // --- Markdown export ----------------------------------------------------
  function entryToMarkdown(en) {
    var lines = ["## " + (en.datetime ? en.datetime.replace("T", " ") : "Undated"), ""];
    FIELDS.forEach(function (f) {
      var val = (en[f.key] || "").trim();
      if (!val) return;
      // Extra lines become indented continuation lines of the same list item,
      // which the importer reads back into the field (blank lines collapse).
      var parts = val.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
      lines.push("- **" + f.label + ":** " + parts[0]);
      parts.slice(1).forEach(function (p) { lines.push("  " + p); });
    });
    lines.push("");
    return lines.join("\n");
  }

  function buildMarkdown() {
    var sorted = entries.slice().sort(function (a, b) {
      return (b.datetime || "").localeCompare(a.datetime || "");
    });
    var head = [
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
      alert("There are no entries to export yet.");
      return;
    }
    var blob = new Blob([buildMarkdown()], { type: "text/markdown;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "tices-log-" + nowLocalValue().slice(0, 10) + ".md";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  // --- Markdown import ----------------------------------------------------
  // Parses entries written as "## <datetime>" headings followed by
  // "- **Label:** value" items. Tolerant of extra prose and unknown keys.
  function parseMarkdown(text) {
    var lines = text.replace(/\r\n/g, "\n").split("\n");
    var result = [];
    var current = null;
    var lastField = null;

    function pushCurrent() {
      if (current) result.push(current);
      current = null;
      lastField = null;
    }

    // At most one leading space: indented lines are continuations, so a value
    // line that happens to look like "- **Image:** …" can't start a new field.
    var fieldRe = /^ ?[-*]\s+\*\*([^:*]+):\*\*\s*(.*)$/;
    var headingRe = /^##\s+(.+?)\s*$/;

    lines.forEach(function (line) {
      var h = line.match(headingRe);
      if (h) {
        pushCurrent();
        current = { id: uid(), datetime: normalizeDate(h[1]) };
        return;
      }
      var m = line.match(fieldRe);
      if (m && current) {
        var field = FIELD_BY_LABEL[m[1].trim().toLowerCase()];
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
    return result.filter(function (en) {
      return FIELDS.some(function (f) { return (en[f.key] || "").trim(); });
    });
  }

  function normalizeDate(raw) {
    var s = raw.trim();
    if (/undated/i.test(s)) return "";
    // "2026-06-23 14:30" -> "2026-06-23T14:30"
    var m = s.match(/^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}))?/);
    if (m) return m[1] + (m[2] ? "T" + m[2] : "");
    var d = new Date(s);
    if (!isNaN(d.getTime())) {
      var pad = function (n) { return String(n).padStart(2, "0"); };
      return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) +
        "T" + pad(d.getHours()) + ":" + pad(d.getMinutes());
    }
    return "";
  }

  function importMarkdown(text) {
    var parsed = parseMarkdown(text);
    if (parsed.length === 0) {
      alert("No TICES entries were found in that file.");
      return;
    }
    // De-duplicate against existing entries by datetime + trigger.
    var existingKeys = {};
    entries.forEach(function (en) {
      existingKeys[(en.datetime || "") + "|" + (en.trigger || "")] = true;
    });
    var added = 0;
    parsed.forEach(function (en) {
      var key = (en.datetime || "") + "|" + (en.trigger || "");
      if (existingKeys[key]) return;
      existingKeys[key] = true;
      entries.push(sanitizeEntry(en));
      added++;
    });
    save();
    render();
    var skipped = parsed.length - added;
    alert("Imported " + added + (added === 1 ? " entry" : " entries") +
      (skipped ? " · " + skipped + " duplicate" + (skipped === 1 ? "" : "s") + " skipped" : "") + ".");
  }

  // --- Toolbar wiring ------------------------------------------------------
  document.getElementById("export-btn").addEventListener("click", exportMarkdown);

  var importInput = document.getElementById("import-input");
  document.getElementById("import-btn").addEventListener("click", function () {
    importInput.click();
  });
  importInput.addEventListener("change", function () {
    var file = importInput.files && importInput.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () { importMarkdown(String(reader.result || "")); };
    reader.onerror = function () { alert("Could not read that file."); };
    reader.readAsText(file);
    importInput.value = "";
  });

  document.getElementById("clear-btn").addEventListener("click", function () {
    if (entries.length === 0) return;
    if (!confirm("Delete all " + entries.length + " entries? Export first if you want a backup. This cannot be undone.")) return;
    entries = [];
    save();
    render();
    announce("All entries deleted.");
  });

  // --- Init ---------------------------------------------------------------
  load();
  resetForm();
  render();

  // Offline support / installable app (needs http(s); skipped for file://).
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js").catch(function () {});
    });
  }
})();
