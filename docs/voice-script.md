# Сценарий озвучки «Буквы»

> Для перегенерации через **Yandex SpeechKit** используйте отдельный каталог
> `tts-export/yandex-speechkit/`: там 240 строк, настройки голоса, голосовой
> бриф, `request_v3.py` и проверка файлов. Текущая версия — API v3, голос
> `dasha`, амплуа `friendly`, буквы «А!» … «Я!», пауза 300 мс. Этот файл
> остаётся общей спецификацией.
Полный список файлов, которые игра просит. Для пакетной генерации используйте **`docs/voice-lines.csv`**.
Всего строк: **240** (буквы — 33, слоги — 39, слова — 165, фразы — 3).
Файлы для работы: **`docs/voice-lines.csv`** (основной), **`docs/voice-lines-phonics.csv`** (у букв в `text` сразу звук), **`docs/voice-lines.txt`** (простой список `файл<TAB>текст`).
## Промт для TTS
```text
Ты — тёплый, спокойный женский голос на русском языке, 30–40 лет. Говоришь с ребёнком 5–7 лет: мягко, доброжелательно, без сюсюканья, без театральности и без лишних слов. Дикция чистая, темп чуть медленнее обычного (0.85–0.95×), пауза в конце 150–250 мс.

Никогда не добавляй вступление, пояснение, название файла или фразу «это буква». Произноси только текст из колонки text.

Буквы: коротко и чисто. Если сервис умеет — произноси звук из колонки sound, а не название буквы. Для Ъ и Ь используй название.
Слоги: слитно, одним слогом, не по буквам.
Слова: целиком, с правильным ударением, естественно.
Фразы «Молодец!», «Повтори.», «Слушай.» — тепло и подбадривающе.

Без музыки, эха, реверберации и шума. Не читай знаки препинания.
```
### English voice prompt
```text
A warm, friendly Russian female voice, 30–40, speaking to a 5–7 year old child. Gentle, patient, clear articulation, slightly slower than normal (0.85–0.95×), 150–250 ms of silence at the end. Never add an intro, explanation, file name, or phrases like “this is a letter”. Speak only the text. For letters, prefer the pure sound from the `sound` column over the alphabet name. For syllables, say one smooth syllable. For words, say the whole word with correct stress. No music, no reverb, no echo, no noise.
```
## Формат файлов
- Один файл — одна строка. Имя файла — из колонки `file`.
- Нужны **оба** формата: `.ogg` (Opus, 48 кГц, mono, 48 kbps) и `.mp3` (44.1 кГц, mono, 64 kbps). Игра сначала пробует OGG, потом MP3.
- Обрезать тишину в начале и конце, нормализовать до −16 LUFS, пик −1 dBFS.
- Не менять имена файлов и не добавлять слова в аудио.
### Конвертация из WAV
```bash
ffmpeg -i line.wav -c:a libopus -b:a 48k -ar 48000 -ac 1 file.ogg
ffmpeg -i line.wav -c:a libmp3lame -b:a 64k -ar 44100 -ac 1 file.mp3
```
Если пришлёте WAV/MP3, я сам разложу по `public/voice/` и проверю, что все файлы на месте.
## Важно
- Это только **голос**: буквы, слоги, слова и три фразы. Звуки интерфейса (щелчки, стук, рассыпание, победа) генерируются в коде, в TTS их не надо.
- В CSV у букв есть колонка `sound` — рекомендуемый звук для обучения чтению. Если сервис не умеет звук, оставьте название из `text`.
- `ЗАМОК` в игре — дворец (🏰), ударение **за́мок**.

## Буквы
| Файл | Что сказать | Подсказка |
|---|---|---|
| `public/voice/letters/a` | а | буква А; название: а; звук: а |
| `public/voice/letters/b` | бэ | буква Б; название: бэ; звук: б |
| `public/voice/letters/v` | вэ | буква В; название: вэ; звук: в |
| `public/voice/letters/g` | гэ | буква Г; название: гэ; звук: г |
| `public/voice/letters/d` | дэ | буква Д; название: дэ; звук: д |
| `public/voice/letters/e` | е | буква Е; название: е; звук: е |
| `public/voice/letters/yo` | ё | буква Ё; название: ё; звук: ё |
| `public/voice/letters/zh` | жэ | буква Ж; название: жэ; звук: ж |
| `public/voice/letters/z` | зэ | буква З; название: зэ; звук: з |
| `public/voice/letters/i` | и | буква И; название: и; звук: и |
| `public/voice/letters/y` | и краткое | буква Й; название: и краткое; звук: й |
| `public/voice/letters/k` | ка | буква К; название: ка; звук: к |
| `public/voice/letters/l` | эль | буква Л; название: эль; звук: л |
| `public/voice/letters/m` | эм | буква М; название: эм; звук: м |
| `public/voice/letters/n` | эн | буква Н; название: эн; звук: н |
| `public/voice/letters/o` | о | буква О; название: о; звук: о |
| `public/voice/letters/p` | пэ | буква П; название: пэ; звук: п |
| `public/voice/letters/r` | эр | буква Р; название: эр; звук: р |
| `public/voice/letters/s` | эс | буква С; название: эс; звук: с |
| `public/voice/letters/t` | тэ | буква Т; название: тэ; звук: т |
| `public/voice/letters/u` | у | буква У; название: у; звук: у |
| `public/voice/letters/f` | эф | буква Ф; название: эф; звук: ф |
| `public/voice/letters/kh` | ха | буква Х; название: ха; звук: х |
| `public/voice/letters/ts` | цэ | буква Ц; название: цэ; звук: ц |
| `public/voice/letters/ch` | че | буква Ч; название: че; звук: ч |
| `public/voice/letters/sh` | ша | буква Ш; название: ша; звук: ш |
| `public/voice/letters/shch` | ща | буква Щ; название: ща; звук: щ |
| `public/voice/letters/hard` | твёрдый знак | буква Ъ; название: твёрдый знак; звук: твёрдый знак |
| `public/voice/letters/yery` | ы | буква Ы; название: ы; звук: ы |
| `public/voice/letters/soft` | мягкий знак | буква Ь; название: мягкий знак; звук: мягкий знак |
| `public/voice/letters/e2` | э | буква Э; название: э; звук: э |
| `public/voice/letters/yu` | ю | буква Ю; название: ю; звук: ю |
| `public/voice/letters/ya` | я | буква Я; название: я; звук: я |

## Слоги
| Файл | Что сказать | Подсказка |
|---|---|---|
| `public/voice/syllables/on` | он | слитно, одним слогом, не по буквам |
| `public/voice/syllables/un` | ун | слитно, одним слогом, не по буквам |
| `public/voice/syllables/an` | ан | слитно, одним слогом, не по буквам |
| `public/voice/syllables/in` | ин | слитно, одним слогом, не по буквам |
| `public/voice/syllables/en` | эн | слитно, одним слогом, не по буквам |
| `public/voice/syllables/yn` | ын | слитно, одним слогом, не по буквам |
| `public/voice/syllables/om` | ом | слитно, одним слогом, не по буквам |
| `public/voice/syllables/um` | ум | слитно, одним слогом, не по буквам |
| `public/voice/syllables/am` | ам | слитно, одним слогом, не по буквам |
| `public/voice/syllables/im` | им | слитно, одним слогом, не по буквам |
| `public/voice/syllables/em` | эм | слитно, одним слогом, не по буквам |
| `public/voice/syllables/ym` | ым | слитно, одним слогом, не по буквам |
| `public/voice/syllables/ma` | ма | слитно, одним слогом, не по буквам |
| `public/voice/syllables/pa` | па | слитно, одним слогом, не по буквам |
| `public/voice/syllables/ba` | ба | слитно, одним слогом, не по буквам |
| `public/voice/syllables/da` | да | слитно, одним слогом, не по буквам |
| `public/voice/syllables/na` | на | слитно, одним слогом, не по буквам |
| `public/voice/syllables/ta` | та | слитно, одним слогом, не по буквам |
| `public/voice/syllables/no` | но | слитно, одним слогом, не по буквам |
| `public/voice/syllables/nu` | ну | слитно, одним слогом, не по буквам |
| `public/voice/syllables/ni` | ни | слитно, одним слогом, не по буквам |
| `public/voice/syllables/ne` | не | слитно, одним слогом, не по буквам |
| `public/voice/syllables/ny` | ны | слитно, одним слогом, не по буквам |
| `public/voice/syllables/sa` | са | слитно, одним слогом, не по буквам |
| `public/voice/syllables/so` | со | слитно, одним слогом, не по буквам |
| `public/voice/syllables/su` | су | слитно, одним слогом, не по буквам |
| `public/voice/syllables/si` | си | слитно, одним слогом, не по буквам |
| `public/voice/syllables/ka` | ка | слитно, одним слогом, не по буквам |
| `public/voice/syllables/ko` | ко | слитно, одним слогом, не по буквам |
| `public/voice/syllables/ku` | ку | слитно, одним слогом, не по буквам |
| `public/voice/syllables/ki` | ки | слитно, одним слогом, не по буквам |
| `public/voice/syllables/ap` | ап | слитно, одним слогом, не по буквам |
| `public/voice/syllables/op` | оп | слитно, одним слогом, не по буквам |
| `public/voice/syllables/up` | уп | слитно, одним слогом, не по буквам |
| `public/voice/syllables/ip` | ип | слитно, одним слогом, не по буквам |
| `public/voice/syllables/at` | ат | слитно, одним слогом, не по буквам |
| `public/voice/syllables/ot` | от | слитно, одним слогом, не по буквам |
| `public/voice/syllables/ut` | ут | слитно, одним слогом, не по буквам |
| `public/voice/syllables/it` | ит | слитно, одним слогом, не по буквам |

## Слова
| Файл | Что сказать | Подсказка |
|---|---|---|
| `public/voice/words/avtobus` | автобус | целое слово, естественное ударение |
| `public/voice/words/ananas` | ананас | целое слово, естественное ударение |
| `public/voice/words/apelsin` | апельсин | ударение: апельси́н |
| `public/voice/words/apteka` | аптека | целое слово, естественное ударение |
| `public/voice/words/arbuz` | арбуз | целое слово, естественное ударение |
| `public/voice/words/ataka` | атака | целое слово, естественное ударение |
| `public/voice/words/baba` | баба | целое слово, естественное ударение |
| `public/voice/words/babochka` | бабочка | целое слово, естественное ударение |
| `public/voice/words/babushka` | бабушка | ударение: ба́бушка |
| `public/voice/words/balkon` | балкон | целое слово, естественное ударение |
| `public/voice/words/banan` | банан | целое слово, естественное ударение |
| `public/voice/words/banka` | банка | целое слово, естественное ударение |
| `public/voice/words/baraban` | барабан | целое слово, естественное ударение |
| `public/voice/words/baran` | баран | целое слово, естественное ударение |
| `public/voice/words/vedro` | ведро | целое слово, естественное ударение |
| `public/voice/words/vishnya` | вишня | целое слово, естественное ударение |
| `public/voice/words/volk` | волк | целое слово, естественное ударение |
| `public/voice/words/gora` | гора | целое слово, естественное ударение |
| `public/voice/words/grib` | гриб | целое слово, естественное ударение |
| `public/voice/words/grusha` | груша | целое слово, естественное ударение |
| `public/voice/words/gus` | гусь | целое слово, естественное ударение |
| `public/voice/words/dama` | дама | целое слово, естественное ударение |
| `public/voice/words/dacha` | дача | целое слово, естественное ударение |
| `public/voice/words/dver` | дверь | целое слово, естественное ударение |
| `public/voice/words/dvor` | двор | целое слово, естественное ударение |
| `public/voice/words/deda` | деда | целое слово, естественное ударение |
| `public/voice/words/dom` | дом | целое слово, естественное ударение |
| `public/voice/words/dym` | дым | целое слово, естественное ударение |
| `public/voice/words/eda` | еда | целое слово, естественное ударение |
| `public/voice/words/el` | ель | целое слово, естественное ударение |
| `public/voice/words/enot` | енот | целое слово, естественное ударение |
| `public/voice/words/zhaba` | жаба | целое слово, естественное ударение |
| `public/voice/words/zhiraf` | жираф | целое слово, естественное ударение |
| `public/voice/words/zhuk` | жук | целое слово, естественное ударение |
| `public/voice/words/zamok` | замок | ударение: за́мок (дворец), не замо́к |
| `public/voice/words/zayats` | заяц | целое слово, естественное ударение |
| `public/voice/words/zebra` | зебра | целое слово, естественное ударение |
| `public/voice/words/zima` | зима | целое слово, естественное ударение |
| `public/voice/words/igla` | игла | целое слово, естественное ударение |
| `public/voice/words/igrushka` | игрушка | целое слово, естественное ударение |
| `public/voice/words/imbir` | имбирь | целое слово, естественное ударение |
| `public/voice/words/indyuk` | индюк | целое слово, естественное ударение |
| `public/voice/words/ippodrom` | ипподром | целое слово, естественное ударение |
| `public/voice/words/itog` | итог | целое слово, естественное ударение |
| `public/voice/words/yoga` | йога | целое слово, естественное ударение |
| `public/voice/words/yogurt` | йогурт | целое слово, естественное ударение |
| `public/voice/words/yod` | йод | целое слово, естественное ударение |
| `public/voice/words/kamen` | камень | целое слово, естественное ударение |
| `public/voice/words/karandash` | карандаш | ударение: каранда́ш |
| `public/voice/words/kasha` | каша | целое слово, естественное ударение |
| `public/voice/words/kist` | кисть | целое слово, естественное ударение |
| `public/voice/words/kit` | кит | целое слово, естественное ударение |
| `public/voice/words/kloun` | клоун | целое слово, естественное ударение |
| `public/voice/words/klyuch` | ключ | целое слово, естественное ударение |
| `public/voice/words/koza` | коза | целое слово, естественное ударение |
| `public/voice/words/koltso` | кольцо | целое слово, естественное ударение |
| `public/voice/words/kon` | конь | целое слово, естественное ударение |
| `public/voice/words/kot` | кот | целое слово, естественное ударение |
| `public/voice/words/kubik` | кубик | целое слово, естественное ударение |
| `public/voice/words/kukla` | кукла | целое слово, естественное ударение |
| `public/voice/words/kust` | куст | целое слово, естественное ударение |
| `public/voice/words/les` | лес | целое слово, естественное ударение |
| `public/voice/words/lisa` | лиса | целое слово, естественное ударение |
| `public/voice/words/luk` | лук | целое слово, естественное ударение |
| `public/voice/words/luna` | луна | целое слово, естественное ударение |
| `public/voice/words/mak` | мак | целое слово, естественное ударение |
| `public/voice/words/mama` | мама | целое слово, естественное ударение |
| `public/voice/words/maska` | маска | целое слово, естественное ударение |
| `public/voice/words/maslo` | масло | целое слово, естественное ударение |
| `public/voice/words/medved` | медведь | целое слово, естественное ударение |
| `public/voice/words/myshka` | мышка | целое слово, естественное ударение |
| `public/voice/words/mysh` | мышь | целое слово, естественное ударение |
| `public/voice/words/myach` | мяч | целое слово, естественное ударение |
| `public/voice/words/nasos` | насос | целое слово, естественное ударение |
| `public/voice/words/nasha` | наша | целое слово, естественное ударение |
| `public/voice/words/nebo` | небо | целое слово, естественное ударение |
| `public/voice/words/nitka` | нитка | целое слово, естественное ударение |
| `public/voice/words/nisha` | ниша | целое слово, естественное ударение |
| `public/voice/words/noga` | нога | целое слово, естественное ударение |
| `public/voice/words/nora` | нора | целое слово, естественное ударение |
| `public/voice/words/nos` | нос | целое слово, естественное ударение |
| `public/voice/words/nul` | нуль | целое слово, естественное ударение |
| `public/voice/words/nyrok` | нырок | целое слово, естественное ударение |
| `public/voice/words/nyryat` | нырять | целое слово, естественное ударение |
| `public/voice/words/oblako` | облако | целое слово, естественное ударение |
| `public/voice/words/obyem` | объём | целое слово, естественное ударение |
| `public/voice/words/okno` | окно | целое слово, естественное ударение |
| `public/voice/words/opyt` | опыт | целое слово, естественное ударение |
| `public/voice/words/oslik` | ослик | целое слово, естественное ударение |
| `public/voice/words/otkrytka` | открытка | целое слово, естественное ударение |
| `public/voice/words/palka` | палка | целое слово, естественное ударение |
| `public/voice/words/papa` | папа | целое слово, естественное ударение |
| `public/voice/words/pauk` | паук | целое слово, естественное ударение |
| `public/voice/words/pirog` | пирог | целое слово, естественное ударение |
| `public/voice/words/podyezd` | подъезд | целое слово, естественное ударение |
| `public/voice/words/poyezd` | поезд | целое слово, естественное ударение |
| `public/voice/words/pyos` | пёс | целое слово, естественное ударение |
| `public/voice/words/rak` | рак | целое слово, естественное ударение |
| `public/voice/words/reka` | река | целое слово, естественное ударение |
| `public/voice/words/roza` | роза | целое слово, естественное ударение |
| `public/voice/words/ryba` | рыба | целое слово, естественное ударение |
| `public/voice/words/sam` | сам | целое слово, естественное ударение |
| `public/voice/words/sani` | сани | целое слово, естественное ударение |
| `public/voice/words/sakhar` | сахар | целое слово, естественное ударение |
| `public/voice/words/svet` | свет | целое слово, естественное ударение |
| `public/voice/words/sinitsa` | синица | целое слово, естественное ударение |
| `public/voice/words/sirop` | сироп | целое слово, естественное ударение |
| `public/voice/words/slon` | слон | целое слово, естественное ударение |
| `public/voice/words/sneg` | снег | целое слово, естественное ударение |
| `public/voice/words/sova` | сова | целое слово, естественное ударение |
| `public/voice/words/sok` | сок | целое слово, естественное ударение |
| `public/voice/words/solntse` | солнце | целое слово, естественное ударение |
| `public/voice/words/sol` | соль | целое слово, естественное ударение |
| `public/voice/words/som` | сом | целое слово, естественное ударение |
| `public/voice/words/stul` | стул | целое слово, естественное ударение |
| `public/voice/words/sumka` | сумка | целое слово, естественное ударение |
| `public/voice/words/sup` | суп | целое слово, естественное ударение |
| `public/voice/words/syezd` | съезд | целое слово, естественное ударение |
| `public/voice/words/syn` | сын | целое слово, естественное ударение |
| `public/voice/words/syr` | сыр | целое слово, естественное ударение |
| `public/voice/words/taz` | таз | целое слово, естественное ударение |
| `public/voice/words/tapki` | тапки | целое слово, естественное ударение |
| `public/voice/words/tarelka` | тарелка | целое слово, естественное ударение |
| `public/voice/words/telefon` | телефон | ударение: телефо́н |
| `public/voice/words/tigr` | тигр | целое слово, естественное ударение |
| `public/voice/words/tort` | торт | целое слово, естественное ударение |
| `public/voice/words/tucha` | туча | целое слово, естественное ударение |
| `public/voice/words/ulitka` | улитка | целое слово, естественное ударение |
| `public/voice/words/um` | ум | целое слово, естественное ударение |
| `public/voice/words/upor` | упор | целое слово, естественное ударение |
| `public/voice/words/utka` | утка | целое слово, естественное ударение |
| `public/voice/words/utro` | утро | целое слово, естественное ударение |
| `public/voice/words/ukho` | ухо | целое слово, естественное ударение |
| `public/voice/words/fartuk` | фартук | целое слово, естественное ударение |
| `public/voice/words/flag` | флаг | целое слово, естественное ударение |
| `public/voice/words/fonar` | фонарь | целое слово, естественное ударение |
| `public/voice/words/khalat` | халат | целое слово, естественное ударение |
| `public/voice/words/khleb` | хлеб | целое слово, естественное ударение |
| `public/voice/words/khomyak` | хомяк | целое слово, естественное ударение |
| `public/voice/words/tsaplya` | цапля | целое слово, естественное ударение |
| `public/voice/words/tsvetok` | цветок | целое слово, естественное ударение |
| `public/voice/words/tsyplenok` | цыплёнок | ударение: цыплёнок (ё) |
| `public/voice/words/chay` | чай | целое слово, естественное ударение |
| `public/voice/words/chasy` | часы | целое слово, естественное ударение |
| `public/voice/words/cherepakha` | черепаха | ударение: черепа́ха |
| `public/voice/words/shapka` | шапка | целое слово, естественное ударение |
| `public/voice/words/shar` | шар | целое слово, естественное ударение |
| `public/voice/words/shishka` | шишка | целое слово, естественное ударение |
| `public/voice/words/shum` | шум | целое слово, естественное ударение |
| `public/voice/words/shchenok` | щенок | целое слово, естественное ударение |
| `public/voice/words/shchuka` | щука | целое слово, естественное ударение |
| `public/voice/words/shchetka` | щётка | целое слово, естественное ударение |
| `public/voice/words/ekler` | эклер | целое слово, естественное ударение |
| `public/voice/words/emu` | эму | целое слово, естественное ударение |
| `public/voice/words/energiya` | энергия | целое слово, естественное ударение |
| `public/voice/words/eskimo` | эскимо | целое слово, естественное ударение |
| `public/voice/words/yubka` | юбка | целое слово, естественное ударение |
| `public/voice/words/yug` | юг | целое слово, естественное ударение |
| `public/voice/words/yula` | юла | целое слово, естественное ударение |
| `public/voice/words/yabloko` | яблоко | целое слово, естественное ударение |
| `public/voice/words/yagoda` | ягода | целое слово, естественное ударение |
| `public/voice/words/yakor` | якорь | целое слово, естественное ударение |
| `public/voice/words/yozhik` | ёжик | целое слово, естественное ударение |
| `public/voice/words/yolka` | ёлка | целое слово, естественное ударение |
| `public/voice/words/ersh` | ёрш | целое слово, естественное ударение |

## Фразы
| Файл | Что сказать | Подсказка |
|---|---|---|
| `public/voice/phrases/well-done` | Молодец! | тепло и спокойно, без лишних слов |
| `public/voice/phrases/repeat` | Повтори. | тепло и спокойно, без лишних слов |
| `public/voice/phrases/listen` | Слушай. | тепло и спокойно, без лишних слов |
