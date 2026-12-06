# Geriatria — Aplikacja do fiszek

Lekka, responsywna aplikacja webowa do nauki fiszek z geriatrii, przystosowana do telefonów, tabletów i komputerów.

## Funkcje
- **Dynamiczne wczytywanie z `fiszki.json`** — każda edycja pliku `fiszki.json` i `git push` automatycznie aktualizuje pytania na GitHub Pages (bez budowania projektu).
- **Ocenianie i oflagowywanie z zapisem w `localStorage`**:
  - oznaczanie fiszek jako **Umiem** lub **Nie umiem (Do powtórki)**,
  - niezależne **oflagowywanie** trudnych pytań,
  - eksport i import kopii zapasowej postępów (JSON).
- **Filtrowanie i wyszukiwanie** — po statusie (Wszystkie, Do powtórki, Oflagowane, Nowe, Umiem, Priorytet ★), po dziale oraz pełnotekstowe wyszukiwanie.
- **Wygodna obsługa dotykowa i klawiaturowa** — obracanie karty dotknięciem, przesuwanie (swipe) lewo/prawo na telefonach i tabletach, tasowanie, widok listy oraz tryb ciemny.

## Aktualizacja fiszek
Edytuj plik `fiszki.json` (dodając lub modyfikując wpisy w tablicy `flashcards` z unikalnym `id`), a następnie wykonaj commit i push na gałąź `main`.

## Uruchomienie na GitHub Pages
W ustawieniach repozytorium na GitHubie: **Settings → Pages → Source: Deploy from a branch → Branch: `main` / `(root)`**.
