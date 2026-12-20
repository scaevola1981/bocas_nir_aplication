# Caiet de Sarcini, Arhitectură Tehnică & Audit de Securitate
## Proiect: Automatizare Generare NIR & Actualizare Gestiune din e-Factura

> [!IMPORTANT]
> **Esența Proiectului:**  
> Clientul deschide aplicația web (GitHub Pages: https://scaevola1981.github.io/bocas_nir_aplication/) sau aplicația instalată pe Desktop (PWA / Electron) → Conectează registrul său Excel de gestiune → Trage factura (**`.zip` SPV ANAF**, **`.xml` e-Factură** sau **`.pdf`**) cu Drag & Drop → Sistemul validează, reconciliază, filtrează automat consumabilele, creează backup local în IndexedDB și scrie datele în fișierul Excel (**salvare directă** în original sau **„Salvează ca...”** cu alegerea folderului și a numelui fișierului).  
> **Securitate 100% Zero-Leak:** Datele financiare nu părăsesc niciodată calculatorul clientului (procesare exclusiv locală, client-side).

---

### 1. Contextul Proiectului și Problema Rezolvată

* **Beneficiar:** S.C. BOCAS PROJECT SRL  
* **Fluxul manual anterior:**
  1. Operatorul descărca facturile din Spațiul Privat Virtual (SPV / e-Factura, arhive `.zip`/`.xml`) sau din softul de facturare (SmartBill `.pdf` etc.).
  2. Transcria manual fiecare factură în fișierul Excel de gestiune:
     - Crea o filă nouă de NIR (`Nir 32`, `Nir 33` etc.), completând datele furnizorului, documentul și articolele cu preț, cantitate și valoare.
     - Introducea fiecare produs în foaia centrală `Gestiune` la coloanele de intrări, căutând manual ultimul cod secvențial (`COD`, ex: `17438`) și codul de NIR (`AALLNN`, ex: `260834`).
  3. Procesul dura între 15 și 30 de minute per factură și era expus la erori de tastare, pierderi de zecimale, decalaje de formatare și riscul dublării pozițiilor (ex. NIR-uri lungi cu > 22 poziții).

* **Obiectiv atins (`v16`):**  
  O aplicație desktop/web modernă (Bento Financial Dashboard), găzduită pe **GitHub Pages** și instalabilă ca **PWA / Electron**, care reduce timpul de operare la **sub 3 secunde per factură**, garantează fidelitatea contabilă 100%, oferă backup automat local, audit `NIR ↔ Gestiune`, tipărire A4 oficială și salvare flexibilă în orice folder ales de client.

---

### 2. Arhitectura Tehnică a Sistemului

```mermaid
flowchart TD
    A["Client deschide GitHub Pages / PWA / Electron"] --> B["Conectare Registru Excel Local (.xlsx)"]
    B --> C["File System Access API + Audit Automat NIR <-> Gestiune"]
    C --> D["Drag & Drop Factură (.zip SPV / .xml / .pdf)"]
    D --> E["Parsare Polimorfică + Reguli Auto-Exclude Consumabile"]
    E --> F{"Verificare Duplicat în Istoric & Lot"}
    F -- Duplicat Detectat --> G["Blocare Automată + Alertă Roșie"]
    F -- Factură Nouă --> H["NirReviewModal (editabil + reconciliere)"]
    G -- Forțare Asumată --> H
    H --> I["Backup Automat Local în IndexedDB (ultimele 15 copii)"]
    I --> J["Scriere Foaie NIR (Arial 8, Logo, >22 poz. dinamic) + Gestiune"]
    J --> K{"Mod Salvare Ales"}
    K -- Direct --> L["Suprascriere Fișier Original pe Disc"]
    K -- Salvează ca... --> M["showSaveFilePicker (folder & nume) / Downloads"]
    L --> N["SuccessBanner Bento + Audit Actualizat + Print A4"]
    M --> N
```

#### Componentele Arhitecturale:
1. **Frontend & UI (React 18 + Vite 6 + CSS Modules):**
   - Design modern **Bento Financial Dashboard** cu teme Light/Dark: [`TopNav.jsx`](./src/components/TopNav.jsx), [`DashboardView.jsx`](./src/components/DashboardView.jsx), [`GestiuneView.jsx`](./src/components/GestiuneView.jsx), [`NirArchiveView.jsx`](./src/components/NirArchiveView.jsx), [`MaintenanceView.jsx`](./src/components/MaintenanceView.jsx).
   - Dialoguri și notificări personalizate: [`SuppliersModal.jsx`](./src/components/SuppliersModal.jsx), [`NirAnalyticsModal.jsx`](./src/components/NirAnalyticsModal.jsx), [`QuickSearchModal.jsx`](./src/components/QuickSearchModal.jsx), [`ConfirmModal.jsx`](./src/components/ConfirmModal.jsx), [`UpdateModal.jsx`](./src/components/UpdateModal.jsx), [`SuccessBanner.jsx`](./src/components/SuccessBanner.jsx), [`ErrorBoundary.jsx`](./src/components/ErrorBoundary.jsx).
   - PWA (Progressive Web App) cu Service Worker ([`public/sw.js`](./public/sw.js) — `bocas-pwa-v25`), `manifest.json`, iconiță Monogramă 3D „B” și [`updateManager.js`](./src/services/updateManager.js).
2. **Motorul de Parsare a Facturilor (`zipParser.js`, `xmlParser.js`, `pdfParser.js`):**
   - **Arhive `.zip` SPV ANAF (`zipParser.js`):** Extragere automată a XML-ului fiscal UBL folosind `jszip`, ignorând XML-ul de semnătură electronică.
   - **XML e-Factură (`xmlParser.js`):** Extragere din `cac:InvoiceLine`, cantități, prețuri, U/M și curățare sigură a denumirii furnizorului (`cleanSupplierName` cu word boundaries).
   - **PDF (`pdfParser.js`):** Grupare text pe coordonate Y (linii) + `parseRoNumber` (suport complet pentru formate românești și europene: `1.226,30`, `1,226.30`, `1 226,30`, `1.234.567,89`, `122.63`, `1.000`).
3. **Motorul de Gestiune Excel (`excelEngine.js` + `logoAsset.js`):**
   - Bazat pe `exceljs`: păstrează 100% din stiluri, borduri și formule native.
   - Suport dinamic pentru **NIR-uri cu peste 22 poziții** (`getNirTableBounds`, `clearNirDataRows`, rânduri dinamice `TOTAL`/`Cumulat`, `copySheetStructure` doar antet, curățare celule reziduale).
   - Formatare standardizată conform `NIR-model.xlsx`: font Arial 8, chenare complete, logo transparent (`A1:C5`, reutilizat per workbook via `workbook._bocasLogoImageId`) și antet date firmă aliniat (`D1:G5`).
   - Funcții de control contabil: `auditWorkbookIntegrity`, `undoLastNir`, `repairAllWorkbookFormatting`, `getNirSheetContent` (inclusiv pentru Print A4).
4. **Persistență Locală & Fișiere (`fileSystem.js`, `backupStore.js`, `consumablesStore.js`):**
   - `fileSystem.js`: **File System Access API** (`showOpenFilePicker`, `showSaveFilePicker`, `createWritable`) cu suport pentru **Salvare directă**, **„Salvează ca...”** (tratare `AbortError`) și fallback automat la descărcare `Downloads` pe browsere fără picker nativ.
   - `backupStore.js`: Salvare automată locală în **IndexedDB** înainte de fiecare modificare (ultimele 15 snapshot-uri, restaurare și export `.xlsx`).
   - `consumablesStore.js`: Reguli persistente în `localStorage` pentru debifarea automată a consumabilelor (case- și diacritic-insensitive).
5. **Tipărire A4 Oficială (`NirViewModal.jsx`):**
   - Portal dedicat `#nir-print-sheet` cu stiluri `@media print` optimizate pentru formatul A4 oficial.

---

### 3. Fidelitatea Datelor & Calculul Contabil

#### A. Rezolvarea Discrepanțelor de Rotunjire (ex. Linde Gaz / Gaze Tehnice)
* În sistemele de facturare industriale, prețul unitar are frecvent 4 zecimale (ex: `21,9849 lei/mc`), dar se tipărește rotunjit la 2 zecimale (`21,98 lei`).
* Dacă se calculează naiv $19{,}20 \times 21{,}98$, rezultă $422{,}02\text{ lei}$ (o pierdere de 9 bani față de $422{,}11\text{ lei}$).
* **Soluția implementată:** Aplicația calculează `effectiveUnitPrice` cu precizie de 4 zecimale și transmite valoarea oficială din factură ($422{,}11\text{ lei}$), astfel încât în Microsoft Excel toate sumele și formulele bat la ban cu documentul fiscal.

#### B. Suport Dinamic pentru NIR-uri Lungi (> 22 Poziții)
* Motorul nu mai presupune limite fixe de rânduri; determină dinamic limitele tabelului (`TOTAL` / `Cumulat`), mută și recalculează formulele, actualizează referința cumulată din foaia anterioară și previne contaminarea sau duplicarea pozițiilor între foi succesive.
* Funcția `repairAllWorkbookFormatting` curăță și standardizează inclusiv foile afectate anterior de reziduuri sub rândul `TOTAL`.

#### C. Cartografierea Unităților de Măsură (U/M)
Traducere automată din codurile UBL e-Factură în abrevieri contabile românești:
* `H87`, `PCE`, `C62` → `BUC.`
* `MTQ` → `MC.` (curățat automat din denumirea produsului)
* `MTK` → `MP.`
* `MTR` → `ML.`
* `KGM` → `KG.`
* `LTR` → `L.`
* `SET` → `SET`, `PR` → `PER`

#### D. Revizuire Editabilă, Reconciliere & Filtrarea Consumabilelor
* Înainte de scrierea în Excel, operatorul poate edita câmpurile din antet (`Furnizor`, `Nr. Factură`, `Data`), poate adăuga/șterge/modifica linii și urmărește bara de reconciliere cu totalul facturii.
* Regulile din `consumablesStore.js` debifează automat articolele consumabile (ex. `PUNGA`, `SACOSA`, `TAXA VERDE`, `TIMBRU VERDE` + reguli adăugate cu butonul **Memorează**). Articolele debifate rămân vizibile pe recepție (dacă sunt păstrate), dar **nu poluează foaia centrală `Gestiune`**.

---

### 4. Siguranță Contabilă Anti-Fault & Protecție Anti-Duplicat

#### A. Barieră Dublă Anti-Duplicat
1. **Normalizarea numărului de factură:** Elimină spații, caractere speciale, prefixe și zerouri nesemnificative.
2. **Scanarea istoricului & a lotului:** Compară cu toate foile existente (`D11` din fiecare foaie `Nir XX`) și cu facturile aflate în coada curentă.
3. **Blocare UI + barieră engine:** Afișează `Factură Duplicat (Blocat)` și blochează scrierea în `excelEngine.js` fără asumare explicită (`forceDuplicate`).

#### B. Rețea de Siguranță Operațională
* **Backup automat local (`IndexedDB`):** Creat automat înainte de fiecare adăugare NIR, reparare formatare sau anulare NIR (ultimele 15 versiuni, restaurabile instant).
* **Audit integritate `NIR ↔ Gestiune`:** Detectează automat diferențe de sume între foile NIR și `Gestiune`, coduri duplicate și celule reziduale sub rândul `TOTAL`.
* **Anulare sigură ultimul NIR (`Undo`):** Elimină ultima foaie NIR și rândurile asociate din `Gestiune`, recalculând formulele `TOTAL`, protejat prin `ConfirmModal` (`variant: 'danger'`).
* **Salvare flexibilă („Salvează ca...”):** Operatorul poate comuta oricând între salvarea directă în fișierul original și alegerea folderului/numelui (`bocas_save_mode`), fără a pierde date dacă anulează fereastra de salvare (`AbortError` afișat clar în `SuccessBanner`).

---

### 5. Audit de Securitate & Confidențialitate (Politica Zero-Leak)

Auditul actualizat asupra codului sursă confirmă respectarea integrală a directivei [`AGENTS.md`](./AGENTS.md):

| Criteriu Securitate | Măsură Implementată | Nivel Risc |
| :--- | :--- | :---: |
| **Confidențialitate Date Financiare** | **Zero-Server Storage:** Facturile (`.zip`/`.xml`/`.pdf`) și registrele `.xlsx` sunt procesate **exclusiv local în memoria RAM**, iar backup-urile stau local în **IndexedDB**. Conformitate 100% GDPR. | **ZERO** |
| **Zero Telemetrie Externă** | Sentry, `ntfy.sh`, SSE (`EventSource`) și toate modulele de monitorizare/telemetrie (`DevOpsMonitor`, `standalone-monitor/`, `localHealthStore.js`, `remoteTelemetry.js`) au fost **complet eliminate** din proiect. | **ZERO** |
| **Resurse 100% Locale & CSP Strict** | Fără CDN-uri externe și fără Google Fonts; `pdf.worker.min.js` este servit local. [`index.html`](./index.html) impune `connect-src 'self'`, `object-src 'none'`, `base-uri 'self'` și `form-action 'none'`. | **SECURIZAT** |
| **Izolare Desktop Electron** | Serverul local din [`electron/main.cjs`](./electron/main.cjs) ascultă strict pe `127.0.0.1`, verifică `Origin`, limitează `POST /api/excel` la 50 MB, activează `sandbox: true` și blochează navigările externe / pop-up-urile. | **SECURIZAT** |
| **Prevenire Excel Formula Injection** | `sanitizeExcelText` prefixează cu `'` orice text extern care începe cu `=`, `+`, `-`, `@`, `\t`, `\r` (furnizor, nr. factură, dată, produs, U/M). | **SECURIZAT** |
| **Protecție anti-ZIP-bomb & NaN** | `zipParser.js` limitează arhivele la 25 MB, 50 XML-uri și 10 MB/XML; `xmlParser.js` folosește `safeFloat` pentru a elimina valorile `NaN`. | **SECURIZAT** |
| **Protecție XXE (XML External Entities)** | `fast-xml-parser` rulează fără rezolvare de entități externe sau acces la rețea/DTD. | **SECURIZAT** |
| **Securitate Comunicații Web** | Găzduire pe **GitHub Pages** prin **HTTPS / TLS**. | **SECURIZAT** |
| **Protecție Repository Git & Date Private** | Fără fișiere reale `.xlsx`, `.xls`, `.xlsm`, `.xml`, `.pdf`, `.p12`, `.pfx` sau `.env` în Git și fără IBAN/telefon/email personal în codul sursă public. | **SECURIZAT** |

---

### 6. Testare Automată (`npm test`)

* [`tests/core.test.mjs`](./tests/core.test.mjs) cuprinde **13 teste unitare și de integrare** (date strict fictive/mock, execuție ~120 ms):
  1. `cleanSupplierName` (păstrează cuvinte precum `BOSCH`, `FISCHER`, `CONSTRUCT`, `BUCURESTI`)
  2. `parseInvoiceXml` (UBL mock ANAF)
  3. `parseRoNumber` (formate RO/EU)
  4. `checkInvoiceDuplicate` (numere exacte, distincte, fallback fără număr)
  5. `excelEngine` (NIR > 22 poziții, anti-duplicare, curățare foi legacy, reutilizare logo)
  6. `parseInvoiceZip` (extragere XML fiscal, ignorare semnătură electronică)
  7. `applyConsumableRules` (case- și diacritic-insensitive)
  8. `auditWorkbookIntegrity` (detectare diferențe sume, coduri duplicate, overflow)
  9. `undoLastNir` (ștergere ultimul NIR + actualizare formule `TOTAL`)
  10. `rebuildNirSheetFromGestiune` (reconstruire NIR vechi > 22 poziții din Gestiune + actualizare lanț Cumulat)
  11. `sanitizeExcelText` & `cellToString` (protecție completă Formula Injection + conversie sigură `Date`/`RichText`/`Formula`/`Hyperlink`/`Error`)
  12. `parseInvoiceXml` reziliență la `NaN` / noduri numerice invalide
  13. `parseInvoiceZip` limite anti-ZIP-bomb (mărime arhivă & număr maxim XML-uri)

---

### 7. Ghid de Distribuție, CI/CD & Mentenanță

* **Repository GitHub:** `https://github.com/scaevola1981/bocas_nir_aplication`
* **Găzduire Producție:** **GitHub Pages** — https://scaevola1981.github.io/bocas_nir_aplication/
* **Workflow CI/CD:** [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml) (rulează exclusiv la push pe **`main`** sau manual prin `workflow_dispatch`).
* **Flux de Dezvoltare & Actualizare (Zero Downtime):**
  1. Modificările noi se dezvoltă și se testează întâi pe branch-ul **`dev`**.
  2. La confirmare, se face merge și push pe **`main`**, ceea ce declanșează publicarea automată pe GitHub Pages (cca. 40–60 secunde).
  3. Service Worker-ul (`bocas-pwa-v25`) detectează noua versiune fără a forța modalul sau reload-ul; butonul de actualizări din `TopNav` își schimbă culoarea (portocaliu cu puls), iar [`UpdateModal.jsx`](./src/components/UpdateModal.jsx) se deschide exclusiv când utilizatorul apasă acel buton (`SKIP_WAITING` + `controllerchange`).
* **Pachete Desktop Electron:**
  * Windows (NSIS & Portable x64): `npm run dist:win`
  * macOS (DMG & ZIP, icon `public/app.icns`): `npm run dist:mac`

---

### 8. Sistemul de Design: Bento Financial Dashboard (Light & Dark)

* **Arhitectură Vizuală Curată:**
  * Bară de navigare orizontală **`TopNav`** cu tab-uri tip pill (`Dashboard`, `Import Facturi`, `Registru Gestiune`, `Arhivă NIR-uri`, `Backup & Reparații`), indicator live fișier conectat și acces rapid la actualizări/temă/ajutor.
  * **Dashboard Bento colorat:** 4 carduri KPI live, grafic interactiv SVG **Evoluție Intrări pe NIR**, **Top Furnizori** cu bare colorate în dungi, card gradient **Status & Insights**, DropZone rapid și listă de activitate recentă cu avatare colorate.
  * **Modaluri & Feedback unificate:** `ConfirmModal` (`danger` / `warning` / `primary`) în locul dialogurilor native `window.confirm`/`alert`, `UpdateModal`, `InstructionsModal` și `SuccessBanner` Bento.
* **Comutare Instantă a Temei (Light ☀️ / Dark 🌙):**
  * Disponibilă direct în `TopNav`, cu selectoare `:global([data-theme="dark"])` în CSS Modules și persistență în `localStorage` (`bocas_theme`).
