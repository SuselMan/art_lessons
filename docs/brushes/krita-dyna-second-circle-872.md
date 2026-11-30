# Шаг #872: второй круг кисти Dyna (исторический движок Krita 3.x)

Ветка `agents/872-dyna-resume`. Шаг посвящён только параметру
`Dyna/useTwoCircles` (в нативных пресетах Krita 3.x ключ записан с опечаткой как
`Dyna/useTwoCirles`). Другие механизмы не менялись.

## Источник (прочитан)

Срез `KDE/krita`, тег `v3.1.0`, прочитан через `gh api`:

- `plugins/paintops/dynadraw/dyna_brush.cpp` — `DynaBrush::drawSegment`,
  единственное место, где читается `m_properties->useTwoCircles`;
- `plugins/paintops/dynadraw/dyna_brush.h` — `KisDynaProperties`;
- `plugins/paintops/dynadraw/kis_dynaop_option.h` — константы ключей и
  `DynaOption::readOptionSettingImpl`;
- `plugins/paintops/dynadraw/kis_dynaop_option.cpp` — UI и запись настроек;
- `plugins/paintops/dynadraw/filter.h`, `filter.cpp` — `DynaFilter`
  (единственный фильтр-тело).

Ключ в исходнике: `const QString DYNA_USE_TWO_CIRCLES = "Dyna/useTwoCirles";`
(`kis_dynaop_option.h`) — отсюда опечатка в нативных пресетах.

## Семантика второго круга по исходнику

`dyna_brush.cpp`, `DynaBrush::drawSegment`, ветка `action == 0`:

```cpp
qreal screenX = m_cursorFilter.velocityX() * m_canvasWidth;
qreal screenY = m_cursorFilter.velocityY() * m_canvasHeight;
qreal speed = sqrt(screenX * screenX + screenY * screenY);
speed = qBound(qreal(0.0), speed, qreal(m_properties->diameter));

drawCircle(painter, prev.x(), prev.y(), m_properties->diameter * 0.5 + speed, m_properties->diameter + speed);
if (m_properties->useTwoCircles) {
    drawCircle(painter, now.x(), now.y(), m_properties->diameter * 0.5 + speed, m_properties->diameter + speed);
}
```

Отсюда однозначно следует:

1. **Второго тела нет.** `DynaFilter` в `filter.h` один на весь мазок; флаг не
   добавляет ни второй фильтр, ни вторую скорость, ни вторую массу. Прежние
   вопросы шага («сколько независимых тел», «делится ли диаметр») сняты:
   тело ровно одно, диаметр общий.
2. **Что делает флаг.** Без флага на каждом шаге рисуется круг в `prev`
   (предыдущая отфильтрованная позиция). С флагом рисуется **ещё один** круг —
   в `now` (текущая отфильтрованная позиция). То есть второй круг это «смаз»
   на шаг вперёд, а не второе независимое тело.
3. **Геометрия у обоих кругов одинаковая:** тот же радиус
   `diameter * 0.5 + speed` и то же число сторон `diameter + speed`. Второй
   круг — тот же многоугольник, сдвинутый в `now`.
4. **`speed`** — модуль скорости фильтра в экранных пикселях, ограниченный
   сверху `diameter` (`qBound`).
5. **Флаг действует только в `action == 0`.** Для `action` 1 (quad), 2 (wire),
   3 (lines) флаг не читается вовсе. Импортёр и раньше отказывал для этих
   действий; отказ остаётся, но с другой формулировкой причины.

Итог: семантика второго круга полностью определена исходником, догадками
заменять нечего.

## Что сделано в этом шаге

### Контракт (`packages/shared/src/brushDyna.ts`)

`BrushDyna` стал объединением:

- `BrushDynaSingle` — `version:1`, поля `mass`, `drag`, `diameter`
  (прежний одиночный круг; вывод каталога не меняется);
- `BrushDynaPair` — `version:2`, те же поля плюс `twoCircles:boolean`.

`hasDyna210Scope` принимает ровно две формы `dyna`: версию 1 без лишних
ключей и версию 2 с булевым `twoCircles`. Всё остальное по-прежнему
отвергается: `circles`, `secondCircle`, `useTwoCircles`, неизвестные версии,
`twoCircles` в версии 1.

### Рантайм (`apps/web/src/engine/src/presets/brushDyna.ts`)

`dynaStamps` при `dyna.version === 2 && dyna.twoCircles` возвращает два
отпечатка на шаг: первый круг в `prev` (как и раньше), второй — той же
геометрии в `now`. Состояние фильтра не меняется: по-прежнему одно тело с
`{x,y,vx,vy}`.

### Импортёр (`scripts/brush-import/krita_dyna.py`)

- `Dyna/useTwoCirles` и `Dyna/useTwoCircles` по-прежнему читаются оба, при
  конфликте считается включённым включённый (второй круг не теряется молча);
- пресет с включённым флагом **больше не отбрасывается**: он получает
  `dyna={version:2,mass,drag,diameter,twoCircles:true}`;
- пресет без флага остаётся `dyna={version:1,mass,drag,diameter}`;
- отказ для не-`action 0` и `Dyna/enableLine` сохранён, формулировка причины
  теперь `DynaDraw supports the circle action only`.

### Область профиля (`scripts/brush-import/dyna_scope.py`)

`dyna210_scope` допускает версию 1 (ровно четыре ключа) и версию 2 (ровно
пять ключей, `twoCircles` — `bool`). Портативный bundle и рантайм-проверки
(`convert.py:670`, `BrushPreparation.ts:118`, `BrushBehaviorPainter.ts:717`)
используют ту же функцию/guard, поэтому новый дескриптор проходит везде, а
недоказанные формы — нигде.

## Проверки

```
cd scripts/brush-import
~/.local/share/grafetto/brush-import-python/bin/python -m unittest test_krita_dyna test_dyna_profile_scope -v
Ran 11 tests ... OK

npx vitest run packages/shared/src/brushDyna.test.ts apps/web/src/engine/src/presets/brushDyna.test.ts
Test Files  2 passed (2) / Tests  5 passed (5)
```

Тесты фиксируют: одиночный круг (версия 1) и второй круг (версия 2) в области
профиля; недоказанные формы второго круга и неизвестные версии — вне области;
нативные пресеты с обоими написаниями ключа доходят до каталога; второй круг в
рантайме совпадает по геометрии с первым и стоит в текущей отфильтрованной
позиции.

## Что осталось непроверенным

Совпадение мазков с Krita по-прежнему не измерялось: сравнения с эталонным
выводом Krita 3.x на этом шаге не было. Отдельно известное расхождение
аппроксимации (не входило в задачу шага и не менялось): скорость для радиуса
в Grafetto берётся уже после демпфирования, тогда как исходник считает
`speed` по скорости до демпфирования (`filter.cpp`, `applyFilter`).

Браузерная проверка второго круга на настоящем WebGL подготовлена отдельным
шагом: `e2e/dynaTwoCirclesGPUQA.ts`, описание и команды — в
`docs/brushes/dyna-two-circles-gpu-verification.md`. Она проверяет контракт
(второй круг доходит до холста, та же геометрия, replay, undo), но не
сравнивает пиксели с Krita.

## Действия DynaDraw в формате 278

Для заполненного четырёхугольника, проволочного контура, пучка линий и
центральной линии импорт сохраняет действие и его параметры. Формат 278
также охватывает круг диаметром 33–1000 px. Записи 210 используют прежний
расчёт кругов. При импорте дробное действие усекается до целого, а отсутствие
числового параметра даёт ноль, как в конструкторе paintop.

По исходникам Krita v3.1.0 фильтр делит координаты на ширину и высоту
изображения отдельно. Силу и скорость он сравнивает с 0,000001. До применения
drag он вычисляет нормаль к движению и ширину штриха. У фиксированного угла
нормаль задают cos и sin угла в градусах. Контур соединяет правую и левую
границы прошлого и текущего отсчётов четырьмя линиями. Пучок хранит для каждой
линии предыдущую точку и смещает её следующий конец в пикселях с учётом
нормализованной силы. Центральная линия рисуется первой. Для круга скорость
ограничивается диаметром уже после обратного перевода компонент в пиксели.

Источники — [paintop](https://github.com/KDE/krita/blob/v3.1.0/plugins/paintops/dynadraw/kis_dyna_paintop.cpp),
[фильтр](https://github.com/KDE/krita/blob/v3.1.0/plugins/paintops/dynadraw/filter.cpp),
[примитивы](https://github.com/KDE/krita/blob/v3.1.0/plugins/paintops/dynadraw/dyna_brush.cpp)
и [растеризация линий](https://github.com/KDE/krita/blob/v3.1.0/libs/image/kis_painter.cc).

Переносимый контракт допускает массу и сопротивление от 0 до 1, до 99 линий
и обычное наложение результата на слой. Сохранены ограничения для
внешнего ластика и таймера. Попиксельное сравнение с Krita 3 отложено.


В контракте 278 размер конечного холста фиксируется при начале штриха в
`brushSource.dynaCanvas`. Пакеты живого рисования и сохранённая операция
несут ширину и высоту под одним ключом источника. Replay нормализует координаты
по записанным осям. Для бесконечного холста требуется конечная область источника.

Каждая пара соседних входных точек соответствует одному вызову
`paintLine(pi1, pi2)`. Фильтр читает первую точку пары, а вторая становится
началом следующего отрезка. Отпускание пера не добавляет отсчёт. Повтор
координат во входном потоке также продвигает инерционный фильтр. Геометрия
одного вызова объединена для единственного наложения с непрозрачностью кисти.
В Krita 3 две точки, переданные в `KisPainter::drawLine`, идут в
`drawThickLine(start, end, 1, 1)` с округлением концов. Реконструкция кривых
из режимов сглаживания инструмента Krita находится за пределами контракта.


## Wash в Krita 3.1

`paintIncremental()` сравнивает целое значение `PaintOpAction` с
`BUILDUP` (1). При отсутствии ключа получает `WASH` (2). Остальные
значения, включая строку, которую Qt преобразует в ноль, также выбирают
непрямое рисование. Импорт сохраняет Wash как `alphaDarken` в формате 278
для всех четырёх действий, включая оба круга в пределах одного запроса.
[Настройки Dyna](https://github.com/KDE/krita/blob/v3.1.0/plugins/paintops/dynadraw/kis_dyna_paintop_settings.cpp)

В режиме Wash штатный рисовальщик получает прозрачную промежуточную
поверхность и непрозрачность 255. Dyna использует один цвет штриха и
единичный Flow. При этих условиях Alpha Darken даёт альфу
`A + (1 − A) × S`, где A — накопленная альфа, S — покрытие одного запроса.
Grafetto собирает примитивы каждого paintLine, накапливает запросы в буфере
штриха и накладывает его с исходной непрозрачностью на сохранённый слой.
При двух полностью покрывающих запросах с непрозрачностью инструмента 50 %
альфа на прозрачном фоне составляет около 50 % для Wash и 75 % для Build-up.
Разбиение на пакеты сохраняет буфер покрытия и размеры исходного листа.
Сравнение с исторической сборкой и проверка пикселей остаются отложенными.
[Промежуточный слой](https://github.com/KDE/krita/blob/v3.1.0/libs/ui/tool/strokes/kis_painter_based_stroke_strategy.cpp),
[операция по умолчанию](https://github.com/KDE/krita/blob/v3.1.0/libs/image/brushengine/kis_paintop_settings.cpp),
[Alpha Darken](https://github.com/KDE/krita/blob/v3.1.0/libs/pigment/compositeops/KoCompositeOpAlphaDarken.h).
