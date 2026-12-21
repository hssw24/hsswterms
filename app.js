const STORAGE_KEY = "cors_dummies_glossary_v3";
let terms = [];

const termInput = document.getElementById("termInput");
const categoryInput = document.getElementById("categoryInput");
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
    setStatus("Hinweis: Bitte über einen lokalen Server (z. B. Live Server) oder Vercel öffnen.", true);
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

// Hilfsfunktion: Automatische Übersetzung (EN -> DE) über MyMemory API
async function translateToGerman(text) {
  try {
    const url = `https://translated.net{encodeURIComponent(text)}&langpair=en|de`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.responseData && data.responseData.translatedText) {
      return data.responseData.translatedText;
    }
  } catch (err) {
    console.error("Übersetzung fehlgeschlagen:", err);
  }
  return text;
}

// Hilfsfunktion: Passende Kategorie aus Text & Beschreibung ableiten
function detectCategory(term, desc, wikiDescription = "") {
  const combined = `${term} ${desc} ${wikiDescription}`.toLowerCase();

  if (/sicherheit|security|cors|auth|token|cookie|passwort|verschlüsselung|zugriff|policy/.test(combined)) {
    return "Sicherheit";
  }
  if (/netzwerk|dns|ip|http|server|protokoll|domain|port|url|request|response|anfrage/.test(combined)) {
    return "Netzwerk";
  }
  if (/api|schnittstelle|json|xml|datenbank|rest|graphql|datenformat/.test(combined)) {
    return "Daten & APIs";
  }
  if (/browser|html|css|javascript|frontend|dom|skript|webseite/.test(combined)) {
    return "Browser & Code";
  }
  return "Web-Grundlagen";
}

async function tryWikipediaFetch(lang, searchQuery) {
  // 1. Direkter Treffer
  let res = await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(searchQuery)}`);
  let data = res.ok ? await res.json() : null;

  // 2. Falls Begriffsklärung oder nicht gefunden -> Volltextsuche nutzen
  if (!data || data.type === "disambiguation" || !data.extract) {
    const searchUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(searchQuery)}&srlimit=3&format=json&origin=*`;
    const searchRes = await fetch(searchUrl);
    const searchData = await searchRes.json();
    const results = searchData?.query?.search || [];

    for (const hit of results) {
      const candidateRes = await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(hit.title)}`);
      if (candidateRes.ok) {
        const candidateData = await candidateRes.json();
        if (candidateData.extract && candidateData.type !== "disambiguation") {
          data = candidateData;
          break;
        }
      }
    }
  }

  return data && data.extract && data.type !== "disambiguation" ? data : null;
}

async function fetchExplanation(query) {
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    setStatus("Bitte gib zuerst einen Begriff ein.", true);
    return;
  }

  setStatus("Suche Erklärung im Internet...");

  // Zuerst gezielt auf Deutsch (mit IT-Kontext bei kurzen Abkürzungen wie API/DNS) suchen
  const deQueries = cleanQuery.length <= 5
    ? [`${cleanQuery} Informatik`, `${cleanQuery} Netzwerk`, cleanQuery]
    : [cleanQuery, `${cleanQuery} Informatik`];

  for (const q of deQueries) {
    const deData = await tryWikipediaFetch("de", q);
    if (deData) {
      const shortText = deData.extract.split(". ").slice(0, 3).join(". ").replace(/\.\.$/, ".") + ".";
      descInput.value = shortText;
      if (!categoryInput.value.trim()) {
        categoryInput.value = detectCategory(cleanQuery, shortText, deData.description || "");
      }
      setStatus("Deutsche Erklärung & Kategorie geladen!");
      return;
    }
  }

  // Fallback: Englisch suchen und automatisch ins Deutsche übersetzen
  setStatus("Suche im englischen Wikipedia und übersetze...");
  const enData = await tryWikipediaFetch("en", `${cleanQuery} computing`);
  if (enData) {
    const shortEn = enData.extract.split(". ").slice(0, 2).join(". ").replace(/\.\.$/, ".") + ".";
    const translated = await translateToGerman(shortEn);
    descInput.value = translated;
    if (!categoryInput.value.trim()) {
      categoryInput.value = detectCategory(cleanQuery, translated, enData.description || "");
    }
    setStatus("Englische Erklärung geladen und automatisch übersetzt!");
    return;
  }

  setStatus("Keine automatische Erklärung gefunden. Bitte formuliere eine eigene.", true);
}

function renderTerms() {
  const filter = searchInput.value.toLowerCase().trim();
  const filtered = terms.filter(item =>
    item.term.toLowerCase().includes(filter) ||
    item.desc.toLowerCase().includes(filter) ||
    (item.category && item.category.toLowerCase().includes(filter))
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

    const titleGroup = document.createElement("div");
    titleGroup.className = "title-group";

    const title = document.createElement("h3");
    title.className = "term-title";
    title.textContent = item.term;
    titleGroup.appendChild(title);

    if (item.category) {
      const badge = document.createElement("span");
      badge.className = "badge";
      badge.textContent = item.category;
      titleGroup.appendChild(badge);
    }

    const delBtn = document.createElement("button");
    delBtn.className = "btn-delete";
    delBtn.type = "button";
    delBtn.textContent = "Löschen";
    delBtn.addEventListener("click", () => deleteTerm(item.term));

    const desc = document.createElement("p");
    desc.className = "term-desc";
    desc.textContent = item.desc;

    header.appendChild(titleGroup);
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
  const category = categoryInput.value.trim() || detectCategory(term, desc);

  if (!term || !desc) {
    setStatus("Bitte Begriff und Erklärung ausfüllen.", true);
    return;
  }

  const existingIndex = terms.findIndex(t => t.term.toLowerCase() === term.toLowerCase());
  if (existingIndex >= 0) {
    terms[existingIndex] = { term, category, desc };
    setStatus(`"${term}" wurde aktualisiert.`);
  } else {
    terms.unshift({ term, category, desc });
    setStatus(`"${term}" wurde gespeichert.`);
  }

  termInput.value = "";
  categoryInput.value = "";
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
  const txt = terms.map(t => `${t.term} [${t.category || "Allgemein"}]\n${"-".repeat(t.term.length)}\n${t.desc}\n`).join("\n");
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

