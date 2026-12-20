const $ = id => document.getElementById(id);
let session = JSON.parse(localStorage.getItem("session") || "null");
let catalogue = { items: [], skus: [] };
let inventory = null;

const toast = (text, bad) => {
    const t = $("toast");
    t.textContent = text;
    t.className = bad ? "bad" : "";
    t.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => (t.hidden = true), 2500);
};

const call = async (path, body = {}) => {
    const res = await fetch("/custom/" + path, {
        method: "POST",
        body: JSON.stringify(session ? { ...body, accountId: session.accountId, token: session.token } : body)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        const msg = data.error || data.errors?.[0] || res.statusText;
        if (/log in again|not logged in/.test(msg)) showLogin();
        throw new Error(msg);
    }
    return data;
};

const run = async (fn, done) => {
    try {
        await fn();
        if (done) toast(done);
    } catch (e) {
        toast(e.message, true);
    }
};

const showLogin = () => {
    session = null;
    localStorage.removeItem("session");
    for (const id of ["tabs", "who", "hint"]) $(id).hidden = true;
    for (const v of document.querySelectorAll(".view")) v.hidden = true;
    $("login-view").hidden = false;
};

const showTab = name => {
    for (const b of $("tabs").children) b.classList.toggle("on", b.dataset.tab == name);
    for (const v of document.querySelectorAll(".view")) v.hidden = v.id != name;
    if (name == "server") loadConfig();
};

const showApp = async () => {
    $("login-view").hidden = true;
    for (const id of ["tabs", "who", "hint"]) $(id).hidden = false;
    $("who-name").textContent = session.DisplayName;
    showTab("inventory");
    await run(async () => {
        catalogue = await (await fetch("/custom/catalogue")).json();
        fillCatalogue();
        await loadInventory();
    });
};

const nameOf = resource => catalogue.items.find(i => i.resource == resource)?.name ?? resource.split("/").pop();
const categoryOf = (resource, concreteType) =>
    catalogue.items.find(i => i.resource == resource)?.category ?? concreteType.split("/").pop().replace("Keystone", "");

const row = (key, name, path, extra) => {
    const el = document.createElement("label");
    el.className = "item";
    el.innerHTML = `<input type="checkbox"><span><span class="nm"></span><span class="path"></span></span><span class="q"></span>`;
    el.querySelector("input").value = key;
    el.querySelector(".nm").textContent = name;
    el.querySelector(".path").textContent = path;
    el.querySelector(".q").textContent = extra ?? "";
    return el;
};

const renderGrouped = (container, entries) => {
    container.replaceChildren();
    let last = null;
    for (const e of entries) {
        if (e.group != last) {
            const g = document.createElement("div");
            g.className = "grp";
            g.textContent = e.group;
            container.append(g);
            last = e.group;
        }
        container.append(row(e.key, e.name, e.path, e.extra));
    }
};

const matches = (text, q) => !q || text.toLowerCase().includes(q.toLowerCase());

const renderInventory = () => {
    const q = $("inv-search").value;
    const entries = inventory.items
        .map(it => ({
            key: it.id,
            name: nameOf(it.resource),
            path: it.resource,
            group: categoryOf(it.resource, it.concreteType),
            extra: it.concreteType.endsWith("Card") ? "Q" + it.quality : ""
        }))
        .filter(e => matches(e.name + " " + e.path, q))
        .sort((a, b) => (a.group == b.group ? a.name.localeCompare(b.name) : a.group.localeCompare(b.group)));
    renderGrouped($("inv-list"), entries);
};

const loadInventory = async () => {
    inventory = await call("inventory");
    $("rename").elements.DisplayName.value = inventory.DisplayName;
    const f = $("stats").elements;
    f.gameCredits.value = inventory.gameCredits;
    f.playerXP.value = inventory.playerXP;
    session.DisplayName = inventory.DisplayName;
    $("who-name").textContent = inventory.DisplayName;
    $("pending").textContent = inventory.pending ? `${inventory.pending} waiting to be opened` : "Nothing waiting to be opened";
    renderInventory();
    renderSets();
};

const renderSets = () => {
    const owned = new Set(inventory.items.map(i => i.resource));
    $("unlock-sets").replaceChildren(
        ...catalogue.cardSets.map(set => {
            const items = catalogue.items.filter(i => i.cardSet == set);
            const pieces = inventory.pieces.filter(p => p.character.split("/")[3] == set && owned.has(p.character));
            const el = document.createElement("div");
            el.className = "set";
            el.innerHTML = `<span><span class="nm"></span><span class="path"></span></span><button class="btn">Add all</button><button class="btn">All colors</button>`;
            el.querySelector(".nm").textContent = set;
            el.querySelector(".path").textContent =
                `${items.filter(i => owned.has(i.resource)).length}/${items.length} owned` +
                pieces.map(p => `, ${nameOf(p.character)} piece ${p.level}/${p.max}`).join("");
            const [all, colors] = el.querySelectorAll("button");
            all.addEventListener("click", () => unlock("everything", set));
            colors.addEventListener("click", () => unlock("pieces", set));
            return el;
        })
    );
};

const unlock = (kind, cardSet) =>
    run(async () => {
        const { added } = await call("unlock", { kind, cardSet, quality: Number($("unlock-quality").value) });
        await loadInventory();
        renderCatalogue();
        toast(added ? `Unlocked ${added} new item${added == 1 ? "" : "s"}` : "Unlocked");
    });

const shownCatalogue = () => {
    const q = $("add-search").value;
    const cat = $("add-category").value;
    return catalogue.items.filter(i => (!cat || i.category == cat) && matches(i.name + " " + i.resource, q));
};

const renderCatalogue = () => {
    const owned = new Set(inventory?.items.map(i => i.resource));
    renderGrouped(
        $("add-list"),
        shownCatalogue().map(i => ({
            key: i.resource,
            name: i.name,
            path: i.resource,
            group: i.category,
            extra: owned.has(i.resource) ? "owned" : ""
        }))
    );
};

const fillCatalogue = () => {
    const cats = [...new Set(catalogue.items.map(i => i.category))];
    $("add-category").replaceChildren(new Option("All categories", ""), ...cats.map(c => new Option(c, c)));
    $("pack-sku").replaceChildren(...catalogue.skus.map(s => new Option(s.name, s.resource)));
    renderCatalogue();
};

const checked = container => [...container.querySelectorAll("input:checked")].map(i => i.value);

const addItems = resources =>
    run(async () => {
        if (!resources.length) throw new Error("nothing selected");
        const quality = Number($("add-quality").value);
        const { added } = await call("addItems", { items: resources.map(resource => ({ resource, quality })) });
        await loadInventory();
        renderCatalogue();
        toast(`Added ${added} item${added == 1 ? "" : "s"}`);
    });

const loadConfig = () =>
    run(async () => {
        const cfg = await call("getConfig");
        const f = $("config").elements;
        f.infiniteGameCredits.checked = cfg.infiniteGameCredits;
        f.autoCreateAccount.checked = cfg.autoCreateAccount;
        f.startingGameCredits.value = cfg.startingGameCredits;
    });

$("login").addEventListener("submit", e => {
    e.preventDefault();
    const f = e.target.elements;
    $("login-err").textContent = "";
    run(async () => {
        session = null;
        const res = await call("login", { email: f.email.value.trim(), password: wp.encSync(f.password.value) });
        session = res;
        localStorage.setItem("session", JSON.stringify(session));
        f.password.value = "";
        await showApp();
    }).then(() => {
        if (!session) $("login-err").textContent = "Wrong email or password";
    });
});

$("logout").addEventListener("click", () => run(() => call("logout")).finally(showLogin));
$("tabs").addEventListener("click", e => e.target.dataset.tab && showTab(e.target.dataset.tab));
$("inv-search").addEventListener("input", renderInventory);
$("add-search").addEventListener("input", renderCatalogue);
$("add-category").addEventListener("change", renderCatalogue);
$("add-selected").addEventListener("click", () => addItems(checked($("add-list"))));
$("add-shown").addEventListener("click", () => addItems(shownCatalogue().map(i => i.resource)));

$("inv-remove").addEventListener("click", () =>
    run(async () => {
        const ids = checked($("inv-list"));
        if (!ids.length) throw new Error("nothing selected");
        await call("removeItems", { ids });
        await loadInventory();
        renderCatalogue();
    }, "Removed")
);

$("unlock-all").addEventListener("click", e => e.target.dataset.kind && unlock(e.target.dataset.kind));

$("rename").addEventListener("submit", e => {
    e.preventDefault();
    run(async () => {
        await call("rename", { DisplayName: e.target.elements.DisplayName.value });
        await loadInventory();
        localStorage.setItem("session", JSON.stringify(session));
    }, "Renamed");
});

$("stats").addEventListener("submit", e => {
    e.preventDefault();
    const f = e.target.elements;
    run(async () => {
        await call("setStats", { gameCredits: f.gameCredits.value, playerXP: f.playerXP.value });
        await loadInventory();
    }, "Saved");
});

$("pack").addEventListener("submit", e => {
    e.preventDefault();
    run(async () => {
        const { added, notifications } = await call("grantSku", { sku: $("pack-sku").value });
        await loadInventory();
        toast(notifications ? `Granted, ${notifications} to open in game` : `Granted, ${added} new item${added == 1 ? "" : "s"}`);
    });
});

$("open-packs").addEventListener("click", () =>
    run(async () => {
        const { opened, added } = await call("openPacks");
        await loadInventory();
        renderCatalogue();
        toast(opened ? `${opened} ${opened == 1 ? "pack" : "packs"} opened, ${added} new item${added == 1 ? "" : "s"}` : "Nothing to open");
    })
);

$("config").addEventListener("submit", e => {
    e.preventDefault();
    const f = e.target.elements;
    run(
        () =>
            call("setConfig", {
                infiniteGameCredits: f.infiniteGameCredits.checked,
                autoCreateAccount: f.autoCreateAccount.checked,
                startingGameCredits: f.startingGameCredits.value
            }),
        "Saved"
    );
});

if (session) showApp();
else showLogin();
