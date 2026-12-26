# Original War 3D Map Editor

**OW Map Studio · 1.0 beta**  |  [Pobierz wydanie](https://github.com/Bezimienny111/OriginalWar-3DMapEditor/releases/latest)  |  [Instrukcja po polsku](INSTRUKCJA.md)

Lokalny edytor krajobrazów na siatce heksowej. Rzeźb teren, projektuj przeprawy, maluj maski materiałów i sprawdzaj trasy. Możesz przenieść gotową mapę do edytora Original War.

![Przełom rzeki, cztery warstwy materiałów i podgląd 3D](docs/KamiennyJar.png)

## Pierwsze uruchomienie

1. Rozpakuj ZIP do zapisywalnego folderu. Zainstaluj Python 3.11–3.13 oraz przeglądarkę z WebGL 2. Testowano na Windows, Pythonie 3.13 i Chrome.
2. Otwórz terminal w katalogu zawierającym `studio.py`. Uruchom `python -m pip install -r requirements.txt`.
3. Uruchom **Start.cmd** lub `python -B studio.py`. Pozostaw konsolę otwartą. Serwer nasłuchuje na 127.0.0.1. Zakończ go przez Ctrl+C.
4. Kliknij **Otwórz** i wybierz **KamiennyJar.ow3d**. Wciśnij F3, wyłącz warstwę brzegu i włącz ją ponownie.
5. Wybierz **Folder gry lub moda** w lewym panelu, by połączyć edytor z instalacją. Szczegóły i ograniczenia znajdziesz w [instrukcji](INSTRUKCJA.md).

## Zgodność

| Źródło | Dostępne funkcje |
|---|---|
| Bez gry | Teren, materiały, podstawowe otoczenie, projekty, PNG |
| Folder gry | Dodatkowo wykrywanie modów i eksport standardowej mapy terenu do folderu exports |
| Zgodny mod z Data/GameInit | Definicje obiektów i jednostek, import luźnych map i eksport do moda |

Wersja beta nie rozpakowuje OWP. Mapy po eksporcie sprawdź i zapisz w OW Editorze. Zrób kopię swoich projektów. Testy lokalne uruchom przez `python -B -m unittest` i `node test_art.mjs` lub inne pliki test_*.mjs pod Node 24. Część testów integracyjnych wymaga lokalnych danych ARC.

## Licencja

Kod i własne materiały tego projektu są dostępne na [Mozilla Public License 2.0](LICENSE). Original War należy do odpowiednich właścicieli praw. Repozytorium nie zawiera instalacji gry, modów ani kampanii. Projekt społecznościowy.
