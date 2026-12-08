/* =========================================================
   Shelfwise frontend — plain JavaScript, no build step.
   Talks to the Spring Boot REST API under /api.
   ========================================================= */
(() => {
    "use strict";

    // ---------- helpers ----------
    const $ = (sel, root = document) => root.querySelector(sel);
    const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
    const view = $("#view");

    const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) =>
        ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

    const fmtDate = (iso) => iso
        ? new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
        : "—";
    const rupees = (n) => "₹" + Number(n || 0).toLocaleString("en-IN");
    const initials = (name) => name.replace(/^(Dr\.|Prof\.)\s*/i, "").split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();

    const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

    // Deterministic colours: the same genre / name always gets the same colour.
    const SPINE_COLORS = [
        ["#1f4d45", "#f4efe6"], ["#d9472b", "#fff"], ["#e3a63b", "#1d1b17"], ["#2b3a67", "#f4efe6"],
        ["#6b2d5c", "#fff"], ["#3d6b35", "#fff"], ["#8a5a3b", "#fff"], ["#c9b79c", "#1d1b17"],
        ["#0f6e8c", "#fff"], ["#a33b20", "#fff"], ["#4a463e", "#f4efe6"], ["#b5651d", "#fff"]
    ];
    const hash = (s) => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
    const colorFor = (key) => SPINE_COLORS[hash(key) % SPINE_COLORS.length];

    // ---------- API ----------
    async function api(path, { method = "GET", body } = {}) {
        const res = await fetch("/api" + path, {
            method,
            headers: body ? { "Content-Type": "application/json" } : {},
            body: body ? JSON.stringify(body) : undefined
        });
        if (res.status === 204) return null;
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            const err = new Error(data.message || "Something went wrong (" + res.status + ")");
            err.fields = data.fieldErrors || {};
            throw err;
        }
        return data;
    }

    // ---------- toasts ----------
    function toast(msg, type = "ok") {
        const el = document.createElement("div");
        el.className = "toast " + (type === "error" ? "error" : "");
        el.textContent = msg;
        $("#toasts").appendChild(el);
        setTimeout(() => { el.style.opacity = "0"; el.style.transition = "opacity .3s"; }, 3600);
        setTimeout(() => el.remove(), 4000);
    }
    const fail = (e) => toast(e.message, "error");

    // ---------- theme ----------
    const store = {
        get(k) { try { return localStorage.getItem(k); } catch { return null; } },
        set(k, v) { try { localStorage.setItem(k, v); } catch { /* ignore */ } }
    };
    const setTheme = (t) => { document.documentElement.dataset.theme = t; store.set("sw-theme", t); };
    setTheme(store.get("sw-theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
    $("#themeToggle").addEventListener("click", () =>
        setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));

    // ---------- rules ----------
    let RULES = { loanDays: 14, finePerDay: 5, maxLoans: { STUDENT: 3, FACULTY: 6, STAFF: 4 } };
    api("/rules").then((r) => {
        RULES = r;
        $("#rulesLine").innerHTML = `Loan period <b>${r.loanDays} days</b> · Fine <b>${rupees(r.finePerDay)}/day</b><br>
            Limits: ${Object.entries(r.maxLoans).map(([k, v]) => `${k.toLowerCase()} ${v}`).join(" · ")}`;
    }).catch(() => { $("#rulesLine").textContent = "Couldn't reach the server."; });

    // =========================================================
    // Router
    // =========================================================
    const routes = { dashboard: renderDashboard, catalog: renderCatalog, members: renderMembers, circulation: renderCirculation };

    function parseHash() {
        const [path, query] = location.hash.replace(/^#\/?/, "").split("?");
        return { name: routes[path] ? path : "dashboard", params: new URLSearchParams(query || "") };
    }

    async function router() {
        const { name, params } = parseHash();
        $$(".nav a").forEach((a) => a.classList.toggle("active", a.dataset.route === name));
        closeDrawer();
        try {
            await routes[name](params);
        } catch (e) {
            view.innerHTML = `<div class="empty">Couldn't load this page.<br><small>${esc(e.message)}</small></div>`;
        }
        view.focus({ preventScroll: true });
    }
    window.addEventListener("hashchange", router);
    const refresh = () => { cache = null; return router(); };

    // =========================================================
    // Dashboard
    // =========================================================
    async function renderDashboard() {
        const s = await api("/dashboard");
        const hour = new Date().getHours();
        const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
        const maxMonth = Math.max(1, ...s.loansByMonth.map((m) => m.loans));
        const totalTitles = s.genres.reduce((a, g) => a + g.titles, 0) || 1;
        const today = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });

        view.innerHTML = `
        <header class="page-head">
            <div>
                <p class="eyebrow">${esc(today)}</p>
                <h1 class="page-title">${greet}, <em>librarian.</em></h1>
                <p class="page-sub">${s.activeLoans} books are out today${s.overdueLoans ? `, and <b>${s.overdueLoans}</b> of them are overdue` : " and nothing is overdue"}.</p>
            </div>
            <div class="actions">
                <a class="btn ghost" href="#/catalog">Browse shelves</a>
                <a class="btn primary" href="#/circulation">Issue a book →</a>
            </div>
        </header>

        <section class="stats">
            ${stat("Titles", s.titles, `${s.totalCopies} copies in total`, "var(--teal)")}
            ${stat("On the shelf", s.availableCopies, `${Math.round((s.availableCopies / Math.max(1, s.totalCopies)) * 100)}% available`, "var(--mustard)")}
            ${stat("Members", s.members, "active library cards", "#2b3a67")}
            ${stat("Overdue", s.overdueLoans, `${rupees(s.finesPending)} in pending fines`, "var(--accent)", s.overdueLoans > 0)}
            ${stat("Fines collected", rupees(s.finesCollected), "from returned books", "#6b2d5c")}
        </section>

        <div class="grid-2">
            <div>
                <section class="panel">
                    <h3>Loans per month <small>last 6 months</small></h3>
                    <div class="bars">
                        ${s.loansByMonth.map((m) => `
                            <div class="bar">
                                <div class="bar-fill" style="height:${(m.loans / maxMonth) * 100}%"><span>${m.loans}</span></div>
                                <div class="bar-label">${esc(m.month)}</div>
                            </div>`).join("")}
                    </div>
                </section>
                <section class="panel">
                    <h3>Overdue right now <small>${s.overdue.length} loan${s.overdue.length === 1 ? "" : "s"}</small></h3>
                    ${s.overdue.length ? loanTable(s.overdue, { compact: true }) : `<div class="empty">Every book is on time. Lovely.</div>`}
                </section>
            </div>
            <div>
                <section class="panel">
                    <h3>The collection <small>by genre</small></h3>
                    <div class="shelf-strip">
                        ${s.genres.map((g) => `<div title="${esc(g.genre)}: ${g.titles}" style="flex:${g.titles};background:${colorFor(g.genre)[0]}"></div>`).join("")}
                    </div>
                    <div class="legend">
                        ${s.genres.map((g) => `<span><i style="background:${colorFor(g.genre)[0]}"></i>${esc(g.genre)} · ${Math.round((g.titles / totalTitles) * 100)}%</span>`).join("")}
                    </div>
                </section>
                <section class="panel">
                    <h3>Most borrowed</h3>
                    ${s.topBooks.length ? `<ol class="rank">
                        ${s.topBooks.map((b) => `<li>
                            <div><div class="t"><a href="#" data-book="${b.bookId}">${esc(b.title)}</a></div><div class="a">${esc(b.author)}</div></div>
                            <span class="n">${b.loans}×</span></li>`).join("")}
                    </ol>` : `<div class="empty">No loans yet.</div>`}
                </section>
                <section class="panel">
                    <h3>Recent activity</h3>
                    <ul class="history">
                        ${s.recent.map((l) => `<li>
                            <div><div class="h-t">${esc(l.bookTitle)}</div>
                            <div class="h-d">${esc(l.memberName)} · ${l.status === "RETURNED" ? "returned " + fmtDate(l.returnDate) : "issued " + fmtDate(l.issueDate)}</div></div>
                            ${statusPill(l)}</li>`).join("") || `<li class="empty">Nothing yet.</li>`}
                    </ul>
                </section>
            </div>
        </div>`;
        bindLoanActions(view);
        bindBookLinks(view);
    }

    function stat(label, value, note, tab, alert = false) {
        return `<div class="stat ${alert ? "alert" : ""}" style="--tab:${tab}">
            <div class="stat-label">${esc(label)}</div>
            <div class="stat-value">${esc(value)}</div>
            <div class="stat-note">${esc(note)}</div></div>`;
    }

    // =========================================================
    // Catalogue
    // =========================================================
    const catalogState = { q: "", genre: "", mode: store.get("sw-mode") || "shelf" };

    async function renderCatalog() {
        const genres = await api("/books/genres");
        view.innerHTML = `
        <header class="page-head">
            <div>
                <p class="eyebrow">02 · Catalogue</p>
                <h1 class="page-title">The <em>stacks</em></h1>
                <p class="page-sub">Hover a spine to pull it out, click to open it. Green dot = copies on the shelf.</p>
            </div>
            <div class="actions">
                <div class="seg" id="modeSeg">
                    <button data-mode="shelf" class="${catalogState.mode === "shelf" ? "on" : ""}">Shelf</button>
                    <button data-mode="list" class="${catalogState.mode === "list" ? "on" : ""}">List</button>
                </div>
                <button class="btn primary" id="addBook">+ Add book</button>
            </div>
        </header>
        <div class="toolbar">
            <label class="search"><span aria-hidden="true">⌕</span>
                <input id="bookSearch" type="search" placeholder="Search title, author or ISBN" value="${esc(catalogState.q)}">
            </label>
            <div class="chips" id="genreChips">
                <button class="chip ${catalogState.genre === "" ? "on" : ""}" data-genre="">All</button>
                ${genres.map((g) => `<button class="chip ${catalogState.genre === g ? "on" : ""}" data-genre="${esc(g)}">${esc(g)}</button>`).join("")}
            </div>
        </div>
        <div id="bookResults"><div class="loading">Dusting the shelves…</div></div>`;

        $("#bookSearch").addEventListener("input", debounce((e) => { catalogState.q = e.target.value; loadBooks(); }));
        $("#genreChips").addEventListener("click", (e) => {
            const b = e.target.closest(".chip"); if (!b) return;
            catalogState.genre = b.dataset.genre;
            $$(".chip", $("#genreChips")).forEach((c) => c.classList.toggle("on", c === b));
            loadBooks();
        });
        $("#modeSeg").addEventListener("click", (e) => {
            const b = e.target.closest("button"); if (!b) return;
            catalogState.mode = b.dataset.mode; store.set("sw-mode", b.dataset.mode);
            $$("button", $("#modeSeg")).forEach((x) => x.classList.toggle("on", x === b));
            loadBooks();
        });
        $("#addBook").addEventListener("click", () => bookForm());
        await loadBooks();
    }

    async function loadBooks() {
        const box = $("#bookResults"); if (!box) return;
        const qs = new URLSearchParams({ q: catalogState.q, genre: catalogState.genre });
        const books = await api("/books?" + qs).catch((e) => { fail(e); return []; });
        if (!books.length) { box.innerHTML = `<div class="empty">No books match that search.</div>`; return; }
        box.innerHTML = catalogState.mode === "shelf" ? shelfHtml(books) : bookTableHtml(books);
        bindBookLinks(box);
    }

    function shelfHtml(books) {
        const byGenre = {};
        books.forEach((b) => (byGenre[b.genre] ||= []).push(b));
        return `<div class="bookcase">${Object.entries(byGenre).map(([genre, list]) => `
            <div class="shelf-row">
                <h4>${esc(genre)} <span>${list.length} title${list.length > 1 ? "s" : ""}</span></h4>
                <div class="shelf">${list.map((b, i) => spine(b, i, list.length)).join("")}</div>
            </div>`).join("")}</div>`;
    }

    function spine(b, i, n) {
        const [c, ct] = colorFor(b.title + b.genre);
        const h = 170 + (hash(b.isbn) % 50);
        const w = 38 + Math.min(22, Math.floor(b.title.length / 3));
        const lean = i === n - 1 && n > 2 ? "lean" : "";
        const surname = b.author.split(",")[0].trim().split(" ").pop();
        return `<button class="spine ${lean}" data-book="${b.id}" style="--c:${c};--ct:${ct};--h:${h}px;--w:${w}px"
                    title="${esc(b.title)} — ${esc(b.author)} (${b.availableCopies}/${b.totalCopies} available)">
                    <span class="avail ${b.availableCopies ? "" : "none"}"></span>
                    <span class="st">${esc(b.title)}</span>
                    <span class="sa">${esc(surname.slice(0, 6).toUpperCase())}</span>
                </button>`;
    }

    function bookTableHtml(books) {
        return `<section class="panel"><div class="table-wrap"><table>
            <thead><tr><th>Title</th><th>Genre</th><th>ISBN</th><th>Shelf</th><th>Year</th><th>Available</th></tr></thead>
            <tbody>${books.map((b) => `<tr>
                <td><a href="#" data-book="${b.id}"><b>${esc(b.title)}</b></a><span class="sub">${esc(b.author)}</span></td>
                <td>${esc(b.genre)}</td>
                <td class="mono">${esc(b.isbn)}</td>
                <td class="mono">${esc(b.shelfCode || "—")}</td>
                <td class="mono">${esc(b.publishedYear || "—")}</td>
                <td>${availPill(b)}</td></tr>`).join("")}</tbody></table></div></section>`;
    }

    const availPill = (b) => b.availableCopies > 0
        ? `<span class="pill ok dot">${b.availableCopies} / ${b.totalCopies}</span>`
        : `<span class="pill bad dot">All out</span>`;

    function bindBookLinks(root) {
        $$("[data-book]", root).forEach((el) => el.addEventListener("click", (e) => { e.preventDefault(); openBook(el.dataset.book); }));
        $$("[data-member]", root).forEach((el) => el.addEventListener("click", (e) => { e.preventDefault(); openMember(el.dataset.member); }));
    }

    async function openBook(id) {
        const b = await api("/books/" + id).catch(fail); if (!b) return;
        const [c, ct] = colorFor(b.title + b.genre);
        const out = b.totalCopies - b.availableCopies;
        openDrawer(`
            <div class="cover" style="--c:${c};--ct:${ct}"><div class="ct">${esc(b.title)}</div><div class="ca">${esc(b.author)}</div></div>
            <p class="eyebrow">${esc(b.genre)}</p>
            <h2>${esc(b.title)}</h2>
            <p class="by">by ${esc(b.author)}</p>
            ${b.description ? `<p class="desc">${esc(b.description)}</p>` : ""}
            <dl class="kv">
                <div><dt>ISBN</dt><dd class="mono">${esc(b.isbn)}</dd></div>
                <div><dt>Shelf</dt><dd class="mono">${esc(b.shelfCode || "—")}</dd></div>
                <div><dt>Published</dt><dd>${esc(b.publishedYear || "—")}</dd></div>
                <div><dt>Copies</dt><dd>${b.availableCopies} of ${b.totalCopies} in
                    <div class="copies">${"<i></i>".repeat(b.availableCopies)}${'<i class="out"></i>'.repeat(out)}</div></dd></div>
            </dl>
            <div class="actions">
                <a class="btn primary" href="#/circulation?book=${b.id}" ${b.availableCopies ? "" : "disabled"}>Issue this book</a>
                <button class="btn ghost" id="editBook">Edit</button>
                <button class="btn danger" id="delBook">Delete</button>
            </div>`);
        $("#editBook").addEventListener("click", () => bookForm(b));
        $("#delBook").addEventListener("click", async () => {
            if (!confirm(`Delete "${b.title}"? This can't be undone.`)) return;
            try { await api("/books/" + b.id, { method: "DELETE" }); toast("Book deleted"); closeDrawer(); refresh(); }
            catch (e) { fail(e); }
        });
    }

    function bookForm(b = null) {
        openForm({
            title: b ? "Edit book" : "Add a book",
            submit: b ? "Save changes" : "Add to catalogue",
            values: b || { totalCopies: 1 },
            fields: [
                { name: "title", label: "Title", full: true, required: true },
                { name: "author", label: "Author", required: true },
                { name: "isbn", label: "ISBN", required: true, placeholder: "978…" },
                { name: "genre", label: "Genre", required: true, list: "genreList" },
                { name: "publishedYear", label: "Year", type: "number" },
                { name: "shelfCode", label: "Shelf code", placeholder: "e.g. P-03" },
                { name: "totalCopies", label: "Total copies", type: "number", required: true, min: 1 },
                { name: "description", label: "Description", type: "textarea", full: true }
            ],
            extra: async () => {
                const g = await api("/books/genres").catch(() => []);
                return `<datalist id="genreList">${g.map((x) => `<option value="${esc(x)}">`).join("")}</datalist>`;
            },
            onSubmit: async (data) => {
                data.publishedYear = data.publishedYear ? Number(data.publishedYear) : null;
                data.totalCopies = Number(data.totalCopies);
                const saved = b
                    ? await api("/books/" + b.id, { method: "PUT", body: data })
                    : await api("/books", { method: "POST", body: data });
                toast(b ? "Book updated" : `"${saved.title}" added to the catalogue`);
                refresh();
                if (b) openBook(saved.id);
            }
        });
    }

    // =========================================================
    // Members
    // =========================================================
    let memberQuery = "";

    async function renderMembers() {
        view.innerHTML = `
        <header class="page-head">
            <div>
                <p class="eyebrow">03 · Members</p>
                <h1 class="page-title">Card <em>holders</em></h1>
                <p class="page-sub">Students borrow up to ${RULES.maxLoans.STUDENT}, faculty up to ${RULES.maxLoans.FACULTY}, staff up to ${RULES.maxLoans.STAFF} books at a time.</p>
            </div>
            <div class="actions"><button class="btn primary" id="addMember">+ New member</button></div>
        </header>
        <div class="toolbar">
            <label class="search"><span aria-hidden="true">⌕</span>
                <input id="memberSearch" type="search" placeholder="Search name, email or card number" value="${esc(memberQuery)}">
            </label>
        </div>
        <div id="memberResults"><div class="loading">Fetching the card file…</div></div>`;
        $("#memberSearch").addEventListener("input", debounce((e) => { memberQuery = e.target.value; loadMembers(); }));
        $("#addMember").addEventListener("click", () => memberForm());
        await loadMembers();
    }

    async function loadMembers() {
        const box = $("#memberResults"); if (!box) return;
        const [list, loans] = await Promise.all([
            api("/members?q=" + encodeURIComponent(memberQuery)),
            api("/loans?filter=active")
        ]).catch((e) => { fail(e); return [[], []]; });
        const out = {};
        loans.forEach((l) => (out[l.memberId] = (out[l.memberId] || 0) + 1));
        if (!list.length) { box.innerHTML = `<div class="empty">No members found.</div>`; return; }
        box.innerHTML = `<div class="member-grid">${list.map((m) => `
            <button class="member ${m.active ? "" : "inactive"}" data-member="${m.id}">
                <span class="avatar" style="--c:${colorFor(m.fullName)[0]}">${esc(initials(m.fullName))}</span>
                <span><div class="nm">${esc(m.fullName)}</div><div class="meta">${esc(m.department || "—")}</div></span>
                <span class="tags">
                    <span class="mono">${esc(m.memberCode)}</span>
                    ${m.active
                        ? `<span class="pill ${out[m.id] ? "warn" : "muted"}">${out[m.id] || 0}/${RULES.maxLoans[m.type]} out · ${m.type.toLowerCase()}</span>`
                        : `<span class="pill muted">inactive</span>`}
                </span>
            </button>`).join("")}</div>`;
        bindBookLinks(box);
    }

    async function openMember(id) {
        const [m, loans] = await Promise.all([api("/members/" + id), api("/members/" + id + "/loans")]).catch((e) => { fail(e); return []; });
        if (!m) return;
        const active = loans.filter((l) => l.status === "ISSUED");
        const totalFines = loans.reduce((a, l) => a + l.fine, 0);
        openDrawer(`
            <span class="avatar" style="--c:${colorFor(m.fullName)[0]};width:72px;height:72px;font-size:26px;margin-bottom:16px">${esc(initials(m.fullName))}</span>
            <p class="eyebrow">${esc(m.memberCode)} · ${esc(m.type.toLowerCase())}</p>
            <h2>${esc(m.fullName)}</h2>
            <p class="by">${esc(m.department || "")}${m.active ? "" : " · <b>inactive</b>"}</p>
            <dl class="kv">
                <div><dt>Email</dt><dd style="word-break:break-all">${esc(m.email)}</dd></div>
                <div><dt>Phone</dt><dd>${esc(m.phone || "—")}</dd></div>
                <div><dt>Books out</dt><dd>${active.length} of ${RULES.maxLoans[m.type]}</dd></div>
                <div><dt>Member since</dt><dd>${fmtDate(m.joinedOn)}</dd></div>
                <div><dt>Total borrowed</dt><dd>${loans.length}</dd></div>
                <div><dt>Fines (all time)</dt><dd>${rupees(totalFines)}</dd></div>
            </dl>
            <div class="actions">
                ${m.active ? `<a class="btn primary" href="#/circulation?member=${m.id}">Issue a book</a>` : ""}
                <button class="btn ghost" id="editMember">Edit</button>
                <button class="btn ghost" id="toggleMember">${m.active ? "Deactivate" : "Reactivate"}</button>
                <button class="btn danger" id="delMember">Delete</button>
            </div>
            <h3 style="font-family:var(--serif);margin:28px 0 0">Borrowing history</h3>
            <ul class="history">${loans.map((l) => `<li>
                <div><div class="h-t">${esc(l.bookTitle)}</div>
                <div class="h-d">${fmtDate(l.issueDate)} → ${l.returnDate ? fmtDate(l.returnDate) : "due " + fmtDate(l.dueDate)}${l.fine ? " · " + rupees(l.fine) : ""}</div></div>
                ${statusPill(l)}</li>`).join("") || `<li class="empty">Hasn't borrowed anything yet.</li>`}</ul>`);

        $("#editMember").addEventListener("click", () => memberForm(m));
        $("#toggleMember").addEventListener("click", async () => {
            try { await api(`/members/${m.id}/active?value=${!m.active}`, { method: "PATCH" }); toast(m.active ? "Member deactivated" : "Member reactivated"); refresh(); openMember(m.id); }
            catch (e) { fail(e); }
        });
        $("#delMember").addEventListener("click", async () => {
            if (!confirm(`Delete ${m.fullName}? This can't be undone.`)) return;
            try { await api("/members/" + m.id, { method: "DELETE" }); toast("Member deleted"); closeDrawer(); refresh(); }
            catch (e) { fail(e); }
        });
    }

    function memberForm(m = null) {
        openForm({
            title: m ? "Edit member" : "New library card",
            submit: m ? "Save changes" : "Create card",
            values: m || { type: "STUDENT" },
            fields: [
                { name: "fullName", label: "Full name", full: true, required: true },
                { name: "email", label: "Email", type: "email", required: true },
                { name: "phone", label: "Phone", type: "tel" },
                { name: "type", label: "Member type", type: "select", options: ["STUDENT", "FACULTY", "STAFF"], required: true },
                { name: "department", label: "Department" }
            ],
            onSubmit: async (data) => {
                const saved = m
                    ? await api("/members/" + m.id, { method: "PUT", body: data })
                    : await api("/members", { method: "POST", body: data });
                toast(m ? "Member updated" : `Card ${saved.memberCode} created for ${saved.fullName}`);
                refresh();
                if (m) openMember(saved.id);
            }
        });
    }

    // =========================================================
    // Circulation
    // =========================================================
    let loanFilter = "active";

    async function renderCirculation(params) {
        const [books, members, loans] = await Promise.all([api("/books"), api("/members"), api("/loans?filter=all")]);
        const presetBook = params.get("book") || "";
        const presetMember = params.get("member") || "";
        const counts = {
            active: loans.filter((l) => l.status === "ISSUED").length,
            overdue: loans.filter((l) => l.overdue).length,
            returned: loans.filter((l) => l.status === "RETURNED").length,
            all: loans.length
        };

        view.innerHTML = `
        <header class="page-head">
            <div>
                <p class="eyebrow">04 · Circulation</p>
                <h1 class="page-title">Issue &amp; <em>return</em></h1>
                <p class="page-sub">Books go out for ${RULES.loanDays} days and can be renewed once. Late returns cost ${rupees(RULES.finePerDay)} a day.</p>
            </div>
        </header>

        <section class="panel">
            <h3>New loan</h3>
            <form id="issueForm" class="issue-card" novalidate>
                <div class="field"><label for="iBook">Book</label>
                    <select id="iBook" required><option value="">Choose a book…</option>
                    ${books.map((b) => `<option value="${b.id}" ${String(b.id) === presetBook ? "selected" : ""} ${b.availableCopies ? "" : "disabled"}>
                        ${esc(b.title)} — ${b.availableCopies ? b.availableCopies + " left" : "all out"}</option>`).join("")}
                    </select></div>
                <div class="field"><label for="iMember">Member</label>
                    <select id="iMember" required><option value="">Choose a member…</option>
                    ${members.filter((m) => m.active).map((m) => `<option value="${m.id}" ${String(m.id) === presetMember ? "selected" : ""}>
                        ${esc(m.fullName)} · ${esc(m.memberCode)}</option>`).join("")}
                    </select></div>
                <div class="field"><label for="iDays">Days</label>
                    <input id="iDays" type="number" min="1" max="60" value="${RULES.loanDays}"></div>
                <button class="btn primary" type="submit">Issue book</button>
            </form>
            <div class="issue-preview" id="issuePreview"></div>
        </section>

        <section class="panel">
            <h3>Loans
                <div class="seg" id="loanSeg">
                    ${["active", "overdue", "returned", "all"].map((f) =>
                        `<button data-f="${f}" class="${loanFilter === f ? "on" : ""}">${f[0].toUpperCase() + f.slice(1)}<span class="count">${counts[f]}</span></button>`).join("")}
                </div>
            </h3>
            <div id="loanTable"></div>
        </section>`;

        const drawTable = () => {
            const rows = loans.filter((l) =>
                loanFilter === "active" ? l.status === "ISSUED" :
                loanFilter === "overdue" ? l.overdue :
                loanFilter === "returned" ? l.status === "RETURNED" : true);
            $("#loanTable").innerHTML = rows.length ? loanTable(rows) : `<div class="empty">Nothing here.</div>`;
            bindLoanActions($("#loanTable"));
            bindBookLinks($("#loanTable"));
        };
        $("#loanSeg").addEventListener("click", (e) => {
            const b = e.target.closest("button"); if (!b) return;
            loanFilter = b.dataset.f;
            $$("button", $("#loanSeg")).forEach((x) => x.classList.toggle("on", x === b));
            drawTable();
        });
        drawTable();

        // live preview of the loan
        const preview = async () => {
            const bookId = $("#iBook").value, memberId = $("#iMember").value, days = Number($("#iDays").value) || RULES.loanDays;
            const out = $("#issuePreview");
            if (!bookId || !memberId) { out.textContent = "Pick a book and a member to see the due date."; return; }
            const m = members.find((x) => String(x.id) === memberId);
            const active = loans.filter((l) => String(l.memberId) === memberId && l.status === "ISSUED");
            const due = new Date(); due.setDate(due.getDate() + days);
            const limit = RULES.maxLoans[m.type];
            const warn = active.some((l) => l.overdue) ? " · <b style='color:var(--bad)'>has an overdue book</b>"
                : active.length >= limit ? ` · <b style='color:var(--bad)'>at the ${limit}-book limit</b>` : "";
            out.innerHTML = `Due back <b>${due.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}</b> · ${esc(m.fullName)} has <b>${active.length}/${limit}</b> books out${warn}`;
        };
        ["iBook", "iMember", "iDays"].forEach((id) => $("#" + id).addEventListener("input", preview));
        preview();

        $("#issueForm").addEventListener("submit", async (e) => {
            e.preventDefault();
            const bookId = Number($("#iBook").value), memberId = Number($("#iMember").value);
            if (!bookId || !memberId) { toast("Choose both a book and a member", "error"); return; }
            try {
                const l = await api("/loans", { method: "POST", body: { bookId, memberId, days: Number($("#iDays").value) || null } });
                toast(`"${l.bookTitle}" issued to ${l.memberName}, due ${fmtDate(l.dueDate)}`);
                loanFilter = "active";
                location.hash = "#/circulation";
                if (!presetBook && !presetMember) refresh();
            } catch (err) { fail(err); }
        });
    }

    // ---------- shared loan table ----------
    function statusPill(l) {
        if (l.status === "RETURNED") return `<span class="pill muted">Returned${l.fine ? " · " + rupees(l.fine) : ""}</span>`;
        if (l.overdue) return `<span class="pill bad dot">${l.daysLate}d late · ${rupees(l.fine)}</span>`;
        if (l.daysLeft <= 2) return `<span class="pill warn dot">Due ${l.daysLeft === 0 ? "today" : "in " + l.daysLeft + "d"}</span>`;
        return `<span class="pill ok dot">${l.daysLeft} days left</span>`;
    }

    function loanTable(rows, { compact = false } = {}) {
        return `<div class="table-wrap"><table>
            <thead><tr><th>Book</th><th>Member</th>${compact ? "" : "<th>Issued</th>"}<th>Due</th><th>Status</th><th></th></tr></thead>
            <tbody>${rows.map((l) => `<tr>
                <td><a href="#" data-book="${l.bookId}"><b>${esc(l.bookTitle)}</b></a><span class="sub">${esc(l.bookAuthor)}</span></td>
                <td><a href="#" data-member="${l.memberId}">${esc(l.memberName)}</a><span class="sub mono">${esc(l.memberCode)}</span></td>
                ${compact ? "" : `<td class="mono">${fmtDate(l.issueDate)}</td>`}
                <td class="mono">${fmtDate(l.dueDate)}${l.renewals ? ' <span class="sub">renewed</span>' : ""}</td>
                <td>${statusPill(l)}</td>
                <td style="text-align:right;white-space:nowrap">${l.status === "ISSUED" ? `
                    ${!l.overdue && !l.renewals ? `<button class="btn ghost sm" data-renew="${l.id}">Renew</button>` : ""}
                    <button class="btn primary sm" data-return="${l.id}">Return</button>` : ""}</td>
            </tr>`).join("")}</tbody></table></div>`;
    }

    function bindLoanActions(root) {
        $$("[data-return]", root).forEach((b) => b.addEventListener("click", async () => {
            b.disabled = true;
            try {
                const l = await api(`/loans/${b.dataset.return}/return`, { method: "POST" });
                toast(l.fine ? `Returned ${l.daysLate} day(s) late. Collect ${rupees(l.fine)}.` : `"${l.bookTitle}" returned on time`);
                refresh();
            } catch (e) { fail(e); b.disabled = false; }
        }));
        $$("[data-renew]", root).forEach((b) => b.addEventListener("click", async () => {
            b.disabled = true;
            try {
                const l = await api(`/loans/${b.dataset.renew}/renew`, { method: "POST" });
                toast(`Renewed. New due date ${fmtDate(l.dueDate)}`);
                refresh();
            } catch (e) { fail(e); b.disabled = false; }
        }));
    }

    // =========================================================
    // Drawer
    // =========================================================
    function openDrawer(html) {
        $("#drawerBody").innerHTML = html;
        $("#drawer").classList.add("open");
        $("#drawer").setAttribute("aria-hidden", "false");
        $("#drawerBackdrop").classList.add("open");
        $("#drawer").scrollTop = 0;
    }
    function closeDrawer() {
        $("#drawer").classList.remove("open");
        $("#drawer").setAttribute("aria-hidden", "true");
        $("#drawerBackdrop").classList.remove("open");
    }
    $("#drawerClose").addEventListener("click", closeDrawer);
    $("#drawerBackdrop").addEventListener("click", closeDrawer);
    $("#drawerBody").addEventListener("click", (e) => { if (e.target.closest("a[href^='#/']")) closeDrawer(); });

    // =========================================================
    // Modal form builder
    // =========================================================
    const modal = $("#modal");
    let currentSubmit = null;

    async function openForm({ title, submit, fields, values = {}, onSubmit, extra }) {
        $("#modalTitle").textContent = title;
        $("#modalSubmit").textContent = submit;
        $("#modalBody").innerHTML = `<div class="form-grid">${fields.map((f) => {
            const v = values[f.name] ?? "";
            const attrs = `id="f_${f.name}" name="${f.name}" ${f.required ? "required" : ""} ${f.placeholder ? `placeholder="${esc(f.placeholder)}"` : ""}`;
            let input;
            if (f.type === "textarea") input = `<textarea ${attrs}>${esc(v)}</textarea>`;
            else if (f.type === "select") input = `<select ${attrs}>${f.options.map((o) => `<option ${o === v ? "selected" : ""}>${o}</option>`).join("")}</select>`;
            else input = `<input ${attrs} type="${f.type || "text"}" value="${esc(v)}" ${f.min ? `min="${f.min}"` : ""} ${f.list ? `list="${f.list}"` : ""}>`;
            return `<div class="field ${f.full ? "full" : ""}" data-field="${f.name}">
                <label for="f_${f.name}">${esc(f.label)}${f.required ? " *" : ""}</label>${input}<span class="err"></span></div>`;
        }).join("")}</div>${extra ? await extra() : ""}`;
        currentSubmit = async () => {
            const data = {};
            fields.forEach((f) => { data[f.name] = $("#f_" + f.name).value.trim(); });
            // quick client check for required fields
            let ok = true;
            $$(".field", $("#modalBody")).forEach((el) => { el.classList.remove("invalid"); $(".err", el).textContent = ""; });
            fields.filter((f) => f.required && !data[f.name]).forEach((f) => { ok = false; showFieldError(f.name, "Required"); });
            if (!ok) return;
            try {
                await onSubmit(data);
                modal.close();
            } catch (e) {
                Object.entries(e.fields || {}).forEach(([k, msg]) => showFieldError(k, msg));
                fail(e);
            }
        };
        modal.showModal();
        setTimeout(() => $("#modalBody input, #modalBody select")?.focus(), 30);
    }
    function showFieldError(name, msg) {
        const el = $(`[data-field="${name}"]`, $("#modalBody")); if (!el) return;
        el.classList.add("invalid"); $(".err", el).textContent = msg;
    }
    $("#modalForm").addEventListener("submit", (e) => { e.preventDefault(); currentSubmit && currentSubmit(); });
    $("#modalClose").addEventListener("click", () => modal.close());
    $("#modalCancel").addEventListener("click", () => modal.close());

    // =========================================================
    // Command palette (Ctrl/Cmd + K)
    // =========================================================
    const palette = $("#palette");
    let paletteItems = [], sel = 0, cache = null;

    async function openPalette() {
        palette.showModal();
        $("#paletteInput").value = "";
        cache = cache || await Promise.all([api("/books"), api("/members")]).catch(() => [[], []]);
        filterPalette("");
        $("#paletteInput").focus();
    }
    function filterPalette(q) {
        const [books, members] = cache || [[], []];
        const t = q.toLowerCase();
        const pages = [
            { k: "page", label: "Overview", go: () => (location.hash = "#/dashboard") },
            { k: "page", label: "Catalogue", go: () => (location.hash = "#/catalog") },
            { k: "page", label: "Members", go: () => (location.hash = "#/members") },
            { k: "page", label: "Issue a book", go: () => (location.hash = "#/circulation") }
        ];
        paletteItems = [
            ...pages.filter((p) => p.label.toLowerCase().includes(t)),
            ...books.filter((b) => (b.title + b.author + b.isbn).toLowerCase().includes(t))
                .map((b) => ({ k: "book", label: b.title, sub: b.author, go: () => openBook(b.id) })),
            ...members.filter((m) => (m.fullName + m.email + m.memberCode).toLowerCase().includes(t))
                .map((m) => ({ k: "member", label: m.fullName, sub: m.memberCode, go: () => openMember(m.id) }))
        ].slice(0, 12);
        sel = 0;
        drawPalette();
    }
    function drawPalette() {
        $("#paletteResults").innerHTML = paletteItems.map((it, i) =>
            `<li class="${i === sel ? "sel" : ""}" data-i="${i}"><span>${esc(it.label)}${it.sub ? ` <small style="opacity:.6">· ${esc(it.sub)}</small>` : ""}</span><span class="k">${it.k}</span></li>`
        ).join("") || `<li>No matches</li>`;
    }
    function choose(i) { const it = paletteItems[i]; if (!it) return; palette.close(); it.go(); }

    $("#openPalette").addEventListener("click", openPalette);
    $("#paletteInput").addEventListener("input", (e) => filterPalette(e.target.value));
    $("#paletteInput").addEventListener("keydown", (e) => {
        if (e.key === "ArrowDown") { sel = Math.min(sel + 1, paletteItems.length - 1); drawPalette(); e.preventDefault(); }
        if (e.key === "ArrowUp") { sel = Math.max(sel - 1, 0); drawPalette(); e.preventDefault(); }
        if (e.key === "Enter") { choose(sel); e.preventDefault(); }
    });
    $("#paletteResults").addEventListener("click", (e) => { const li = e.target.closest("li[data-i]"); if (li) choose(Number(li.dataset.i)); });
    document.addEventListener("keydown", (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); palette.open ? palette.close() : openPalette(); }
        if (e.key === "Escape") closeDrawer();
    });
    // data may change between pages -> forget palette cache
    window.addEventListener("hashchange", () => { cache = null; });

    // go!
    if (!location.hash) location.hash = "#/dashboard"; else router();
})();
