(function () {
  "use strict";

  var cfg = window.SITE_CONFIG || {};
  var form = document.getElementById("bookingForm");
  if (!form) return;

  var groupsList = document.getElementById("groupsList");
  var groupsNote = document.getElementById("groupsNote");
  var select = document.getElementById("group");
  var nameInput = document.getElementById("name");
  var phoneInput = document.getElementById("phone");
  var noteInput = document.getElementById("note");
  var errorBox = document.getElementById("formError");
  var submitBtn = document.getElementById("submitBtn");
  var successPanel = document.getElementById("successPanel");
  var successSummary = document.getElementById("successSummary");
  var againBtn = document.getElementById("againBtn");
  var heroSeats = document.getElementById("heroSeats");
  var yearEl = document.getElementById("year");

  var groups = [];

  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  /* ---------- بيانات التواصل ---------- */
  var placeAddress = document.getElementById("placeAddress");
  var placePhone = document.getElementById("placePhone");
  if (placeAddress && cfg.address) placeAddress.textContent = cfg.address;
  if (placePhone && cfg.phoneLabel) placePhone.textContent = cfg.phoneLabel;

  /* ---------- نداء قاعدة البيانات ---------- */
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
          err.code = data && data.code;
          err.raw = data;
          throw err;
        }
        return data;
      });
    });
  }

  /* ---------- أدوات ---------- */
  function showError(message) {
    errorBox.textContent = message;
    errorBox.classList.add("show");
    errorBox.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  function clearError() {
    errorBox.textContent = "";
    errorBox.classList.remove("show");
  }

  function seatsLeft(g) {
    return Math.max(0, Number(g.capacity) - Number(g.taken));
  }

  function seatsClass(left, g) {
    if (left <= 0) return "none";
    if (left <= Math.max(1, Math.round(Number(g.capacity) * 0.3))) return "low";
    return "";
  }

  /* ---------- كروت المجموعات ---------- */
  function renderGroups() {
    groupsList.textContent = "";

    if (!groups.length) {
      var empty = document.createElement("div");
      empty.className = "skeleton";
      empty.textContent = "مفيش مجموعات مفتوحة للحجز دلوقتي. جرب تاني بعد شوية.";
      groupsList.appendChild(empty);
      return;
    }

    groups.forEach(function (g) {
      var left = seatsLeft(g);
      var full = left <= 0;
      var cls = seatsClass(left, g);

      var card = document.createElement("article");
      card.className = "group-card" + (full ? " is-full" : "");

      var top = document.createElement("div");
      top.className = "group-top";

      var title = document.createElement("h3");
      title.className = "group-name";
      title.textContent = g.name;
      if (g.is_placeholder) {
        var tag = document.createElement("span");
        tag.className = "tag";
        tag.textContent = "ميعاد مبدئي";
        tag.title = "الميعاد مبدئي — الأستاذ هيظبطه";
        title.appendChild(tag);
      }
      top.appendChild(title);

      if (full) {
        var closed = document.createElement("span");
        closed.className = "tag tag-soft";
        closed.textContent = "اكتملت";
        top.appendChild(closed);
      }
      card.appendChild(top);

      var when = document.createElement("p");
      when.className = "group-when";
      var day = document.createElement("span");
      day.textContent = g.day_label;
      var time = document.createElement("span");
      time.textContent = g.time_label;
      var price = document.createElement("span");
      price.textContent = (cfg.priceLabel || "150 جنيه") + " للحصة";
      when.appendChild(day);
      when.appendChild(time);
      when.appendChild(price);
      card.appendChild(when);

      var foot = document.createElement("div");
      foot.className = "group-foot";

      var seats = document.createElement("div");
      seats.className = "seats";
      var seatsText = document.createElement("span");
      seatsText.className = "seats-text " + cls;
      seatsText.textContent = full
        ? "مفيش أماكن فاضية"
        : "فاضل " + left + " من " + g.capacity + " مكان";
      var bar = document.createElement("div");
      bar.className = "bar " + cls;
      var fill = document.createElement("i");
      var pct = Math.min(100, Math.round((Number(g.taken) / Number(g.capacity)) * 100));
      fill.style.width = pct + "%";
      bar.appendChild(fill);
      seats.appendChild(seatsText);
      seats.appendChild(bar);
      foot.appendChild(seats);

      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = full ? "btn btn-ghost btn-sm" : "btn btn-primary btn-sm";
      btn.textContent = full ? "اكتملت" : "احجز هنا";
      if (full) {
        btn.disabled = true;
      } else {
        btn.addEventListener("click", function () {
          select.value = String(g.id);
          clearError();
          document.getElementById("book").scrollIntoView({ behavior: "smooth", block: "start" });
          setTimeout(function () { nameInput.focus(); }, 400);
        });
      }
      foot.appendChild(btn);
      card.appendChild(foot);

      groupsList.appendChild(card);
    });

    var totalLeft = groups.reduce(function (sum, g) { return sum + seatsLeft(g); }, 0);
    if (heroSeats) {
      heroSeats.textContent = totalLeft > 0
        ? "فاضل " + totalLeft + " مكان في " + groups.length + " مجموعات"
        : "كل المجموعات مكتملة دلوقتي";
    }
  }

  function renderSelect() {
    var current = select.value;
    select.textContent = "";
    var first = document.createElement("option");
    first.value = "";
    first.textContent = "اختار المجموعة";
    select.appendChild(first);

    groups.forEach(function (g) {
      var left = seatsLeft(g);
      var opt = document.createElement("option");
      opt.value = String(g.id);
      opt.textContent = g.name + " — " + g.day_label + " " + g.time_label +
        (left > 0 ? " (فاضل " + left + ")" : " (اكتملت)");
      if (left <= 0) opt.disabled = true;
      select.appendChild(opt);
    });

    if (current) select.value = current;
  }

  function loadGroups() {
    return rpc("samah_public_groups").then(function (rows) {
      groups = (rows || []).filter(function (g) { return g.is_active !== false; });
      renderGroups();
      renderSelect();
      if (groupsNote) {
        var placeholders = groups.some(function (g) { return g.is_placeholder; });
        groupsNote.hidden = !placeholders;
        groupsNote.textContent = placeholders
          ? "المواعيد اللي عليها علامة «ميعاد مبدئي» لسه مش نهائية، والأستاذ هيظبطها قريبًا. الحجز مفتوح."
          : "";
      }
    }).catch(function () {
      groupsList.textContent = "";
      var box = document.createElement("div");
      box.className = "skeleton";
      box.textContent = "مش قادر أحمّل المجموعات دلوقتي. اعمل تحديث للصفحة وجرب تاني.";
      groupsList.appendChild(box);
    });
  }

  /* ---------- التحقق ---------- */
  function validate(data) {
    if (!data.name || data.name.trim().length < 3) return "اكتب الاسم بالكامل (3 حروف على الأقل).";
    var digits = data.phone.replace(/[\s\-()]/g, "");
    if (!/^01\d{9}$/.test(digits)) return "رقم الموبايل لازم يبدأ بـ 01 ويكون 11 رقم.";
    if (!data.group_id) return "اختار المجموعة اللي تحب تحجز فيها.";
    return null;
  }

  function messageFor(err) {
    var m = String((err && err.message) || "");
    if (m.indexOf("group_full") > -1) return "المجموعة دي اتملت للأسف. اختار مجموعة تانية.";
    if (m.indexOf("already_booked") > -1) return "الرقم ده محجوز بالفعل في المجموعة دي.";
    if (m.indexOf("group_closed") > -1) return "المجموعة دي اتقفلت للحجز. اختار مجموعة تانية.";
    if (m.indexOf("group_not_found") > -1) return "المجموعة مش موجودة. اعمل تحديث للصفحة وجرب تاني.";
    if (m.indexOf("lesson_bookings_phone_check") > -1 || m.indexOf("student_name") > -1) return "راجع البيانات: الاسم والرقم مطلوبين صح.";
    return "مش قادر أسجل الحجز دلوقتي. جرب تاني بعد شوية.";
  }

  /* ---------- إرسال ---------- */
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    clearError();

    var data = {
      name: nameInput.value.trim(),
      phone: phoneInput.value.trim(),
      group_id: select.value ? Number(select.value) : null,
      note: noteInput.value.trim()
    };

    var problem = validate(data);
    if (problem) { showError(problem); return; }

    var chosen = groups.filter(function (g) { return Number(g.id) === data.group_id; })[0];

    submitBtn.disabled = true;
    submitBtn.textContent = "بيتم الحجز…";

    rpc("samah_book_seat", {
      p_group_id: data.group_id,
      p_name: data.name,
      p_phone: data.phone,
      p_note: data.note || null
    }).then(function (result) {
      form.hidden = true;
      successPanel.hidden = false;
      var parts = [];
      if (result && result.group_name) parts.push(result.group_name);
      if (result && result.day_label) parts.push(result.day_label);
      if (result && result.time_label) parts.push(result.time_label);
      successSummary.textContent = data.name + " — " + (parts.join(" · ") || (chosen ? chosen.name : "المجموعة"));
      successPanel.scrollIntoView({ block: "center", behavior: "smooth" });
      loadGroups();
    }).catch(function (err) {
      showError(messageFor(err));
      if (String(err.message || "").indexOf("group_full") > -1 || String(err.message || "").indexOf("group_closed") > -1) {
        loadGroups();
      }
    }).then(function () {
      submitBtn.disabled = false;
      submitBtn.textContent = "تأكيد الحجز";
    });
  });

  againBtn.addEventListener("click", function () {
    form.reset();
    form.hidden = false;
    successPanel.hidden = true;
    clearError();
    loadGroups();
    document.getElementById("book").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  loadGroups();
})();
