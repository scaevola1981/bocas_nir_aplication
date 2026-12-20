# 📦 Gestiune e-Factură & Generare Automată NIR

> **Aplicație inteligentă pentru automatizarea recepției mărfurilor, generarea automată a Notelor de Intrare-Recepție (NIR) și actualizarea în timp real a registrului de Gestiune Excel.**  
> Dezvoltat pentru: **S.C. BOCAS PROJECT SRL**  
> 🌐 **Aplicație Web / PWA Live (GitHub Pages):** https://scaevola1981.github.io/bocas_nir_aplication/

---

## 📑 Cuprins
1. [Prezentare Generală & Obiectiv](#-prezentare-generală--obiectiv)
2. [Securitate Strictă & Politica Zero-Leak](#-securitate-strictă--politica-zero-leak)
3. [Funcționalități Cheie](#-funcționalități-cheie)
4. [Arhitectura Tehnică & Structura Proiectului](#-arhitectura-tehnică--structura-proiectului)
5. [Ghid de Instalare, Rulare & Testare](#-ghid-de-instalare-rulare--testare)
6. [Fluxul de Lucru al Utilizatorului](#-fluxul-de-lucru-al-utilizatorului)
7. [Sistemul de Design & Moduri Vizuale](#-sistemul-de-design--moduri-vizuale)
8. [Jurnal de Iterativitate & Istoric Versiuni (Changelog)](#-jurnal-de-iterativitate--istoric-versiuni-changelog)
9. [Regulă de Mentenanță a Documentației](#-regulă-de-mentenanță-a-documentației)

---

## 🎯 Prezentare Generală & Obiectiv

Procesul manual tradițional de introducere a facturilor în contabilitatea primară presupunea:
- Transcrierea manuală a fiecărui articol din factură într-o filă nouă de NIR (`Nir 32`, `Nir 33` etc.).
- Introducerea fiecărui produs în foaia centrală `Gestiune`, căutând ultimul cod secvențial (`COD`, ex: `17438`) și codul de intrare (`AALLNN`).
- Alocarea a 15–30 de minute per factură, cu risc ridicat de erori de tastare, pierderi de zecimale, decalaje de rotunjire și duplicări la facturi lungi.

**Soluția:**  
Aplicația permite tragerea cu Drag & Drop a facturii (arhivă **`.zip` din SPV ANAF**, **`.xml` e-Factură** sau **`.pdf`**) direct peste registrul Excel conectat de pe calculatorul utilizatorului. În **sub 3 secunde**, datele sunt validate, reconciliate matematic, filtrate automat de consumabile și salvate în registrul Excel nativ (**salvare directă** în fișierul original sau **„Salvează ca...”** cu alegerea liberă a folderului și a numelui fișierului), păstrând toate formulele, stilurile și formatările oficiale.

---

## 🔒 Securitate Strictă & Politica Zero-Leak

Conform directivei obligatorii din [`AGENTS.md`](./AGENTS.md), aplicația respectă cele mai înalte standarde de confidențialitate financiară:

- **100% Client-Side & Local (RAM + IndexedDB):** Nicio dată extrasă din facturi (CUI, denumiri, prețuri, cantități, conturi bancare) nu părăsește dispozitivul clientului. Copiile automate de siguranță sunt păstrate exclusiv local, în **IndexedDB**.
- **Fără Baze de Date Externe sau Cloud Storage:** Fișierele sunt citite și salvate direct pe hard disk prin **File System Access API** (`showOpenFilePicker`, `showSaveFilePicker`, `createWritable`).
- **Zero Telemetrie Externă:** Toate serviciile terțe de tracking și notificare (Sentry, `ntfy.sh`, SSE `EventSource`) au fost complet eliminate.
- **Resurse & Dependințe 100% Locale:** Worker-ul PDF (`pdf.worker.min.js`), fonturile de sistem (fără Google Fonts), iconițele și bibliotecile sunt livrate local (`public/` sau bundle intern), fără apeluri către CDN-uri externe.
- **Content Security Policy (CSP) Activ:** Politică strictă definită în [`index.html`](./index.html) cu `connect-src 'self'` pentru blocarea oricărei exfiltrări la nivel de browser.
- **Izolare Electron Localhost:** Serverul intern din [`electron/main.cjs`](./electron/main.cjs) ascultă strict pe `127.0.0.1`, fără antet `Access-Control-Allow-Origin: *`, cu protecție împotriva path-traversal pe directorul `dist/`.
- **Protecție Anti-Formula Injection:** Denumirile produselor externe sunt sanitizate la scriere pentru a împiedica injectarea de formule malițioase (`=`, `+`, `-`, `@`) la deschiderea în MS Excel.
- **Protecție XXE:** Parsarea XML cu `fast-xml-parser` este securizată împotriva atacurilor de tip XML External Entities.
- **Protecție Git:** Niciun fișier real al clienților (`.xlsx`, `.xls`, `.xlsm`, `.xml`, `.pdf`, `.p12`, `.pfx`, `.env`) nu este comis în repository.

---

## 🚀 Funcționalități Cheie

### 1. Parsare Polimorfică de Facturi & Import în Lot
- **Arhive `.zip` din SPV ANAF (`zipParser.js`):** Extragere automată a XML-ului fiscal UBL din interiorul arhivei, ignorând fișierul de semnătură electronică (`semnatura_*.xml`), folosind `jszip`.
- **XML e-Factură (`xmlParser.js`, UBL standard ANAF):** Extrage detaliat datele din `cac:InvoiceLine`, cantități, prețuri unitare, U/M și datele furnizorului/cumpărătorului.
- **PDF Facturi (`pdfParser.js` — SmartBill, SPV, Linde Gaz etc.):** Algoritm bazat pe coordonate Y (linii) și funcția dedicată `parseRoNumber` care gestionează corect separatoarele românești și europene (`1.226,30`, `1,226.30`, `1 226,30`, `1.234.567,89`, `122.63`, `1.000`).
- **Procesare în coadă (Batch Queue):** Permite încărcarea simultană a mai multor facturi, revizuite succesiv cu verificare anti-duplicat inclusiv între elementele lotului curent.

### 2. Fidelitate Contabilă & Suport Dinamic pentru NIR > 22 Poziții
- Calculează `effectiveUnitPrice` cu precizie de 4 zecimale pentru eliminarea discrepanțelor de rotunjire (ex: Linde Gaz).
- **Motor dinamic anti-overflow (`excelEngine.js`):** Detectează dinamic limitele tabelului (`getNirTableBounds`), curăță rândurile de date reziduale (`clearNirDataRows`), extinde corect rândurile `TOTAL` și `Cumulat`, actualizează referința cumulată din foaia anterioară și copiază exclusiv antetul (`copySheetStructure`) pentru a preveni definitiv duplicarea pozițiilor la NIR-uri cu peste 22 de articole.

### 3. Cartografiere U/M & Curățare Inteligentă Furnizor
- Traducere automată a codurilor internaționale UBL în abrevieri contabile românești: `H87`/`PCE`/`C62` → `BUC.`, `MTQ` → `MC.`, `MTK` → `MP.`, `MTR` → `ML.`, `KGM` → `KG.`, `LTR` → `L.`, `SET` → `SET`, `PR` → `PER`.
- Funcția `cleanSupplierName` folosește *word boundaries* pentru a elimina sufixele juridice (`S.C.`, `S.R.L.`, `S.A.`) fără a altera cuvinte reale din denumire (ex: păstrează intact `BOSCH`, `FISCHER`, `CONSTRUCT`, `BUCURESTI`).

### 4. Revizuire Editabilă, Reconciliere & Reguli Auto-Exclude Consumabile
- În [`NirReviewModal.jsx`](./src/components/NirReviewModal.jsx) operatorul poate edita **Furnizor**, **Nr. Factură**, **Data**, poate adăuga poziții manual (`+ Adaugă poziție manual`), poate modifica cantități/prețuri și vede o bară de **reconciliere live** între totalul calculat și totalul facturii.
- **Reguli persistente (`consumablesStore.js`):** Cuvintele cheie pentru consumabile (salvate în `localStorage`) sunt debifate automat la import (insensibil la majuscule/diacritice), iar operatorul poate adăuga reguli noi direct din modal cu butonul **Memorează**.

### 5. Barieră Dublă Anti-Duplicat
- Normalizare canonică a numărului de factură și verificare în istoricul registrului (`D11` din fiecare foaie `Nir XX`) + în lotul curent încărcat.
- Blocare vizuală (`Factură Duplicat (Blocat)`) în UI și barieră tehnică în `excelEngine.js` fără asumare explicită (`forceDuplicate`).

### 6. Formatare Oficială NIR & Tipărire A4
- Standardizare automată conform modelului de referință (`NIR-model.xlsx`): font **Arial 8**, chenare complete, logo transparent **Bocas Project** (`A1:C5`, [`logoAsset.js`](./src/services/logoAsset.js)) și date firmă aliniate pe aceeași înălțime (`D1:G5`).
- Reutilizare eficientă a imaginii logo (`workbook._bocasLogoImageId`) pentru evitarea umflării fișierului Excel.
- **Tipărire A4 oficială** direct din [`NirViewModal.jsx`](./src/components/NirViewModal.jsx) printr-un portal dedicat `#nir-print-sheet` cu stiluri `@media print`.

### 7. Siguranță Contabilă Anti-Fault (Backup Local, Audit & Undo)
- **Backup automat local (`backupStore.js`):** Înainte de fiecare modificare (adăugare NIR, reparare formatare, anulare ultimul NIR), o copie `.xlsx` este salvată automat în **IndexedDB** (ultimele 15 versiuni), cu opțiuni de **Restaurare** și **Descărcare / Salvează ca...**.
- **Audit de integritate `NIR ↔ Gestiune` (`auditWorkbookIntegrity`):** Verifică automat egalitatea sumelor dintre fiecare foaie NIR și intrările din `Gestiune`, semnalează codurile duplicate și detectează celulele reziduale sub rândul `TOTAL`.
- **Anulare ultimul NIR (`undoLastNir`):** Șterge sigur ultima foaie NIR și rândurile aferente din `Gestiune`, recalculând formulele `TOTAL` (confirmat prin `ConfirmModal`).
- **Arhivă NIR & Registru Gestiune integrate:** Vizualizare și căutare rapidă direct în [`NirArchiveView.jsx`](./src/components/NirArchiveView.jsx) și [`GestiuneView.jsx`](./src/components/GestiuneView.jsx).

### 8. Salvare Flexibilă („Salvează ca...”)
- Preferință persistentă (`bocas_save_mode` în `localStorage`) între **Salvare directă în fișierul original** și **Alege folderul de fiecare dată (Salvează ca...)**.
- Folosește `window.showSaveFilePicker` în Chrome/Edge/Brave pentru alegerea liberă a folderului și a numelui `.xlsx` (cu tratare curată a anulării `AbortError`) și fallback automat în `Downloads` pe Safari/Firefox.
- Accesibil direct din [`SuccessBanner.jsx`](./src/components/SuccessBanner.jsx) (*„Salvează o copie în alt folder...”*), [`DashboardView.jsx`](./src/components/DashboardView.jsx) (badge interactiv + buton *„Salvează ca...”*), [`GestiuneView.jsx`](./src/components/GestiuneView.jsx) și [`MaintenanceView.jsx`](./src/components/MaintenanceView.jsx).

### 9. Actualizări Automate PWA (`UpdateModal` + `sw.js` v16)
- Lifecycle determinist în [`public/sw.js`](./public/sw.js) și [`updateManager.js`](./src/services/updateManager.js): fără `skipWaiting()` prematur în `install`; aplicația notifică utilizatorul prin [`UpdateModal.jsx`](./src/components/UpdateModal.jsx) cu lista completă de noutăți și se actualizează curat la confirmare (`SKIP_WAITING` + `controllerchange`).

---

## 🏗️ Arhitectura Tehnică & Structura Proiectului

### Tehnologii Utilizate
- **Frontend:** React 18, Vite 6
- **Stiluri & Design:** CSS Modules — **Bento Financial Dashboard** (teme Light & Dark)
- **Prelucrare Excel & Arhive:** `exceljs`, `jszip` (hoisted via `exceljs`)
- **Parsare Documente:** `pdfjs-dist` (local worker), `fast-xml-parser`
- **Stocare Locală:** File System Access API, IndexedDB (`backupStore`), `localStorage` (`bocas_theme`, `bocas_save_mode`, reguli consumabile)
- **Desktop & PWA:** Electron 44 + Electron Builder (Windows NSIS/Portable & macOS DMG/ZIP), Service Worker (`bocas-pwa-v25`), `manifest.json`
- **Testare Automată:** Node test runner (`tests/core.test.mjs`)
- **CI/CD:** GitHub Actions (`.github/workflows/deploy-pages.yml`) → GitHub Pages (exclusiv din `main`)
- **Iconografie:** Lucide React

### Structura Directorului
```text
Proiect_Adrian_Besleaga/
├── AGENTS.md                           # Politica strictă de securitate și Zero-Leak
├── SPECIFICATII_PROIECT.md             # Caiet de sarcini, arhitectură și audit de securitate
├── README.md                           # Documentația principală și jurnalul de versiuni
├── index.html                          # Punct de intrare HTML cu CSP strict (connect-src 'self')
├── package.json                        # Dependințe și scripturi npm (inclusiv npm test)
├── vite.config.js                      # Configurare Vite (host 127.0.0.1:3000, optimizeDeps jszip)
├── .github/workflows/
│   └── deploy-pages.yml                # Deploy automat pe GitHub Pages (doar din main)
├── electron/
│   └── main.cjs                        # Proces principal Electron (server 127.0.0.1 securizat)
├── tests/
│   └── core.test.mjs                   # 13 teste automate (date strict mock/fictive)
├── public/                             # Iconițe (Model 1 3D "B"), app.icns, logo transparent, sw.js (v25), worker PDF
└── src/
    ├── App.jsx                         # Componenta rădăcină, orchestrare tab-uri, modale și stare
    ├── App.module.css
    ├── main.jsx                        # Inițializare React DOM & Service Worker
    ├── index.css                       # Token-uri CSS globale și teme Light/Dark
    ├── components/
    │   ├── TopNav.jsx / .module.css            # Bară de navigare pill (Dashboard, Import, Gestiune, Arhivă, Backup)
    │   ├── DashboardView.jsx / .module.css     # Dashboard Bento (4 KPI, grafic SVG NIR, Top Furnizori, Insights)
    │   ├── DropZone.jsx / .module.css          # Zonă Drag & Drop pentru .zip / .xml / .pdf
    │   ├── GestiuneView.jsx / .module.css      # Vizualizare & căutare rapidă foaie Gestiune + Salvează ca...
    │   ├── NirArchiveView.jsx / .module.css    # Listă NIR-uri, previzualizare, Print A4 & Undo ultimul NIR
    │   ├── MaintenanceView.jsx / .module.css   # Destinație salvare, Audit integritate, Backup IndexedDB, Consumabile
    │   ├── NirReviewModal.jsx / .module.css    # Revizuire editabilă, reconciliere, adăugare manuală & Memorează
    │   ├── NirViewModal.jsx / .module.css      # Vizualizare foaie NIR + tipărire A4 oficială
    │   ├── SuppliersModal.jsx / .module.css    # Director complet furnizori + Fișa Furnizorului (NIR-uri & produse)
    │   ├── NirAnalyticsModal.jsx / .module.css # Analiză interactivă evoluție NIR (bare, cumulat, medie/mediană, Top 10)
    │   ├── QuickSearchModal.jsx / .module.css  # Căutare rapidă universală (Ctrl+K Windows / ⌘K Mac)
    │   ├── ConfirmModal.jsx / .module.css      # Modal Bento personalizat (danger / warning / primary)
    │   ├── UpdateModal.jsx / .module.css       # Notificare actualizare versiune nouă cu changelog
    │   ├── SuccessBanner.jsx / .module.css     # Banner Bento cu status salvare + buton Salvează o copie...
    │   └── ErrorBoundary.jsx / .module.css     # Protecție globală împotriva ecranelor albe la erori de randare
    └── services/
        ├── fileSystem.js               # File System Access API (open, save direct, saveAs, download fallback)
        ├── excelEngine.js              # Motor ExcelJS (NIR > 22, formatare Arial 8, audit, undo, duplicat)
        ├── zipParser.js                # Extragere XML fiscal din arhive .zip SPV ANAF
        ├── xmlParser.js                # Parsare e-Factura UBL + cleanSupplierName
        ├── pdfParser.js                # Parsare PDF pe coordonate Y + parseRoNumber
        ├── backupStore.js              # Backup-uri automate locale în IndexedDB (15 versiuni)
        ├── consumablesStore.js         # Reguli persistente Auto-Exclude consumabile
        ├── logoAsset.js                # Asset logo transparent integrat pentru foile NIR
        └── updateManager.js            # Gestionare lifecycle actualizări PWA
```

---

## 💻 Ghid de Instalare, Rulare & Testare

### Cerințe Preliminare
- **Node.js** >= 18.0.0
- **npm** >= 9.0.0

### Instalare Dependințe
```bash
npm install
```

### Rulare în Mod Dezvoltare (Web / PWA)
```bash
npm run dev
```
Aplicația va fi disponibilă la `http://127.0.0.1:3000`.

### Rulare Teste Automate
```bash
npm test
```
Rulează cele **13 teste unitare și de integrare** din [`tests/core.test.mjs`](./tests/core.test.mjs) (exclusiv cu date fictive/mock): `cleanSupplierName`, `parseInvoiceXml` (inclusiv reziliență la `NaN`), `parseRoNumber`, `checkInvoiceDuplicate`, `excelEngine` (NIR > 22 poziții, anti-duplicare, curățare foi legacy, reutilizare logo), `parseInvoiceZip` (inclusiv limite anti-ZIP-bomb), `applyConsumableRules`, `auditWorkbookIntegrity`, `undoLastNir`, `rebuildNirSheetFromGestiune`, `sanitizeExcelText` și `cellToString`.

### Rulare ca Aplicație Desktop (Electron)
```bash
npm run desktop
```

### Construire Pachete Producție & Deploy
- **Build Web (`dist/`):**
  ```bash
  npm run build
  ```
- **Kit Instalare Windows (NSIS & Portable x64):**
  ```bash
  npm run dist:win
  ```
- **Kit Instalare macOS (DMG & ZIP):**
  ```bash
  npm run dist:mac
  ```
- **Deploy Public GitHub Pages:** Se declanșează automat prin GitHub Actions ([`deploy-pages.yml`](./.github/workflows/deploy-pages.yml)) exclusiv la push pe branch-ul `main` (sau manual prin `workflow_dispatch`).

---

## 🔄 Fluxul de Lucru al Utilizatorului

```mermaid
flowchart TD
    A["Deschidere Aplicație Web (GitHub Pages / PWA / Electron)"] --> B["Conectare Registru Excel Local (.xlsx)"]
    B --> C["File System Access API + Analiză & Audit NIR <-> Gestiune"]
    C --> D["Drag & Drop Factură (.zip SPV / .xml / .pdf)"]
    D --> E["Parsare Polimorfică + Reguli Auto-Exclude Consumabile"]
    E --> F{"Verificare Duplicat în Registru & Lot"}
    F -- Duplicat Detectat --> G["Blocare + Alertă Roșie"]
    F -- Factură Nouă --> H["NirReviewModal (editabil + reconciliere)"]
    G -- Forțare Asumată --> H
    H --> I["Backup Automat Local în IndexedDB (ultimele 15 versiuni)"]
    I --> J["Generare Foaie NIR (Arial 8, Logo, >22 poz. dinamic) + Gestiune"]
    J --> K{"Mod Salvare Ales"}
    K -- Salvare Directă --> L["Suprascrie Fișierul Original pe Disc"]
    K -- Salvează ca... --> M["Alegere Folder & Nume Fișier (showSaveFilePicker / Downloads)"]
    L --> N["SuccessBanner Bento + Audit Actualizat + Opțiune Print A4"]
    M --> N
```

---

## 🎨 Sistemul de Design & Moduri Vizuale

Aplicația utilizează un sistem modern **Bento Financial Dashboard**:
- **Navigare `TopNav` cu tab-uri tip pill:** `Dashboard`, `Import Facturi`, `Registru Gestiune`, `Arhivă NIR-uri` și `Backup & Reparații`, plus badge live pentru fișierul activ și indicator de actualizare.
- **Dashboard colorat și informativ:** 4 carduri KPI live, grafic interactiv SVG **Evoluție Intrări pe NIR** (hover tooltip + click pentru previzualizare/print), **Top Furnizori** cu bare colorate în dungi, card gradient **Status & Insights** și listă de activitate recentă cu avatare colorate.
- **Modaluri & Bannere unitare:** `ConfirmModal` (înlocuiește complet `window.confirm` și `alert()` native), `UpdateModal`, `InstructionsModal` și `SuccessBanner` stilizate unitar.
- **Mod Luminos (Light ☀️) & Mod Întunecat (Dark 🌙):** Suport complet prin CSS Modules (`:global([data-theme="dark"])`), memorat în `localStorage` (`bocas_theme`).

---

## 📜 Jurnal de Iterativitate & Istoric Versiuni (Changelog)

Fiecare nouă iterație, adăugare de funcționalitate sau corecție este documentată în acest tabel:

| Versiune / Commit | Data | Modul / Fișiere Afectate | Descrierea Modificărilor & Rezultate |
| :--- | :---: | :--- | :--- |
| **v1.0.0** (`32f76ef`) | Octombrie 2026 | `excelEngine`, `pdfParser`, `xmlParser`, `App` | Lansare arhitectură de bază: generare automată NIR din PDF/XML, actualizare stoc Gestiune, conectare directă Excel. |
| **v1.1.0** (`e7a99f6`) | Octombrie 2026 | `ExcelConnector.jsx`, `App.jsx` | Limitare istoric NIR la maximum 10 înregistrări recente pentru performanță sporită. |
| **v1.2.0** (`52d2409`) | Octombrie 2026 | `ExcelConnector.jsx`, `Header.jsx` | Îmbunătățire badge `ULTIMUL NIR` și buton interactiv pentru deschiderea rapidă a foii `Gestiune`. |
| **v1.3.0** (`151ae6d`) | Octombrie 2026 | `ExcelConnector.jsx`, `LiveExcelExplorer.jsx` | Centralizare acțiune de download în Explorator Excel. |
| **v1.4.0** (`f8c0fa5`) | Octombrie 2026 | `excelEngine.js`, `public/sw.js` | Compatibilitate pentru foaia `G`, foi lunare numerice `1..12` și optimizare fetch handler SW. |
| **v1.5.0** (`5c51ccb`, `6f6a124`) | Octombrie 2026 | `AGENTS.md`, `index.html`, `main.jsx`, `public/` | Eliminare completă Sentry, worker PDF local, CSP strict și adoptare directivă `AGENTS.md` Zero-Leak. |
| **v1.6.0** (`8c6535c`, `0fe82a1`) | Octombrie 2026 | `localHealthStore.js`, `DevOpsMonitor.jsx`, `standalone-monitor/` | Modul intern DevOps & System Health Monitor 100% local + sursă monitor nativ macOS. |
| **v1.7.0** (`a665090`) | Octombrie 2026 | `App.jsx`, `Header.jsx` | Ascundere DevOps din UI; acces exclusiv prin `Ctrl/Cmd + Shift + D`. |
| **v1.8.0** (`704e143`) | Octombrie 2026 | `excelEngine.js`, `public/sw.js` | Rafinare verificare duplicat; actualizare cache Service Worker la v3. |
| **v1.9.0** (`2675f16`) | Octombrie 2026 | `excelEngine.js`, `App.jsx` | Înălțare automată rânduri antet 1–2 și aliniere la dreapta pentru valori numerice. |
| **v2.0.0** (`eb78aab`) | 25 Oct 2026 | `README.md` | Creare documentație completă, ghid de utilizare și jurnal de iterații. |
| **v2.1.0** (`31038ce`, `a0b45eb`) | 08 Nov 2026 | `.github/workflows/deploy-pages.yml`, `excelEngine.js`, `logoAsset.js` | Configurare publicare automată pe GitHub Pages, formatare oficială NIR conform `NIR-model.xlsx` (font Arial 8, chenare, antet complet, logo) și corecții `pdfParser`. |
| **v2.2.0** (`d0043e0`, `d0abf12`, `cc7fddf`, `ea946d3`, `64e585b`, `d64133f`) | 09 Nov 2026 | `excelEngine.js`, `UpdateModal.jsx`, `updateManager.js`, `public/` | Swap antet NIR (logo transparent `A1:C5` și date firmă aliniate pe 5 rânduri `D1:G5`), introducere `UpdateModal` cu listă de noutăți, icon nou Monogramă 3D „B” (`bocas-pwa-v11`). |
| **v3.0.0** (`d6c512a`) | 19 Dec 2026 | `excelEngine.js`, `xmlParser.js`, `pdfParser.js`, `electron/main.cjs`, `tests/core.test.mjs` | **Pasul 1 — Stabilitate, Securitate & Corectitudine:** Reparare NIR > 22 poziții și anti-duplicare între foi, reutilizare logo în workbook, eliminarea Google Fonts și `ntfy.sh`/SSE, izolare Electron `127.0.0.1`, `parseRoNumber`, `cleanSupplierName`, `sw` `v12`, deploy doar din `main`, regenerare `app.icns` și suită de 9 teste automate. |
| **v3.1.0** (`89e96ea`) | 19 Dec 2026 | `backupStore.js`, `consumablesStore.js`, `zipParser.js`, `GestiuneView`, `NirArchiveView`, `MaintenanceView`, `NirViewModal`, `NirReviewModal` | **Pasul 2 & 3 — Siguranță Contabilă & Import Complet:** Backup automat local IndexedDB (15 copii), audit `NIR ↔ Gestiune`, `undoLastNir`, import direct `.zip` SPV ANAF, reguli persistente auto-exclude consumabile, revizuire editabilă cu reconciliere și adăugare manuală linii, tipărire A4 oficială (`bocas-pwa-v13`). |
| **v3.2.0** (`fc76ca9`) | 19 Dec 2026 | `TopNav.jsx`, `DashboardView.jsx`, `App.jsx` | **Redesign Bento Financial Dashboard:** Navigare pill în `TopNav`, 4 carduri KPI colorate, grafic interactiv SVG pentru NIR-uri, Top Furnizori cu bare în dungi, card gradient `Status & Insights`, DropZone rapid și activitate recentă (`bocas-pwa-v14`). |
| **v3.3.0** (`811d2e0`) | 19 Dec 2026 | `ConfirmModal.jsx`, `UpdateModal.module.css`, `InstructionsModal.module.css`, `App.jsx`, `DevOpsMonitor.jsx` | **Modaluri Bento Personalizate:** Înlocuirea tuturor dialogurilor `window.confirm` și `alert()` cu `ConfirmModal` (`danger` / `warning` / `primary`) și corectare dark mode în CSS Modules (`bocas-pwa-v15`). |
| **v3.4.0** (`ba4a4de`) | 19 Dec 2026 | `fileSystem.js`, `SuccessBanner.jsx`, `DashboardView.jsx`, `GestiuneView.jsx`, `MaintenanceView.jsx`, `sw.js` | **Salvare Flexibilă („Salvează ca...”):** `showSaveFilePicker` cu alegere folder & nume fișier, mod persistent `direct` vs `save_as`, buton direct în `SuccessBanner` modernizat (Bento, 4 stări) și card dedicat în Backup & Reparații (`bocas-pwa-v16`). |
| **v3.4.1** | 19 Dec 2026 | `README.md`, `SPECIFICATII_PROIECT.md` | Actualizare completă a documentației și specificațiilor tehnice cu toate realizările până la `v16`. |
| **v3.5.0** | 20 Dec 2026 | `App.jsx`, `App.module.css`, `sw.js`, `README.md`, `SPECIFICATII_PROIECT.md` | **Curățare completă telemetrie/monitor:** Eliminare totală `DevOpsMonitor`, `standalone-monitor/`, `localHealthStore.js` și `remoteTelemetry.js` (incompatibile cu politica Zero-Leak și înlocuite practic de Audit `NIR ↔ Gestiune` + Backup IndexedDB) (`bocas-pwa-v17`). |
| **v3.6.0** | 20 Dec 2026 | `SuppliersModal.jsx`, `DashboardView.jsx`, `App.jsx`, `UpdateModal.jsx`, `sw.js` | **Top Furnizori interactiv & Fișa Furnizorului:** Click pe card deschide lista tuturor furnizorilor (căutare + sortare), iar click pe orice firmă deschide fișa completă cu KPI, toate NIR-urile (cu Print A4) și toate produsele achiziționate (grupate sau pe linii) (`bocas-pwa-v18`). |
| **v3.7.0** | 20 Dec 2026 | `excelEngine.js`, `MaintenanceView.jsx`, `App.jsx`, `tests/core.test.mjs`, `sw.js` | **Audit inteligent & Reconstruire NIR din Gestiune:** Eliminat butonul redundant „Salvează o copie acum...” din Backup & Reparații; mesaje inline clare după „Aliniază & Repară Formatul”; detecție corectă a NIR-urilor vechi cu depășire > 22 poziții și acțiune sigură **„Reconstruiește din Gestiune”** cu backup automat IndexedDB și actualizare lanț Cumulat (`bocas-pwa-v19`, 10 teste automate). |
| **v3.7.1** | 20 Dec 2026 | `index.css`, `TopNav.module.css`, `SuppliersModal.module.css`, `sw.js` | Actualizare culoare tab activ la gradient **Albastru Ocean** (`#2563eb → #0284c7` Light / `#3b82f6 → #0ea5e9` Dark) (`bocas-pwa-v20`). |
| **v3.8.0** | 20 Dec 2026 | `NirAnalyticsModal.jsx`, `DashboardView.jsx`, `App.jsx`, `UpdateModal.jsx`, `sw.js` | **Analiză interactivă Evoluție Intrări pe NIR:** Click pe card deschide graficul extins (Toate / Ultimele 12 / Top 10), comutare Bare per NIR ↔ Cumulat lună, linie de medie, KPI medie/mediană/min/max clickabile și tabel sincronizat cu graficul (`bocas-pwa-v21`). |
| **v3.9.0** | 20 Dec 2026 | `QuickSearchModal.jsx`, `TopNav.jsx`, `GestiuneView.jsx`, `index.css`, `DashboardView.module.css`, `App.jsx`, `sw.js` | **Polish Premium UI & Căutare Rapidă:** `TopNav` pe un singur rând + popover rapid pe fișierul activ; unificare completă pe paleta **Albastru Ocean + Cyan** (Light & Dark); căutare universală cross-platform **`Ctrl + K` (Windows/Linux) / `⌘K` (macOS)** și tranziții fine între tab-uri (`bocas-pwa-v22`). |
| **v3.9.1** | 20 Dec 2026 | `TopNav.jsx`, `TopNav.module.css`, `updateManager.js`, `App.jsx`, `sw.js` | **Buton dedicat de Actualizări (non-intruziv):** Înlocuit butonul `?` din `TopNav` cu butonul de status actualizări — își schimbă culoarea (portocaliu-corai cu puls) când există o versiune nouă și nu mai deschide forțat `UpdateModal` până nu apasă utilizatorul (`bocas-pwa-v23`). |
| **v3.9.2** | 20 Dec 2026 | `DashboardView.jsx`, `DashboardView.module.css`, `sw.js` | **Ecran de start cinematic:** Eliminate cele 3 carduri de jos; ecranul de bun venit folosește acum iconița 3D „B” pe tot fundalul cu overlay dark obsidian & accent Albastru Ocean (`bocas-pwa-v24`). |
| **v4.0.0** | 20 Dec 2026 | `excelEngine.js`, `zipParser.js`, `xmlParser.js`, `backupStore.js`, `electron/main.cjs`, `ErrorBoundary.jsx`, `App.jsx`, `index.html`, `.gitignore`, `tests/core.test.mjs`, `sw.js` | **Audit & Hardening Complet (P0 + P1 + P2):** `sanitizeExcelText` pe toate câmpurile text; `cellToString` pentru celule `Date`/`RichText`/`Hyperlink`/`Error`; eliminare date private IBAN/telefon/email din codul public; limite anti-ZIP-bomb & `safeFloat` anti-`NaN`; Electron `sandbox: true` + verificare `Origin` + limită 50 MB + blocare navigare externă; CSP întărit (`object-src 'none'; base-uri 'self'; form-action 'none'`); `*.p12` în `.gitignore`; `ErrorBoundary` global; cursor IndexedDB + auto-prune `QuotaExceededError`; avertisment `beforeunload` la salvare anulată; `Esc` pe `NirViewModal`/`NirReviewModal`; curățare completă fișiere legacy (`vercel.json`, `Header`, `Sidebar`, `LiveExcelExplorer`, `InstructionsModal`) (`bocas-pwa-v25`, 13 teste automate). |

---

## 📌 Regulă de Mentenanță a Documentației

> [!IMPORTANT]
> **DIRECTIVĂ OBLIGATORIE PENTRU DEZVOLTATORI ȘI ASISTENȚI AI:**  
> După **FIECARE** iterație, funcționalitate adăugată, refactorizare sau remediere de eroare (bug fix), este **obligatorie actualizarea acestui fișier (`README.md`) și a [`SPECIFICATII_PROIECT.md`](./SPECIFICATII_PROIECT.md)**:
> 1. Adăugarea unui nou rând în tabelul [Jurnal de Iterativitate & Istoric Versiuni](#-jurnal-de-iterativitate--istoric-versiuni-changelog) cu versiunea/hash-ul, data, fișierele modificate și sumarul clar al schimbărilor.
> 2. Actualizarea secțiunilor relevante din documentație dacă s-au schimbat comportamente, scurtături, comenzi sau structura de fișiere.
