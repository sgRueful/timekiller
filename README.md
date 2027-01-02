# Family Game Center

Семейные игры — PWA: ставится на телефон как приложение и работает без интернета. Разделы: «Пасьянсы» — «Паук» (две колоды, 1, 2 или 4 масти) и FreeCell; «Solo Leveling» — игры для одного: «Сапёр» и «Сокобан».

Играть: https://sgrueful.github.io/timekiller/

Установка на Android: открыть ссылку в Chrome → ⋮ → «Установить приложение».

## Статистика игроков

На одном телефоне может играть несколько человек: имя игрока вверху слева, по нажатию — игроки, личная статистика и таблица рекордов.
Партии сохраняются на телефоне и отправляются в общую базу Supabase (таблицы описаны в `supabase.sql`). Адрес проекта и публичный ключ задаются в `common.js` в константе `SUPA`.

Один игрок = одно имя на всех устройствах (регистр и лишние пробелы не важны). Если ввести имя, которое уже есть в общей базе, телефон подхватит ту же запись, и статистика будет общей. Игрок, созданный раньше без связи, при следующей связи сам переводится на общую запись, а сводка `stats` в базе считает одинаковые имена одним игроком. Поэтому двум разным людям нужны разные имена.

## Сапёр

`mines.html`. Три уровня: новичок 9×9 и 10 мин, любитель 16×16 и 40 мин, профи 30×16 и 99 мин (на узком экране поле повёрнуто: 16 столбцов, 30 строк). Первая клетка всегда без мины. Нажатие открывает, долгое нажатие или правая кнопка мыши ставит флажок, кнопка «Флажок» меняет их местами; нажатие на цифру с расставленными флажками открывает соседей. «Подсказка» показывает клетку, которая по цифрам точно без мины. Рекорд — лучшее время. В базе уровень хранится в поле `suits` (1, 2, 4); чтобы база принимала партии «Сапёра», `supabase.sql` нужно выполнить ещё раз — до этого партии ждут в очереди на телефоне.

## Сокобан

`sokoban.html`. Три набора по 20 уровней: «Разминка», «Склад», «Мастер» — от 3 до 41 толчка. Уровни свои: сгенерированы программой (обратный поиск от собранного положения) и проверены решателем; у каждого в коде записано минимальное число толчков. Следующий уровень открывается после предыдущего; прогресс и лучший результат по каждому уровню хранятся у игрока, а самый дальний пройденный уровень приходит из общей базы и на других устройствах. «Свой набор» — уровни, вставленные текстом в формате XSB (`#`, `$`, `.`, `*`, `@`, `+`), хранятся только на телефоне и в статистику не идут. Управление: смахивание, стрелки или WASD — шаг; нажатие на клетку — дойти; нажатие на ящик рядом — толкнуть. В базе набор хранится в `suits` (1, 2, 4), номер пройденного уровня — в `score`. Генератор и решатель — в `tools/sokoban/` (там же инструкция, как сделать новые наборы).

## FreeCell

Приложение открывается на главном экране (`index.html`): там выбор игры, «Продолжить», статистика, рекорды и игроки. Игры: `spider.html` (Паук) и `freecell.html` (FreeCell); кнопка с четырьмя квадратиками в шапке и «На главный экран» в окне победы возвращают на главный экран.
Общий код обеих игр — `common.js` и `common.css`. На главном экране есть «Настройки»: колода, рубашка карт, цвет стола, ход по нажатию на карту (одно нажатие, двойное или выключено) и автоматическая отправка карт в «дом» во FreeCell (всегда, в конце партии, никогда); выбор хранится на телефоне. Шестерёнка в шапке игры открывает те же настройки.

Колода «Алиса» (выбирается в «Настройках»): на тузах, валетах, дамах и королях — иллюстрации Джона Тенниела к «Алисе в Стране чудес» (1865), общественное достояние; исходные сканы — Wikimedia Commons. Картинки обрезаны и переведены в одноцветные маски (папка `alice/`), цвет берётся из масти.

Все иллюстрации Тенниела к «Алисе» на Wikimedia Commons: https://commons.wikimedia.org/wiki/Category:John_Tenniel%27s_illustrations_of_Alice%27s_Adventures_in_Wonderland

| Карта | Кто | Исходный файл |
|---|---|---|
| К♥ | Король червей | [Alice par John Tenniel 41.png](https://commons.wikimedia.org/wiki/File:Alice_par_John_Tenniel_41.png) |
| Д♥ | Королева червей | [Alice par John Tenniel 29.png](https://commons.wikimedia.org/wiki/File:Alice_par_John_Tenniel_29.png) |
| В♥ | Валет червей с короной | [Alice par John Tenniel 29.png](https://commons.wikimedia.org/wiki/File:Alice_par_John_Tenniel_29.png) |
| Т♥ | Алиса с фламинго | [Alice par John Tenniel 30.png](https://commons.wikimedia.org/wiki/File:Alice_par_John_Tenniel_30.png) |
| К♠ | Грифон | [Gryphon.png](https://commons.wikimedia.org/wiki/File:Gryphon.png) |
| Д♠ | Герцогиня | [Alice par John Tenniel 32.png](https://commons.wikimedia.org/wiki/File:Alice_par_John_Tenniel_32.png) |
| В♠ | Садовники-карты | [Alice par John Tenniel 28.png](https://commons.wikimedia.org/wiki/File:Alice_par_John_Tenniel_28.png) |
| Т♠ | Чеширский Кот | [Cheshire Cat Tenniel.png](https://commons.wikimedia.org/wiki/File:Cheshire_Cat_Tenniel.png) |
| К♣ | Додо | [Alice par John Tenniel 09.png](https://commons.wikimedia.org/wiki/File:Alice_par_John_Tenniel_09.png) |
| Д♣ | Алиса | [Alice par John Tenniel 05.png](https://commons.wikimedia.org/wiki/File:Alice_par_John_Tenniel_05.png) |
| В♣ | Белый Кролик | [Alice par John Tenniel 02.png](https://commons.wikimedia.org/wiki/File:Alice_par_John_Tenniel_02.png) |
| Т♣ | Алиса с «Выпей меня» | [Alice par John Tenniel 04.png](https://commons.wikimedia.org/wiki/File:Alice_par_John_Tenniel_04.png) |
| К♦ | Шляпник | [Alice par John Tenniel 38.png](https://commons.wikimedia.org/wiki/File:Alice_par_John_Tenniel_38.png) |
| Д♦ | Алиса с поросёнком | [Alice par John Tenniel 22.png](https://commons.wikimedia.org/wiki/File:Alice_par_John_Tenniel_22.png) |
| В♦ | Кролик-глашатай | [Alice par John Tenniel 37.png](https://commons.wikimedia.org/wiki/File:Alice_par_John_Tenniel_37.png) |
| Т♦ | Гусеница | [Alice par John Tenniel 15.png](https://commons.wikimedia.org/wiki/File:Alice_par_John_Tenniel_15.png) |
| рубашка | Чеширский Кот | [Alice par John Tenniel 31.png](https://commons.wikimedia.org/wiki/File:Alice_par_John_Tenniel_31.png) |

## Колоды «Атласная» и «Английская»

Валеты, дамы и короли — с Wikimedia Commons, лицензия CC0 (общественное достояние). Векторные рисунки: Дмитрий Фомин.

- Атласная, по рисункам Адольфа Шарлеманя: https://commons.wikimedia.org/wiki/Category:SVG_Atlasnye_playing_cards
- Английская: https://commons.wikimedia.org/wiki/File:English_pattern_playing_cards_deck.svg

Старые знаки в углах убраны, вместо них крупные. Остальные карты рисует код.

## Картинки разделов

- «Пасьянсы» — Белый Кролик: [White rabbit art color.png](https://commons.wikimedia.org/wiki/File:White_rabbit_art_color.png), раскраска иллюстрации Джона Тенниела, общественное достояние (Wikimedia Commons).
- «Solo Leveling» — картинка предоставлена владельцем репозитория (фан-арт; фон удалён).
