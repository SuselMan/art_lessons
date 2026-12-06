# Clone Flow (#872)

Krita `KisDuplicateOp::paintAt` применяет Size, Opacity и Rotation, но не
создаёт Flow option. Для новых импортов приватный Pixel bridge исключает
скопированные параметры Flow до разбора, сохраняя исходные KPP и их identity.
Это относится и к Clone projection/healing/reset. Существующие дескрипторы
не переписываются. Python-проверки импорта и portable отложены; реальный мазок
не сравнивался.

Krita Clone также не создаёт Scatter option, поэтому его скопированные поля
не влияют на новые импорты и не блокируют Healing. В отличие от Scatter,
Texture применяется базовым dab cache Krita; поддержанные варианты сохранены
в Grafetto, неподдержанные варианты получают явную диагностику.

Обычный корневой Clone с неанимированным наконечником и альфа-
текстурой Multiply или Subtract использует версию 218. Как в Krita, текстура
применяется к маске до смешивания исходных пикселей: существующий stamp shader
формирует coverage, затем CloneBrushPass использует её как альфу источника.
Pattern предварительно загружается и удерживается через штатный ресурсный путь.
Анимация и остальные режимы текстуры в этой версии исключены. Порядок shader/Clone и ресурс проверены на
MockGL; физический GPU и нативный пиксельный результат не проверены. Python
KPP/portable тест отложен.

Сила Texture может зависеть от датчиков: Krita вычисляет Strength перед
применением маски, Grafetto передаёт strength × grainDepth в stamp shader.
Комбинированные датчики используют существующее ограничение после умножения
константы; скорость, случайность и U8-округление не заявлены побайтово.

Clone с захваченной видимой проекцией и такой же Texture использует версию
219. Канонический источник BEGIN остаётся неизменным; перед композицией Clone
получает текстурированную coverage. MockGL проверяет shader, загрузку ресурса,
передачу coverage и того же захваченного источника. Сравнение реального GPU
с Krita и Python KPP/portable тест отложены.

Reset Source Point с этой же текстурой использует версию 220 и выбирает новый
source offset на каждый жест, как версия 213. Тест движка проверяет реальные
снимки двух жестов и сохранение источника; KPP/portable Python-тест отложен.

Healing с локальным или projection источником и scalar Texture использует
версию 221. Как в Krita, сначала выполняется одна коррекция всего прямоугольника,
после чего к результату применяется текстурированная coverage. MockGL проверяет
порядок solve → coverage → composite и сохранение маски. Python KPP/portable
проверка и сравнение нативного GPU-результата остаются открытыми.

Для Clone доступны и остальные восемь реализованных скалярных alpha-операций:
Darken, Overlay, Linear Dodge/Burn, Color Dodge/Burn и два Photoshop Hard Mix.
Они используют подготовленный stampEffects shader до обычной Clone-композиции;
MockGL проверил все восемь кодов и отдельно несколько режимов Healing. Нативное
U8-округление и пиксельное сравнение с Krita пока не подтверждены.

Clone не передаёт базовому Krita dab cache флаги Lightness/Gradient. Поэтому
сохранённые режимы Texture 2 и 3 Krita переводит в Subtract до обработки
паттерна; новый импорт делает то же и сохраняет исходный KPP как identity.
Python-проверка PNG с альфой и QVariant-bytearray отложена.

Для нового импорта обычного Clone флаги Texture читаются по QVariant::toBool,
а целочисленные offset/cutoff/mode — по QVariant::toInt, включая QByteArray.
AutoInvertOnErase не меняет текстуру normal OVER: Krita включает инверсию
только при эффективном erase, который этот Clone scope не поддерживает.
Нормализация выполняется в приватной копии; исходный KPP и identity сохранены.
Python-проверки разных кодировок отложены.

DuplicateOp создаёт `KisDabShape(scale, 1, rotation)`, передаёт в fetchDab
softness=1 и вызывает `effectiveSpacing(scale)` без динамической Spacing option;
Sharpness postprocessing он не подключает. Скопированные Pixel-настройки Ratio,
Softness, Sharpness и динамической Spacing поэтому исключаются из приватного
моста новых Clone-импортов. Базовая форма и spacing brush_definition сохраняются.
Проверка KPP четырёх вариантов источника отложена вместе с Python-тестами.

Пять флагов DuplicateOp (Healing, MoveSourcePoint, ResetSourcePoint,
CloneFromProjection и CorrectPerspective) читаются через QVariant::toBool,
включая сохранённые QByteArray. Незаданный MoveSourcePoint остаётся true,
остальные по умолчанию false. Указанный CorrectPerspective Krita игнорирует;
новые импорты сохраняют это поведение и исходную идентичность KPP. Проверки
множества Qt-кодировок добавлены, но Python-тесты пока отложены.

Size, Opacity, Rotation и унаследованный Mirror читают флаги и режимы датчиков
через Qt QVariant; новый импорт нормализует QString/QByteArray в приватном
мосте, не меняя исходный KPP. Текущие Python-проверки этих кодировок отложены.
