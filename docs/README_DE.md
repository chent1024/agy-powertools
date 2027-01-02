<div align="center">
  <img src="../assets/logo.svg" width="72" height="72" alt="Agy Powertools Logo" />
  <h1>Agy Powertools</h1>
  <p><strong>Lokales Erweiterungs-Plugin für Antigravity 2.0</strong></p>
  <p>13 Oberflächensprachen, Kontext- und Nutzungsstatistiken, Multi-Konto-Wechsel, Kontingentschätzung, Proxy ohne TUN, geräteübergreifende Synchronisierung, SSH- und WSL2-Unterstützung, Subagenten mit Drittanbietermodellen</p>
  <!-- plugin-badges:start -->
  <p>
    <a href="https://github.com/WhiteBr1ck/agy-powertools/releases"><img src="https://img.shields.io/github/v/release/WhiteBr1ck/agy-powertools?label=Release&color=2563eb" height="20" alt="Release" /></a>
    <a href="https://github.com/WhiteBr1ck/agy-powertools/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/WhiteBr1ck/agy-powertools/ci.yml?label=CI" height="20" alt="CI" /></a>
    <a href="../LICENSE"><img src="https://img.shields.io/github/license/WhiteBr1ck/agy-powertools?label=License&color=16a34a" height="20" alt="MIT-Lizenz" /></a>
    <img src="https://img.shields.io/badge/Antigravity-2.33--2.43%2B-0f172a" height="20" alt="Antigravity 2.33-2.43+" />
    <img src="https://img.shields.io/badge/Node.js-%3E%3D22.13-339933" height="20" alt="Node.js >= 22.13" />
    <img src="https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20WSL2-475569" height="20" alt="Plattform" />
  </p>
  <!-- plugin-badges:end -->
  <p><a href="../README.md">简体中文</a> | <a href="README_ZH_TW.md">繁體中文</a> | <a href="../README_EN.md">English</a> | <a href="README_FR.md">Français</a> | <a href="README_JA.md">日本語</a> | <a href="README_KO.md">한국어</a> | <strong>Deutsch</strong> | <a href="README_ES.md">Español</a> | <a href="README_RU.md">Русский</a> | <a href="README_VI.md">Tiếng Việt</a> | <a href="README_PT_BR.md">Português (BR)</a> | <a href="README_TR.md">Türkçe</a> | <a href="README_TH.md">ไทย</a></p>
  <p>
    <a href="#screenshots">Screenshots</a> |
    <a href="#funktionen">Funktionen</a> |
    <a href="#stabil-vs-beta">Stabil vs. Beta</a> |
    <a href="#installation">Installation</a> |
    <a href="#konfiguration">Konfiguration</a> |
    <a href="#changelog">Changelog</a>
  </p>
</div>

<p align="center">
  <img src="./images/hero-workspace.png" alt="Agy Powertools Arbeitsbereich" width="100%" />
</p>

> Verbindet sich über die lokale Debugging-Schnittstelle mit Antigravity 2.0 und liest lokale Sitzungsdatenbanken sowie Protokolle im Schreibschutzmodus. Es verändert keine Installationsdateien des Clients und öffnet keine externen Webseiten.

---

## Screenshots

<table>
  <tr>
    <th width="50%">Eingabefeld-Anzeigen, Doppelring-Kontingent &amp; Git-Leiste</th>
    <th width="50%">Fortschritt, Kontingent &amp; Subagenten in der Übersicht</th>
  </tr>
  <tr>
    <td>
      <img src="./images/card-composer.png" alt="Popovers für Kontext, Geschwindigkeit, Kontingent und Git-Leiste am Eingabefeld" width="100%" />
      <p>Prüfen Sie Kontextaufschlüsselung, Doppelkurven für aktuelle Geschwindigkeit und Cache-Trefferrate sowie 5-Stunden- und Wochenkontingente (mit 7-Tage-Tempolinie in der Beta) neben dem Eingabefeld, optional mit einer Git-Branch-Leiste über der Eingabe (Beta).</p>
    </td>
    <td>
      <img src="./images/card-overview-panel.png" alt="Aufgabenfortschritt, Kontingent und Subagenten in der Übersicht" width="100%" />
      <p>Zeigt Live-Schrittfortschrittsbalken, Aufgaben-Checklisten, Tool-Aufrufzahlen, Kontingente des aktiven Kontos und verknüpfte Subagenten im rechten Übersichtspanel, inklusive Anheften bei schmalen Fenstern.</p>
    </td>
  </tr>
  <tr>
    <th>Nutzungsübersicht (Hell)</th>
    <th>Nutzungsübersicht (Dunkel)</th>
  </tr>
  <tr>
    <td>
      <img src="./images/card-dashboard-light.png" alt="Nutzungsübersicht im hellen Design" width="100%" />
      <p>Fasst Anfragen, Tokens, Cache-Trefferrate, geschätzte Kosten, Aktivitäts-Heatmap und Modellzustand für den aktuellen Wochenkontingent-Zyklus zusammen, mit Konto- und Quellenfiltern.</p>
    </td>
    <td>
      <img src="./images/card-dashboard-dark.png" alt="Nutzungsübersicht im dunklen Design" width="100%" />
      <p>Folgt automatisch dem hellen und dunklen Design des Clients und vergleicht Token-Anteil, Kostenanteil, Cache-Trefferrate und Zeit bis zum ersten Token über alle Modelle hinweg.</p>
    </td>
  </tr>
  <tr>
    <th>Anfrageereignisse &amp; Quellenfilter</th>
    <th>Multi-Konto-Wechsel, Countdowns &amp; Verbrauchskurven (Standardmäßig aus)</th>
  </tr>
  <tr>
    <td>
      <img src="./images/card-requests.png" alt="Anfrageereignisse und Quellenfilter" width="100%" />
      <p>Filtern Sie einzelne Anfragen nach Konto, Quelle, Modell, Unterhaltung und Ergebnis und markieren Sie kurzfristige Cache-Einbrüche, Komprimierungen sowie das tatsächliche Routing des Antwortmodells (Beta).</p>
    </td>
    <td>
      <img src="./images/card-accounts.png" alt="Multi-Konto-Wechsel und Kontingent-Verbrauchskurven" width="100%" />
      <p>Speichern und wechseln Sie mehrere Google-Konten lokal über die Schlüsselbünde des Betriebssystems, mit 5-Stunden- und Wochenkontingenten, Reset-Countdowns und lokalen Verbrauchskurven (Beta).</p>
    </td>
  </tr>
  <tr>
    <th>Kategorisierte Einstellungen, 13 Sprachen &amp; eigene Designs</th>
    <th>Kontooptionen, Proxy ohne TUN &amp; Update-Steuerung</th>
  </tr>
  <tr>
    <td>
      <img src="./images/card-settings.png" alt="Kategorisierte Einstellungen und benutzerdefinierte CSS-Designs" width="100%" />
      <p>Sechs kategorisierte Tabs mit tabübergreifender Suche, 13 Oberflächensprachen, lokalen Schriftarten und Schriftschnitten, kompaktem Layout, Benutzerblasen-Tönung und benutzerdefiniertem CSS mit mehreren Designs.</p>
    </td>
    <td>
      <img src="./images/card-proxy.png" alt="Konto-Schalter und Proxy-Einstellungen ohne TUN" width="100%" />
      <p>Leiten Sie Antigravity über einen HTTP- oder SOCKS5-Proxy ohne systemweites TUN weiter, mit automatischer Erkennung lokaler Proxys, Verbindungstest und Direktstart-Verknüpfungen unter Windows.</p>
    </td>
  </tr>
  <tr>
    <th>Erweiterte KI &amp; externe Subagenten (Beta, standardmäßig aus)</th>
    <th>Geräteübergreifende Synchronisierung, WebDAV &amp; Update-Kanäle</th>
  </tr>
  <tr>
    <td>
      <img src="./images/card-ai-assist.png" alt="Erweiterte KI-Funktionen und mehrspaltige Modellauswahl" width="100%" />
      <p>Umfasst Denkprozess-Übersetzung, automatische Titelübersetzung, Eingabe-Absichtsvorhersage, Prompt-Verbesserung und MCP-basierte Subagenten auf Basis von lokalem Codex, Claude Code CLI oder benutzerdefinierten Modellen.</p>
    </td>
    <td>
      <img src="./images/card-channels.png" alt="Systemsynchronisierung und Update-Kanal-Umschalter" width="100%" />
      <p>Führen Sie Nutzungsdaten über einen freigegebenen Ordner oder SSH geräteübergreifend zusammen, synchronisieren Sie nicht vertrauliche Einstellungen per WebDAV (Beta) und wechseln Sie unter Über zwischen Stabil und Beta.</p>
    </td>
  </tr>
</table>

---

## Funktionen

- **13 Oberflächensprachen**: Unterstützt vereinfachtes und traditionelles Chinesisch, Englisch, Französisch, Japanisch, Koreanisch, Deutsch, Spanisch, Russisch, Vietnamesisch, brasilianisches Portugiesisch, Türkisch und Thailändisch in Menüs, Dialogen, Einstellungen und Swarm-Panels, ohne Chat-Texte oder Codeblöcke zu verändern; unterstützt das Neuladen von `custom-i18n.json` im laufenden Betrieb.
- **Kontext-, Geschwindigkeits- und Kontingentanzeigen**: Zeigt die Kontextaufschlüsselung nach Kategorien, Cache-Wiederverwendung und Komprimierungsanzahl neben dem Eingabefeld sowie Doppelkurven für Durchsatz und Cache-Trefferrate, Zeit bis zum ersten Token und optional konzentrische `5h + Woche`-Kontingentringe samt umlaufendem Halo.
- **Lokales Nutzungs-Dashboard und geräteübergreifende Synchronisierung**: Fügt eine `Powertools`-Seite in der Seitenleiste (und optional ein Schnell-Popover in der Titelleiste) hinzu, die Desktop- und `agy`-CLI-Nutzung zusammenführt, mit 16 Anzeigewährungen zu aktuellen Wechselkursen und optionaler Zusammenführung über freigegebene Ordner oder SSH (Chat-Inhalte werden niemals synchronisiert).
- **Layout, Volltextsuche und Übersicht**: Bietet kompakte Abstände, Tönung für Benutzernachrichtenblasen, lokale Schriftartensteuerung und benutzerdefiniertes CSS; erweitert die native Suche auf Nachrichtentexte, Codeblöcke und Terminalbefehle; zeigt Aufgabenfortschritt, Subagenten-Status und Kontingente in der Übersicht sowie Ungelesen-Zähler in der Taskleiste bei abgeschlossenen Hintergrund-Chats.
- **Sitzungsaktionen und Eingabehilfen**: Verzweigen Sie aus jeder Antwort einen neuen Chat, bearbeiten Sie gesendete Nachrichten direkt an Ort und Stelle, exportieren Sie Unterhaltungen als Markdown, öffnen Sie Dateien über **Öffnen mit >** mit Zeilensprung in externen Editoren, ziehen Sie Ordner zum Erstellen von Projekten in die Seitenleiste, wandeln Sie lokale Dateien über 20 MB in native Erwähnungen um und hängen Sie lange eingefügte Texte optional als `.txt`-Dateien an.
- **Multi-Konto-Wechsel und Proxy ohne TUN (standardmäßig aus)**: Isoliert mehrere Google-Konten über die Windows-Anmeldeinformationsverwaltung, den macOS-Schlüsselbund oder Linux Secret Service, optional mit automatischem Wechsel bei Erschöpfung und einer reinen Gemini-Doppelansicht; leitet Antigravity über HTTP oder SOCKS5 weiter, inklusive lokaler Proxy-Erkennung, Verbindungstests und HTTP/1.1-Erzwingung.
- **SSH-Remote- und WSL2-Unterstützung**: Liest Remote-Sitzungen und Nutzungstelemetrie in Desktop-SSH-Fenstern ohne Installation auf dem Server; unterstützt die Windows-+-WSL2-Systembrücke, isolierte Anmeldedaten und Neustarts.
- **Experimentelle KI-Funktionen (standardmäßig aus)**: Bietet Denkprozess-Übersetzung (integrierte anmeldefreie Engine oder eigenes KI-Modell), automatische Übersetzung neuer Chat-Titel, Inline-Absichtsvorhersage per `Tab`, benutzerdefinierte Anbieter über 4 Protokolle (OpenAI, OpenAI Responses, Anthropic, Gemini) sowie externe MCP-Subagenten auf Basis von lokalem Codex oder eigenen Modellen.

---

## Stabil vs. Beta

Powertools pflegt zwei Veröffentlichungskanäle, **Stabil** und **Beta**, die dieselben lokalen Einstellungen und Nutzungsdaten teilen.

| Punkt | Stabil | Beta |
| --- | --- | --- |
| Versionslinie | `v2.20.x` | `v2.21.0-beta.x` |
| Standardkanal | Bei Neuinstallation aktiv | Freiwillige Auswahl in den Einstellungen |
| Veröffentlichungsrhythmus | Ruhiger, auf geprüfte Korrekturen und Client-Kompatibilität fokussiert | Häufiger, führt neue Funktionen während der Stabilisierungsphase ein |
| Empfohlen für | Den Alltag, wenn vorhersehbares Verhalten im Vordergrund steht | Das Testen kommender Funktionen und Rückmeldungen |

### Kanal wechseln

1. Öffnen Sie **Powertools -> Einstellungen** und scrollen Sie unten in einem beliebigen Einstellungs-Tab (z. B. **System** oder **Konten & Proxy**) zum Abschnitt **Über**.
2. Ändern Sie **Update-Kanal** auf **Beta** oder **Stabil** und klicken Sie dann auf **Nach Updates suchen**, um zu installieren.
3. Ein Wechsel zurück von Beta auf Stabil **erzwingt kein Downgrade**. Das Plugin bleibt auf dem aktuellen Stand, bis eine neuere stabile Version erscheint. Beim Kanalwechsel bleiben Einstellungen, gespeicherte Konten und der lokale Nutzungsverlauf erhalten.

### Highlights in v2.20.0 Stable

Die folgenden Funktionen aus `v2.20.0-beta.x` sind jetzt in `v2.20.0` Stable enthalten (neue Experimente erscheinen künftig zuerst in `v2.21.0-beta.x`):

- **Arbeitsbereich und Offline-Vorschauen**: Git-Status- und Branch-Wechselleiste über dem Eingabefeld (Arbeitsbereichsordner öffnen, lokale Branches suchen und wechseln, Worktree-Checkouts prüfen, standardmäßig aus); Offline-Office-Vorschau für `.xlsx`, `.csv`, `.tsv` und `.docx` (standardmäßig aus); lokale HTML-Vorschau im integrierten Browser (standardmäßig aus).
- **KI-Helfer und externe Subagenten**: Lokales **Claude Code CLI**-Backend für externe Subagenten; vereinheitlichte mehrspaltige Auswahl für Anbieter, Modell und Denkintensität; Eingabefeld-Prompt-Verbesserer (standardmäßig `Alt+Shift+E` mit eigener Tastenkürzel-Aufnahme und Ein-Klick-Wiederherstellung, standardmäßig aus); eigene Zielsprache für Übersetzungen und benutzerdefinierter Prompt für die Titelübersetzung in der Seitenleiste.
- **Kontingentplanung und zusätzliche Quellen**: Lokale 7-Tage-Tempolinie für das Wochenkontingent samt Tagesbudget-Orientierung; Offline-Kontingentschnappschüsse, Kontonotizen und per Klick öffnende Verbrauchskurven; konfigurierbare zusätzliche Nutzungsquellen (`agy`-CLI-Zusammenführung umschaltbar, lokale T3 Code Antigravity ACP-Sitzungen einbeziehen und optional Sicherheits-Vorprüfmodelle erfassen); Anzeige des tatsächlichen Antwortmodells und der Routing-Variante in Statistiken und Anfrageereignissen.
- **Designs, Synchronisierung und UI-Schalter**: Benutzerdefinierter CSS-Manager für mehrere Designs (4 integrierte Vorlagen inklusive `pixel-mascots`, eigene `.css`-Dateien pro Design und Vorlagen-Reset); WebDAV-Synchronisierung für nicht vertrauliche Einstellungen, CSS-Designs, eigene Wörterbücher und Kontonotizen; Bildratenbegrenzung für Animationen unter macOS (15 bis 60 FPS); Erstellungsdatum-Präfixe in der Seitenleiste, automatisches Erweitern von Denkblöcken im Hauptchat, automatisches Einklappen von MCP-Toolkarten; kuratiertes Verzeichnis für Begleiterweiterungen mit lokaler Erkennung.

---

## Nutzlose Funktionen (aber cool)

<p align="center">
  <img src="./images/card-border-beam.webp" alt="Vorschau des aktiven Eingabefeld-Leuchtrahmens" width="100%" />
</p>

<p align="center">
  <img src="./images/card-sidebar-beam.webp" alt="Vorschau des Seitenleisten-Leuchtrahmens für aktive Unterhaltungen" width="100%" />
</p>

<p align="center">
  <img src="./images/card-progress-orb.webp" alt="Vorschau der 3D-Partikelkugel für den Aufgabenfortschritt" width="100%" />
</p>

- **Aktiver Eingabefeld-Leuchtrahmen (standardmäßig aus)**: Nutzt einen schlanken WebGL-Shader zur Animation rund um das Eingabefeld während der Arbeit des Agenten und stoppt das Rendering im Leerlauf, mit 6 Farbpaletten und Geschwindigkeitsregler von `0.25x - 2.0x`.
- **Seitenleisten-Leuchtrahmen für aktive Chats (standardmäßig aus)**: Hebt aktive Unterhaltungen in der Seitenleiste mit den Stilen **Unterer Lichtlauf**, **Innenpuls** oder **Außenpuls** hervor und wechselt beim Warten auf eine Freigabe zu Bernstein.
- **3D-Aufgabenfortschrittskugel (einzeln umschaltbar)**: Zeichnet eine 3D-Partikelkugel in der Karte Aufgabenfortschritt im rechten Übersichtspanel, die zwischen 5 Live-Zuständen wechselt (Analysiert, Sucht, Arbeitet, Verfasst Antwort und Verbindet) und automatisch pausiert, wenn das Fenster nicht fokussiert oder ausgeblendet ist; lässt sich unter **Einstellungen -> Statistik & Chat** separat deaktivieren, um nur Checkliste und Punktebalken zu behalten.

---

## Installation

> Voraussetzungen: Antigravity ist installiert und wurde mindestens einmal gestartet. Nutzt lokales Node.js `>= 22.13` oder greift auf das mit Antigravity gebündelte `agy-node` zurück. Kein `npm install` und keine Administratorrechte erforderlich.

### Option 1: Installation durch einen Agenten (empfohlen)

Senden Sie diesen Prompt an Antigravity oder einen anderen lokalen Coding-Agenten:

> Bitte installiere Agy Powertools von https://github.com/WhiteBr1ck/agy-powertools . Lies zuerst README_EN.md und docs/INSTALL_AGENT.md und führe den einheitlichen Installer des Projekts mit lokalem Node.js oder der gebündelten Laufzeitumgebung von Antigravity aus. Behalte alle anderen Plugins, Kontoeinstellungen und Chat-Verläufe unverändert bei und schließe den laufenden Client nicht zwangsweise. Prüfe anschließend die installierte Version und gib mir Bescheid, falls ein Neustart des Clients erforderlich ist.

Details finden Sie in der [Agent-Installationsanleitung](INSTALL_AGENT.md).

### Option 2: Befehlszeile

Laden Sie das aktuelle ZIP-Archiv unter [Releases](https://github.com/WhiteBr1ck/agy-powertools/releases) herunter und entpacken Sie es (oder klonen Sie dieses Repository), und führen Sie anschließend aus:

```powershell
# Windows (PowerShell)
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
```

```sh
# macOS / Linux / WSL2
sh ./install.sh
```

Eine erneute Installation behält gespeicherte Einstellungen bei und schließt Antigravity nicht zwangsweise. Starten Sie Antigravity nach Abschluss Ihrer Aufgabe neu; **Powertools** erscheint in der linken Seitenleiste. Unter macOS startet das Öffnen der Original-App bei Bedarf automatisch einmal mit dem Debug-Flag neu, oder Sie erstellen über die Einstellungen eine Direktstart-App unter `~/Applications/Antigravity (Powertools).app` (wenn diese im Dock angeheftet ist, öffnet sich die original signierte App aufgrund der macOS-Bundle-ID-Zuordnung als eigenes Dock-Symbol; entfernen Sie die Starter-App jederzeit über **Einstellungen -> System** oder durch Verschieben in den Papierkorb).

**Wenn Antigravity beim ersten Start keine Verbindung bekommt und Powertools nicht erscheint** (ohne TUN oder Systemproxy): Offline schaltet Antigravity Plugins ab. Beenden Sie Antigravity unter Windows vollständig und führen Sie dies mit Ihrem Port in PowerShell aus. Aktivieren Sie danach den integrierten Proxy in den Konto- und Netzwerkeinstellungen von Powertools.

```powershell
$env:HTTP_PROXY = $env:HTTPS_PROXY = 'http://127.0.0.1:7890'
Start-Process "$env:LOCALAPPDATA\Programs\antigravity\Antigravity.exe" -ArgumentList '--proxy-server=http://127.0.0.1:7890'
```

### Updates und Deinstallation

- **Updates in der App**: Öffnen Sie **Powertools -> Einstellungen -> Über -> Nach Updates suchen** und klicken Sie auf **Update installieren**. Pakete werden per SHA-256 verifiziert und bei einem Startfehler automatisch zurückgerollt.
- **Deinstallation**: Führen Sie `powershell -NoProfile -ExecutionPolicy Bypass -File .\uninstall.ps1` (Windows) oder `sh ./uninstall.sh` (macOS / Linux / WSL2) aus. Hängen Sie `--keep-settings` an, um Einstellungen zu behalten. Native Chat-Verläufe, Konten und andere Plugins bleiben unberührt.

---

## Konfiguration

Alle Optionen greifen direkt in den 6 kategorisierten Tabs unter **Powertools -> Einstellungen**, mit tabübergreifender Suche, Zurücksetzen je Abschnitt, JSON-Export/Import und vollständigem Zurücksetzen.

<details>
<summary><strong>Alle Einstellungen, Umgebungsvariablen und Pfade anzeigen</strong></summary>

### Allgemein

| Einstellung | Standard | Beschreibung |
| --- | --- | --- |
| Powertools aktivieren | Ein | Hauptschalter; pausiert UI-Erweiterungen unter Beibehaltung gespeicherter Einstellungen |
| Sprache | Systemsprache | Auswahl aus 13 Oberflächensprachen |
| Lokale Schriftart und Schriftschnitt | Client-Standard | Lokale Schriftarten suchen und Schriftart sowie Schriftschnitt für Oberfläche/Code festlegen (Terminal behält Standard) |
| Kompaktes Layout | Ein | Strafft Zeilenhöhe, Blockabstände und Tool-Zeilen bei unveränderter Client-Schriftgröße |
| Benutzer-Nachrichtenblasen einfärben | Aus | Fügt Benutzernachrichten Hintergrundtönung und Rahmen mit Vorlagen, eigener Farbe und Stärke hinzu |
| Benutzerdefiniertes CSS | Aus | Im Betrieb neu ladende lokale `custom.css`; Beta ergänzt einen Mehrfach-Design-Manager mit 4 integrierten Vorlagen |
| Titelleisten-Schnellübersicht | Aus | Fügt oben rechts einen Auslöser hinzu, um das Powertools-Popover über dem aktiven Chat zu öffnen |

### Bewegung & Seitenleiste

| Einstellung | Standard | Beschreibung |
| --- | --- | --- |
| Bildrate für Animationen (Beta) | An Bildschirm anpassen | Begrenzt Statusanzeigen und 3D-Kugel unter macOS auf 15, 24, 30, 45 oder 60 FPS |
| Aktiver Eingabefeld-Leuchtrahmen | Aus | Animierter Rahmenstrahl während der Arbeit mit 6 Paletten und Geschwindigkeitsregler |
| Kontingent-Halo am Eingabefeld | Aus | Zeichnet das verbleibende Kontingent entlang des Eingabefeldrands mit Fenster- und Farbtonoptionen |
| Seitenleisten-Leuchtrahmen für aktive Chats | Aus | Lichtlauf- oder Pulsrahmen um aktive Seitenleisten-Chats (Bernstein beim Warten auf Freigabe) |
| Erstellungsdatum in Seitenleistentiteln anzeigen (Beta) | Aus | Ergänzt ein dezentes `MM-DD`-Präfix ohne Änderung gespeicherter Titel |
| Gruppe aktiver Unterhaltungen in der Seitenleiste | Aus | Heftet aktive Chats, Subagenten und Freigabeanfragen oben in der Seitenleiste an |
| Unterhaltungen pro Projekt | `Standard (6)` | Steuert sichtbare Chats je Projekt (`Standard (6)`, `1-10` oder `Alle anzeigen`) |
| Ungelesen-Anzeige in der Taskleiste | Ein | Zeigt die Ungelesen-Anzahl `(N)` im Fenstertitel an, wenn Hintergrund-Chats abschließen |
| Dauerhafte Gliederung / Übersicht offen halten | Ein | Hält die Runden-Navigation sichtbar und bewahrt den Zustand des Übersichtspanels über Chats hinweg |
| Übersicht in schmalen Fenstern anheften | Aus | Hält die Übersicht bei geringer Fensterbreite angedockt (auch über die Stecknadel in der Übersicht umschaltbar) |
| Worktree- und Branch-Leiste am Eingabefeld (Beta) | Aus | Zeigt Arbeitsbereichspfad und durchsuchbare lokale Git-Branch-Auswahl über dem Eingabefeld |

### Statistik & Chat

| Einstellung | Standard | Beschreibung |
| --- | --- | --- |
| Externe Nutzungsquellen zusammenführen | CLI ein / übrige aus | Führt `agy`-CLI-Nutzung zusammen; Beta ergänzt separaten CLI-Schalter, lokales T3 Code ACP und Sicherheits-Vorprüfmodelle |
| Kostenbasis / Token-Einheit / Währung | Standard / `K/M/B` / `USD` | Wahl zwischen Standard-/Aktionspreisen, kompakten/chinesischen Einheiten und 16 Währungen mit aktuellen Wechselkursen |
| Kontextring / Geschwindigkeit & Statistiken | Ein | Kontextaufschlüsselung und Geschwindigkeitsanzeige im semantischen, dezenten oder Nur-Symbol-Stil |
| Kontingentanzeige am Eingabefeld | Aus | Zeigt `Automatisch`, `5h`, `Woche` oder konzentrische `5h + Woche`-Kontingente neben dem Kontextring |
| Aufgabenfortschritt / Kontingent in der Übersicht | Ein / Aus | 3D-Kugel (einzeln schaltbar), 20-Punkte-Fortschrittsbalken, Schrittliste und Konto-/Codex-Kontingente |
| Subagenten-Statistik / Rundendauer / Fußzeile | Ein / Ein / Aus | Nutzung je Subagent, Rundendauer-Kopfzeilen (Klick für Tools) und Antwort-Fußzeilenstatistiken |
| Zwischenberichte / Parallele Suche & Lesevorgänge | Aus / Aus | Kurze Fortschrittsmeldungen, nach Abschluss eingeklappt; optionale Anleitung zum Bündeln von Dateilesevorgängen |
| Denkblöcke automatisch erweitern (Beta) | Aus | Hält Denkblöcke im Hauptchat aufgeklappt und respektiert manuelles Einklappen |
| MCP-Toolkarten automatisch einklappen (Beta) | Aus | Klappt abgeschlossene (oder standardmäßige) MCP-Toolkarten ein, ohne aktive, ausstehende oder fehlgeschlagene auszublenden |
| Volltextsuche in der nativen Auswahl | Ein | Durchsucht Nachrichtentexte, Codeblöcke und Terminalbefehle innerhalb der nativen Suche |
| Verzweigung / Bearbeiten / Export / Dateimenü | Ein | Sitzungsverzweigung, direkte Bearbeitung, Markdown-Export, **Öffnen mit >** und Erkennung eingefügter `ssh`-Befehle |
| Lange eingefügte Texte automatisch anhängen | Aus | Wandelt Klartext oberhalb des Schwellenwerts (`1K-8K` Zeichen) in private `.txt`-Anhänge um |
| Office-Vorschau (Beta) | Aus | Offline-Vorschau für `.xlsx`, `.csv`, `.tsv` und `.docx` mit Suche, Tabellenblättern und Gliederung |
| Lokale HTML-Vorschau (Beta) | Aus | Öffnet lokale `.html`- / `.htm`-Dateien über ein zufälliges Loopback-Token im integrierten Browser |
| Ordner auf Seitenleiste ziehen | Ein | Lokale Ordner auf die Seitenleiste ziehen, um Projekte zu erstellen oder zu öffnen |

### Konten & Proxy

| Einstellung | Standard | Beschreibung |
| --- | --- | --- |
| Multi-Konto-Wechsel aktivieren | Aus | Freiwillig mit Risikohinweis; Seitenleisten-Wechsler, Option zum Ausblenden von Claude-/GPT-Kontingent und automatischer Wechsel |
| App-Proxy (ohne TUN) | Aus | HTTP- / SOCKS5- / HTTPS-Proxy mit automatischer Erkennung, Verbindungstest, HTTP/1.1 erzwingen und Direktverknüpfung |

### System

| Einstellung | Standard | Beschreibung |
| --- | --- | --- |
| macOS Auto-Neustart / Direktstart-App | Ein / Freiwillig | Startet beim Kaltstart automatisch einmal mit Debug-Flag neu oder erstellt eine Starter-App in `~/Applications` |
| Kontextziel (Experimentell) | `Standard` | Auswahl von `Standard`, `256K`, `500K` oder `1M` (`Standard` belässt das Client-Verhalten unverändert) |
| Geräteübergreifende Nutzungssynchronisierung | Aus | Führt Nutzung über freigegebenen Ordner oder SSH zusammen (ohne Chat-Inhalte) mit datenschutzfreundlichem Export |
| WebDAV-Synchronisierung (Beta) | Aus | Synchronisiert nicht vertrauliche Einstellungen, CSS-Designs, eigene Wörterbücher und Kontonotizen ohne Upload von Zugangsdaten |
| Einstellungen sichern & zurücksetzen | - | Portable JSON-Einstellungen exportieren/importieren (ohne Geheimnisse) oder Standards wiederherstellen |
| Update-Kanal | `Stabil` | Wechsel zwischen Stabil und Beta unter Über ohne erzwungenes Downgrade |

### Erweitert (Beta)

| Einstellung | Standard | Beschreibung |
| --- | --- | --- |
| Denkprozess- / Aktivitätsübersetzung | Aus | Übersetzt Denkblöcke und Schrittzusammenfassungen per integrierter Gratis-Engine oder eigenem KI-Modell; Beta ergänzt unabhängige Zielsprache |
| Neue Unterhaltungstitel automatisch übersetzen | Aus | Übersetzt automatisch erzeugte Titel in anderen Sprachen direkt an Ort und Stelle; Beta ergänzt eigenen Prompt |
| Eingabe-Absichtsvorhersage | Aus | Inline-Folgevorschläge per `Tab` in leeren, inaktiven Eingabefeldern |
| Eingabefeld-Prompt-Verbesserer (Beta) | Aus | Direkte Entwurfsüberarbeitung per `Alt+Shift+E` (anpassbares Kürzel) mit Arbeitsbereichskontext und Ein-Klick-Wiederherstellung |
| Subagenten (Powertools) | Aus | Delegiert lokale Repository-Aufgaben per MCP an lokales Codex, Claude Code CLI (Beta) oder benutzerdefinierte Modelle |
| Benutzerdefinierte Anbieter & Modellauswahl | - | Anbieter für OpenAI, OpenAI Responses, Anthropic und Gemini mit vereinheitlichter mehrspaltiger Auswahl konfigurieren |

### Umgebungsvariablen & Pfade

| Name / Pfad | Beschreibung |
| --- | --- |
| `ANTIGRAVITY_USER_DATA_DIR` | Benutzerdefiniertes Antigravity-Benutzerdatenverzeichnis für isolierte Profile |
| `ANTIGRAVITY_CLI_DATA_DIR` | Benutzerdefiniertes `agy`-CLI-Datenverzeichnis (Standard: `~/.gemini/antigravity-cli`) |
| `ANTIGRAVITY_CDP_PORT_FILE` | Expliziter Pfad zu `DevToolsActivePort` (berücksichtigt auch `AGY_BROWSER_ACTIVE_PORT_FILE`) |
| `~/.gemini/config/plugins/agy-powertools/` | Installierte Plugin-Dateien und Laufzeitskripte |
| `~/.gemini/antigravity/plugin_data/agy-powertools/` | Gespeicherte Einstellungen, Kontometadaten, Kontingentverlauf und Preis-Cache |

</details>

---

## Community-Erweiterungen

Die folgenden Erweiterungen werden unabhängig von Community-Autoren gepflegt und veröffentlicht und sind nicht Bestandteil offizieller Powertools-Releases. Sie laufen über dokumentierte Schnittstellen neben Powertools; Installation, Kompatibilität und Fehlermeldungen gehören in das jeweilige Projekt-Repository. Prüfen Sie Fremdcode vor der Installation.

- **[agy-supplier-models](https://github.com/holoiallo/agy-supplier-models)** (von [`@holoiallo`](https://github.com/holoiallo), [Releases](https://github.com/holoiallo/agy-supplier-models/releases)): Nutzt benutzerdefinierte Powertools-Anbietereinstellungen weiter, um Drittanbietermodelle in der nativen Modellauswahl für Hauptchat und Tool-Aufrufe bereitzustellen.
- **[agy-colab-panel](https://github.com/cyscjl/agy-colab-panel)** (von [`@cyscjl`](https://github.com/cyscjl), [Releases](https://github.com/cyscjl/agy-colab-panel/releases)): Zeigt Google-Colab-CU-Guthaben sowie RAM-/GPU-Auslastung in Antigravity mit Keep-Alive und automatischer Warteschlange an.
- **[agy-powertools-mods-windows-tray](https://github.com/Arcueid77/agy-powertools-mods-windows-tray)** (von [`@Arcueid77`](https://github.com/Arcueid77), [Releases](https://github.com/Arcueid77/agy-powertools-mods-windows-tray/releases)): Optionaler Windows-x64-Tray-Helfer, der minimierte Antigravity-Fenster im Infobereich ausblendet und bei Bedarf wiederherstellt.
- **[agy-powertools-mods-agent-commander](https://github.com/buguoshixc/agent-commander)** (von [`@buguoshixc`](https://github.com/buguoshixc), [Releases](https://github.com/buguoshixc/agent-commander/releases)): Bindet lokal installierte ACP-/CLI-Coding-Agenten (DSH, Qoder Desktop/CLI, OpenCode, Gemini CLI) in Powertools-Subagenten und offizielles MCP ein.

**Begleiterweiterung erstellen**: Siehe den [Leitfaden zur Entwicklung von Begleit-Plugins](COMPANION_PLUGINS.md). Neue Erweiterungen sollten der Verzeichnis- und ID-Namenskonvention `agy-powertools-mods-<slug>` folgen, sich parallel unter `~/.gemini/config/plugins/` installieren ohne Powertools-Dateien zu verändern, eingefügte DOM-Wurzeln mit `data-agy-ext-root` kennzeichnen sowie gemeinsame Theme-CSS-Variablen und Anbietermetadaten schreibgeschützt lesen. Erstellen Sie eine Pull Request mit Ihrem Eintrag in `plugins/registry.json`, um im Verzeichnis in den Einstellungen zu erscheinen.

---

## Changelog

### v2.20.31

**Fehlerbehebungen**
- **ai** Behoben, dass Absichtsvorhersage und Prompt-Verbesserung kein Ergebnis lieferten, wenn der KI-Dienst nur Streaming unterstützt oder ein Modell zuerst nachdenkt (#952, PR #953)
- **privacy** Behoben, dass Cookies und einige Anmeldetoken in eingefügten Anfragen vor dem Senden an den KI-Dienst nicht unkenntlich gemacht wurden (#955, PR #956)

### v2.20.30

**Fehlerbehebungen**
- **subagents** Behoben, dass die Seitenleiste zu wenige Teilaufgaben anzeigte, während Swarm-Mitglieder auf Hintergrundaufgaben warten (PR #948)
- **subagents** Behoben, dass das Codex-Subagenten-Panel nach einem Tool-Aufruf denselben Text doppelt anzeigte (#945, PR #946)
- **requests** Behoben, dass die Anfragetabelle in schmalen Fenstern seitliches Scrollen erforderte (#950)
- **files** Behoben, dass CSV-Vorschauen den Rest der Datei in eine Zelle setzten, wenn eine Zelle ein Anführungszeichen enthält (PR #944)

### v2.20.29

**Neue Funktionen**
- **plugins** Mobile Web (Antigravity auf dem Computer im Smartphone-Browser bedienen) und ZMemory (Projektgedächtnis in Markdown-Dateien) im Verzeichnis der Begleit-Plugins ergänzt (PR #863, PR #931)

**Fehlerbehebungen**
- **context** Behoben, dass bei Unterhaltungen auf einem anderen Computer die Kontextkategorien fehlten und die Geschwindigkeit bei einer alten Anfrage stehen bleiben konnte (#936)
- **sidebar** Behoben, dass die Antigravity-eigene Karte kurz hinter der Vorschaukarte in der Seitenleiste zu sehen war (#938)
- **requests** Überlappende Texte in der Anfragetabelle in einigen Sprachen behoben (#939, PR #940)
- **files** Behoben, dass CSV-Vorschauen Spalten falsch trennten, wenn eine Zelle Zeilenumbrüche enthält (PR #935)

<details>
<summary>v2.20.28 / v2.20.0</summary>

### v2.20.28

**Neue Funktionen**
- **plugins** Family Usage im Verzeichnis der Begleit-Plugins ergänzt. Es fasst die Nutzung der Geräte einer Familiengruppe zusammen (PR #925)

**Fehlerbehebungen**
- **accounts** Behoben, dass der automatische Kontowechsel nach dem Countdown ohne Hinweis ausblieb, wenn andere Unterhaltungen noch liefen. Das Warten wird jetzt angezeigt und der Wechsel folgt danach
- **accounts** Der automatische Wechsel berücksichtigt 5-Stunden-Kontingent, Wochenkontingent und Tarif, statt wegen eines etwas höheren 5-Stunden-Werts ein Konto mit wenig Wochenkontingent zu wählen
- **proxy** Behoben, dass eine einzelne Zeitüberschreitung der Proxy-Verbindung eine Subagenten-Aufgabe beendete. Der Schritt wird jetzt automatisch wiederholt (#914)
- **files** Behoben, dass das Editorfenster unter Windows beim Öffnen einer Datei in VS Code oder einem anderen Editor verborgen bleiben konnte (#927, PR #932)
- **wsl** Behoben, dass beim Öffnen des Ordners einer Datei in WSL immer der Ordner Dokumente geöffnet wurde (#929)
- **macos** Behoben, dass automatische Neustarts unter macOS und Linux manchmal ein gerade geöffnetes Fenster schlossen (#934)

### v2.20.27

**Fehlerbehebungen**
- **update** Behoben, dass In-App-Updates unter Windows fehlschlugen und zur alten Version zurückkehrten, wenn ein anderes Programm den Plugin-Ordner verwendet. Schlägt auch das Update auf diese Version fehl, bitte einmal manuell installieren (#910)
- **accounts** Behoben, dass das Konto teilweise nicht automatisch gewechselt wurde, wenn die Meldung über das aufgebrauchte Kontingent nicht auf Englisch war
- **subagents** Zu klein angezeigte Kontextlänge von Kimi K3, GLM-5.4, MiniMax M4 und Qwen4 behoben, die auch zu früher Komprimierung führen konnte (#912)
- **subagents** Behoben, dass die Subagent-Modelle eines Begleit-Plugins nicht geladen wurden, wenn das Plugin langsam startet (#909)

### v2.20.26

**Neue Funktionen**
- **plugins** Token Stats, das den Token-Verbrauch aufschlüsselt, zur Liste der Begleit-Plugins hinzugefügt (PR #895)

**Fehlerbehebungen**
- **overview** Unsichtbaren, aber anklickbaren Bereich rechts behoben, der nach dem Einklappen der angehefteten Übersicht per Tastenkürzel oder Schaltfläche zurückblieb (PR #889)
- **overview** Ständig wechselnde Kartenpositionen behoben, wenn ein Begleit-Plugin ebenfalls Karten zur Übersicht hinzufügt (PR #887)
- **quota** Behoben, dass die Schätzung des Wochenkontingents nach Nutzung auf einem anderen Gerät teilweise bei `-` blieb (#896)
- **wsl** Behoben, dass Kontext und Geschwindigkeit im Windows-Fenster wiederholt verschwanden, wenn sich ein anderer Computer per SSH mit WSL verband oder die Linux-Version von Antigravity in WSL lief (#897)
- **files** Zeigt den Grund an, wenn eine Office-Datei außerhalb des aktuellen Projektordners nicht in der Vorschau geöffnet werden kann (#829)

### v2.20.25

**Fehlerbehebungen**
- **subagents** Fertige Subagenten warten nicht mehr weiter oder verlieren ihr Ergebnis durch Zeitüberschreitung, nur weil ein von ihnen gestartetes Programm noch läuft
- **sidebar** Änderungen an der Anzahl der Unterhaltungen pro Projekt in der Seitenleiste wirken unter Antigravity 2.43 und neuer wieder (PR #880)

### v2.20.24

**Fehlerbehebungen**
- **quota** Kontingentschätzungen sind nach Beginn eines neuen Zyklus oder einer Wiederherstellung mitten im Zyklus nicht mehr viel zu hoch (#885)
- **updates** Updates lassen sich mit einigen Node.js-Versionen wieder über einen Proxy herunterladen. Falls das Update auf diese Version noch fehlschlägt, den Proxy vorübergehend ausschalten und erneut versuchen oder manuell installieren (#886)
- **proxy** Als IP-Adresse eingetragene HTTPS-Endpunkte sind über einen Proxy wieder erreichbar (#874, PR #876)
- **subagents** Codex-Subagenten zeigen den Gesamtverbrauch eines Laufs nicht mehr als Kontextnutzung an, was fälschlich 100 % ergeben konnte (#871)

### v2.20.23

**Fehlerbehebungen**
- **quota** Kontingentschätzungen sind nach einer Wiederherstellung mitten im Zyklus, etwa dem Weihnachts-Reset, nicht mehr viel zu hoch oder `-` (#862, #865)
- **quota** Um einige Minuten verspätet abgezogenes Kontingent wird nicht mehr als Nutzung eines anderen Geräts gewertet und treibt die Schätzung nicht mehr hoch (#857)
- **compatibility** Auf langsameren Computern erscheint das Plugin nach dem Start wieder und meldet keine falsche Inkompatibilität mehr (#858)
- **fonts** Ein mögliches Einfrieren beim Ziehen der Bildlaufleiste in der Schriftliste wurde behoben (#838)
- **remote-control** Ältere Nachrichten in Unterhaltungen auf anderen Geräten bleiben beim Laden seltener hängen (#845)
- **progress** Eine alte unfertige Aufgabenliste bleibt nach späteren Antworten nicht mehr im Aufgabenfortschritt stehen (#864)
- **sync** Weniger Datenverkehr im Synchronisationsordner; große Verläufe werden seltener synchronisiert (#850)

### v2.20.22

**Fehlerbehebungen**
- **fonts** Die App friert beim Öffnen der Schriftliste nicht mehr ein, wenn viele Schriften installiert sind (#838, PR #848)
- **remote-control** Unterhaltungen auf anderen Geräten bleiben nicht mehr im Ladezustand hängen, und ältere Nachrichten werden wieder geladen (#845, PR #849)

### v2.20.21

**Fehlerbehebungen**
- **accounts** Behoben: Der automatische Kontowechsel blieb aus, wenn das Kontingent aufgebraucht war, aber noch ein kleiner Rest angezeigt wurde. Für Orchestrator (Neon / Carbon) und Modelle eigener Anbieter werden nun passende Konten gefunden, und Konten ohne das aktuelle Modell werden übersprungen (#833)
- **auto-allow** Behoben: Das automatische Zulassen von Berechtigungsanfragen funktionierte nicht, wenn Antigravity seine eigene nicht englische Oberfläche verwendet (#840)
- **providers** Behoben: CommandCode-Anfragen wurden wegen fehlender Sitzungs-ID abgelehnt (#839)
- **updates** Automatische Updates werden verschoben, solange externe Subagenten laufen, damit deren Arbeit nicht mehr unterbrochen wird (PR #844)
- **install** Behoben: Installation und Updates schlugen fehl, wenn `.gemini` auf einem exFAT-Laufwerk liegt (#843)
- **git** Behoben: Branches mit demselben Namen wie ein Tag wurden im Eingabefeld falsch aufgelistet und ließen sich nicht wechseln (PR #834)

### v2.20.20

**Fehlerbehebungen**
- **prompt-enhance** Die Prompt-Verbesserung entfernt keine `@Datei`-Verweise und Slash-Befehle mehr. Fragen bleiben Fragen und werden nicht zu Änderungsaufträgen
- **overview** Das Übersichtsfenster verschwindet nicht mehr, wenn das Fenster zwischen Bildschirmen mit unterschiedlicher Skalierung verschoben wird (PR #832)
- **proxy** Proxys nur mit Passwort verlieren ihr Passwort nach einem Neustart aus der App nicht mehr und verbinden sich wieder (PR #827)
- **subagents** Es wird nicht mehr die ursprüngliche Unterhaltung geweckt, wenn eine andere das Warten auf einen externen Subagenten übernommen hat (#828)

### v2.20.19

**Fehlerbehebungen**
- **translate** Denkblöcke werden nach dem Ende des Denkvorgangs nicht mehr vollständig neu übersetzt. Fertige Absätze bleiben erhalten, nur fehlende werden übersetzt (#822)
- **remote-control** Fehlende Anzeige von Kontext, Geschwindigkeit und Nutzung in langen Remote-Control-Unterhaltungen behoben. Bei extrem langen Unterhaltungen kann sie weiterhin fehlen (PR #810)

### v2.20.18

**Fehlerbehebungen**
- **compat** Anpassung an die geänderte Einstellungszeilen-Struktur in Antigravity 2.43.0, sodass die Kompatibilitätsprüfung den Plugin-Start nach dem Update nicht mehr blockiert (#817, #819, PR #812)
- **i18n** Unterstützung der offiziellen mehrsprachigen Oberfläche in Antigravity 2.42+ / 2.43.0 für Seitenleisten-Gruppenstile, Kontextmenüs, Nur finale Antwort kopieren, Live-Statuserkennung und türkische Dauer-Labels (PR #821)

### v2.20.17

**Fehlerbehebungen**
- **overview** Aktives Wochenzeitfenster beim Aktualisieren des Kontingents stabil gehalten, sodass die Übersicht nicht mehr zwischen Tages- und Wochenverbrauch flackert

### v2.20.16

**Neue Funktionen**
- **plugins** Project Style (projektbezogene Farbverläufe, Symbole und Ungelesen-Badges, PR #791) und Command Hang Guard (begrenzt Benachrichtigungs-Timeouts für Hintergrundbefehle gegen stilles Hängenbleiben, PR #808) im Community-Erweiterungsverzeichnis ergänzt

**Fehlerbehebungen**
- **settings** Gemeinsame Auswahl für Übersetzungs-Engine und Zielsprache an den Anfang der Übersetzungsgruppe verschoben, doppelte Menüs in den drei Unterbereichen entfernt und leere Titel-Schublade ohne KI-Engine ausgeblendet (#807)
- **quota** Fehlberechnung des Wochenzyklus-Beginns bei leichter Abweichung der zurückgemeldeten Reset-Zeit innerhalb desselben Zyklus behoben
- **accounts** Unterstützung für das vereinheitlichte Antigravity-2.40-Anmeldetoken-Format für Kontowechsel und Remote-SSH-Kontingentabruf ergänzt (#655)
- **sidebar** Veraltete Laufzustände abgeschlossener Chats und liegengebliebener Subagenten unterdrückt, sodass laufende Seitenleisten-Effekte und Badges nicht hängen bleiben (PR #792)
- **sidebar** Projektbezogenes Gesprächslimit beim verzögerten Einbinden der Seitenleiste nach dem Start automatisch erneut angewendet (#800, PR #804)
- **providers** Maximale Länge für benutzerdefinierte API-Schlüssel von 512 auf 8192 Zeichen erhöht und Warnung beim Überspringen ungültiger Einträge ergänzt (#801, PR #802)
- **intent** Ausgabetoken-Budget für Gemini-Reasoning-Modelle bei der Eingabevorhersage erhöht, damit Vorschläge nicht leer bleiben (#795, PR #796)
- **macos** Umbenannte oder neu paketierte Antigravity-Apps anhand der App-Kennung statt nur über den Dateinamen erkannt (PR #786)

### v2.20.15

**Fehlerbehebungen**
- **codex** Fehlerhafte `(+0 -0)`-Anzeige bei Dateiänderungen durch Codex-Sub-Agenten behoben: echte hinzugefügte/entfernte Zeilen und Diffs werden aus lokalen Sitzungsprotokollen gelesen, ohne Werte wird stattdessen die Änderungsart angezeigt

### v2.20.14

**Neue Funktionen**
- **remote-control** Live-Kontextanzeige, Generierungsgeschwindigkeit, TTFT, Runden-Details in der Übersicht, Aufgabenfortschritt und Sub-Agenten-Statistiken für Remote-Control-Sitzungen (`rc~`) ohne SSH-Einrichtung (#777)
- **subagents** Aktive und auf Antwort wartende externe Sub-Agenten einzeilig über dem Eingabefeld anzeigen, per Klick direkt öffnen und mit dem Eingabefeld-Leuchtrand koppeln (#772, #778)
- **context** Neue 400K-Stufe für das Standard-Kontextziel und den Umschalter pro Unterhaltung hinzugefügt (#780)
- **providers** Isolierte Sitzungs-Header für OpenCode-Go-Anfragen ergänzt, um Anbieter-Ratenlimits zu vermeiden (#527, #783)

**Fehlerbehebungen**
- **remote-control** Seitenleisten-Leuchtrand, Eingabefeld-Leuchtrand, Hover-Vorschau, Vorabladen, Verzweigen und Entwurfs-Zuordnung bei Remote-Control-IDs (`rc~`) mit Tilde behoben (PR #776)
- **sidebar** Zeichenaufwand und Status-Caching für Seitenleisten-Leuchtrand und Überwachungsgruppe optimiert, um CPU- und GPU-Last deutlich zu senken (#785)
- **install** Installation und In-App-Update unter Windows behoben, wenn das Benutzerprofil eine Verzeichnisverbindung zu einem realen Nicht-ASCII-Ordner ist (#779)
- **wsl** Debug-Port-Erkennung unter WSL2 bei Windows-Benutzernamen mit Nicht-ASCII-Zeichen behoben (PR #781)
- **i18n** Statische Übersetzungen für „Message from parent agent“ in allen 13 Sprachen korrigiert (#784)

### v2.20.13

**Fehlerbehebungen**
- **models** Ältere „Gemini 4 X“- und aktuelle „Gemini X“-Modellnamen in Übersicht, Anfragen, Preisen und Filtern zu einem gemeinsamen Eintrag zusammengeführt (#771, PR #775)

### v2.20.12

**Neue Funktionen**
- **sidebar** Optionalen Bestätigungsdialog vor dem Archivieren von Unterhaltungen oder Projekten hinzugefügt (standardmäßig aus, Fokus standardmäßig auf Abbrechen) (PR #768)
- **plugins** Delete Guard (zweistufiger Löschschutz für den Turbo-Modus, derzeit Windows x64) im Verzeichnis der Community-Begleiterweiterungen ergänzt (PR #773)

**Fehlerbehebungen**
- **pricing** Neues Tabellenformat der Google AI Studio Preisseite unterstützt, damit das Aktualisieren der Modellpreise in Stable wieder funktioniert (PR #765)
- **webdav** Speichern von WebDAV-Passwörtern unter WSL behoben, sodass die Windows-Anmeldeinformationsverwaltung korrekt genutzt wird (#767, PR #769)

### v2.20.11

**Fehlerbehebungen**
- **pricing** Unterstützung für Antigravity 2.42.0 Gemini-Modellnamen ohne „4“ sowie integrierte Gemini-Helium-Referenzpreise, wodurch fehlende Kosten und blockierte Kontingentberechnungen behoben werden (#763, PR #762)
- **routing** Erkennung von Gemini-Anzeigenamen ohne „4“ zusammen mit ihren passenden Antwortmodellen ohne falsche Fremdfamilien-Warnungen (#761, PR #762)
- **accounts** Übernahme derselben Zuordnung für Free-Tier-Prüfungen und Kontokompatibilität (PR #762)
- **hooks** Automatische Deaktivierung des Aufwach-Hooks bei abgeschalteten externen Subagenten, um unnötige Node-Starts bei regulären MCP-Aufrufen zu vermeiden (#757)
- **i18n** Unterstützung der offiziellen mehrsprachigen Antigravity-2.42.0-Labels für Bearbeitungsdauer und das Ausblenden lokaler Rechnernamen in der Seitenleiste

### v2.20.10

**Neue Funktionen**
- **sidebar** Neue Option (standardmäßig aus) zum Ausblenden des Suffixes „This computer“ bei lokalen Projekten und Chats in der linken Seitenleiste für mehr Titelbreite (PR #755)
- **plugins** Auto Skill (Erfassen von Stolperfallen und schrittweise Skill-Verwaltung) zum Verzeichnis der Community-Begleiterweiterungen hinzugefügt (PR #727)

**Fehlerbehebungen**
- **linux** Anpassung an die Umbenennung der Linux-Programmdatei und Desktop-Verknüpfung in `antigravity-app` ab Antigravity 2.42.0, damit Erkennung und Startwiederherstellung weiter funktionieren (#747, PR #754)
- **preview** Fehler in der Office-Vorschau behoben, wenn Dokumentattribute in Anführungszeichen ein nicht maskiertes `>` enthalten (PR #730)
- **wsl** Fehlerhafte Zuordnung beim Auslesen von WSL-Laufwerkseinbindungen ohne nachfolgendes Optionstrennzeichen behoben (PR #737)
- **update** Fehler beim Versionsvergleich behoben, durch den ungültige Versionsangaben als gültige Reihenfolge gewertet wurden (PR #736)

### v2.20.9

**Neue Funktionen**
- **i18n** Limit für eigene Übersetzungswörterbücher auf 5000 Einträge erhöht und Kürzungswarnung bei Überschreitung ergänzt (#708, PR #711)
- **plugins** Chat Images (Medien- und Dateiübersicht im Chat mit Vorschau und Nachrichtensprung) zum Verzeichnis für Community-Erweiterungen hinzugefügt (PR #703)

**Fehlerbehebungen**
- **compat** Eigenständige Hinweiskarte unten rechts im Hauptfenster bei Kompatibilitätsfehlern nach Client-Updates anzeigen, inklusive Update-Prüfung, Ein-Klick-Installation und ausklappbarer Diagnose (#704, PR #710)
- **update** Fehlgeschlagene Wiederherstellungen hostverwalteter Hintergrunddienste an einen getrennten Prozess mit Wartezeit und Versuchslimit auslagern, um Neustartschleifen und veraltete Rollback-Status zu vermeiden (#693, PR #695)
- **windows** Bedarfsgerechte Administrator-Übergabe beim Neustart eines erhöht gestarteten Antigravity-Clients unterstützen (#706, PR #707)
- **native** Bei fehlgeschlagenem lokalem Ressourcenlesen immer blockweise nachladen, Port-Erreichbarkeit in der Diagnose melden und durchgesickerte Umgebungs-Proxys für lokale Loopback-Anfragen umgehen (#649)
- **accounts** Beim Lesen aus dem Linux-Schlüsselbund bei UTF-8-Dekodierungsfehlern automatisch auf rohe Byte-Anmeldedaten zurückfallen (#701, PR #705)
- **accounts** Kontingentgruppen des Kontos bei der Modellverfügbarkeitsprüfung berücksichtigen, um Fehleinschätzungen zwischen Gruppen zu beheben (PR #700)
- **ui** Begleit-Plugin-Panels im rechten Zusatzbereich erkennen und vom benachbarten Tab-Wechsel ausschließen, um unbeabsichtigtes Verdecken zu verhindern (#691, PR #696)
- **composer** Automatisches Anhängen von eingefügtem Text bis 1 MB als `.txt`-Datei auch in SSH-Remote-Fenstern erlauben (#713, PR #716)
- **proxy** Mehrere Platzhalter in `*.`-Regeln und Domains mit führendem Punkt in Proxy-Ausnahmen unterstützen (PR #699)
- **plugins** Aktuelle Einzelrunden-Kontextnutzung und kumulierte Sitzungswerte für Begleit-Erweiterungen getrennt melden (#697, PR #698)

### v2.20.8

**Neue Funktionen**
- **ui** Zeigt Statistiken pro Antwortrunde (Dauer, Token und Geschwindigkeit) am unteren Rand von `/btw`-Nebengesprächen an (PR #628)

**Fehlerbehebungen**
- **update** Ermöglicht es dem Hintergrunddienst, bei Inkompatibilität nach einem Client-Upgrade kompatible Updates derselben Hauptversion automatisch zu installieren, inklusive Rate-Limit-Abkühlung und Rollback-Schutz (PR #667)
- **ui** Verhindert, dass sich das rechte Übersichts-Overlay beim Wechseln schmaler oder geteilter Fenster automatisch öffnet (#654, PR #664)
- **sidebar** Behebt, dass Änderungen am Projekt-Chatlimit nicht greifen oder in lokalisierten Oberflächen fehlschlagen, und setzt geöffnete Projektgruppen bei Limitänderungen zurück (#671, PR #674)
- **ssh** Lädt Frontend-Ressourcen über SSH und WSL2 in Blöcken, behält ursprüngliche Fehler bei und bündelt parallele Nutzungsabfragen mit engeren Zeitlimits (#636, #672, PR #686)
- **wsl** Öffnet WSL2-Pfade über „Im Ordner anzeigen“ zuverlässig im Windows Explorer (#650)
- **windows** Durchsucht umgeleitete Desktop-, Öffentliche und Autostart-Ordner nach Verknüpfungen, entfernt beim Wiederherstellen nur eigene Startparameter und repariert Subagent-Aufweckskripte (#547, PR #629, PR #690)
- **macos** Verhindert, dass Desktop-Fenster mit geerbten SSH-Umgebungsvariablen aus dem Terminal als SSH-Remotesitzung eingestuft werden (PR #663)
- **subagents** Stellt den automatischen Wechsel des Ausgabe-Token-Felds für OpenAI-kompatible Anbieter wieder her, sofern kein Feld fest vorgegeben ist (#680, PR #683)
- **translation** Bricht parallele Anfragen bei einem Fehler in der KI-Batch-Übersetzung sofort ab und zählt alle Unicode-Buchstaben für thailändische, arabische und griechische Titel (#681, PR #684)
- **sync** Behebt Filterfehler bei benutzerdefinierten ACP-Ordnern in der Mehrgeräte-Synchronisierung, Cooldown-Probleme beim Aktualisieren, Verbindungs-Wettläufe und Windows-Bereinigungsfehler bei Updates (#682, PR #685)
- **i18n** Präzisiert missverständliche chinesische Worktree- und Chat-Menüeinträge, überarbeitet englische Texte und korrigiert Fallbacks sowie Pluralformen (PR #641, PR #642)
- **perf** Gibt verwaiste Zeitmessungs-Elemente frei und bündelt häufige Chat-Ansichtsaktualisierungen gegen Ruckeln und Speicherzuwachs in langen Chats (#678)

### v2.20.7

**Fehlerbehebungen**
- **native** Unterstützung für Antigravity 2.41.0 und 2.41.1 ergänzt, sodass Kurzinfos und Seitenleisten-Gesprächsliste nach dem Update wieder laden (#648, #660, PR #651, PR #653)
- **stability** Wiederholtes Nachladen des Oberflächenskripts nach Kompatibilitätsfehlern gestoppt, um steigenden Speicherverbrauch und Abstürze zu vermeiden (#661, PR #662)
- **perf** Leuchtrahmen im Eingabefeld pausiert beim Einklappen, außerhalb des Sichtbereichs oder ohne Fokus und hält die eingestellte Bildrate zur GPU-Entlastung ein (#625)

### v2.20.6

**Neue Funktionen**
- **update** Ermöglicht Plugin-Updates per Umgebungsvariable, wenn `~/.gemini` ein Git-Dotfiles-Repository ist (#607, #616)

**Fehlerbehebungen**
- **ui** Verhindert, dass einzelne Tilden in Antworten (z. B. Zahlenbereiche) als durchgestrichen dargestellt werden, während doppelte Tilden erhalten bleiben (#618)
- **perf** Vermeidet wiederholtes vollständiges Neuschreiben von Nutzungs-Cache und Kontingent-Stichproben im Leerlauf (#617)
- **composer** Wandelt lokal eingefügte Text-, Code- und Log-Dateien wie beim nativen Drag-and-Drop in Pfadverweise um (#597)
- **translation** Isoliert den Quelltext der Denkprozess-Übersetzung und verwirft fehlgeleitete Ausgaben, damit der Cache sauber bleibt (#604, #610)
- **subagents** Erlaubt die Auswahl der persistent-Denkstufe für GPT-6.3 Astra und erkennt das Modell bei der automatischen leichten Stufe (#605, #613)
- **i18n** Wendet eigene Übersetzungen (`custom-i18n.json`) nun auch auf Begrüßungen und Vorschläge der Startseite an (#614)
- **windows** Behebt die Prozesserkennung, wenn der Windows-Benutzername Nicht-ASCII-Zeichen oder Klammern enthält (#606, #615)
- **privacy** Schwärzt Basic-Authentifizierungsheader und geheime Zugriffsschlüssel (#570, #571)

### v2.20.5

**Fehlerbehebungen**
- **accounts** Gespeicherte Konten und Notizen bleiben bei Lesefehlern erhalten (#581, #600)
- **native** Wiederholte Verbindungsabbrüche bei lange geöffneten Fenstern behoben (#572)
- **macOS / Linux** Probleme mit dem Hintergrundstart und unerwartet geöffneten Fenstern nach Updates unter macOS und Linux behoben (#584)
- **update** Das Abschalten der Updateprüfung stoppt ausstehende automatische Installationen. Einstellungen werden zwischen Fenstern abgeglichen und Fehlmeldungen reduziert (#582)
- **composer** Geänderte Dateiverweise und Zeilenumbrüche bleiben erhalten. Fehlgeschlagene Sendeversuche überschreiben keine Entwürfe mehr (#579)
- **progress** Parallel laufende Werkzeuge bleiben sichtbar, Fehler und Aufgaben der vorigen Runde verschwinden (#576)
- **usage** Sitzungen neuer Orca-Versionen werden erfasst. Frühere Modellnamen und Nutzungsdetails werden korrekt angezeigt (#583, #598, #599)
- **translation** Laufende Übersetzungen füllen den geleerten Cache nicht mehr auf (#578)
- **ui** Stabile Zahlenbreiten in der Fußleiste, korrekte Akzentfarbe in der Seitenleiste und Menüschriftgröße für Statistiken (#569, #596, #601)

### v2.20.4

**Fehlerbehebungen**
- **native** Unterstützung für Antigravity 2.40.0. Nach dem Update erscheint die Plugin-Oberfläche wieder, statt beim Warten auf das Antigravity-Fenster hängen zu bleiben (#573, PR #591)

### v2.20.3

**Fehlerbehebungen**
- **codex** Codex aus dem Microsoft Store wird nicht mehr als nicht installiert gemeldet, wenn die Erkennung zu lange dauert (#568)
- **update** In-App-Updates scheitern nicht mehr dauerhaft mit der Meldung, dass bereits ein Update läuft (#475)

### v2.20.2

**Fehlerbehebungen**
- **macos** Nach der Installation unter macOS werden MCP-Werkzeugaufrufe nicht mehr alle blockiert (#554, PR #562)
- **ui** Die Sprachmodus-Schaltfläche bleibt nicht mehr sichtbar, wenn die Option zum Ausblenden aktiviert ist (#559, PR #560)
- **subagents** Der eckige blaue Fokusrahmen im Eingabefeld der Subagenten-Seitenleiste ist entfernt (#553)
- **launcher** Der Startdialog nennt jetzt den tatsächlichen Grund, dass Powertools diesmal nicht mit Antigravity geladen wurde, statt ein Update zu melden (#547)
- **ssh** Per SSH wird ein entferntes Node mit Statistikunterstützung bevorzugt; ist es zu alt, empfiehlt die Sitzungsstatistik Node.js 22.13 oder neuer (#539)
- **outline** Navigationspunkte in der Übersicht und der Seitenleiste sitzen bei Chats mit Inline-Bearbeitungen oder Zurücksetzungen wieder richtig (#561)
- **quota** Die Schätzung für 100 % des Wochenkontingents fällt bei vielen Messpunkten nicht mehr viel zu niedrig aus (#548)
- **subagents** Externe Subagenten wiederholen Kontextverdichtung und fehlerhafte Werkzeugaufrufe nur noch begrenzt, und der übergeordnete Chat wird auch nach einem unerwarteten Ende des MCP-Hosts geweckt (PR #543, PR #556)

### v2.20.1

**Fehlerbehebungen**
- **settings** Gespeicherte Einstellungen werden nicht mehr auf Standardwerte zurückgesetzt, wenn die Einstellungsdatei beim Start nicht gelesen werden konnte; die Durchschnittsgeschwindigkeit erscheint nicht mehr höher als die Spitzengeschwindigkeit (#534)
- **translate** Eigene KI-Übersetzung beantwortet Schritt- und Befehlszusammenfassungen nicht mehr als Anweisungen, leere Übersetzungen von Denkprozessen gelten nicht mehr als erfolgreich, und spät geladene Denkblöcke sowie Seitenfragen (`/btw`) werden übersetzt (#523, #524, #525, #508)
- **perf** Gelegentlich hohe CPU-Last im Hintergrund bei aktivierter automatischer Übersetzung neuer Gesprächstitel behoben (#491)
- **update** Unterbrochene Updates in der App werden wiederhergestellt, und danach wird geprüft, ob die neue Version tatsächlich läuft (#477)
- **edit** Enter und Esc funktionieren beim direkten Bearbeiten von Nachrichten wieder zuverlässig, das Eingabefeld bleibt nicht mehr in einer alten Nachricht hängen (PR #538)
- **sidebar** Projektname wird bei Gruppierung nach Projekt in Antigravity 2.39 nicht mehr doppelt angezeigt, und das Untermenü der Überwachungsliste schließt sich nicht mehr vorzeitig (#537, PR #484)
- **ui** Verschobene Tooltips der Gliederungspunkte sowie zurückbleibende Ringe und Titeländerungen nach dem Ausschalten von UI-Optionen behoben (#530, PR #533, PR #502)
- **i18n** Systemkontextmenüs von Antigravity 2.39 werden übersetzt, verbliebene vereinfachte Zeichen auf der traditionell-chinesischen Startseite wurden ersetzt (PR #486, #497)
- **subagents** Fehlende Benachrichtigung des Hauptgesprächs nach Abschluss externer Subagenten, nach einem Absturz als laufend hängende Worker und nicht auf das aktuelle Gespräch beschränkte Rückfrage-Berechtigungen behoben; das 1M-Kontextfenster von DeepSeek V4 wird erkannt (#540, #496, #479, PR #483)
- **progress** Ungenaue Zeitmessung paralleler Werkzeuge und doppelte Abzeichen in der Übersicht behoben (PR #513)
- **wsl** Wiederholte Aufforderung zum Neustart unter WSL2 behoben, wenn appendWindowsPath auf false gesetzt ist (#518)
- **macos** Kopieren von Dateien mit Nicht-ASCII-Zeichen oder Leerzeichen im Pfad behoben (#507)
- **accounts** Bei fehlgeschlagenem Kontowechsel wird der konkrete Grund angezeigt; Fehler beim Start-Hook oder bei der Kontingentaktualisierung in Antigravity 2.39 werden selbstständig behoben (PR #482, #478)

### v2.20.0

**Funktionen**
- **stable** Übernimmt alle Funktionen von `v2.20.0-beta.1` bis `beta.23` in den stabilen Kanal: Antigravity 2.39.0 Kompatibilität und Kontingentabgleich, lokales Claude Code CLI Subagent-Backend mit nativem automatischem Wakeup (#437), externe Antigravity ACP-Erkennung mit Kontozuordnung, Git-Branch-Leiste, Offline-Office- und lokale HTML-Vorschau, Multi-Theme-CSS-Manager, WebDAV-Sync, Prompt-Verbesserer, 7-Tage-Kontingenttempo, Routing-Varianten, Datenschutz-Maskierung (PR #433) und Plugin-Verzeichnis inkl. Agent Commander ACP Bridge (PR #466)
- **i18n** Eigener Schalter zum Lokalisieren der nativen Antigravity-Oberfläche, um diese bei Bedarf auf Englisch zu belassen (#470, PR #471)
- **ui** Neue Einstellung für die Strahlstärke des aktiven Eingabefeld-Leuchtrahmens (PR #445)
- **subagents** Live-Kontextnutzung wird in externen Subagent-Ergebnissen mitgeliefert (PR #426)

**Fehlerbehebungen**
- **perf** Geringere Übersetzungslast beim Streaming langer Antworten; Hintergrundbeobachtung pausiert im englischen Host-Modus (#452)
- **update** Behebt Windows-Updatefehler bei Nicht-ASCII-Benutzerpfaden (#454, PR #456) und wiederholt vorübergehende Dateisperren beim Backup-Austausch (#461)
- **subagents** Automatische Wiederherstellung bei Längenbegrenzung von Reasoning-Modellen während der Kontextkomprimierung (#472, PR #473)
- **sidebar** Behält die Reihenfolge laufender Chats bei und verhindert fehlende Einträge bei „Gelesene behalten“ (PR #450)
- **ui** Richtet `[Tab]`-Badge und Refresh-Symbol aus (PR #451), gleicht die Schriftgröße für „Tatsächliches Modell“ an und verbessert den Markdown-Kontextabgleich (#458)
- **sidecar** Zeitstempel für Statusprotokolle (#453), keine Launcher-Änderung im deaktivierten Zustand und FAQ-Risikohinweis beim automatischen Kontowechsel (#444)
- **ssh** Verlängert die Wartezeit nach SSH-Anmeldefehlern auf 5 Minuten mit klarem Hinweis zur schlüsselbasierten Anmeldung (#463)

</details>

<details>
<summary>v2.20.0 Beta-Verlauf (v2.20.0-beta.1 - v2.20.0-beta.23)</summary>

- **v2.20.0-beta.22 - beta.23**: Antigravity 2.39.0 Kompatibilität und Kontingente, Startseiten-Übersetzungen in 13 Sprachen (#443), Option zum Ausblenden des Sprachmodus-Buttons (#447) und Titelübersetzung für neue angeheftete Chats (#420, #449).
- **v2.20.0-beta.20 - beta.21**: Natives Subagent-Wakeup (#437), Modell-Sperre (#422), einheitliche externe ACP-Erkennung, Datenschutz-Maskierung (PR #433), Update-Feed-Fallback (#430) sowie Verbesserungen für Leistung, Dateianzeige und macOS-Neustart (#427, #432, #442).
- **v2.20.0-beta.16 - beta.19**: Kontextlimit pro Chat (#417), Begleit-Adapterprotokoll (#406), Orca-ACP-Statistiken (PR #413), Routing-Varianten-Vergleich (#392, PR #402), Inline-Aktualisierung für Vorschläge (PR #404) sowie Windows-Updater-, Proxy-, Seitenleisten- und SSH-Verbesserungen (#398, #399, #416, PR #418).
- **v2.20.0-beta.15**: Statischer Batch-Starter für Windows-Updates gegen Antivirus-Fehlalarme (#382, #396); Windows-Deinstallation bei gesperrtem Ordner und **Öffnen mit** für Electron-Editoren behoben (#394); Leerlauf-CPU der Titelübersetzung gesenkt (#388), Datenübertragung in Blöcken (#387), Gliederungs-Tooltips wiederhergestellt (#390), Schnellwechsel-Countdowns, Ausblenden des Claude-/GPT-Kontingents (#393) und Routing-Varianten in 13 Sprachen (PR #391).
- **v2.20.0-beta.14**: Fortschrittsberichte, parallele Suche und Kontextlimits bei Neuinstallationen standardmäßig deaktiviert; lokales Claude Code CLI (PR #372), Git-Branch-Leiste (PR #380), T3 Code ACP (PR #335), Offline-Kontingent-Snapshots (#375), Begleiterweiterungen und Markdown-Export ergänzt (#336, PR #343, #367, #373).
- **v2.20.0-beta.13**: Phase 1 der WebDAV-Synchronisierung für nicht vertrauliche Einstellungen, Designs, Wörterbücher und Kontonotizen (PR #331), vereinheitlichte mehrspaltige Modell- und Denkintensitäts-Auswahl, optionale Sicherheits-Vorprüfungserfassung (#332), eigene Prompts für Titelübersetzungen (PR #329) und 13-sprachige Startseitenbegrüßung (PR #333) ergänzt; an das Seitenleisten-Layout von Antigravity v2.38.0 angepasst und eine Sidecar-Wiederherstellungsschaltfläche hinzugefügt (#338, #341, #351, #360).
- **v2.20.0-beta.12**: Prozessisolation beim Windows-Hot-Update mit automatischem Rollback bei Unterbrechung verbessert (#319); Windows-Anmeldedatenprüfungen vom Hauptthread verlagert (#318); Leerlauf-SSH-Sync-Verkehr reduziert (#324); optionale lokale Codex-Kontingent-Badges in der Übersicht ergänzt (#316); Seitenleisten-Überwachung mit nativer Größe, Beibehalten gelesener Einträge und `/btw`-Unterzeilen aktualisiert (#315, #317, #321); integrierte CSS-Vorlage `pixel-mascots` ergänzt (#322).
- **v2.20.0-beta.11**: Prüfung des aktiven Kontos gehärtet und macOS-Kontowechsel bis zum Beenden verzögert (PR #300); Seitenleisten-Überwachungsgruppe an native Kontextmenüs angebunden (PR #302); Bild- und Ephemeral-Flags für Codex-Subagenten ergänzt (#307); Vorhersage in langen Chats (#306) und Titelübersetzung (#304) verbessert.
- **v2.20.0-beta.10**: Dark-Mode-Darstellungsfehler in integrierten CSS-Designs behoben (#298); Multi-Konto-Ansichten an der aktiven Login-E-Mail ausgerichtet und Abweichungswarnungen ergänzt (PR #296); schreibgeschützte Stream-Stillstandserkennung und 90-Sekunden-Stillehinweise ergänzt (#297); Abschneiden rahmenloser Popovers unter Linux X11 behoben (PR #236).
- **v2.20.0-beta.9**: Lokale 7-Tage-Referenzmarken für das Wochenkontingent ergänzt (#285); Ein-Klick-Markdown-Export von Sitzungen ergänzt (#282); anpassbare Tastenkürzel für die Prompt-Verbesserung ergänzt (#292); Codex-Geschwindigkeitsstufen ergänzt (PR #295); native Gesprächsgliederung in schmalen Fenstern erhalten (#280).
- **v2.20.0-beta.8**: Kontext- und Geschwindigkeits-Popovers am Eingabefeld um klappbare Unterkategorien, TTFT-Perzentile und Wiederholungszusammenfassungen erweitert (#264); Kreuzfilterung, Drilldown-Links und nebeneinanderliegende Verteilungskarten in der Übersicht ergänzt (#275).
- **v2.20.0-beta.7**: Übersetzung von Aktivitätszusammenfassungen in eigenen Schalter getrennt (#271); Übersetzungs-Cache und Originalanzeige beim Überfahren gehärtet (#266 - #270); Proxy-Pooling, Einfügen großer Zwischenablagen (1-32 MiB, PR #265), Analyse-Cache-Schreibvorgänge und Hintergrund-`/btw`-Verfolgung verbessert.
- **v2.20.0-beta.6**: Falsche Remote-SSH-Erkennung in lokalen Fenstern bei Office-Vorschau, HTML-Vorschau und Prompt-Verbesserung behoben (PR #251); Kontingentgruppen-Auswahl für automatischen Wechsel ergänzt (#250); umlaufende Hintergrundspur im Kontingent-Halo des Eingabefelds ergänzt (#254).
- **v2.20.0-beta.5**: Leistung der Office-Vorschau bei großen Tabellen und Dokumenten verbessert (#245); inkrementelles Log-Parsing, TTFT-Perzentile und optionalen geteilten Kontingentpool für geräteübergreifende Synchronisierung ergänzt (#234, #237, PR #239).
- **v2.20.0-beta.4**: Subagenten-Modellauswahl auf dreispaltige Denkintensitäts-Auswahl umgestellt (#228); lokale HTML-Vorschau im integrierten Browser (#233), Cache-Treffer-Sparklines (PR #230), separate Übersetzungs-Zielsprache (PR #221) und macOS-Animations-FPS-Begrenzung (PR #226) ergänzt.
- **v2.20.0-beta.3**: Eingefügte lokale Dateien über 20 MB in native Erwähnungen umgewandelt (PR #211); automatisches Erweitern von Denkblöcken, automatisches Einklappen von MCP-Toolkarten (#218) und Erstellungsdatum-Präfixe in der Seitenleiste (PR #216) ergänzt.
- **v2.20.0-beta.2**: Nutzungsquellen als `App` vs. `CLI` gekennzeichnet (#208); manuellen OAuth-Code-Fallback für Kontoanmeldung ergänzt (#195); Eingabefeld-Prompt-Verbesserer (PR #196) und Offline-Office-Vorschau (#164) ergänzt.
- **v2.20.0-beta.1**: Benutzerdefinierten CSS-Manager für mehrere Designs mit den Vorlagen Default, Warm paper und Morandi mineral, Einzeldateien pro Design und Vorlagen-Reset eingeführt.

</details>

<details>
<summary>Frühere stabile Versionen (v2.10.0 - v2.19.5)</summary>

- **v2.19.3 - v2.19.5**: Thailändisch als 13. Oberflächensprache ergänzt und Live-Wechselkursanzeige auf 16 globale Währungen erweitert (PR #232); Hintergrund-Kontingentabfrage gedrosselt (#231); Installation unter PowerShell ConstrainedLanguage und Windows-Update-Verifizierung korrigiert (#210, PR #213); asynchrone Subagenten-Starts und Erfassung unbepreister Modelle verbessert (#182, #183).
- **v2.19.0 - v2.19.2**: Stabil/Beta-Kanalwechsel, Editor für benutzerdefiniertes CSS (#184), automatische Titelübersetzung (PR #175), Nutzungsverteilung nach Projekt, Linux-SSH-Multi-Konto-Unterstützung (#170), Seitenleisten-Überwachungsgruppe und Windows-Direktstart-Verknüpfungen (#168) ergänzt.
- **v2.18.0**: Externe Subagenten (Powertools) eingeführt, die lokale Repository-Aufgaben per MCP an lokales OpenAI Codex oder eigene Anbieter mit angedocktem Panel und vollständigem Arbeitsbereich delegieren.
- **v2.17.0 - v2.17.3**: Denkprozess-Übersetzung, Eingabe-Absichtsvorhersage, benutzerdefinierte Anbieter für 4 Protokolle, geräteübergreifende Nutzungssynchronisierung, automatische lokale Proxy-Erkennung, `.txt`-Anhänge bei langem Einfügen, Doppelring-Kontingentanzeige, 3D-Fortschrittskugel und Komprimierungszählung ergänzt.
- **v2.15.0 - v2.16.14**: Einstellungen in durchsuchbare Tabs neu gegliedert; `agy`-CLI-Nutzung zusammengeführt; Rahmenstrahlen für Eingabefeld und Seitenleiste, Titelleisten-Schnellübersicht, Volltextsuche in der nativen Auswahl, dynamisches **Öffnen mit >** und 9 weitere Oberflächensprachen ergänzt.
- **v2.10.0 - v2.14.3**: Kompatibilität mit Antigravity 2.32 - 2.35, Multi-Konto-Wechsel, Proxy ohne TUN, Remote-SSH-Statistiken, WSL2-Unterstützung, verifizierte In-App-Updates, Sitzungsverzweigung und direkte Nachrichtenbearbeitung ergänzt.

</details>

---

## Lizenz & Links

- **Lizenz**: [MIT-Lizenz](../LICENSE)
- **Probleme**: [GitHub Issues](https://github.com/WhiteBr1ck/agy-powertools/issues) (bitte Betriebssystem, Antigravity-Version und Plugin-Version angeben)
- **Community**: [LINUX DO](https://linux.do/)
