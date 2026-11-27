# Черновик чек-листа #872 — часть 4/8


### Итоги и границы сверки исходников / Движки Krita

<!-- 872-095 dbfccfe9d4fa949e597a3ba97af1fbb7874a15b4a6389fbd8958a8f732cdfefd -->
- [ ] **В процессе — Grid: сверить расчёты и границы:** Локально `665e623a1`/`8cad97d53`/`db7012f4f`/`a10ce82df`/`e49f6e45b`/`8513c6db4`: Qt bool цветовых опций и Qt int всех активных HSV каналов; выборка и случайность approximate, тесты не запускались. `ad31900ac` при положительном scale использует отсутствующие width/height=1 и division=0 по source; отсутствующий или нулевой scale явно отклоняется. UI, native и мазок не проверены. проверить divisionLevel и допустимые диапазоны, геометрию округления границ и шаг отпечатков, а также общие цветовые опции randomOpacity/HSV сравнением с Krita. Двойное применение альфы остаётся гипотезой. Различие генераторов случайности учитывать в методике сравнения.

<!-- 872-096 a45db2a987d217c3474d09bb84a0a54e845d00fabf031ac3bbf7b63f59a60e35 -->
- [ ] **В процессе — Clone: сброс и сохранение источника:** ResetSourcePoint поддержан в профилях 213/220; последовательные штрихи, GPU/replay и сравнение с Krita не проверены. Сверить OffsetX/OffsetY из корневых атрибутов пресета. Проверить точную семантику смещения для MoveSourcePoint, разных путей выборки и дробных координат на мазках Krita; CorrectPerspective в закреплённой Krita неактивен и сам по себе не является доказанной потерей поведения.

<!-- 872-097 2c9432ab771683feef37c86827a3306b194cddeadaa96a42165072a72a83ae8e -->
- [ ] **В процессе — Color Balance: фабричная конфигурация:** pinned Krita defaultConfiguration пишет шесть ключей `yellow_green_*` и `magenta_blue_*`, тогда как её трансформация и UI используют `magenta_green_*` и `yellow_blue_*`; первые шесть трансформацией не читаются. Синтетический KPP с точным набором defaultConfiguration отклоняется Grafetto `Unknown Color Balance setting`, контроль с UI-именами импортируется. Локальный `c65c9e087` принимает эти шесть ключей как игнорируемые, не смешивая с действующими; прошли независимое ревью и профильные тесты. `cd6780726` исправляет direct params и fail-closed QByteArray/дубликаты/вложенный текст для Blur, Noise, HSV, Color Balance и Threshold (3 адресные проверки до merge). Достижимость конфигурации в реальном KPP и native-пиксели Krita остаются непроверенными.

<!-- 872-098 43171ad04c6c32ebcb773f902f7eb7b44b07f18e9bb3ff6b065f2a9ff3ef0b2b -->
- [ ] **В процессе — Filter: полный реестр и доступность:** Для 27 выбранных фильтров source-фабрики прослежены: config hooks linked/embedded пусты, иные зависимости не исключены. Из 52 регистраций в `plugins/filters` 18 находятся вне 34 UI-кандидатов; FilterOp запрашивает общий registry без проверки supportsPainting, хотя исполнение и доступность этих фильтров не доказаны. Для всех 18 составлена предварительная source-карта фабрик и настроек (`filter-nonpainting-1.md`, `filter-nonpainting-2.md`, `filter-hidden-six.md`); все три карты прошли независимую source-проверку с уточнениями; требуется проверить зависимости и вручную заданный KPP на закреплённой сборке. Отдельно проверить дефолты threshold и регистр `dropsize`/`dropSize`, Потоковый поиск по архиву закреплённого дерева вне этой папки охватил 6534 файла и не выявил дополнительных прямых регистраций; дополнительный поиск типизированных alias, metadata и соседних auto/add/register по 5719 производственным файлам вне папки дополнительных регистраций не выявил. Межпроцедурные alias/макросы и сторонние плагины не исключены, фактический runtime registry проверить отдельно. интерфейс Krita показывает фильтры supportsPainting=true (базовое значение false), однако исполнение загруженного KPP запрашивает Filter/id из общего реестра без этой проверки. В исходниках найдено 34 ID кандидатов UI (при загруженных плагинах), для девяти ID в Grafetto есть ограниченные ветки; набор конкретной сборки и полнота их настроек не доказаны. Сверить UI и сохранённые KPP отдельно, регистрацию плагинов в выбранной сборке и все достижимые ID; имеющийся список кандидатов UI не доказывает полноту runtime.

<!-- 872-099 083058a64e6ddad19a6bf5dc47f7b1e22ad888a29c703496ec2e8ef2a4ca93e9 -->
- [ ] **В процессе — Filter: ID вне панели кисти:** `ec0aa2636` добавляет ограниченный Reset Transparent (1 Python с 2 подпроверками, 7 TS и shared typecheck до merge): скрытый RGB при alpha=0 не хранится; `095b9538d` добавляет RGB U8 Threshold (1 Python с конфигурациями/portable/malformed, 8 TS и shared typecheck до merge; nested параметры игнорируются, QByteArray отклоняется). Alpha/rounding/ICC/native/GPU/replay открыты. Проверить сохранённые KPP с предусмотренными исходниками ID, которые при загрузке скрыты в UI `emboss`, `propagatecolors`, `gaussiannoisereducer`, `waveletnoisereducer`, `raindrops`, `resettransparent`, `threshold`, `roundcorners`, `wave`, `colortransfer`, `autocontrast`, `fastcoloroverlay`, `mean removal`, `emboss laplascian`, `emboss all directions`, `emboss horizontal and vertical`, `emboss vertical only`, `emboss horizontal only`. Ранее все 18 синтетических KPP получили явный Unsupported brush filter; Reset Transparent и Threshold после указанных изменений поддерживаются ограниченно. В 609 KPP из девяти доступных штатных и сторонних бандлов найдено 11 Filter-пресетов, все с ID из UI; скрытых ID в этой выборке нет. Доступность плагинов и корректность выполнения кистью в Krita не установлены; отдельно учитывать сторонние регистрации.

<!-- 872-100 e92e827f4e7b18ec2b903c5cd4d81124a5c300b40b1bfc934ccc6241dbcbcaec -->
- [ ] **Не начато — Filter: уточнить конфигурацию и путь smudge:** проверить сохранение и загрузку связанных ресурсов filterconfig, фактический импорт Filter/smudgeMode на всех ветках, пустой Filter/id, ID фильтров и доступность в реестре закреплённой Krita. Сверить покрытие маски и режимы наложения на эталонных мазках; имеющийся native runtime сам по себе не доказывает совпадение результата.

<!-- 872-101 75a4b2e1f0127fc418e0d607368ede2f59ad7878df4dccf47da4b0e84f8728d1 -->
- [ ] **Не начато — Grid:** проверить и реализовать режимы наложения и недостающие сочетания случайных параметров ячеек; существование отдельного таймера Grid не подтверждено.

<!-- 872-102 8fddf9c220a9ee3156092048034a7d0509e73abeec95347fb2cc2cbf961ee511 -->
- [ ] **Не начато — Tangent Normal:** вращение пера, зеркалирование и поворот холста во время мазка. Дополнительно проверить применимость `tiltDirectionOffset`, кривой Sharpness и выбора направления при неподвижном пере; расхождения в этих трёх случаях пока не подтверждены.

<!-- 872-103 9b4fa9b3888feb9304f3e0ab8c408e958bcd1049e53281a15a038dbfcbb40e7c -->
- [ ] **Не начато — Bristle:** таймер, наложение и оставшиеся сочетания Soak и Wash.

<!-- 872-104 2a9a9fae0399326c476c4f687d29c993d6fa61ffa50ab2e244ecbe22a9d2ed78 -->
- [ ] **Не начато — Hatching:** таймер, наложение и сочетания датчиков.

<!-- 872-105 5dc5789e3837306f5f3b9508a73b491db7fbbb0bd4b04c7d0f67da3f5997da0f -->
- [ ] **Не начато — Curve:** наложение и сочетания датчиков с таймером.

<!-- 872-106 d70521d2d2a340ac04d1fbdfd284dd0c6affec078d65e72a1d3b8690c2ebcde8 -->
- [ ] **Не начато — Deform:** ластик, наложение и сочетания с таймером; отдельно проверить радиус линзы при масштабе и давлении, направление Move, jitter и применение общих опций размера и вращения. Возможные расхождения этих формул требуют проверки, а не считаются установленными дефектами.

<!-- 872-107 7eaece0e05a737e39d98e676d8b6105428452a91f5dd858e8997ac24a6c7fe11 -->
- [ ] **Не начато — Clone / Healing:** проверить по Krita оставшиеся ограничения таймера, ластика, наложения и масок. Отдельного native Clone taper нет; не создавать искусственное требование.

<!-- 872-108 eb95eb8088de77573ecc2daa80d56571ac63f0b767fbaff9d7f58dabea0b0005 -->
- [ ] **Не начато — Sketch:** оставшиеся сочетания отпечатков, масок, ластика и таймера.

<!-- 872-109 87ca3669b906f1e38cf7e06fd8554e0c64f60d0f95dc878af9cbfa0ff8e0f861 -->
- [ ] **Не начато — Spray:** оставшиеся формы и распределения частиц, случайность и сочетания с текстурой.

<!-- 872-110 6c1bc9db938d2c82c33d73c054bc673ddd5ada2c077d92f26fb5541ba141cac2 -->
- [ ] **Не начато — Particle:** ластик, наложение и расширенные сочетания таймера.

<!-- 872-111 5eec39550bbc650f6f6c09c7d49414a2566417f757ee5ddf69b3899ffbf8a4ad -->
- [ ] **Не начато — Experiment:** ластик, таймер и наложение; отдельно проверить поведение `COPY`/Wash и исполнение таймера в полигональной ветке.

<!-- 872-112 f37f35cc24a15f3770d10e1eb244b9225bdd777e86e49b7e0a9bf1c430797d5c -->
- [ ] **В процессе — Round Marker:** `5c04da6b3` отклоняет Qt-true EraserMode; это не реализация ластика. Тесты не запускались; датчики, трансформации, ластик и наложение открыты.

<!-- 872-113 07661a7e47de48a88cb5dd0892eaae50c0756e2f64bccb07e102468da94f0c84 -->
- [ ] **Не начато — MyPaint:** оставшиеся сочетания наложения и таймера.


### Итоги и границы сверки исходников / Режимы наложения Pixel: проверка всех ID реестра

<!-- 872-114 c600041c1ef6b3ae19f0c99645a73d8e59a92e650e75ff1e0579b8ed74742ea3 -->
- [ ] **В процессе — Arithmetic:** локальный main `d829c198e` сопоставляет SDR/U8 Pixel `inverse_subtract` с эквивалентным linearBurn; Kimi частично сверил source. Другие движки, HDR, native/GPU и тесты не проверены.

<!-- 872-115 8a2673236069f8a05fffffbed1b4019c3052f65bd2df3a29ed62e55da4a253a0 -->
- [ ] **Не начато — Binary:** `xor`, `or`, `and`, `nand`, `nor`, `xnor`, `implication`, `not_implication`, `converse`, `not_converse`.

<!-- 872-116 96e5010849a5446ee714dd317c708917b2f7dd05e77fd2d52d88bab01d135027 -->
- [ ] **В процессе — Darken:** `c2ee7562a` добавляет ограниченный root Pixel Build-up Gamma Dark (8 Python + 61 Vitest исходно, 3 Python + 27 Vitest после доработки до merge); fuzzy endpoints/U8/alpha/ICC/native/GPU/replay открыты. `714859e18` добавляет Easy Burn в том же scope (9 Python + 89 Vitest); float/U8/alpha/ICC/native/GPU/replay открыты. Остальные: `shade_ifs_illusions`, `fog_darken_ifs_illusions`.

<!-- 872-117 f2e5d8d56628e3541d9787b4c504fbf5f0cba73bbe59e679166fe3bd7fe5f687 -->
- [ ] **В процессе — Lighten:** `c2ee7562a` добавляет ограниченный root Pixel Build-up Gamma Light/Illumination (те же проверки и ограничения, что Gamma Dark). `b2534f192` добавляет Soft Light IFS/Pegtop в том же scope (9 Python + 83 Vitest). `d8067affa` добавляет P-Norm A/B (9 Python + 86 Vitest); float underflow не проверен. `714859e18` добавляет Easy Dodge (те же проверки/ограничения, что Easy Burn). Остальные: `dodge_hdr`, `vivid_light_hdr`, `flat_light`, `super_light`, `tint_ifs_illusions`, `fog_lighten_ifs_illusions`, `luminosity_sai`.

<!-- 872-118 e88b8314d72f8d65407cb9f88d1179933b5d0dfa0aed2711dd7a5a764469899f -->
- [ ] **Не начато — Modulo:** `modulo`, `modulo_continuous`, `divisive_modulo`, `divisive_modulo_continuous`, `modulo_shift`, `modulo_shift_continuous`.

<!-- 872-119 312a58c8abf07e677dcd0546c6671869bb820c5126b8d30e505d03f85e89fc84 -->
- [ ] **В процессе — Negative:** `53075df65` добавляет Negation для ограниченного root Pixel Build-up (3 Python + 48 Vitest до merge); `207c01e2e` сопоставляет Equivalence с Difference в том же scope (2 Python с 40 подпроверками + 14 Vitest до merge); `a744613dd` добавляет Additive Subtractive в том же scope (4 Python + 51 Vitest до merge); `324b7a33a` добавляет Arc Tangent (4 Python + 53 Vitest до merge и 3 Python после guard fix); portable Smudge/burntEdges ограничен. Alpha/ICC/U8, native/GPU/replay и остальные области режимов открыты.

<!-- 872-120 aa9aaafb9c513d1982e5675898e537430137b797ec8dfeb5a266b6284d678898 -->
- [ ] **В процессе — Mix:** `6846d5433` добавляет ограниченный root Pixel Build-up Allanon (6 Python + 43 Vitest до merge); `99ca6efb3` добавляет в том же scope Grain Merge/Extract (2 Python и 45+11 Vitest до merge); `a744613dd` добавляет Qt guard исходных mask/eraser/timer флагов для Allanon, Grain, Negation и Additive Subtractive (3 Python / 310 подпроверок); `28c7acab2` добавляет ограниченный Geometric Mean (7 Python + 55 Vitest до merge); `e37df5028` добавляет ограниченный Parallel (7 Python + 57 Vitest, Smudge193 15 Python / 1 skip до merge); `c4e6ca00a` добавляет Interpolation/2x (9 Python + 75 Vitest до merge); `41beae95d` добавляет Penumbra A–D (9 Python + 80 Vitest); fuzzy-unit, U8 division/alpha/ICC и native/GPU/replay не подтверждены; другие области режимов открыты. Остальные режимы: `behind`, `greater`, `lambert_lighting`, `lambert_lighting_gamma2.2`, `alphadarken`, `marker`, `hard_mix_hdr`, `hard_mix_softer_photoshop`, `destination-atop`, `destination-in`, `hard overlay`, `hard_overlay_hdr`.

<!-- 872-121 b24cbfb7587198884f843e93d695dffc7dc1873afe672701c80d0ccd400078db -->
- [ ] **Не начато — Misc:** `bumpmap`, `combine_normal`, `dissolve`, `copy_red`, `copy_green`, `copy_blue`, `copy`, `tangent_normalmap`.

<!-- 872-122 3d868bbe7f7f233ed3907287bb8008704cd6e2faf5600a863ac34c0f6a4b4c5a -->
- [ ] **Не начато — HSY:** `tint`, `luminize`, `dec_saturation`, `inc_saturation`, `dec_luminosity`, `inc_luminosity`.

<!-- 872-123 6386fc9ef3e97e437ea6e4a4de1f5e20cecf1a967097974382c45d91c3bda745 -->
- [ ] **Не начато — HSI:** `color_hsi`, `hue_hsi`, `saturation_hsi`, `intensity`, `dec_saturation_hsi`, `inc_saturation_hsi`, `dec_intensity`, `inc_intensity`.

<!-- 872-124 562013384693256cf61cab9a1150a3c5fc76fab5dfa019add1443a7369810e7a -->
- [ ] **Не начато — HSL:** `color_hsl`, `hue_hsl`, `saturation_hsl`, `lightness`, `dec_saturation_hsl`, `inc_saturation_hsl`, `dec_lightness`, `inc_lightness`.

<!-- 872-125 f1cfe030dff9c5813c86b340305880787e20dd60768a68af43e853a1b856f611 -->
- [ ] **Не начато — HSV:** `color_hsv`, `hue_hsv`, `saturation_hsv`, `value`, `dec_saturation_hsv`, `inc_saturation_hsv`, `dec_value`, `inc_value`.

<!-- 872-126 3edb93820ebb9257e6ed11fbef711bb1ab0aef9cd539942b87162a6d04f6bb15 -->
- [ ] **В процессе — Quadratic:** `2543f8b71`: 9 режимов root Pixel (9 Python + 72 Vitest); fuzzy/U8/alpha/ICC/native/GPU/replay открыты.


### Итоги и границы сверки исходников / Режимы наложения Color Smudge

<!-- 872-127 dd120fcd2596d070c8414250f3592ca34c149f1ffed3e825b78136331e0c4182 -->
- [ ] **Не начато — расширить базовые режимы:** проверены те же 137 ID из реестра Krita для двух `SmudgeRateMode`: в каждой базовой конфигурации 33 импортируются и 104 отклоняются. Сверить допустимость по цветовому пространству и Krita UI, реализовать недостающие режимы и их сочетания; отклонение одного пресета не означает, что данный ID невозможен во всех комбинациях. Отдельно проверить сохранение альфы и смешивание по образцам Krita.


### Итоги и границы сверки исходников / Подтверждённые пробелы датчиков Pixel

<!-- 872-128 d5767bbd1f5121ad5b59a99391506f119777dc71f710a849b29a4ea62c4d2c91 -->
- [ ] **Не начато — датчик скорости:** единицы и порог нормализации по умолчанию совпадают, но [Krita рассчитывает скорость через окно событий и минимальное расстояние](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/libs/ui/tool/kis_speed_smoother.cpp#L109-L163), а Grafetto применяет EMA 30 мс. Сравнить последовательности входных событий и мазки, реализовать требуемое поведение и проверить replay; настройки Krita также могут менять параметры фильтра.

<!-- 872-129 b6ff0f01fc23d837036d6978eba41068bcb6a076c9fac037f8fbc3962bc38a8e -->
- [ ] **Код готов — расстояние без length:** Ветка `agents/872-distance-default`, коммит `aab173cd8`: независимое ревью и 44 профильных теста прошли; в локальном main. [Krita выбирает 30 px](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/libpaintop/KisSensorData.cpp#L64-L74), если атрибут отсутствует; импортёр Grafetto ставит 1000 px. Прямой вызов импортёра подтвердил отличие от явно заданных 30 px. Исправить fallback, не меняя отдельный датчик Fade с его значением 1000, добавить регрессию и проверить мазок. Штатная запись Krita обычно сохраняет атрибут; важность реальных старых пресетов ещё нужно проверить.

Закреплённая Krita регистрирует 16 датчиков ([реестр](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/libpaintop/KisDynamicSensorFactoryRegistry.cpp#L18)). Проверена матрица из 160 синтетических KPP: по одному датчику на Size, Opacity, Flow, Rotation, Scatter, Softness, Sharpness, Ratio, Mirror и Spacing. Результаты относятся к импорту; корректность исполнения каждого датчика ещё надо проверить мазками.

<!-- 872-130 777d79a244ac54fa4ab1665b60f231927bdee65c58c28260126c124889abe3a9 -->
- [ ] **В процессе — PressureIn:** root Pixel 231 поддерживает отдельный датчик для Size/Opacity/Flow в ограниченном scope; фиксируется максимум давления записанных запросов. Остальные настройки и области остаются ограничены; сравнение нативных событий и мазка открыто.

<!-- 872-131 8319aa7074be3da44f852711ccf55369ae202f77b1e29c8eadbd6e5a09f75c15 -->
- [ ] **В процессе — Rotation пера и Tangential Pressure:** root обычный Pixel 188 сохраняет эти входы для Size/Opacity/Flow/Rotation; другие настройки и scope ограничены. Реальные устройства и мазки ещё проверить.

<!-- 872-132 7c2ab3e4514f5ccaf4704a4f6916391ce003756937d19bb3edc9a8369780ede8 -->
- [ ] **Код готов — Perspective:** для Flow, Rotation, Scatter, Softness, Sharpness, Ratio, Mirror и Spacing выдаётся диагностика неподдерживаемого датчика. Size и Opacity импортируются; воспроизвести поведение Krita без перспективного помощника. Реализация самого помощника здесь не требуется.

<!-- 872-133 6978e0c4472337444954060cb13d3c593963352c84b98634960919a05ea97c2b -->
- [ ] **Не начато — парные и составные датчики:** из 120 пар для Size 81 синтетический KPP импортировался, 24 отклонены и 15 получили `unsupported`. Отклоняются многие пары вращения/tangential pressure с другими датчиками; все 15 пар с PressureIn отмечены неподдерживаемыми. Доделать сочетания и проверить оставшиеся параметры, режимы объединения и исполнение на мазках.


### Итоги и границы сверки исходников / Остальные динамические параметры Pixel

<!-- 872-134 5c14ee149b1fdc1fa4f00c1f4feb235ad0919b7cffd8dd01deac3afa9bda560a -->
- [ ] **Не начато — сила текстуры:** синтетические KPP с включённой текстурой и датчиками `pressurein` или `perspective` получают `unsupported`; 14 других одиночных датчиков в этой конфигурации импортируются. Проверить их реальное исполнение и сочетания.

<!-- 872-135 a1479c515d15773b9faba7206941b8766fa9128d1f596fc7596bc163496717a2 -->
- [x] **Сделано — проверка серого PNG:** Krita классифицирует непрозрачный полностью серый PNG как MASK, а не LIGHTNESSMAP ([исходник](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/libs/brush/kis_png_brush.cpp#L79)). При этом фабрика может применить явно сохранённый `brushApplication=2`, поэтому классификация PNG сама по себе не доказывает недопустимость такого KPP; его фактическое поведение нужно проверить отдельно. Цветной или полупрозрачный PNG с Lightness и нажимом в контрольных тестах импортируется без `unsupported`; визуальная сверка остаётся открытой.

<!-- 872-136 2aca2d8585f7a5309767783f17a808afcb1da2088cb1a75605d50c84a4d060ec -->
- [ ] **Не начато — частота аэрографа:** все 16 одиночных датчиков в базовых синтетических KPP импортировались без `unsupported`; проверить, что каждый реально влияет на частоту, а не только принимается, и дополнить составные случаи.


### Итоги и границы сверки исходников / Цветовая динамика Pixel

<!-- 872-137 f53533beb601d67b10474181eb222909f1dd73e06338e64f3aab92f002e8317e -->
- [ ] **В процессе — Hue:** `04104337f` поддерживает strength с одним pressure, `d8971ed05` добавляет speed/distance в ограниченном root Pixel без маски; 12 Python тестов до merge. Точность speed estimator, прочие датчики, native/GPU и replay остаются открыты.

<!-- 872-138 beaf2581d6e2a3d35da862638abf0d8f78e6b240ca6d00a14d965274397187ad -->
- [ ] **Не начато — Saturation и Value:** остаются unsupported/rejected комбинации с fade, drawing angle, tilt, pressure-in, perspective и датчиками пера.

<!-- 872-139 0efa5b301ae62122a971f8db88c1fd5e89a976beb3183792b8f06eb0f9879157 -->
- [ ] **Не начато — Darken и Mix:** для проверенного одиночного датчика pressure с силой 0,5 и 1 выставляется `unsupported`. Некоторые другие сочетания уже реализованы; обобщать результат на весь механизм нельзя.

<!-- 872-140 3f36daf13cb7f8e1f601d4bbe447b56516e7f83871e716738189e7ed202b44e8 -->
- [ ] **Не начато — сочетания цветовых параметров:** проверить совместное включение, текстуры и цветные наконечники; сравнить изменение цвета с Krita.


### Итоги и границы сверки исходников / Датчики остальных движков: проверка импорта

<!-- 872-141 10ea8f0b8419650d4c99888350168d8b167550dcc53fc3dfe7711c30969a8180 -->
- [ ] **Не начато — вращение пера и tangential pressure:** при активных настройках Size/Opacity/Rotation/Scatter/Mirror/Spacing отклоняются у Clone и Tangent Normal; Size отклоняется у Bristle, Deform, Spray и Sketch; Size/Rotation/Mirror отклоняются у Filter; Line width и Curves opacity отклоняются у Curve.

<!-- 872-142 c393271c1bb025c43b20711e4a27e5e8e21bc341bf15ec9374b91736c8de0664 -->
- [ ] **Не начато — PressureIn:** отклоняется или отмечается `unsupported` в проверенных настройках Clone, Tangent Normal, Hatching, Bristle, Curve и Deform.

<!-- 872-143 96c41424484cefa54ed691f5ea8f389bf511fe81280ea48d7c13a6a84679d579 -->
- [ ] **Не начато — Time:** отклоняется в проверенных настройках Clone, Tangent Normal, Curve, Deform, Bristle и Sketch; Size Hatching также отклонён.

<!-- 872-144 d63bf8dbbe98aecd4d6e1b4877fb5e28bcdbcdb2aac3af898e027f93cc34b41d -->
- [ ] **Не начато — Perspective:** в проверенных настройках Rotation/Scatter/Mirror/Spacing Clone и Tangent Normal, а также Angle/Crosshatching/Separation/Thickness Hatching отмечается `unsupported` или отклоняется.

Сверить каждую оставшуюся комбинацию с настройками соответствующего движка Krita и протестировать её исполнение: отсутствие предупреждения может означать неиспользуемое поле, а не реализацию.


### Итоги и границы сверки исходников / Подтверждённые ограничения допустимых диапазонов

<!-- 872-145 3d378f54befcf77d7f2888a8ea12e3cfc13af9aadeb9198c9077fd9dd2416d93 -->
- [ ] **В процессе — Particle:** интерфейс Krita допускает gravity −1..1 и scale X/Y −10..10 ([исходник](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/particle/KisParticleOpOptionWidget.cpp#L23)). Локальный main `d6454d01a` поддерживает scale 0..10 при gravity 0..1; source/code review проведён, тесты и native/GPU не запускались. Отрицательные значения и ограничение неустойчивой траектории границами холста остаются открыты.

<!-- 872-146 0de6248ce97a3c6c1d5386daaf17f12c68d001a090f73f04c5f8574059cad4ad -->
- [ ] **Код готов — Particle, граница итераций:** Ветка `agents/872-particle-iterations`; проверяется возможность исправления. основной виджет Krita ограничен 200, но [uniform-регулятор допускает 300](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/particle/kis_particle_paintop_settings.cpp#L193) и сохраняет значение. При `count=10` синтетический KPP с `iterations=200` импортируется, а с `201` отклоняется как выходящий за диапазон. Поддержать допустимые значения и проверить реальный пресет.

<!-- 872-147 5d4be4d2532ade8537dbe48835be8f088247ff226668c03bcc8ea9f305aac144 -->
- [ ] **Код готов — Particle без PaintOpAction:** [Krita выбирает Wash](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/particle/kis_particle_paintop_settings.cpp#L28), импортёр Grafetto использует дефолт `1` и создаёт дескриптор `directOver`. Независимое воспроизведение подтвердило: дескриптор без ключа совпадает с `PaintOpAction=1`, а при `PaintOpAction=2` получает `alphaDarken`; оба варианта импортируются без отказа. Сверить получающийся мазок и историю, затем согласовать поведение.
