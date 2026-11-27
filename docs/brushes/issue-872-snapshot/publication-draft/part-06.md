# Черновик чек-листа #872 — часть 6/8


### Итоги и границы сверки исходников / Точность отпечатка Krita

<!-- 872-186 45f87c5de7c2ebc5e119e72dd9f2760cd65aeb401e65d250f4b291a13be0e3c6 -->
- [ ] **Не начато — редкие approximate в двух пользовательских наборах:** для реальных кистей отдельно зафиксировать входы и эталоны Krita для `pixelGreater198` и `pixelColorMix197` (по 3 Nylnook), `hsvAdjustment.h` (1 Deevad), `smudgeParallel` (2 Deevad), `particleWash` (2 Nylnook), `maskThresholdAlignment` (1 Deevad) и дочерних `masking.*` (по 1 Deevad). В зависимости от пути проверить U8/ICC, композитинг, solver и границы, а также результат дочерней маски. Это признаки approximate, а не доказанные дефекты; пересечения кистей не суммировать. Полная таблица 53 групп — `user-approx-feature-coverage.md` в диагностике.

<!-- 872-187 31c641108ab1097349b7f84bdafb2201c6d8727dfa632a5f201753fc807c0de6 -->
- [ ] **Код готов — регрессия KPP с метаданными после IDAT:** на локальной интеграции `693521fd5` новый ранний разбор читает `preset` до полной загрузки PNG и отклоняет корректный файл, в котором текстовый chunk идёт после IDAT. На базе `350a5d33f` тот же синтетический KPP импортируется. Локальный `5511c1014` прошёл независимое ревью и включён в интеграцию как `e447f214e5`; 30 профильных тестов покрывают standalone, bundle с соседними кистями, PNG MYB и прежние защитные отказы. Локальные профильные проверки пройдены; публикация ожидается.

<!-- 872-188 8595fee54768f4f3276e598bdeb377b5e04cd407e52cb505ffaa335f4a769346 -->
- [ ] **Код готов — пустой ColorRateSensor:** корректный KPP с активным датчиком и пустым `ColorRateSensor` импортёр отклоняет при раннем чтении XML; тест затем трижды падает с IndexError из-за наследования. По исходникам Krita пустой датчик допускается и используется fallback pressure с учётом legacy-кривой. Локальный `abb4ecbc9` реализует fallback без принятия некорректного непустого XML; прошли независимое ревью и 24 профильных теста, включая Custom false/true, standalone и bundle. Включён в локальную интеграцию как `e70085dc5a`; выявлена та же проблема для активных пустых Size/Opacity/Flow/Rotation у Pixel и SmudgeRate у Color Smudge; общий fix `9fd44fe43` прошёл независимое ревью и 39 профильных тестов, включён как `05edf892c3`; некорректный непустой XML и проверенная неподдерживаемая динамика по-прежнему отклоняются. В проверенных public KPP Filter пропускает пустую строку, Sketch проходит через v194; для проверенного public root GIH ранний отказ legacy-таймера либо профиль 194 предотвращают вызов старого reader Sketch; direct private вызовы и будущие изменения этой проверкой не охвачены. Нативный мазок и распространённость в реальных наборах ещё не проверены.

<!-- 872-189 2ededa7114ae711716e0065c9211e32c3c8ecd28470a5f63230db456c39c1cf0 -->
- [ ] **В процессе — условия и накопление дочерней маски:** public KPP Pixel Build-up на `05edf892c3` сохраняет и исполняет dual, но обычный freehand Krita по исходникам не создаёт masking renderer; сравнить нативный мазок. Экспериментальный ранний отказ слишком широк и не включён; требуется сохранить импорт базовой кисти и старый replay при корректной обработке маски. Krita может запрашивать дочерние ресурсы даже без рисования маски; текущий catalog хранит обработанные raster assets и хеш KPP, но не полный исходный пресет. Поэтому удаление dual может потерять возможность редактирования, а сохранение dual продолжает рисовать маску. До реализации определить неизменяемое ограниченное хранение исходника/ресурсов либо версионированную политику неактивной маски, включая portable и replay (`pixel-buildup-mask-lossless-design-review.md`). Для Wash Krita задаёт маске GrayA8 `alphaDarken`, Grafetto v190 описывает child как `directOver`; сравнить фактическую формулу и последовательность полупрозрачных отпечатков на GPU и в Krita, прежде чем утверждать эффект. Исправление должно сохранять replay старых записей. Независимая проверка подтвердила эти source-пути для обычного freehand и renderer Grafetto; поведение других инструментов, native и величина различия остаются открыты.

<!-- 872-190 489c1c67517c7e88d43767189b7cdfec8accf09b893693f5c7408de365977d54 -->
- [ ] **В процессе — Tangent Wash теряет динамику Flow:** Krita передаёт Flow через `KisFlowOpacityOption2`; в проверенном Freehand indirect RGBA U8 его использует AlphaDarken. Main 350a и 979 убирают Flow в Wash и помечают supported; пиксельное отличие не измерено. Для новых импортов необходим новый версионированный контракт и согласованные валидаторы: старые 136/206/207/209 требуют нейтральный Flow и их нельзя незаметно менять без риска для replay. Renderer уже передаёт flow в shader. При Flow=0 AlphaDarken Creamy и Hard по-разному меняют RGB покрытия. Сверить формулы, U8 и перекрытия для обоих режимов на native/GPU до повторного использования ветки. Подготовлен проверяемый проект новых статического и timer контрактов с отдельными validator/render gates и проверкой старых версий (`tangent-wash-flow-e655-prototype.md`); номера ещё не зарезервированы. Независимое ревью установило, что текущая геометрия и ветви рендера различаются точными версиями: новый номер нельзя просто подставить, нужны отдельные строгие проверки и выбор geometry/render; таймер требует отдельного маршрута. Минимальный первый этап — статический root с одним проверенным наконечником и явным отказом остальных вариантов. До полной реализации проверить возможность точечного явного отказа. Нативный мазок ещё не сравнивался.


### Итоги и границы сверки исходников / SVG-отпечатки

<!-- 872-191 9078075b2fe671626dfed112890aa26304f0fe8db2ca13eff060ee5d2e06627e -->
- [ ] **Не начато — допустимое подмножество SVG:** проверить в закреплённой Krita локальные `<use href="#...">`, текст и остальные элементы, не входящие в наш список безопасных тегов; поддержать те, которые допустимо безопасно обработать, с явными пределами. Синтетический SVG с `<rect>` принимается; два SVG с локальным `<use>` и `<text>` отклонены ещё на проверке. Нативная кисть передаёт SVG в [QSvgRenderer](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/libs/brush/kis_svg_brush.cpp#L33); точная поддержка отдельных элементов Qt пока не подтверждена.


### Итоги и границы сверки исходников / Текстовые отпечатки: воспроизведённый отказ

<!-- 872-192 b2ffd4a1acfc900b7fb40affe9cb2bfea75e58295f2d75aaa40dcbd717aded8f -->
- [ ] **В процессе — текстовые отпечатки Pixel:** `983415907` захватывает coverage root Pixel без mask/texture/timer; `fc1677a96` сохраняет legacy BrushVersion missing/1 scale×2 и обновляет identity root (9 Python до merge); `11c616cea` исправляет native default text и literal pipe; `23844e035` учитывает native spacing и игнорируемые атрибуты в общем helper (11 text + 2 child Python до merge). Child, font substitution, PIL/Qt и UTF16, другие сочетания, native/GPU/replay остаются открытыми.

<!-- 872-193 61859b3a9bcab5368a7806e0cedae2399ebf20f8fae72e259c88985440ca450e -->
- [ ] **В процессе — текст в остальных движках:** `43f07c20a` добавляет static coverage для Hatching, Clone, Tangent, Sketch, Bristle без mask/texture/timer; до merge прошёл адресный synthetic import/portable для 5 движков. `606b39d53` добавляет ограниченный Bristle pipe и общий отказ пустого pipe (8 Python до merge). `90033baae`/`8c34374dc`/`871e84d8b` добавляют Hatching/Clone/Tangent pipe с одинаковой геометрией (5/7/8 Python до merge): KPP cap 1 MiPixel, отдельного cap portable/runtime нет. Синтетический Sketch ABA уже импортируется как native194 incremental с approximate nativeText194; Spray ellipse tip не использует. Qt/font, clone sampling, normal direction, ICC, RNG, native/GPU/replay и остальные сочетания открыты.


### Итоги и границы сверки исходников / Дополнительная маска: режимы наложения

<!-- 872-194 bdfe09fd35eee92a552bea7ece9c0b86b54f57c27b45fe7562b93129c615db49 -->
- [x] **Сделано — проверка 10 native-режимов импорта:** все режимы, перечисленные [фабрикой Krita](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/libs/ui/tool/strokes/KisMaskingBrushCompositeOpFactory.cpp#L247), импортированы без `unsupported` с простым наконечником, в сочетаниях с текстурой, таймером и ластиком: 80 синтетических KPP. Для контрольного случая подтверждено сохранение всех четырёх признаков в дескрипторе. Эти проверки импорта не доказывают работу маски в Krita или корректность режима Build-up/Wash и накопления; соответствующие отдельные пункты остаются открыты.

<!-- 872-195 e6983877a48b48e81a6d5a85e88f58abdad2a3c2640fb493720d2457819e40e4 -->
- [ ] **Не начато — поведение маски:** сравнить результат всех 10 режимов с Krita и проверить сочетания с другими наконечниками, датчиками и текстурами. Проверка выше подтверждает импорт, а не визуальное совпадение.


### Итоги и границы сверки исходников / Растровые цветные наконечники и ластик

<!-- 872-196 8b37b424586c4bc3662d8716b83924e4549bae7136e706e9c5bbfe997965e328 -->
- [ ] **Не начато — IMAGESTAMP + стирание:** RGB/RGBA PNG с `brushApplication=1` и `Krita/erase=true` импортируются с `unsupported: brushApplication`, без стирания — без этого предупреждения. Сверить, какие каналы Krita использует для стирания цветным отпечатком, затем реализовать и проверить результат вместо подмены альфа-маской. Серые непрозрачные PNG Krita классифицирует отдельно как MASK, поэтому их IMAGESTAMP не считаем штатным случаем.


### Итоги и границы сверки исходников / Большие растровые отпечатки

<!-- 872-197 b9bdfbbc269b903c5c940b768af206ba97b773844a79741f8fa9b50a1e66316e -->
- [ ] **Не начато — наконечники больше 2048 px:** синтетический RGBA PNG 2049×2 импортируется с уменьшением до 2048 и текстовым предупреждением, но без `unsupported`; PNG 3000×4 отклоняется из-за ограничения заполнения до степени двойки. [Krita загружает PNG-отпечаток и сохраняет исходные размеры](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/libs/brush/kis_png_brush.cpp#L48). Реализовать допустимые большие отпечатки с управляемой памятью, без незаметной потери деталей; проверить физические GPU-лимиты и поведение при действительно непомещающемся ресурсе.


### Итоги и границы сверки исходников / GIH: подтверждённые ограничения заголовка

<!-- 872-198 dc9a307f4eb326475d7bf17fda5a18be40f11afc59bfbcd673533afa2f9fadb7 -->
- [ ] **В процессе — более 256 кадров random:** `c50e7fef6` поддерживает 257–1024 alpha кадров в root Pixel при банке ≤1 MiPixel; прошли 2 Python, 4 TS validator, 1 direct TS и shared typecheck до merge. Другие типы, движки и большие банки остаются открыты; native/GPU/replay и реальный файл в Krita не проверены. Krita читает `ncells` и `rank` без ограничения 256 ([исходник](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/libs/brush/kis_pipebrush_parasite.cpp#L55)).

<!-- 872-199 62b833bf52f50012999823f5ab3c7cd6419687ebec3d31425855376657204c41 -->
- [ ] **В процессе — несоответствие rank и ncells:** локальный `909729c6e` обобщает pressure stride, `c69da9dbd` добавляет velocity, `f7f65e68f/f07f22ed2` — XTilt/YTilt, `ba111e5ed` — angular: count=ncells≤256, 2≤rank≤256, count кратен rank, фактическое число EOF кадров — степень двойки и делитель count; каналы однородны, действует ресурсный лимит. `bf5f7dd9f`: многомерный surplus ncells, constant/pressure/incremental, count/product≤256, EOF — степень двойки, stride совпадает modulo EOF; source-review. Velocity EMA и angular gate отличаются от Krita; signed overflow неопределён. Другие EOF/material, no-paint, specialized consumers, native/replay и тесты открыты.

<!-- 872-200 589092e2f42d5189e9984d0104351cdab465233f3d40df4c6646740f662986bd -->
- [ ] **В процессе — размерность с rank=1:** alpha Pixel и mask190 product≤1024, ограниченные дополнительные EOF-кадры при совпадении stride; color/material product≤256 и frames≤product. Velocity approximate. Прошли 3 адресных Python теста и TS-валидация через bundle; native, GPU, replay и нагрузка не проверены.


### Итоги и границы сверки исходников / GIH: проверенные комбинации импорта

<!-- 872-201 0f2ba1650c98bcbf406a9c8de962299259f479927ad6e430e3d04c3387918608 -->
- [x] **Сделано — одиночные селекторы:** 32 синтетические Pixel KPP с 8 селекторами (constant, pressure, velocity, random, incremental, angular, xtilt, ytilt), MASK/RGBA и одинаковыми/разными размерами кадров импортированы без `unsupported`.

<!-- 872-202 6640e3e0cfedcc11341355be66910ce3a59a788d26a95f46cd1080f43f2d4fad -->
- [x] **Сделано — два измерения:** ещё 28 KPP с pressure и семью дополнительными селекторами, MASK/RGBA и одинаковыми/разными размерами кадров импортированы без `unsupported`.

<!-- 872-203 22079f590e45d3c4d4922e080ae3ce4bea80ddf54ff8b2e91901cabb297d6733 -->
- [x] **Сделано — три и четыре измерения:** 8 синтетических KPP с MASK/RGBA и одинаковыми/разными размерами кадров импортированы без `unsupported`.

<!-- 872-204 20abf7bd04882bf4df16b85b4b1f2ce3e374a06bfb3470beabfc643ec446f9f9 -->
- [ ] **Не начато — корректность GIH:** проверить выбор каждого кадра и цвет на мазках Krita, оставшиеся селекторы и сочетания GIH с настройками других движков, масок и текстур. Эти 68 проверок доказывают только импорт, а не идентичное рисование.


### Итоги и границы сверки исходников / Подтверждённый отказ текстуры

<!-- 872-205 4f7c134024ae1d30e0887eb0ad43f68f20accd4b72a18db70b61b792bbce17ce -->
- [ ] **Код готов — Lightness/Gradient с автоинверсией:** при `Texture/Pattern/TexturingMode=2` или `3` и `Texture/Pattern/AutoInvertOnErase=true` KPP с обычной PNG-текстурой формата L или RGB ранее отклонялся `The image has no channel "R"`; RGBA проходит. Проверено с активным и выключенным ластиком; без автоинверсии все три формата импортируются. Исправить преобразование каналов и проверить корректное переключение при стирании. 16 режимов × Pixel/Color Smudge проверены синтетическими KPP, но отдельный флаг `EraserMode` не активировал стирание в Pixel; поэтому считать его проверкой ластика нельзя. Для приведённого отказа дополнительно проверены оба значения `Krita/erase`, включая действительно активное стирание. Остальные комбинации нельзя считать проверенными на идентичность мазка.


### Итоги и границы сверки исходников / Подтверждённые недостающие фильтры

<!-- 872-206 68b0d65ac4a4c963cb5324fdbba1bcc1a2a97e1694e46c07fb95eb2d07d8a1ee -->
- [ ] **Не начато — Lens Blur и Motion Blur:** сохранить irisShape/Radius/Rotation и blurAngle/Length соответственно; вычисление ядра, границы и LOD проверить.

<!-- 872-207 2aa26ada585b240b1a38ab345e9bc10aace774a54de21c67a5fcb3f747002f0c -->
- [ ] **Не начато — ASC CDL и Color to Alpha:** ASC CDL хранит KoColor slope/offset/power; фабричные значения white/black/white отличаются от fallback самой трансформации black/white/black. Сохранить эти разные случаи и проверить профили; параметры Color to Alpha — targetcolor и threshold (factory=100, fallback чтения=1).

<!-- 872-208 02ee756910fef5e6d7c9b112342b62c0977b0b74c3a987b6a737880a6c3aceef -->
- [ ] **Не начато — Dodge, Burn и Levels:** подтверждены исходниками как доступные для рисования и отклонены импортом синтетических KPP. Dodge/Burn используют exposure/type; Levels — отдельные channel_N, lightness, mode, histogram и миграцию старых уровней, с зависимостью от цветового пространства.

<!-- 872-209 dc77e591ecdd483c216a2d8588e2c2aca3a4e4fbed293228837562d1f74b3c67 -->
- [ ] **В процессе — Maximize и Minimize Channel:** `74ae7fe00` добавляет приближённую обработку каналов в Filter192; до merge прошли 1 Python тест (4 варианта), 6 TS тестов и shared typecheck. GPU/native/replay, прозрачность и цветовые пространства не подтверждены.

<!-- 872-210 2a3ff947f94ae226e21771d9b45020e72b2719074f45cafde50b0fa23629a9cb -->
- [ ] **Не начато — кривые Per Channel и Cross Channel:** сохранить nTransfers/curveN и, для Cross Channel, driverN; учесть nTransfersWithAlpha/alphaCurve и старые brightnesscontrast/colorModel. Базовая кривая Per — identity, Cross — постоянная 0.5; `fromXML` при пропусках требует отдельной проверки. Сопоставить разные версии виртуальных каналов с цветовым пространством.

<!-- 872-211 5ca1566a6cf0851ca0b89854d69da4e1cbac61de00ac21724920f24ab476f6e1 -->
- [ ] **Не начато — Height to Normal и Phong Bumpmap:** Height to Normal использует радиусы, type, channel, lockAspect и RGB swizzle; значения фабрики, UI и fallback обработки отличаются. У Phong Bumpmap отдельно учесть свойства материала и четыре источника света; точные serialized имена каналов и цветовые форматы ещё сверить.

<!-- 872-212 62b1bb1424cb591b18b3b115dcf40a0175780a6d0ec25117a005eb47ed9f1213 -->
- [ ] **Не начато — Sharpen, Edge Detection и Gaussian High Pass:** учесть каналы, радиусы/type/output/transparency и различие fallback области обработки Gaussian High Pass; проверить LOD и границы.

<!-- 872-213 440ec5232a92d31aeb6b8be46271fbbbcc9479f97c0df71adc4da293f9209a58 -->
- [ ] **Не начато — Gradient Map, Halftone, Index Colors и Palettize:** вместе с настройками сохранить gradient по MD5/name/XML, вложенные генераторы Halftone, paletteGen Index Colors и palette/dither/alphaDither Palettize. Dither/alphaDither читают thresholdMode, pattern, md5sum, patternValueMode, noiseSeed и spread; factory и read при пропуске полей различаются, связанные узоры могут запрашиваться даже при неактивной ветке. paletteGen — встроенный QDataStream Qt_4_6/BigEndian: version=0, 16 QColor, 16 bool и настройки переходов; это не внешний идентификатор палитры. Проверить разбор QColor, пустой/повреждённый поток и различия factory/read; учесть Gradient Map v1 linked и v2 XML stop/segment и dither, префиксы каждого генератора Halftone. Для Screentone независимо сопоставлены 28 основных полей и разные fallback версий 1/2; Halftone создаёт defaultConfiguration и накладывает поля: шесть генераторов остаются v1, Screentone v2; проверка относится к source при успешной фабрике. Другие генераторы определяются реестром плагинов и требуют отдельной сверки; точный формат вложенных ресурсов, default vs fallback и цветовые пространства досверить.

<!-- 872-214 8510b30767890620dfc2a1c728b3cdb235ff13fd439b24a55acf4e407cc903da -->
- [ ] **В процессе — Normalize, Oil Paint, Pixelize, Random Pick и Small Tiles:** `7a007b21b` добавляет Normalize в RGB U8 Filter192 (1 Python со smudge true/false и portable, 9 TS до merge); другие цветовые модели, alpha, native/GPU/replay открыты. Для остальных учесть размеры, типы каналов, brushSize/smooth, число тайлов и параметры Random Pick с тремя seed; сохранение и воспроизведение случайности проверить отдельно.

<!-- 872-215 6f321ec358cedc696ec49586f2608c895f607df48b7396166f4878e5b0d78924 -->
- [ ] **Не начато — HSV Adjustment:** hue, value, colorize и остальные режимы, включая штатные значения по умолчанию `type=1`, подтверждённые [исходником Krita](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/filters/colorsfilters/kis_hsv_adjustment_filter.cpp#L290) и отклонённые синтетическим KPP. Сейчас принят только узкий режим коррекции насыщенности.

<!-- 872-216 8ca7b6acc70f0416a8eeed341be1ace348ab29773f4339fec18bb1a85adddd12 -->
- [ ] **Не начато — Blur:** формы, поворот, сила и неравные радиусы; штатная Krita читает параметры и применяет их к ядру ([исходник](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/filters/blur/kis_blur_filter.cpp#L65)). В синтетических KPP базовая конфигурация импортировалась, четыре варианта выше отклонены.

<!-- 872-217 8bd54048f36b395cf6cdf1d2ddf8bd379605c13003da2cb2487422f66bf08c94 -->
- [ ] **В процессе — Noise без сохранённых seed:** `81c62d204` выводит отсутствующие seed из KPP и сохраняет в descriptor, заданные не меняет; 3 адресных Python теста прошли. Это приближение: Krita выбирает случайные значения при обработке, GPU hash использует seed modulo 4093 и повторяется через 4093 px. Native/GPU и replay не проверены.


### Итоги и границы сверки исходников / Подтверждённые примеры для воспроизведения

<!-- 872-218 cd7411d092de1b6965f3289231cffa2d656bc19d7d76bd22970102dfa120c746 -->
- [ ] **Не начато — Grid Wash:** pressure division, random border, color per cell и random opacity при PaintOpAction=Wash отклоняются; базовый Wash импортируется. Подтверждено синтетическими KPP и ограничением `grid_wash137.py`. Доступность ластика и отдельного таймера в Krita проверить отдельно.

<!-- 872-219 e81a55126fe034ec59b6e12e10b5c0cf180d71a872a3ba1ba5261719a67e5a91 -->
- [ ] **Не начато — Filter Blur:** формы/угол, сила кроме 0 и 100, неравные радиусы и hard blur с радиусом не 10 отклоняются `native_filter192.py:34–38`; сопоставить с допустимыми настройками Krita.

<!-- 872-220 52186519ab845794bb465028f158b4955a85f400a65706755083cb267b2aaba7 -->
- [ ] **Код готов — Tangent Normal Rotation:** подтверждено по исходнику [Krita KisTangentTiltOption.cpp](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/tangentnormal/KisTangentTiltOption.cpp#L60): Rotation использует `info.rotation()`, а Grafetto отклоняет этот режим (`krita_tangent_normal.py:15`). Записать twist и проверить полный путь live/replay.

<!-- 872-221 125a23946b2e0c142fe1541e63f588065ae8107bc5f7d0ffb2cbab12cfeefa99 -->
- [ ] **Не начато — GIH:** определить достижимость и точные условия ограничений цвета (`krita_import.py:933,972`) с учётом fallback-адаптеров; проверить выбор кадров и результат в реальном мазке. Импорт базовых одно- и двумерных цветных GIH уже проходит в синтетических тестах ниже.

<!-- 872-222 1688152ec6a68ac57ae1368e4643956394433a8283cffeb8ba281cf5676aece7 -->
- [ ] **Не начато — Texture:** автоинверсия текстуры при стирании отмечается unsupported в ветке, где `erase_pattern` отсутствует; некоторые другие случаи поддержаны. Проверить реальный активный пресет и границы сочетаний.

<!-- 872-223 1528f3850c4d718a27795a1f6dd7bb9cee4cab15cea38cd9a041ccc831c912d0 -->
- [ ] **В процессе — Dyna legacy:** В локальном main второй круг для `useTwoCirles`/`useTwoCircles` реализован в Dyna v2; старый v1 сохраняет прежний replay. Chromium/SwiftShader QA проведён; Krita 3 и физический GPU не проверены. Другие action и линия остаются отклонены.


### Итоги и границы сверки исходников / Сверка с исходниками Krita

<!-- 872-224 ca73e57a7ff488dad3ecfb5043af49fd5d08ab26b3bea053ecfcc89fe0b60710 -->
- [x] **Сделано — Tangent Normal Rotation:** режим подтверждён в исходнике закреплённой Krita; в Grafetto пока отклоняется. Само исправление остаётся открытым выше.

<!-- 872-225 3fe033f803b0cac8d2920bfd824c453a30b480d2eda00f42108110d1ac5b20a8 -->
- [x] **Сделано — Grid режим наложения:** [панель Krita](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/gridbrush/kis_grid_paintop_settings_widget.cpp#L27) включает выбор наложения; `krita_grid.py:14` Grafetto принимает только normal. Реализация остаётся открытой в пункте Grid.
