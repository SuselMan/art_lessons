# Черновик чек-листа #872 — часть 5/8


### Итоги и границы сверки исходников / Подтверждённые ограничения допустимых диапазонов

<!-- 872-148 fe50348b1a14249e804332ffed8737b5c6fdd631455f3089435c8c2a09429992 -->
- [ ] **Не начато — Particle count × iterations:** Krita позволяет до 500 частиц и 200 итераций ([исходник](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/particle/KisParticleOpOptionWidget.cpp#L35)); Grafetto отклоняет уже 100 × 200 из-за лимита 16 384 точек, хотя 80 × 200 импортируется. Поддержать допустимые значения с управляемой нагрузкой и без потери точек.

<!-- 872-149 db018ac2ed4b0363d6ed7d50e5fac63d7a8d7502fb4b36458b94ba6b7b7de2f3 -->
- [ ] **В процессе — Bristle:** Krita допускает random и scale от −10 до 10 ([исходник](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/hairy/KisHairyBristleOptionWidget.cpp#L26)); Локальный `5557d6ebd` сохраняет signed random в −100..100 через импорт, validators и replay; GUI −10..10 покрыт, source-review Kimi. Signed scale при ink не реализован; тесты, native и GPU не запускались.

<!-- 872-150 e253397a99be23feffba32b4d0c35c64a93cd6ea186f971d247246725940b960 -->
- [ ] **В процессе — Bristle density 0%:** локально `432453002`: пустая популяция в ordinary Build-up без ink/erase/mask/timer; приближение из-за возможного random=0 в Krita ([источник](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/hairy/KisHairyBristleOptionWidget.cpp#L35)). 0,01% и воспроизводимость остаются открыты; тесты не запускались.

<!-- 872-151 785795140596655f01c7556da4d737fa9fccb4581809c3ae473caebd92f4c749 -->
- [ ] **Код готов — Deform aspect:** Krita допускает 0,01–2 ([исходник](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/deform/KisBrushSizeOptionWidget.cpp#L28)); локальный main `91b53201a` поддерживает диапазон, `7e091db6b` исправляет статический поворот в градусах по source. `c4c39bec1..64fc8aa7f`: dynamic Rotation для одного pressure sensor или checked/useCurve=false; другие checked комбинации явно отклоняются. Тесты, canvasRotation/mirror, малый радиус и native/GPU не проверены.

<!-- 872-152 bd70975b341e5e6821ab1fcf3c1bc08258317e99b0869df877b37075803df946 -->
- [ ] **Не начато — Spray нулевые параметры:** Krita допускает aspect=0 и scale=0 ([исходник](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/spray/KisSprayOpOptionWidget.cpp#L35)); Grafetto отклоняет оба значения, хотя 0,01 импортируется. Проверить штатное поведение нуля и воспроизвести его без ошибок.

<!-- 872-153 1094a5b3c34f8cfa5fdcfaf1e0b1d4b11ae91856f0a8cfbc32057b10f82cbba8 -->
- [ ] **Код готов — Spray jitter:** Krita допускает jitter до 5 ([исходник](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/spray/KisSprayOpOptionWidget.cpp#L50)); при включённом jitter Grafetto принимает 4 и отклоняет 5. Расширить диапазон и проверить размещение частиц.

<!-- 872-154 d433bea9b64cd82755069a8c84c8fb6e7907f2d3e38076ca6c58143be1163149 -->
- [ ] **Код готов — Curve history:** Krita допускает 2–300 ([исходник](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/curvebrush/KisCurveOpOptionWidget.cpp#L26)); Локальный `d907aa38a` поддерживает 2–300; source/code review. Длинные мазки, replay, GPU и тесты не проверены.

<!-- 872-155 faa7ff8827e661cd5c86d41baf9153ccccec6320f8c2f419a3ed69db94cbe3a0 -->
- [ ] **Не начато — Grid division:** Krita допускает 0–25 ([исходник](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/gridbrush/KisGridOpOptionWidget.cpp#L60)); Grafetto принимает 16 и отклоняет 17 и 25. Реализовать допустимый диапазон без переполнения и неконтролируемой нагрузки.

Все примеры воспроизведены синтетическими KPP с контрольными допустимыми значениями на `350a5d33f`.


### Итоги и границы сверки исходников / Подтверждённое игнорирование Wash

<!-- 872-156 842d3d5fea917ee999b38d3bd1afea6ffd015b4450a19b30b5ba8386ef496762 -->
- [ ] **Не начато — Curve / Wash:** при `PaintOpAction=2` Krita выбирает неинкрементальный режим ([исходник](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/curvebrush/kis_curve_paintop_settings.cpp#L50)); синтетический KPP Grafetto импортирует как `directOver` без `unsupported`, как и BuildUp. У Curve отсутствие `PaintOpAction` также означает Wash в закреплённой Krita, так как значение по умолчанию — 2; проверить этот случай отдельно. Реализовать соответствующее накопление и проверить пересечения мазка с Krita.

<!-- 872-157 9d4b86b6d0fd9fff656a7735d63a7a2acf7e39581ecc47a23861f34eef2da58c -->
- [ ] **В процессе — Hatching / Wash:** базовые настройки Krita выбирают режим по `PaintOpAction` ([исходник](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/libpaintop/kis_brush_based_paintop_settings.cpp#L68)); Локальный main реализует ограниченный Wash223 для обычного root без текстуры и маски; прочие области отклоняются. Сверить накопление, replay и мазок с Krita.

<!-- 872-158 1274147d0d296ff7b0dee049ad4be5569e1b7f0b1ef77ced2f0c358ad8215553 -->
- [ ] **Не начато — Color Smudge / сохранённый Wash:** Color Smudge наследует проверку `PaintOpAction` от `KisBrushBasedPaintOpSettings`; в базовых синтетических KPP Grafetto импортирует значения 1 и 2 с одинаковым `rendering.mode=buildUp` без `unsupported`. Проверить происхождение таких KPP и реальное поведение закреплённой Krita; если режим применяется, сохранить его при импорте. В текущей панели Color Smudge отдельный переключатель Painting Mode не найден, поэтому случай нельзя считать доказанным типичным пользовательским сценарием.

<!-- 872-159 8f35573ea104fab70d2764626ecfa4b4cfd4e09a53bd21e923f451316b0ad480 -->
- [ ] **Не начато — Clone / косвенное COPY:** Krita всегда использует неинкрементальное рисование и `COMPOSITE_COPY` ([исходник](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/defaultpaintops/duplicate/kis_duplicateop_settings.cpp#L38)); Grafetto описывает свой Clone как `directOver`/NORMAL OVER. Сравнить повторные отпечатки, прозрачные источники и края с Krita; исправить выявленные расхождения, не объявляя их заранее доказанным дефектом без эталонного мазка.

<!-- 872-160 43d81a3a1602d97d5f2a8b231f045243f0aba620d0c81e3e5b219fd3618ce4b7 -->
- [ ] **В процессе — Bristle / Wash:** Wash135/203 реализован для ограниченного root no-ink AA с additive/compositing; остальные режимы требуют расширения и сверки с Krita.


### Итоги и границы сверки исходников / Подтверждённый неверный ластик

<!-- 872-161 2ac23a31bee05b4d849cafde08549c6bfba3cabb531f45bb6f99ffd262d21a54 -->
- [ ] **В процессе — `EraserMode=true`:** Krita сохраняет флаг кнопки ластика и возвращает `COMPOSITE_ERASE`, когда он включён ([исходник](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/libs/image/brushengine/kis_paintop_settings.cpp#L421)). Локальные `59f944d32/a88c18d45` поддерживают canonical bool в Qt-типах для root Pixel, приоритет над CompositeOp и auto-invert текстуры. Mask/timer, нестандартные bool, native/GPU, тесты, Undo/Redo и replay остаются открыты.

<!-- 872-162 13ccbb51d6c13786e80bf0c2d60781c911b8f0c867a428111a6af5643e593d36 -->
- [ ] **В процессе — тот же флаг в остальных движках:** Локально: Curve `f4ca4a434` (ordinary root, приоритет над composite); Bristle `2e6c985c5` (Build-up без ink); Hatching `6f436cb29` (Build-up); Color Smudge `519050c55` (ordinary root); Tangent `01c857594` (явный Build-up без текстуры). Mask/timer отклоняются; тесты не запускались. У Spray и Sketch флаг попадает в `behavior.erase`; у Filter без таймера используется `filter.composite=erase`; с `PaintOpSettings/isAirbrushing=true` и `Filter/smudgeMode=true` синтетический KPP отклоняется `Filter requires COPY compositing`, применимость таймера к Filter в Krita ещё нужно подтвердить; у MyPaint — собственный признак erase. Round Marker, Grid, Particle, Experiment, Deform, Clone и legacy Dyna отклоняются; Grid Qt bool fail-closed локально `353fc23bb`, тесты не запускались. Проверить и исправить каждое семейство, включая ожидаемые в Krita сочетания.


### Итоги и границы сверки исходников / Подтверждённая потеря текстуры Clone

<!-- 872-163 a22006100f2c5a26aefc5254339bcbc09bcd6490281c8b4dd2bc9f3390768a9b -->
- [ ] **В процессе — Texture в Clone:** [панель Clone в Krita](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/defaultpaintops/duplicate/kis_duplicateop_settings_widget.cpp#L40) позволяет включить Texture и её Strength; наследуемый [кеш отпечатков подключает Texture](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/libpaintop/kis_brush_based_paintop.cpp#L107), а [Clone использует кеш](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/defaultpaintops/duplicate/kis_duplicateop.cpp#L121). Локальный main сохраняет ограниченную скалярную текстуру и Strength в Clone218–221, включая отдельные Reset/Healing пути; вне поддержанного scope явно отклоняет либо предупреждает. Сверить копирование, Healing, ресурс, replay и мазки с Krita.


### Итоги и границы сверки исходников / Подтверждённая потеря текстуры Hatching

<!-- 872-164 88973118a496c6b094c38ac6b69772687e71dd5306324deb0c4e39a7745b80d5 -->
- [ ] **В процессе — Texture в Hatching:** Krita подключает обработку текстуры к кешу отпечатков в [базовом paintop](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/libpaintop/kis_brush_based_paintop.cpp#L107), а Hatching [использует этот кеш](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/hatching/kis_hatching_paintop.cpp#L99). Локальный main сохраняет scalar texture и Strength для ограниченного Build-up; режимы 2/3 по source переходят в Subtract, расширенные 4–11 имеют scope 222. Wash с текстурой и auto-invert отвергаются; стили, native и replay остаются открыты.

<!-- 872-165 d8c338d2c4fc936b1a14d00d5fe45a2fbf1491973bb7b644869aa5337c5ce1f1 -->
- [x] **Сделано — начальное состояние чернил Bristle:** в [Krita начальное значение inkAmount равно нулю](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/hairy/bristle.h#L99); Grafetto использует то же значение. Обе реализации сначала применяют текущее значение к образцу и затем обновляют его. Это сверка одного параметра, а не подтверждение визуального совпадения всего мазка.

<!-- 872-166 38b40feebb0739186e1e3190e50fb9e89835303fd21e0b8e39328040877cb647 -->
- [x] **Сделано — частичная сверка Hatching и Sketch:** отсутствие `PressureThickness` в Hatching означает постоянную толщину и в Krita, и в импортёре Grafetto, однако множители толщины по коду различаются (см. открытый пункт ниже); у Sketch значение `magnetify` по умолчанию и геометрия концов линии для обоих режимов совпадают по исходникам. Другие параметры и визуальное сходство этих движков требуют отдельной проверки.


### Итоги и границы сверки исходников / Ресурсы узоров

<!-- 872-167 5be5e35efe9e11d37f3b468cdd4369fc094d66cb915b7e5f94f5f0241e7176df -->
- [ ] **Код готов — BMP/TIFF как ресурс узора:** `9e5a6bcb0` и последующие исправления индексируют BMP/TIF/TIFF в patterns bundle, сохраняют разрешённый формат и checksum; 12 адресных Python тестов прошли на локальном main, включая сравнение с PNG и portable. Создание и выбор пресетов в Krita, native/GPU мазок и реальные ресурсы остаются непроверенными.

<!-- 872-168 7213a4bfa5053933692a7077a72a2776490cfd46f6df26eeba9448464c6f76f3 -->
- [ ] **Код готов — PAT с двумя каналами:** pinned [KoPattern](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/libs/pigment/resources/KoPattern.cpp#L152-L165) использует первый байт пары для gray и alpha. `5b89a899f` реализует чтение; `3f55ea3da` добавляет синтетическое сравнение KPP-текстуры с эквивалентным PNG и portable roundtrip. До merge прошли 3 Python теста по сообщению автора; независимо не повторялись. Реальный `Krita_3_Default_Resources.bundle:patterns/Canvas_covered.pat` (128×128) декодирован побайтно согласно KoPattern; native/GPU мазок не проверен.


### Итоги и границы сверки исходников / Подтверждённая потеря источника цвета Pixel

<!-- 872-169 95264cac1b26412c3488b939045bf0c65e6ee7c676e23c36699a6ee724caa29e -->
- [ ] **Не начато — Gradient:** сохранить выбранный источник градиента и динамику Mix; проверить мазок и replay. В Grafetto уже есть записываемый носитель данных градиента для других сценариев, но импорт `ColorSource/Type=gradient` к нему не подключён и сам по себе не выдаёт предупреждение.

<!-- 872-170 58f27e9563cd55cf87a9acbe8c8fdf2dbd6a221e2bf801684ae7115577f53b9c -->
- [ ] **Не начато — Uniform Random и Total Random:** реализовать независимые алгоритмы: в Krita [Uniform Random выбирает цвет для отпечатка](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/libpaintop/kis_color_source.cpp#L139), а [Total Random — для каждого пикселя](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/libpaintop/kis_color_source.cpp#L163). Сохранить случайность для совпадения участников и проверить мазки.

<!-- 872-171 62fadfa040b085da77c9e1c24c986fa77b59c7cf68de55e6be18530636e4df74 -->
- [ ] **Не начато — Pattern и Locked Pattern:** захватывать используемый узор и соблюдать разные системы координат; проверить перенос ресурса и историю.

<!-- 872-172 90c91c6e82c99ce5993760b157088f948a6f39f28c2d5fffdadda6474e91d73c -->
- [ ] **В процессе — диагностика:** локальная ветка до `8a22141d3` добавляет предупреждения и прошла профильные тесты и ревью; нужна интеграция и проверка маскирующей кисти. Сами источники до реализации не считать поддержанными.


### Итоги и границы сверки исходников / Подтверждённое неверное значение по умолчанию Spray

<!-- 872-173 b051d73f76db8a22b6091e9a56791a8a9f0dc97ddf780d0b50bc301d371dcf19 -->
- [ ] **В процессе — `ColorOption/colorPerParticle`:** если поле отсутствует, Krita выбирает `false` ([исходник](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/libpaintop/KisColorOptionData.cpp#L21)), а Grafetto без предупреждения ставит `true`. Синтетический KPP с явно записанным `false` сохраняет противоположное поведение. Локальный main `832563022` исправляет default на false по pinned KisColorOptionData.cpp:18; явные значения сохранены. Новые тесты и нативное сравнение не запускались; проверить разброс цвета для частиц.


### Итоги и границы сверки исходников / Подтверждённые неверные значения по умолчанию Deform

<!-- 872-174 a35af0ef2d7f6edadc5533f921a9ad6e7ad1686a480edc258fac562e8aff1710 -->
- [ ] **Код готов — отсутствующие параметры Deform:** Ветка `agents/872-krita-deform-defaults`, коммит `fb709f415`: исправление проверено независимым ревью и 10 профильными тестами, в локальном main. при отсутствии полей Krita читает diameter=20, spacing=0,3 и deformAmount=0,2 ([размер и шаг](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/deform/KisBrushSizeOptionData.cpp#L22), [сила](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/deform/KisDeformOptionData.cpp#L20)). Grafetto без предупреждения выбирает diameter=80, spacing=0,15 и amount=0,05. Синтетический KPP с явно записанными значениями Krita даёт другой размер, шаг и силу. Согласовать дефолты, сохранить совместимость ранее записанных мазков и добавить регрессию.


### Итоги и границы сверки исходников / Выравнивание пиксельного контура

<!-- 872-175 859afad4a47a713c44ebd64763275a521621fb30a3de41aae3c4a57df6375e23 -->
- [ ] **Не начато — статический и процедурный наконечник:** при активных `PressureSharpness=true`, `Sharpness/alignoutline=true` и `SharpnessUseCurve=false` синтетические Pixel KPP с автонаконечником и PNG, с текстурой и без, импортируются с `unsupported: maskThresholdAlignment`. Ранее реализованный путь 211 покрывает ограниченное сочетание GIH, но не эти четыре случая. Поддержать допустимые настройки и сравнить положение отпечатков с Krita.


### Итоги и границы сверки исходников / Подтверждённая потеря размера дополнительной маски

<!-- 872-176 db27e7828f8af28e61cfb39534d644dc08d69ea473c789b5d37f27640faa1d4e -->
- [ ] **Не начато — `MaskingBrush/MasterSizeCoeff`:** Krita умножает размер основной кисти на коэффициент и ограничивает итоговый размер настройки кисти, а не коэффициент ([исходник](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/libpaintop/KisMaskingBrushOptionProperties.cpp#L39)). Grafetto без предупреждения ограничивает коэффициент диапазоном 0,01–8: синтетические KPP с 0,001 и 0,01 дают одинаковый размер, как и с 8 и 10. Поддержать допустимые пропорции, предел итогового размера и проверку совместного рисования.


### Итоги и границы сверки исходников / Подтверждённое ограничение Scatter без предупреждения

<!-- 872-177 697a0f0791b24ff473dabfe49ad84ab56968a5ab8ecc0da7e71770099cf0b909 -->
- [ ] **Код готов — одиночный датчик Scatter при силе 4–5:** Krita допускает силу до 5 ([исходник](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/libpaintop/KisScatterOptionData.cpp#L29)). В синтетических KPP Pixel, Color Smudge и Tangent Normal с активным нажимом Grafetto и для значения 4, и для 5 сохраняет `scatter.radius=4` без `unsupported`. Ранее добавленный механизм 148 работает для других сочетаний и не закрывает этот простой случай. Сохранить полный диапазон, проверить координаты и replay.


### Итоги и границы сверки исходников / Подтверждённая незаметная потеря формы

<!-- 872-178 6685a5029a0a18788a8c29ac7ac5c3fe78735cbe107c3301e4743db14a732689 -->
- [ ] **В процессе — соотношение сторон 0,01–0,06:** `42aefca3e` сохраняет ratio 0,01..<0,0625 для ограниченного root Pixel standard auto-mask, защищает scope и пропускает тонкие отпечатки. До доработки прошли 39 Python и 69 Vitest; после неё 37 Vitest двух файлов и 3 painter (по сообщению автора). Native/GPU pixels, точный минимальный размер и replay не подтверждены; остальные движки/настройки остаются открытыми.


### Итоги и границы сверки исходников / Процедурные отпечатки Pixel: проверка сочетаний

<!-- 872-179 3976a3b7a6d49f2aca9b28f0e09c73450047f49d3018d739f456db60a982caf7 -->
- [ ] **Не начато — soft круг:** сочетания сглаживания с активной динамикой мягкости, а также сглаживание + 5 лучей + случайность/плотность.

<!-- 872-180 8ea08af363a942f93911f00fbfd4d6f4e0617a6d1df6bbfb2ca7e66d7dff7765 -->
- [ ] **Не начато — soft и gauss прямоугольник:** сочетание 5 лучей со случайностью/плотностью, с динамической мягкостью и сглаживанием либо без них.

<!-- 872-181 4157fde5eddc3e0482c956ce0348b26951cac969bddf6681eb4e3d33e95d0562 -->
- [ ] **Не начато — качество всех трёх генераторов:** сравнить маски, края и динамику по образцам Krita, включая комбинации, которые уже проходят импорт.


### Итоги и границы сверки исходников / MyPaint в Krita Bundle

<!-- 872-182 bc0f171f1866166f09ca91e7056b619f0297d9c2eaeb42e15896744b8900622a -->
- [ ] **В процессе — матрица MyPaint:** составленные карты 64 настроек и 18 входов libmypaint проверить по фактическому поведению и с версией библиотеки в закреплённой Krita, импортом и runtime Grafetto, включая диапазоны, постоянные параметры, кривые и отличие поверхности Krita. Разовым скриптом без записи подтверждено совпадение всех 64 настроек и 18 входов между генерацией из закреплённых исходников, JSON и TypeScript, а также хешей всех 48 исходных файлов и готового WASM; локальная компиляция закреплённых исходников emcc 3.1.6 дополнительно воспроизвела поставляемый WASM побайтно; поведение каждого параметра этим не доказано. Прошли 13 Python-тестов и 9 тестов реального WASM-рендера относительно эталонов Grafetto, не Krita; один тест превысил стандартные 5 секунд и прошёл с тайм-аутом 20 секунд. Составлены перечни всех 64 настроек и всех 18 входов Grafetto и их пути в libmypaint: настройки и кривые проходят проверку схемы и передаются в ядро, но opacity, размер и цвет дополнительно изменяются в runtime; часть входов вычисляется внутри ядра, а legacy API фиксирует параметры вида и вращение пера. Для рецепта nightly Flatpak закреплённой Krita независимо подтверждён libmypaint 1.6.1 — тот же upstream-коммит, что у Grafetto; другие сборки могут использовать иную библиотеку, а патчи, поверхность и бинарное поведение не сверены. Трассировка размера не доказала потерю динамики: mappings передаются отдельно от базового радиуса. Проверить изменение размера во время штриха, нижний предел радиуса, LOD, отключение давления, начальное событие, ограничения и реальное влияние каждого входа и параметра. Уточнить поведение версии 55 и 156: флаг krita-legacy-v1 выставляется не для каждого KPP, а JSON Krita загружается целиком, поэтому число датчиков редактора не доказывает ограничение входного файла. По двум независимым чтениям устаревшие поля hardness/opacity/diameter не определяют рендер в закреплённой Krita, а paint_mode в legacy-пути игнорируется библиотекой; ревизию библиотеки Krita и результат мазков ещё подтвердить.

<!-- 872-183 b52aae60ffe8089c5f4a03e9424a118b3c0b7f14577fd025751ced01174b70c9 -->
- [ ] **Код готов — `.myb` с `paint_mode`:** Krita регистрирует загрузчик MyPaint-пресетов ([исходник](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/mypaint/MyPaintPaintOpPlugin.cpp#L31)). Один и тот же синтетический JSON с `paint_mode` импортируется внутри KPP как Krita legacy, но отклоняется внутри `.bundle` как `.myb` с `Unsupported MyPaint mode`. По исходникам при корректном manifest и загруженном плагине Krita передаёт raw JSON через MyPaint loader и использует свою legacy surface; Grafetto в bundle использует путь standalone. Синтетический JSON с paint_mode=1 в bundle отклонён Grafetto, тот же JSON внутри KPP принят. Запуск примера в Krita и сценарий отсутствующего preview ещё не проверены. Локальная ветка `391eaa859` применяет политику Krita к JSON внутри bundle, включая paint_mode и lock_alpha; standalone остаётся без изменений. Независимое ревью и 22 профильных теста пройдены. Нужны интеграция и сверка реального мазка; EraserMode и полная поверхность остаются отдельными открытыми задачами.


### Итоги и границы сверки исходников / KPP с ресурсом ABR

<!-- 872-184 aba5cb33c3df499b9a7f77cd9b579d82c0d064f7713557847e5a9b1d5df11ece -->
- [ ] **В процессе — `abr_brush` внутри KPP/Bundle:** `5d54a580d` разрешает ограниченный Krita v6 8-bit sample по имени коллекции и исходному ordinal для KPP/bundle; при checksum/resource linkage явно отказывает без доказанной Qt PNG identity. `2d607c30a` допускает хвостовые байты и отклоняет отрицательную signed длину RLE; 10 Python тестов до merge. Реальные samples 1/2/10/20 набора `20 Watercolor  Brushes.abr` декодированы, но все 20 превышают лимит 2048 для KPP; Для sample 1 Qt5 RGB32 PNG и Pillow PNG дали разные MD5; native Krita PNG/MD5, регистр имён, GPU и replay не проверены.


### Итоги и границы сверки исходников / Точность отпечатка Krita

<!-- 872-185 4447b4c168bff7a57b36f3cc2ac6032d88202527882312fc5fb7fe18164b6391 -->
- [ ] **Не начато — уровни precision:** Krita сохраняет уровни 1–5 и автопереключение, меняя округление и повторное использование отпечатков ([описание уровней](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/libpaintop/kis_brush_selection_widget.cpp#L38), [применение](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/libpaintop/kis_dab_cache_base.cpp#L274)). Импортёр явно эти поля не обрабатывает. Проверить на образцах Krita, влияют ли уровни на заметное поведение мазка; при необходимости реализовать, сохраняя быстродействие и воспроизводимость.
