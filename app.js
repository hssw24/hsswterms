const STORAGE_KEY = "cors_dummies_glossary_v2";
let terms = [];

const termInput = document.getElementById("termInput");
const descInput = document.getElementById("descInput");
const searchInput = document.getElementById("searchInput");
const statusText = document.getElementById("statusText");
const termList = document.getElementById("termList");

async function init() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    terms = JSON.parse(saved);
    renderTerms();
  } else {
    await loadFromJsonFile();
  }
}

async function loadFromJsonFile() {
  try {
    const response = await fetch("./glossar.json");
    if (!response.ok) throw new Error("glossar.json konnte nicht geladen werden.");
    terms = await response.json();
    saveTerms();
  } catch (err) {
    console.error(err);
    setStatus("Hinweis: Bitte über einen lokalen Server (z. B. Live Server) oder Vercel öffnen, damit glossar.json geladen wird.", true);
  }
}

function saveTerms() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(terms));
  renderTerms();
}

function setStatus(msg, isError = false) {
  statusText.textContent = msg;
  statusText.style.color = isError ? "#dc2626" : "#64748b";
}

async function fetchExplanation(query) {
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    setStatus("Bitte gib zuerst einen Begriff ein.", true);
    return;
  }

  setStatus("Suche Erklärung im Internet...");

  const languages = ["de", "en"];
  for (const lang of languages) {
    try {
      const summaryUrl = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanQuery)}`;
      let res = await fetch(summaryUrl);

      if (!res.ok) {
        const searchUrl = `https://${lang}.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(cleanQuery)}&limit=1&format=json&origin=*`;
        const searchRes = await fetch(searchUrl);
        const searchData = await searchRes.json();

        if (searchData[1] && searchData[1].length > 0) {
          const bestTitle = searchData[1][0];
          res = await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(bestTitle)}`);
        }
      }

      if (res.ok) {
        const data = await res.json();
        if (data.extract && data.type !== "disambiguation") {
          const shortText = data.extract.split(". ").slice(0, 3).join(". ") + ".";
          descInput.value = shortText.replace(/\.\.$/, ".");
          setStatus(`Erklärung geladen (${lang.toUpperCase()} Wikipedia). Du kannst den Text jetzt anpassen.`);
          return;
        }
      }
    } catch (err) {
      console.error(err);
    }
  }

  setStatus("Keine automatische Erklärung gefunden. Bitte formuliere eine eigene.", true);
}

function renderTerms() {
  const filter = searchInput.value.toLowerCase().trim();
  const filtered = terms.filter(item =>
    item.term.toLowerCase().includes(filter) ||
    item.desc.toLowerCase().includes(filter)
  );

  termList.innerHTML = "";

  if (filtered.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "Keine passenden Begriffe gefunden.";
    termList.appendChild(empty);
    return;
  }

  filtered.forEach(item => {
    const article = document.createElement("article");
    article.className = "term-item";

    const header = document.createElement("div");
    header.className = "term-header";

    const title = document.createElement("h3");
    title.className = "term-title";
    title.textContent = item.term;

    const delBtn = document.createElement("button");
    delBtn.className = "btn-delete";
    delBtn.type = "button";
    delBtn.textContent = "Löschen";
    delBtn.addEventListener("click", () => deleteTerm(item.term));

    const desc = document.createElement("p");
    desc.className = "term-desc";
    desc.textContent = item.desc;

    header.appendChild(title);
    header.appendChild(delBtn);
    article.appendChild(header);
    article.appendChild(desc);
    termList.appendChild(article);
  });
}

function deleteTerm(termName) {
  terms = terms.filter(t => t.term !== termName);
  saveTerms();
  setStatus(`"${termName}" wurde entfernt.`);
}

document.getElementById("lookupBtn").addEventListener("click", () => {
  fetchExplanation(termInput.value);
});

termInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    fetchExplanation(termInput.value);
  }
});

document.getElementById("addBtn").addEventListener("click", () => {
  const term = termInput.value.trim();
  const desc = descInput.value.trim();

  if (!term || !desc) {
    setStatus("Bitte Begriff und Erklärung ausfüllen.", true);
    return;
  }

  const existingIndex = terms.findIndex(t => t.term.toLowerCase() === term.toLowerCase());
  if (existingIndex >= 0) {
    terms[existingIndex] = { term, desc };
    setStatus(`"${term}" wurde aktualisiert.`);
  } else {
    terms.unshift({ term, desc });
    setStatus(`"${term}" wurde gespeichert.`);
  }

  termInput.value = "";
  descInput.value = "";
  saveTerms();
});

searchInput.addEventListener("input", renderTerms);

function downloadFile(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

document.getElementById("exportJsonBtn").addEventListener("click", () => {
  downloadFile(JSON.stringify(terms, null, 2), "glossar.json", "application/json");
});

document.getElementById("exportTxtBtn").addEventListener("click", () => {
  const txt = terms.map(t => `${t.term}\n${"-".repeat(t.term.length)}\n${t.desc}\n`).join("\n");
  downloadFile(txt, "glossar.txt", "text/plain;charset=utf-8");
});

document.getElementById("resetBtn").addEventListener("click", async () => {
  if (confirm("Lokale Änderungen verwerfen und die aktuelle glossar.json neu laden?")) {
    localStorage.removeItem(STORAGE_KEY);
    await loadFromJsonFile();
    setStatus("Daten aus glossar.json neu geladen.");
  }
});

init();

