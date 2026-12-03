# Сверка поддержки кистей Krita

Эталон и границы поддержки заданы в [krita-compatibility.md](krita-compatibility.md). [Исходный аудит](krita-source-audit-2026-11.md) хранит инвентаризацию 16 штатных движков, исторического Dyna и восьми общих механизмов. Ниже указаны пути исполнения и результаты характерных проверок. Ограничения каждого сравнения записаны рядом с его результатами.

## Загрузка ресурсов

| Путь | Поведение в закреплённой Krita | Grafetto |
| --- | --- | --- |
| Регистрация | Узор PAT и обычные изображения загружаются через KoPattern, SVG-градиент через KoStopGradient, GGR через KoSegmentGradient. [KisApplication](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/libs/ui/KisApplication.cpp) | [Матрица форматов и ограничений](krita-resource-format-matrix.md) |
| Узор | Загружаются форматы изображения Qt и формат GIMP PAT. Связанная текстура ищется по подписи из MD5, имени файла и имени ресурса. При неудаче читается встроенный узор, если он имеется. [KoPattern](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/libs/pigment/resources/KoPattern.cpp), [KisEmbeddedTextureData](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/libpaintop/KisEmbeddedTextureData.cpp) | `read_pattern` в [convert.py](../../scripts/brush-import/convert.py), `_embedded_kpp_resources` и `_pattern_bundle_resources` в [krita_import.py](../../scripts/brush-import/krita_import.py). Мазок с отсутствующим связанным узором сравнен с контрольной кистью без текстуры. |
| Градиент | SVG читает стопы и профили, GGR читает сегменты по заголовку GIMP Gradient. [KoStopGradient](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/libs/pigment/resources/KoStopGradient.cpp), [KoSegmentGradient](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/libs/pigment/resources/KoSegmentGradient.cpp) | `_linked_gradient`, `_svg_gradient_stops`, `_ggr_gradient_segments` и `canvas_gradient_palette` в [native_filter192.py](../../scripts/brush-import/native_filter192.py). Связанный Gradient Map и источник цвета Pixel используют свои входы и правила выборки. |
| Bundle и зависимости KPP | Хранилище читает версии, архив передаёт поток ресурса из каталога его типа соответствующему загрузчику, локатор догружает зависимости ресурса. [KisBundleStorage](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/libs/resources/KisBundleStorage.cpp), [KoResourceBundle](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/libs/resources/KoResourceBundle.cpp), [KisResourceLocator](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/libs/resources/KisResourceLocator.cpp) | `_link_bundle_resource_versions`, `_bundle_resources` и `register_krita_bundle` в [krita_import.py](../../scripts/brush-import/krita_import.py). Проверки манифеста, версий, MD5 и встроенных ресурсов перечислены в матрице форматов. |

## Движки и общие механизмы

| Область | Проверки исполнения |
| --- | --- |
| Pixel, наконечники, источники цвета и текстуры | [Мазки Pixel](krita-pixel-stroke-matrix.md) охватывают SVG, анимированный отпечаток, цветной PNG, ластик, градиент, случайные источники, рисунок холста, вращение и широкий шаг. Здесь же ссылки на проверки независимой маски и выбора кадров GIH. |
| Color Smudge, Bristle и MyPaint | [Color Smudge и Bristle](krita-smudge-bristle-strokes.md) охватывают выборку слоя, смешивание и удержание пера. [Короткий Color Smudge](krita-stroke-likeness.md) отдельно проверяет начало мазка. [MyPaint](mypaint-sampling257.md) охватывает пространственный шаг, нажим, наклон, smudge и ластик. |
| Clone, Deform и Filter | [Карта сравнений и регрессий](krita-regression-checks.md) указывает проверки снимка источника, деформации покрытия и фильтрации. [Версия и реестры](krita-compatibility.md) фиксируют загруженные фильтры и генераторы Halftone. |
| Round Marker, Spray, Sketch, Tangent Normal, Curve, Hatching, Particle, Grid, Experiment и Dyna | [Матрица мазков движков](krita-engine-stroke-matrix.md) описывает короткие, длинные, пересекающиеся и стационарные пробы. Для исторического Dyna указана отдельная версия исходников. |
| Композиция и цветовое пространство | [Lighten](krita-lighten-rgba8.md) и [Mix](krita-mix-rgba8.md) фиксируют результаты Wash и Build-up на RGBA8 и поведение идентификаторов HDR на этом холсте. [Реальные наборы](krita-rare-bundle-strokes.md) добавляют отдельные замеры редких режимов и приближений. |
| Датчики, кривые и тайминг | [Карта общих опций](krita-source-audit-2026-11.md#общие-опции-по-пути-исполнения) связывает параметры с потребителями. [Карта таймера](../../scripts/brush-import/NATIVE_TIMING195.md) описывает роли таймера в движках. Физические входы и совместное воспроизведение отслеживаются отдельной строкой #872. |

## Проверки отдельных путей мазка

| Отличающийся путь исполнения | Характерная проба |
| --- | --- |
| Независимая маска | Основной отпечаток с дочерней процедурной и растровой маской, включая GIH, собственный шаг и текстуру. [Мазки Pixel и связанные сравнения](krita-pixel-stroke-matrix.md) |
| Накопление и чтение предыдущего отпечатка | Сравнения Mix и Lighten используют Wash и Build-up. Случайный источник цвета Pixel отдельно проверен после нескольких последовательных Wash-отпечатков. [Mix](krita-mix-rgba8.md), [Lighten](krita-lighten-rgba8.md), [Pixel](krita-pixel-stroke-matrix.md) |
| Аэрограф и неподвижное перо | Удержание Color Smudge и Bristle с таймером оставляет след в обеих программах, контрольные пресеты без таймера сохраняют область удержания. Другие роли таймера зафиксированы в карте исполнения. [Мазки](krita-smudge-bristle-strokes.md), [таймер](../../scripts/brush-import/NATIVE_TIMING195.md) |
| Связанный ресурс и его отсутствие | Pixel с отсутствующим именем узора или отсутствующим файлом даёт тот же мазок, что контроль без текстуры, в каждой программе. [Матрица ресурсов](krita-resource-format-matrix.md) |
| Чтение слоя и общей проекции | Color Smudge проверен на нижнем слое, Clone сравнен с заданным смещением цветного источника, Filter и Deform проверены на исходных пикселях. Заморозку порядка, геометрию и прозрачные области проекции дополнительно проверяют `index.cloneHealing152.test.ts`, `index.cloneReset213.test.ts` и `CanvasProjectionSampler.referenceGeometry.test.ts`. [Сравнения и регрессии](krita-regression-checks.md) |

Парные мазки измеряют конкретные входы. Зафиксированные расхождения включают покрытие широкого шага Pixel, переходы Deform Swirl и совместимость Qt SVG. Сравнение теней LayerStyle и корня изоляции в сочетании с чтением общей проекции остаётся за пределами этих замеров.
