# OW Map Studio 1.0 beta • Podręcznik

[Instalacja](#instalacja) · [Źródło danych](#źródło-danych) · [Pierwsza mapa](#pierwsza-mapa) · [Grafika](#grafika-f3) · [Planowanie](#planowanie-f8) · [Ruch](#kontrola-ruchu-f6) · [Eksport](#eksport-i-weryfikacja) · [Problemy](#rozwiązywanie-problemów)

## Instalacja

1. Pobierz **OW-Map-Studio-1.0-beta.zip** z [wydań](https://github.com/Bezimienny111/OriginalWar-3DMapEditor/releases/latest). Rozpakuj cały katalog do folderu z prawem zapisu.
2. Zainstaluj Python 3.11–3.13 z obsługą Tk i dodaj go do PATH. W katalogu z plikiem Start.cmd wpisz w terminalu poniższe polecenia.

```powershell
python --version
python -m pip install -r requirements.txt
python -B studio.py
```

3. Przy kolejnych uruchomieniach wystarczy **Start.cmd**. Jeśli przeglądarka nie otworzy się automatycznie, skopiuj cały adres z konsoli, łącznie z częścią po znaku #. Nie udostępniaj tego adresu. W czasie pracy zostaw konsolę otwartą. Ctrl+C zatrzymuje serwer.
4. Najpierw przetestuj **Otwórz → KamiennyJar.ow3d**. Lewym przyciskiem malujesz, prawym obracasz kamerę, przeciąganie ze spacją przesuwa widok. Rolka zmienia powiększenie, F pokazuje całość.

![Przykładowy kanion z warstwami skał i brzegiem](docs/KamiennyJar.png)

## Źródło danych

W lewym panelu kliknij **Folder gry lub moda**. Najpierw zapisz projekt, ponieważ zmiana źródła przeładowuje stronę. **Przeglądaj** otwiera okno systemowe. Możesz też wkleić ścieżkę i nacisnąć **Wykryj źródła**. Wybierz pozycję z listy i kliknij **Zastosuj**.

![Wybór gry i wykrytych modów](docs/source.png)

- **Bez gry** pozwala projektować, zapisywać .ow3d i generować PNG. W tym trybie masz podstawową bibliotekę otoczenia.
- **Original War** wymaga folderu zawierającego `ow_editor.exe` i `Data1.owp`. Edytor skanuje Mods i udostępnia standardowy profil terenu. Ten profil używa uproszczonego katalogu i domyślnych tabel, nie rozpakowuje OWP ani nie wczytuje własnych jednostek. Eksport trafia do `exports` przy programie.
- **Folder moda** zawiera `Data/GameInit` z plikami buildings.txt, vehicles.txt, environments.txt i env_shapes.txt. Ten tryb odblokowuje import, F5 i bazy. Jeśli mod zawiera `Missions/__RU/01/map.txt`, nowa mapa dziedziczy jego identyfikatory otoczenia, technologie, relacje, ograniczenia i ustawienia losowe. Bez wzorca używa wartości standardowych. Sprawdź zgodność z własnym modem.
- Ścieżka pozostaje w `.local/source.json`. Opcjonalnie można ustawić zmienną środowiskową OW_MOD_ROOT przed uruchomieniem programu. Nie umieszczaj prywatnych danych .local w repozytorium.

## Pierwsza mapa

1. Kliknij **Nowa**. Ustaw szerokość i wysokość od 48 do 160 heksów z dostępnej listy. Wybierz dolinę, równinę albo wzgórza. Każdy z tych szablonów ma stały układ początkowy.
2. Wpisz nazwę folderu misji. Zacznij od litery łacińskiej. Możesz użyć liter bez polskich znaków, cyfr i podkreślenia, łącznie do 23 znaków.
3. Kliknij teksturę i maluj lewym przyciskiem. **Własna tekstura** zastępuje wygląd wybranego rodzaju podłoża na całej mapie. Użyj kwadratowego, bezszwowego PNG, JPG lub WebP. Program dopasuje obraz do 128 × 128 px. Strzałka obok przywraca domyślną teksturę.
4. Użyj narzędzi wysokości. **Wyrównaj** ustawia wybrany poziom. Na krawędzi bardzo stromego uskoku narzędzie dopasuje też sąsiednie heksy. Wysokości narożników wynikają ze średniej sąsiadujących pól. Przy promieniu 0 pojedyncza zmiana poziomu może jeszcze nie zmienić widoku.
5. Posadź sosny i wierzby lub ustaw głazy. Promień 0 umieszcza jeden obiekt. **Usuń** działa na otoczenie. Pas trzech heksów przy brzegu, woda, urwiska i blokady są wyłączone z rozmieszczania obiektów.
6. **Zapisz projekt** pobiera plik `.ow3d` zawierający także własne tekstury. **Otwórz** wczytuje taki projekt. Przykład `Dolina3D.ow3d` jest obok programu. Aby wyeksportować kolejną wersję przykładu, zmień nazwę.

![Dolina z lasem, drogą, bazami i brodem](docs/Szlak3D.png)

**Ćwiczenie.** Otwórz Kaskada3D.ow3d, nadaj nazwę `MojKanion`, kliknij F3, wybierz materiał Brzeg i dopasuj maskę do linii brzegowej. Ustaw krycie na 65%. Włącz i wyłącz widoczność warstwy, aby sprawdzić różnicę. Potem otwórz Krajobraz → Światło i zapisz PNG.

## Grafika F3

W Map Studio skrót F3 otwiera warsztat grafiki. W oryginalnym OW Editorze F3 służy do edycji trawy.

### Warstwy i pędzle

![Wybór materiału i kolejności warstw](docs/layers.png)

1. Wybierz jedną z czterech warstw nad podstawowym podłożem. Górna warstwa przykrywa niższe. **Widać** zmienia widoczność także w eksporcie, **Otwarta** blokuje edycję, a strzałki zmieniają kolejność.
2. Ustaw materiał, skalę, obrót, krycie, wilgotność i przebarwienia. Możesz użyć tekstury podmienionej w zakładce **Edycja**. Zmiana tekstury w palecie wpływa na wszystkie użycia tego materiału.
3. **Maluj** zwiększa udział materiału. **Gumka** odsłania niższe warstwy. Wybierz końcówkę okrągłą, nieregularną albo rozprysk. Promień reguluje obszar pracy, siła reguluje krycie jednego pociągnięcia, a twardość określa miękkość krawędzi. Ctrl+Z cofa całe pociągnięcie.
4. **Dopasuj maskę do terenu** zastępuje maskę bieżącej warstwy. Możesz pokryć zbocza, piargi, brzeg albo kępy na równinach. Po zmianie rzeźby wygeneruj maskę ponownie lub popraw ją ręcznie. **Wypełnij** nakłada materiał na całą mapę z ustawioną siłą. **Wyczyść** zeruje maskę.
5. Materiały F3 zmieniają sam obraz, również na importowanym GBI. Zamalowanie rzeki teksturą ziemi zachowuje wodę i zasady ruchu. Podgląd F2 pokazuje rzeczywisty typ terenu.

### Fragmenty i biblioteka

W **Grafika → Fragmenty** kliknij dwa przeciwległe narożniki. Zaznaczenie od razu trafia do schowka. Wybierz składniki, naciśnij **Wklej**, sprawdź żółty obrys i kliknij miejsce na mapie. Czerwony obrys oznacza wyjście poza mapę. Obrót co 60° i odbicie zachowują sąsiedztwo heksów. Esc kończy wklejanie.

- Samo **Podłoże** przenosi teksturę. Razem z **Wysokością i wodą** przenosi także typ podłoża oraz kierunek nurtu. Na granicy fragmentu za duży uskok zatrzyma wklejanie.
- **Otoczenie** przenosi drzewa, krzewy i kamienie. Skopiowane puste pola usuwają poprzednie obiekty na tych heksach. Jednostki i skrypty pozostają poza fragmentem.
- **Maski materiałów** kopiują wartości według numerów warstw. Pusta warstwa przyjmuje ustawienia źródła. Przy konflikcie materiałów zablokuj warstwę docelową lub wyłącz kopiowanie masek. Biblioteka korzysta z palety projektu docelowego.
- Nadaj zaznaczeniu nazwę i kliknij **Zapisz w bibliotece**. W innym projekcie wybierz zapis i kliknij **Użyj fragmentu**.

![Zielonkawe zaznaczenie fragmentu. Wybierz warstwy do skopiowania](docs/selection.png)

### Renderowanie

![Oświetlenie kierunkowe, cienie i mgła](docs/light.png)

W **Krajobraz → Światło** ustaw piargi i brzegi, światło odbite oraz mgłę w dolinach. Światło odbite jest przybliżeniem opartym na zacienieniu, a mgła zależy od wysokości terenu. Przy kryciu podkładu 100% te ustawienia działają na odsłonięte i malowane fragmenty.

- **Roboczy** upraszcza podgląd materiałów. Eksport zachowuje pełne cieniowanie.
- **Realistyczny** wyświetla wszystkie efekty i renderuje w wymiarach OW.
- **Finalny 2×** przy zapisie PNG i pełnego GBI renderuje dwa razy więcej pikseli w każdej osi, potem zmniejsza obraz do wymiarów gry. Podgląd pozostaje w trybie realistycznym. Dla częściowych poprawek oryginalnego GBI obowiązuje rozdzielczość źródłowa. Jeśli zabraknie pamięci GPU, wybierz tryb realistyczny.

### Historia zapisu

![Kopie projektów według daty](docs/versions.png)

Po około czterech sekundach bez zmian edytor zapisuje lokalną kopię. Przy ciągłej edycji próbuje zapisu co 30 sekund po zakończeniu pociągnięcia. Kliknij **Historia** na dolnym pasku, wybierz wersję i kliknij **Otwórz wersję**. Historia obejmuje ostatnich 20 autozapisów łącznie dla wszystkich projektów, niezależnie od zapisanych fragmentów. Baza danych znajduje się w `.local/studio.sqlite3` w katalogu narzędzia. Niezatwierdzone szkice nie wchodzą do kopii. Projekty importowane wymagają niezmienionego źródła. Przed zamknięciem programu zapisz ważne wersje osobno przez Ctrl+S.

## Planowanie F8

Otwórz [Szlak3D.ow3d](Szlak3D.ow3d). Przykład zawiera dwie bazy, dwa starty, ropę, syberyt i drogę z brodem. W F6 wybierz piechotę i sprawdź przejście od X 24 Y 29 do X 69 Y 36. Przed eksportem kolejnej wersji zmień nazwę mapy.

**Bazy i pełna biblioteka wymagają profilu moda.**

Na własnej mapie najpierw wyznacz miejsca pod zabudowę, potem połącz je drogami i na końcu dodaj las. Ctrl+Z cofa każdą zatwierdzoną operację.

### Strategia

- **Baza** stawia magazyn główny. Wybierz stronę, nację, kierunek oraz początkowe zapasy skrzyń, ropy i syberytu. Każdy nowy magazyn dostaje osobną pulę. Przesuń kursor nad bazę, aby odczytać zapasy. Nowe budynki możesz przenosić i usuwać w F5.
- **Ropa** i **Syberyt** dodają złoża w sekcji SPECS. Podgląd obejmuje siedem heksów pod budynek wydobywczy. **Przenieś złoże** wymaga kliknięcia źródła i celu. Przesunięcie zachowuje flagi odkrycia z oryginalnej misji. Zajęte złoża są chronione. Po zmianie sprawdź w SAIL odwołania do współrzędnych i numerów złóż.
- **Start** zajmuje jedno wolne miejsce w zakładce Obszary. Dla stron 1–8 powstają jednoheksowe obszary `MSStart1`–`MSStart8`. Kolejne kliknięcie przenosi start wybranej strony. Użyj nazwy w skrypcie SAIL, aby utworzyć jednostki w tym miejscu. Sam znacznik nie uruchamia skryptu.
- Na minimapie niebieski oznacza bazę, zielony start, pomarańczowy ropę, a fioletowy syberyt. Lista **Przejdź do punktu** przybliża wskazane miejsce.

### Drogi

Kliknij przynajmniej dwa punkty. Przeciągaj je, żeby zmienić przebieg krzywej. Backspace usuwa ostatni punkt, a Esc czyści szkic. Wybierz nawierzchnię, szerokość, pobocze i siłę wyrównania terenu. Każda nawierzchnia używa w grze typu drogi.

Czerwone pola oznaczają konflikt. Przy przecięciu rzeki zaznacz **Utwórz bród**. Wodospad trzeba ominąć. Przed kliknięciem **Wytycz drogę** sprawdź liczbę usuwanych obiektów. **Sprawdź odcinek w F6** szuka trasy pomiędzy końcami drogi. Jeśli dostępny jest objazd, przyjrzyj się przebiegowi znalezionej ścieżki.

### Roślinność

![Podgląd lasu przed zatwierdzeniem](docs/forest.png)

Wybierz całą mapę lub obszar SAIL. Ustaw rodzaj lasu, rozmiar skupisk, gęstość, polany, krzewy i kamienie. To samo ziarno przy tych samych ustawieniach i stanie mapy daje taki sam układ. Opcja **Chroń drogi i dojazdy** zostawia wolny pas przy drogach, bazach, wejściach, startach i złożach. Generator zachowuje też istniejący dojazd dla pojazdów kołowych do najbliższej dostępnej drogi. Jeśli teren już wcześniej odcinał dany punkt, wytycz do niego drogę przed zalesieniem. Kliknij **Rozmieść obiekty** i sprawdź w F6, czy las nie zamknął przejść.

## Kanion, woda i materiały

Wybierz **Otwórz → Kaskada3D.ow3d** albo **Nowa → Przełom z wodospadem**. W projekcie .ow3d można włączyć **≈ Nurt** nad mapą. Przy eksporcie następnej wersji nadaj jej inną nazwę.

![Punkty kontrolne i podgląd rzeki](docs/river.png)

### Kształt terenu

1. W **Krajobraz → Kształt** wybierz **Kanion z klifami** lub **Dolina polodowcowa**. Ustaw ziarno, skalę i wysokość. Po kliknięciu **Generuj rzeźbę** możesz cofnąć całą operację przez Ctrl+Z.
2. **Erozja** osypuje strome ściany. **Erozja wodna** symuluje spływ opadów do niższych sąsiadów i osadzanie materiału w zagłębieniach. Zacznij od 8–12 cykli. Przy aktywnej ochronie wody i dróg erozja omija te pola. Do obróbki części mapy wybierz obszar w **Zakresie zmian**.
3. Ustaw próg skał i granicę śniegu, potem kliknij **Materiały według wysokości i stoku**. Próg skał określa różnicę wysokości z sąsiadem. Niższa wartość odsłania więcej skały. Operacja zachowuje logiczne typy heksów. Aby zamknąć przejście na klifie, ustaw **Ruch → Urwisko** i sprawdź wynik w F6.

### Rysowanie rzeki

1. W **Krajobraz → Rzeka** kliknij źródło, potem kolejne punkty aż do ujścia. Przeciągaj punkty na siatce. Backspace usuwa ostatni punkt, a Esc czyści szkic. Szkic obejmuje do 64 punktów i jest tymczasowy.
2. Przed kliknięciem wybranego miejsca naciśnij **Bród** lub **Wodospad**. Każdy przycisk dotyczy jednego kolejnego punktu. Za wodospadem dodaj co najmniej jeden punkt. Bez wodospadów spadek rozkłada się wzdłuż koryta. Przy kilku wodospadach jest dzielony między progi.
3. Szerokość koryta i brzegu podajesz w heksach. Poziom ujścia musi pomieścić głębokość. Poziom źródła to suma poziomu ujścia i spadku. Przy zbyt dużej różnicy względem terenu poszerz brzegi lub dobierz poziom do doliny. Rzeka ma własny zakres wynikający z krzywej, szerokości i strefy dopasowania zboczy.
4. **Wyżłób koryto** zmienia wysokości, materiały i reguły ruchu. Narzędzie usuwa otoczenie z nurtu i z przejść. Kolizja z jednostką lub budynkiem blokuje zatwierdzenie. Całą operację cofniesz jednym Ctrl+Z. Zapisz projekt dopiero po zatwierdzeniu.
5. W F7 zobaczysz głębię i płyciznę, a w projekcie także jasne progi i złote brody. Bród ma dno jeden poziom poniżej lustra i logiczny typ drogi. Opcja automatycznych brodów zachowuje drogi przecinające koryto. Sprawdź dojazdy w F6. Na projekcie Kaskada3D przetestuj A (39, 41) i B (54, 42). Po zmianie szerokości powtórz próbę osobno dla piechoty i pojazdów.

### Światło i eksport

- **Cienie kierunkowe** korzystają z kierunku i wysokości słońca. **Okluzja otoczenia** przyciemnia zagłębienia osłonięte przez otaczający teren. **Przenikanie materiałów** wygładza granice i odsłania skały na ścianach. **Wilgotność gruntu** steruje mchem i ciemnieniem brzegów.
- Cienie drzew i budynków oraz animacja nurtu służą do podglądu. Render do gry zachowuje cienie terenu i statyczny wygląd piany. Przy pełnym kryciu wczytany obraz zasłania efekty na niezmienionych polach. Kierunki przepływu i znaczniki piany pozostają w pliku .ow3d.
- Eksport zapisuje poziom wody w polu `h` sekcji HEXES i maskę zanurzenia w GBI. Ręczne malowanie wody również ustawia jej poziom, o ile nie zaznaczono opcji **Maluj tylko wygląd**. Przy tworzeniu nowej mapy **Dołącz obraz RGB** dodaje do GBI pełnokolorowy PNG w rozdzielczości renderu obok wersji paletowej. Przy edycji istniejącego GBI zachowywany jest jego wariant.
- Animowane fale i zdarzenia wodne w grze skonfiguruj osobno w OW Editorze. Po zapisie OW Editor przelicza węzły i część nachyleń. Aby sprawdzić wynik, zaimportuj zapisaną misję ponownie.

## Praca na istniejącej misji

1. Kliknij **Import OW**, wpisz nazwę moda albo misji i wybierz **Wczytaj kopię**. Otwórz F5 i F6, aby sprawdzić obrysy i przejścia.
2. Źródłem jest lokalny `Missions/<grupa>/<misja>/map.txt`. W przypadku rozbieżności z `map.bin2` najpierw zapisz aktualny stan w OW Editorze. Import przejmuje typy terenu, węzły `nodes.bin`, obiekty, jednostki i obszary. Nieobsługiwane wpisy i sekcje pozostają w źródłowym tekście. Bez zgodnych węzłów można obejrzeć poziomy z tekstu, ale zapis zmian wysokości jest zablokowany.
3. Lokalny `GroundBI` w formacie GBI v1 jest wyświetlany w projekcji gry. Przy pełnym kryciu i domyślnej projekcji pędzel zastępuje fragment podkładu tylko na malowanych heksach. Eksport zachowuje paletę, nienaruszone piksele HD i maskę wody poza obszarem zmian. Po zmianie krycia lub podmianie obrazu powstaje pełny render. Zmiana samej wysokości nie przerabia oświetlenia wypalonego w GBI.
4. Jeśli GBI jest tylko w archiwum gry, podgląd użyje materiałów zastępczych. Kopia zachowuje nazwę pliku z mapy. Przy malowaniu możesz wybrać utworzenie całego nowego podkładu. Uważaj na zmianę wyglądu całej misji.
5. **Zapisz projekt** zachowuje modyfikacje w `.ow3d`. Importowany projekt potrzebuje lokalnej misji źródłowej. Program sprawdza zgodność `map.txt` i `nodes.bin` przy otwieraniu i eksporcie. Skrypty i podkład są odczytywane na bieżąco.
6. Zmień nazwę i wybierz **Eksport do OW**. Powstanie oddzielny folder w `<mod>/Missions/__RU` z danymi mapy i plikami scenariusza, w tym źródłami SAIL. Kopia nie przejmuje starych skompilowanych plików. Otwórz ją w OW Editorze, zaakceptuj komunikat o braku map.bin i zapisz przez **Ctrl+S**. Sprawdź kompilację i przebieg misji. Mapy innych modów mogą wymagać ich bibliotek, danych GameInit, grafiki i dostosowania skryptów.

## Jednostki i obiekty

![Podgląd budynków i dostępnych wejść](docs/Posterunek3D-F5.png)

**Laboratorium w F5**. Wybierz nację, Budynki i wariant laboratorium. Każdy wariant ma dwa skrzydła. W podstawowym oba są ogólne, przy jednej specjalizacji drugie pozostaje podstawowe, przy dwóch wybierasz każde osobno. Na przykład dla USA wybierz dwie specjalizacje, Informatykę i Optoelektronikę. Wskaż stronę i ustaw cały budynek tak, żeby wejścia pozostały wolne. Jeśli w starszym projekcie ustawiono pojedyncze skrzydło, zastąp je pełnym budynkiem przed eksportem.

W **F5** wybierz nację, rodzaj i typ, stronę oraz kierunek. **Ustaw** pokazuje pod kursorem obrys i wejścia. Podaj własny identyfikator SAIL lub pozostaw puste pole. Nowy magazyn główny tworzy bazę i pulę zasobów. Poza magazynami sprawdź przypisanie budynków do baz w OW Editorze, zwłaszcza gdy jedna strona ma ich kilka.

**Wybierz** działa na obrysie i na liście. Możesz przesunąć jednostkę, obrócić ją i zmienić wytrzymałość. Usuwanie dotyczy jednostek dodanych w bieżącym projekcie. Oryginalne identyfikatory oraz jednostki poza planszą pozostają chronione. Skrypty tworzące jednostki w czasie gry nie są wykonywane w podglądzie.

Biblioteka korzysta z definicji moda. Pola budynków i wejść pochodzą z `SHAPE` i `ENTRANCES`. W F5 kolor zielony oznacza otwarte wejścia, niebieski zajęte pola, złoty wybór, czerwony konflikt. Rozmiary pojazdów bazują na `UNIT_SIZE`, a kształty dużych podwozi są przybliżone. Modele 3D są umowne. W grze wyświetlana jest grafika wskazanego typu. Lista nowych pojazdów obejmuje przygotowane kombinacje podwozia i wyposażenia.

W **Edycji** pod trzema skrótami obiektów znajdziesz **Bibliotekę otoczenia**. Wybierz zestaw oraz wariant i kliknij **Rozmieść**. Pipeta na obiekcie pobiera wariant. Promień zero pozwala ustawić pojedynczy egzemplarz. Na jednym heksie edytujesz jeden wpis otoczenia. Przy imporcie nakładających się wpisów nie zmieniaj tego pola, jeżeli chcesz zachować cały zestaw.

## Kontrola ruchu F6

![Kontrola trasy i obszarów odciętych](docs/Posterunek3D-F6.png)

![Przeprawa i test drogi](docs/Brod3D-Ruch.png)

Wybierz profil i wskaż punkt A. Fiolet oznacza pola odcięte od A. Bez wybranego początku punktem odniesienia jest największy spójny obszar. Wskaż B, aby sprawdzić trasę. **Sprawdź dojście do obszaru** pokazuje liczbę dostępnych pól wskazanej strefy. Przykładowo w `ARC/__RU/03` możesz zbadać `oil_delivery`. Wyjścia są też wykrywane po nazwach typu ExitArea. Żółte punkty pochodzą z SPECS. Róż wskazuje lokalne przewężenia, również tam, gdzie istnieje objazd. Lista pozwala skoczyć do problemu lub jednego z pierwszych stu wąskich pól.

| Profil | Szerokość szacowana w heksach | Maksymalny skok poziomu | Założenia |
| --- | --- | --- | --- |
| Piechota | 1 | 4 | Płytka woda i bagno wymagają sprawdzenia |
| Małpolud | 1 | 5 | Większa tolerancja stoków |
| Kołowy | 3 | 2 | Omija wodę i bagno |
| Gąsienicowy | 3 | 3 | Dopuszcza płytką wodę jako ryzyko |
| Poduszkowiec | 3 | 3 | Dopuszcza również głęboką wodę |

Podgląd uwzględnia stałe przeszkody i obrysy budowli. Ruchome jednostki są uwzględniane podczas ustawiania, a trasę liczymy bez ich czasowych pozycji. Progi i szerokości są szacunkowe. W trybie gry sprawdź rzeczywiste zachowanie grup, ciężkich pojazdów, podjazdów, wejść i zdarzeń SAIL.

## Krajobraz i współpraca z Bryce

Przykład **Przelecz.ow3d** jest w katalogu programu. Możesz też wybrać **Nowa → Przełęcz górska**. Kliknij **Krajobraz** na górnym pasku. Na wąskim ekranie przewiń panel w dół, żeby zobaczyć zakres zmian.

- **Pędzel** działa zarówno na małej mapie w skali szarości, jak i w scenie 3D. Lewy przycisk zmienia teren. Spłaszcz wyrównuje do wysokości pierwszego heksu pociągnięcia. Większa twardość ogranicza spadek siły przy krawędzi. Suwak pionu od 1× do 3× zmienia tylko podgląd, również podczas wybierania heksu na stoku.
- **Kształt** generuje grzbiety, wzgórza, wyspę, dolinę albo kanion. To samo ziarno i parametry dają ten sam układ. Losuj zmienia ziarno, a Generuj rzeźbę stosuje wynik. Filtry obejmują erozję termiczną, wygładzenie, tarasy oraz odwrócenie wysokości. Wyspa kształtuje relief. Wodę namaluj osobno.
- **Zakres zmian** pozwala pracować na całej mapie lub w jednym obszarze SAIL. Opcja ochrony dróg, wody i brzegów uwzględnia typy logiczne 4, 5, 10 i 11. Dotyczy też importu wysokości. Przy wczytywaniu pełnej nowej rzeźby wyłącz ochronę i wybierz całą mapę. Każde pociągnięcie oraz filtr można cofnąć.
- **Materiały według wysokości i stoku** dopasowują ziemię, igliwie, kamień i śnieg. Pozostawiają typ terenu w grze, obiekty i obszary. Po zmianie rzeźby użyj tego przycisku ponownie. Zmiana nachylenia może wpłynąć na ruch, więc sprawdź przejścia przez F6.
- **Światło** ustawia azymut od północy zgodnie z ruchem wskazówek zegara, wysokość słońca i siłę cieniowania. Render podłoża PNG jest bitmapą w projekcji gry bez obiektów, siatki i oznaczeń edytora.

### Wymiana obrazów

1. **Wysokość PNG** zapisuje jeden piksel na heks. Czerń to poziom 0. Biel to 24 dla nowych map oraz 127 dla importowanych. **Wczytaj obraz** pod mapą wysokości dopasowuje obraz do wymiarów bieżącej siatki i odczytuje jasność. Bardzo strome krawędzie zostaną ograniczone do pięciu poziomów między sąsiadami.
2. **Krajobraz → Obraz → Wczytaj obraz** przyjmuje kolorowy render, np. z Bryce, jako podkład graficzny. Obsługuje PNG, BMP, JPG i WebP do 16 mln pikseli i limitu karty graficznej. Pliki scen Bryce nie są obsługiwane.
3. Dla rzutu pionowego terenu wybierz **Widok z góry bez marginesów**. Dla obrazu dopracowanego na bazie **Render podłoża PNG** użyj **Projekcja OW z marginesami**. To dopasowanie jest wybierane automatycznie dla obrazu o wymiarach eksportu OW. Zwykła perspektywa z horyzontem nie dopasuje się do siatki.
4. **Krycie obrazu** określa udział grafiki w podkładzie. Przy 100% nieprzezroczysty obraz przykrywa materiały i ich oświetlenie. Przy 0% widzisz sam teren proceduralny. Podkład jest przechowywany w projekcie. Wersja paletowa GBI ogranicza liczbę kolorów. Dla nowej mapy możesz też dołączyć obraz RGB.
5. Przy przenoszeniu grafiki między programami zachowaj projekt .ow3d. Oba rodzaje PNG nie zawierają ustawień ruchu, obszarów ani obiektów.

## Jak zachować przejście dla piechoty

Otwórz **Brod3D.ow3d**, wybierz **Ruch → Test A → B** i kliknij heksy po obu stronach rzeki. Przykładowa trasa prowadzi z X 31 Y 32 do X 63 Y 32 przez obszar Brod. Współrzędne widać na dole po wskazaniu heksu. Biały punkt oznacza początek, różowy cel. Po każdej zmianie terenu podgląd oblicza drogę ponownie. Test dotyczy jednej pary punktów i trwa do wyczyszczenia lub zmiany projektu.

- **Zielony** oznacza zwykły teren. Niebieska linia pokazuje proponowaną drogę.
- **Czerwony** oznacza wyłączony brzeg mapy, typ Blokada, Głębia lub Urwisko albo drzewo. Sosna i wierzba w ARC mają oznaczenie OBSTACLE. Używany głaz z zestawu 12, wariant 5 ma NOOBSTACLE.
- **Pomarańczowy** oznacza wodę, bagno lub różnicę co najmniej trzech poziomów z sąsiadem. To ostrożne założenie podglądu. Najpierw wyszukiwana jest droga omijająca te pola. Żółte odcinki trasy wymagają sprawdzenia w grze.
- **Brak przejścia** oznacza, że test nie znalazł drogi nawet przez pola pomarańczowe. Jeśli testowana trasa jest zablokowana albo niepewna, przy eksporcie pojawi się ostrzeżenie.

**Przecinka** maluje drogę i usuwa obiekty w obrębie pędzla. Na dużym uskoku użyj też **Wyrównaj** lub **Wygładź**. Zostaw kilka heksów szerokości na przejściach dla grup. Wynik sprawdź w trybie gry w OW Editorze, szczególnie po dodaniu budynków. Zmiany przejezdności o różnych porach misji sprawdź też po uruchomieniu skryptów.

### Wygląd i logika heksu

Standardowy pędzel ustawia wygląd i typ terenu jednocześnie, zerując wcześniejsze wymuszenie typu. Malowanie blokad lub wody usuwa obiekty na tych polach. Opcja **Maluj tylko wygląd** zachowuje bieżący typ terenu. Możesz np. pomalować drogę teksturą płytkiej wody i zachować przejście. W zakładce **Ruch** wybierz typ podłoża, np. Drogę, aby zmienić samą logikę heksu. **Według materiału** przywraca domyślną regułę po zamalowaniu heksu. Drzewa usuń osobno lub użyj przecinki.

### Warstwy i obszary

Podglądy nie pojawiają się w teksturze GBI. Zmiany materiałów, ich oświetlenie i cieniowanie zostają zapisane w podkładzie. Suwak **Siła cieniowania** znajduje się pod obiektami. Domyślne materiały powstają proceduralnie. Starsze projekty otwierają się z nowym wyglądem, a własne tekstury pozostają w pliku.

W zakładce **Obszary** wybierz numer, wpisz nazwę i zaznacz heksy. Nowa mapa ma osiem miejsc. Import zachowuje także dalsze obszary i udostępnia dodatkowe miejsca. Istniejące nazwy i ID są chronione. Obszary mogą się nakładać. Każdy zajęty obszar zostanie zapisany w AREAS w map.txt. Nazwy powinny być unikalne, bez spacji i polskich znaków. Obszar sam w sobie nie ogranicza ruchu. Powiązanie z wyzwalaczami i celami wykonaj w SAIL.

## Eksport i weryfikacja

1. Zapisz .ow3d. W przypadku mapy z importu zachowaj również niezmieniony oryginał. Sprawdź przejścia przez F6 dla piechoty i pojazdów.
2. Nadaj unikalną nazwę i wybierz **Eksport do OW**. W profilu moda sprawdź `Missions/__RU/<nazwa>` i `GroundBI/ow_<nazwa>.gbi`. W profilu gry przenieś oba katalogi z exports do zgodnego moda, zachowując strukturę i unikając nadpisywania plików.
3. Uruchom ow_editor.exe, wybierz mod i **Load a map → Next → __RU → nazwa mapy**. Przy pierwszym otwarciu nowej mapy może pojawić się komunikat o braku pliku binarnego. Zapisz przez Ctrl+S i sprawdź obecność map.bin2. Błędy sekcji map.txt lub kompilacji SAIL wymagają sprawdzenia.
4. Otwórz mapę ponownie. Zweryfikuj brzegi, pozycje obiektów i przejścia w trybie gry. Eksport tworzy bazę do dalszej edycji. Nie rejestruje automatycznie misji w kampanii.

## Sterowanie

| Klawisz lub gest | Działanie |
| --- | --- |
| Lewy przycisk | Edycja wybranym pędzlem |
| Prawy przycisk i ruch | Obrót i pochylenie kamery |
| Kółko | Przybliżenie i oddalenie |
| Środkowy przycisk lub spacja i lewy przycisk | Przesunięcie widoku |
| Kliknięcie minimapy | Przejście do miejsca na mapie |
| F / G | Cała mapa / przełączanie siatki |
| F1 / F2 | Wysokość / typ podłoża w grze |
| F3 | Warstwy materiałów, pędzle i biblioteka fragmentów |
| F4 | Obiekty w widoku 3D |
| F5 | Jednostki, obrysy i wejścia |
| F6 | Test przejścia i edycja typu podłoża |
| F7 | Podgląd typów wodnych i bagien |
| F8 | Roślinność, drogi, bazy, złoża i starty |
| Ctrl+Z / Ctrl+Y | Cofnięcie / ponowienie do 50 operacji |
| Ctrl+S | Zapis projektu w Map Studio |

## Co pozostaje w OW Editorze

Eksport tworzy bazę misji z ukształtowaniem terenu, typami podłoża, podkładem graficznym i obiektami. Gra używa własnych grafik obiektów. GBI zawiera paletę 256 kolorów i opcjonalnie obraz RGB. OW Editor przy zapisie przelicza część stoków i węzłów. W trybie gry sprawdź przejezdność brodów oraz ustawienia fal.

Trawę z warstwy F3, szczegółowe wyposażenie, cele i skrypty SAIL ustaw w OW Editorze. Narzędzie nie rejestruje misji w kampanii. Po zmianach w OW Editorze ponownie zaimportuj zapisaną misję.

## Rozwiązywanie problemów

| Objaw | Rozwiązanie |
|---|---|
| Polecenie python jest nieznane | Spróbuj py -3.13 zamiast python. Po instalacji otwórz terminal ponownie. |
| Brak PIL lub numpy | Wykonaj polecenie instalacji zależności tym samym interpreterem, którego używasz do uruchomienia. |
| Brak okna wyboru | Wklej ścieżkę ręcznie, wybierz Wykryj źródła. |
| Ciemny ekran albo błąd WebGL | Włącz akcelerację sprzętową i uruchom przeglądarkę ponownie. |
| Brak importu i F5 | Wybierz wykryty mod z GameInit. |
| Zajęta nazwa | Zmień nazwę projektu. Edytor chroni istniejące mapy. |
| Edycja źródła po imporcie | Ponownie zaimportuj aktualną mapę. Starszy projekt zależy od stanu źródła. |
| Zbyt duży obraz | Wybierz tryb realistyczny i sprawdź dostępność pamięci. |
