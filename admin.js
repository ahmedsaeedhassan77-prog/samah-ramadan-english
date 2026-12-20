(function () {
  "use strict";

  var cfg = window.SITE_CONFIG || {};
  var STORAGE_KEY = "samahAdminPw";
  var password = "";

  var gateCard = document.getElementById("gateCard");
  var gateForm = document.getElementById("gateForm");
  var gateError = document.getElementById("gateError");
  var gateBtn = document.getElementById("gateBtn");
  var passwordInput = document.getElementById("password");
  var listCard = document.getElementById("listCard");
  var logoutBtn = document.getElementById("logoutBtn");
  var bookingsEl = document.getElementById("bookings");
  var groupsEditor = document.getElementById("groupsEditor");
  var filterGroup = document.getElementById("filterGroup");
  var filterStatus = document.getElementById("filterStatus");
  var refreshBtn = document.getElementById("refreshBtn");
  var statPending = document.getElementById("statPending");
  var statConfirmed = document.getElementById("statConfirmed");
  var statSeats = document.getElementById("statSeats");
  var toastEl = document.getElementById("toast");

  var groups = [];
  var bookings = [];

  /* ---------- أدوات ---------- */
  function rpc(fn, body) {
    return fetch(cfg.supabaseUrl + "/rest/v1/rpc/" + fn, {
      method: "POST",
      headers: {
        "apikey": cfg.supabaseKey,
        "Authorization": "Bearer " + cfg.supabaseKey,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body || {})
    }).then(function (res) {
      return res.text().then(function (text) {
        var data = null;
        try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
        if (!res.ok) {
          var err = new Error((data && data.message) || ("HTTP " + res.status));
          if (res.status === 401 || res.status === 403 || String(err.message).indexOf("unauthorized") > -1) {
            err.unauthorized = true;
          }
          throw err;
        }
        return data;
      });
    });
  }

  function toast(message) {
    toastEl.textContent = message;
    toastEl.classList.add("show");
    setTimeout(function () { toastEl.classList.remove("show"); }, 2200);
  }

  function relativeTime(iso) {
    var diff = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (diff < 1) return "دلوقتي";
    if (diff < 60) return "من " + diff + " دقيقة";
    if (diff < 60 * 24) return "من " + Math.round(diff / 60) + " ساعة";
    if (diff < 60 * 48) return "امبارح";
    return "من " + Math.round(diff / (60 * 24)) + " يوم";
  }

  function statusLabel(status) {
    if (status === "confirmed") return "مؤكد";
    if (status === "cancelled") return "ملغي";
    return "مستني تأكيد";
  }

  function seatsLeft(g) {
    return Math.max(0, Number(g.capacity) - Number(g.taken));
  }

  function showGateError(message) {
    gateError.textContent = message;
    gateError.classList.add("show");
  }

  function clearGateError() {
    gateError.textContent = "";
    gateError.classList.remove("show");
  }

  /* ---------- الدخول ---------- */
  function openList() {
    gateCard.hidden = true;
    listCard.hidden = false;
    logoutBtn.hidden = false;
    loadAll();
  }

  function lock() {
    password = "";
    sessionStorage.removeItem(STORAGE_KEY);
    gateCard.hidden = false;
    listCard.hidden = true;
    logoutBtn.hidden = true;
    passwordInput.value = "";
  }

  gateForm.addEventListener("submit", function (event) {
    event.preventDefault();
    clearGateError();
    var value = passwordInput.value;
    if (!value) { showGateError("اكتب الباسورد الأول."); return; }

    gateBtn.disabled = true;
    gateBtn.textContent = "بيتم الدخول…";

    rpc("samah_admin_bookings", { p_password: value }).then(function () {
      password = value;
      sessionStorage.setItem(STORAGE_KEY, value);
      openList();
    }).catch(function (err) {
      if (err.unauthorized) showGateError("الباسورد غلط. جرب تاني.");
      else showGateError("مش قادر أوصل للحجوزات دلوقتي. جرب تاني بعد شوية.");
    }).then(function () {
      gateBtn.disabled = false;
      gateBtn.textContent = "دخول";
    });
  });

  logoutBtn.addEventListener("click", lock);

  /* ---------- تحميل ---------- */
  function loadAll() {
    bookingsEl.textContent = "";
    var loading = document.createElement("div");
    loading.className = "skeleton";
    loading.textContent = "بيتم تحميل الحجوزات…";
    bookingsEl.appendChild(loading);

    Promise.all([
      rpc("samah_admin_bookings", { p_password: password }),
      rpc("samah_admin_groups", { p_password: password })
    ]).then(function (res) {
      bookings = res[0] || [];
      groups = res[1] || [];
      renderStats();
      renderFilters();
      renderBookings();
      renderGroups();
    }).catch(function (err) {
      if (err.unauthorized) {
        lock();
        showGateError("الباسورد مش صحيح. اكتبه تاني.");
        return;
      }
      bookingsEl.textContent = "";
      var box = document.createElement("div");
      box.className = "skeleton";
      box.textContent = "مش قادر أجيب الحجوزات دلوقتي. جرب زرار تحديث.";
      bookingsEl.appendChild(box);
    });
  }

  function renderStats() {
    var pending = bookings.filter(function (b) { return b.status === "pending"; }).length;
    var confirmed = bookings.filter(function (b) { return b.status === "confirmed"; }).length;
    var seats = groups.reduce(function (sum, g) {
      return sum + (g.is_active === false ? 0 : seatsLeft(g));
    }, 0);
    statPending.textContent = String(pending);
    statConfirmed.textContent = String(confirmed);
    statSeats.textContent = String(seats);
  }

  function renderFilters() {
    var current = filterGroup.value;
    filterGroup.textContent = "";
    var all = document.createElement("option");
    all.value = "";
    all.textContent = "كل المجموعات";
    filterGroup.appendChild(all);
    groups.forEach(function (g) {
      var opt = document.createElement("option");
      opt.value = String(g.id);
      opt.textContent = g.name + " (" + seatsLeft(g) + " فاضي)";
      filterGroup.appendChild(opt);
    });
    if (current) filterGroup.value = current;
  }

  function renderBookings() {
    bookingsEl.textContent = "";
    var gid = filterGroup.value;
    var st = filterStatus.value;
    var rows = bookings.filter(function (b) {
      if (gid && String(b.group_id) !== gid) return false;
      if (st && b.status !== st) return false;
      return true;
    });

    if (!rows.length) {
      var empty = document.createElement("div");
      empty.className = "skeleton";
      empty.textContent = bookings.length
        ? "مفيش حجوزات بالفلتر ده."
        : "مفيش حجوزات لسه. أول ما حد يحجز هيظهر هنا.";
      bookingsEl.appendChild(empty);
      return;
    }

    rows.forEach(function (b) {
      var item = document.createElement("div");
      item.className = "booking";

      var info = document.createElement("div");

      var top = document.createElement("div");
      top.className = "booking-top";
      var name = document.createElement("span");
      name.className = "booking-name";
      name.textContent = b.student_name;
      top.appendChild(name);
      var status = document.createElement("span");
      status.className = "status " + b.status;
      status.textContent = statusLabel(b.status);
      top.appendChild(status);
      info.appendChild(top);

      var meta = document.createElement("div");
      meta.className = "booking-meta";
      var phoneLink = document.createElement("a");
      phoneLink.href = "tel:" + String(b.phone).replace(/\s/g, "");
      phoneLink.textContent = b.phone;
      phoneLink.style.fontWeight = "700";
      meta.appendChild(phoneLink);
      meta.appendChild(document.createTextNode(" · " + (b.group_name || "مجموعة") + " · " + relativeTime(b.created_at)));
      info.appendChild(meta);

      if (b.note) {
        var note = document.createElement("div");
        note.className = "booking-note";
        note.textContent = b.note;
        info.appendChild(note);
      }

      item.appendChild(info);

      var actions = document.createElement("div");
      actions.className = "booking-actions";

      if (b.status !== "confirmed") {
        actions.appendChild(actionBtn("تأكيد", "primary", function () { setStatus(b.id, "confirmed"); }));
      }
      if (b.status !== "cancelled") {
        actions.appendChild(actionBtn("إلغاء", "ghost", function () { setStatus(b.id, "cancelled"); }));
      }
      if (b.status !== "pending") {
        actions.appendChild(actionBtn("رجّع للانتظار", "ghost", function () { setStatus(b.id, "pending"); }));
      }
      item.appendChild(actions);

      bookingsEl.appendChild(item);
    });
  }

  function actionBtn(label, kind, handler) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn btn-" + kind + " btn-sm";
    btn.textContent = label;
    btn.addEventListener("click", function () {
      btn.disabled = true;
      handler();
    });
    return btn;
  }

  function setStatus(id, status) {
    rpc("samah_admin_set_status", { p_password: password, p_id: id, p_status: status })
      .then(function () {
        toast(status === "confirmed" ? "تم تأكيد الحجز" : status === "cancelled" ? "تم إلغاء الحجز" : "رجع للانتظار");
        loadAll();
      })
      .catch(function (err) {
        if (err.unauthorized) { lock(); showGateError("الباسورد مش صحيح."); return; }
        toast("مش نافع، جرب تاني");
        loadAll();
      });
  }

  /* ---------- تعديل المجموعات ---------- */
  function renderGroups() {
    groupsEditor.textContent = "";
    if (!groups.length) {
      var empty = document.createElement("div");
      empty.className = "skeleton";
      empty.textContent = "مفيش مجموعات مسجلة.";
      groupsEditor.appendChild(empty);
      return;
    }

    groups.forEach(function (g) {
      var row = document.createElement("div");
      row.className = "group-edit";

      var inputs = document.createElement("div");
      inputs.className = "row";

      var nameField = field("الاسم / المستوى", "text", g.name);
      var dayField = field("اليوم", "text", g.day_label);
      var timeField = field("الميعاد", "text", g.time_label);
      var capField = field("السعة", "number", g.capacity);
      capField.input.min = "1";
      capField.input.max = "70";

      inputs.appendChild(nameField.wrap);
      inputs.appendChild(dayField.wrap);
      inputs.appendChild(timeField.wrap);
      inputs.appendChild(capField.wrap);
      row.appendChild(inputs);

      var checks = document.createElement("div");
      checks.className = "checks";

      var activeLabel = document.createElement("label");
      var activeInput = document.createElement("input");
      activeInput.type = "checkbox";
      activeInput.checked = g.is_active !== false;
      activeLabel.appendChild(activeInput);
      activeLabel.appendChild(document.createTextNode("مفتوحة للحجز"));
      checks.appendChild(activeLabel);

      var phLabel = document.createElement("label");
      var phInput = document.createElement("input");
      phInput.type = "checkbox";
      phInput.checked = !!g.is_placeholder;
      phLabel.appendChild(phInput);
      phLabel.appendChild(document.createTextNode("بيانات مؤقتة (تظهر علامة «مؤقت» على الموقع)"));
      checks.appendChild(phLabel);

      var taken = document.createElement("span");
      taken.style.fontSize = "12px";
      taken.style.color = "var(--ink-soft)";
      taken.textContent = "محجوز: " + g.taken + " من " + g.capacity;
      checks.appendChild(taken);

      row.appendChild(checks);

      var save = document.createElement("button");
      save.type = "button";
      save.className = "btn btn-ghost btn-sm";
      save.textContent = "حفظ";
      save.addEventListener("click", function () {
        var payload = {
          p_password: password,
          p_id: g.id,
          p_name: nameField.input.value.trim(),
          p_day: dayField.input.value.trim(),
          p_time: timeField.input.value.trim(),
          p_capacity: Number(capField.input.value),
          p_is_active: activeInput.checked,
          p_is_placeholder: phInput.checked
        };
        if (!payload.p_name || !payload.p_day || !payload.p_time) {
          toast("اكمل الاسم واليوم والميعاد");
          return;
        }
        if (!(payload.p_capacity >= 1)) {
          toast("السعة لازم تكون 1 على الأقل");
          return;
        }
        save.disabled = true;
        save.textContent = "بيتم الحفظ…";
        rpc("samah_admin_save_group", payload).then(function () {
          toast("تم حفظ المجموعة");
          loadAll();
        }).catch(function (err) {
          if (err.unauthorized) { lock(); showGateError("الباسورد مش صحيح."); return; }
          toast("مش نافع، جرب تاني");
          save.disabled = false;
          save.textContent = "حفظ";
        });
      });
      row.appendChild(save);

      groupsEditor.appendChild(row);
    });
  }

  function field(labelText, type, value) {
    var wrap = document.createElement("div");
    var label = document.createElement("label");
    label.textContent = labelText;
    var input = document.createElement("input");
    input.type = type;
    input.value = value === null || value === undefined ? "" : String(value);
    wrap.appendChild(label);
    wrap.appendChild(input);
    return { wrap: wrap, input: input };
  }

  refreshBtn.addEventListener("click", loadAll);
  filterGroup.addEventListener("change", renderBookings);
  filterStatus.addEventListener("change", renderBookings);

  /* ---------- بداية ---------- */
  var saved = sessionStorage.getItem(STORAGE_KEY);
  if (saved) {
    password = saved;
    openList();
  } else {
    passwordInput.focus();
  }
})();
