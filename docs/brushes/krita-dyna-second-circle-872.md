# Шаг #872: второй круг кисти Dyna (исторический движок Krita 3.x)

Ветка `agents/872-dyna-resume`, HEAD `9bf5b8607`. Шаг посвящён только параметру
`Dyna/useTwoCircles` (в нативных пресетах Krita 3.x ключ записан с опечаткой как
`Dyna/useTwoCirles`). Другие механизмы не менялись.

## Что уже было сделано ранее

Коммит `b4a95a8e9` («#872: не терять второй круг кисти Dyna») добавил только
распознавание обоих написаний ключа и явный отказ пресета:

- `scripts/brush-import/krita_dyna.py:16` — `two_circles=any(enabled(params.get(key))
  for key in ('Dyna/useTwoCirles','Dyna/useTwoCircles'))`; при конфликте двух
  написаний считается включённым тот, который включён, чтобы второй круг не
  потерялся молча.
- `scripts/brush-import/krita_dyna.py:18` — при `two_circles` пресет
  пропускается с причиной `DynaDraw supports single-circle action only`.
- `scripts/brush-import/test_krita_dyna.py` — покрытие обоих написаний и
  конфликта.

Проверено на текущем HEAD (Python из `~/.local/share/grafetto/brush-import-python`):

```
cd scripts/brush-import
~/.local/share/grafetto/brush-import-python/bin/python -m unittest test_krita_dyna test_dyna_profile_scope -v
Ran 8 tests ... OK
```

## Текущее состояние профиля Dyna

Импорт (один круг): `scripts/brush-import/krita_dyna.py` — пресет `dynabrush`
с `PaintOpAction=1` и `Dyna/action=0` становится дескриптором версии 210:
`dyna={version:1,mass,drag,diameter}`, круглый наконечник, `buildUp`,
`directOver`.

Среда выполнения: `apps/web/src/engine/src/presets/brushDyna.ts` — единственный
круг с состоянием `{x,y,vx,vy}`; масса `5+155*mass`, торможение `1-drag*drag`,
радиус растёт от скорости до `diameter`. Это собственная аппроксимация
Grafetto: в документации репозитория (`scripts/brush-import/RESEARCH.md`,
`docs/brushes/krita-source-audit-2026-11.md`) нет построчной привязки этой
формулы к исходникам Krita, и семантика второго круга там не описана.

Границы профиля (fail-closed):

- `scripts/brush-import/dyna_scope.py:3` — `dyna210_scope` допускает ровно
  `{version,mass,drag,diameter}` в `dyna`; любое лишнее поле отвергается.
- `scripts/brush-import/convert.py:671` — портативный bundle отвергает
  дескриптор вне области (`Invalid DynaDraw210 scope`).
- `apps/web/src/engine/src/dabs/BrushPreparation.ts:118` и
  `apps/web/src/engine/src/dabs/BrushBehaviorPainter.ts:717` — та же проверка в
  рантайме.

## Почему второй круг в этом шаге не реализован

Нативные исходники недоступны:

1. Локальный срез Krita — `~/.local/share/grafetto/brush-import-sources/krita-5.3.4.1`
   содержит только ресурсы (`krita/data/paintoppresets`, `krita/data/bundles`,
   38 МБ), исходников C++ там нет. Поиск `dynabrush|useTwoCirles|Dyna/` по этим
   ресурсам не даёт совпадений: штатного пресета Dyna в данных Krita 5.3.4.1
   нет, а сам Dyna/Bop удалён из современной Krita, что зафиксировано и в
   `docs/brush-reference/krita-support-roadmap.md:338`. То есть локально нет ни
   нативного пресета со вторым кругом, ни его реализации.
2. Исторический движок жил в Krita 3.x; аудит репозитория ссылается на срез
   `https://github.com/KDE/krita/tree/v3.1.0`
   (`docs/brushes/krita-source-audit-2026-11.md:9`). Чтение этого среза в этой
   сессии невозможно: сетевой запрос требует подтверждения пользователя, которое
   сейчас недоступно, — обходной путь через `curl` сознательно не выбран.

Семантика второго круга из имеющихся материалов не выводится. Из параметров
(`Dyna/mass`, `Dyna/drag`, `Dyna/diameter`, `Dyna/action`, `Dyna/enableLine`,
`Dyna/useTwoCirles`) неизвестно:

- сколько независимых тел моделируется (две пружины с общей или разными
  скоростями; курсор как второе тело);
- рисует ли второй круг самостоятельно или только смещает/размазывает первый;
- делится ли диаметр между кругами или каждый получает полный;
- какой порядок наложения и какой режим композиции даёт второй круг;
- как «включён» круг влияет на `Dyna/action` (краска/размаз/заливка).

Любой из этих вариантов был бы предположением, а не воспроизведением поведения
Krita. Поэтому реализация второго круга в этом шаге остановлена: вместо неё
закреплена граница «не пропускать недоказанное».

## Что сделано в этом шаге

Добавлен профильный тест `scripts/brush-import/test_dyna_profile_scope.py`
(5 тестов), который фиксирует:

- единственная допустимая форма профиля — одиночный круг
  (`dyna210_scope` принимает эталонный дескриптор);
- любое заявление о втором круге (`twoCircles`, `circles`, `secondCircle`,
  `useTwoCircles` в `dyna`) отвергается областью профиля;
- неизвестная версия `dyna.version` отвергается (будущая схема не пройдёт молча);
- портативный bundle отвергает дескриптор с недоказанным вторым кругом;
- нативные пресеты с обоими написаниями ключа остаются вне каталога с
  причиной `single-circle`.

Это «закрытый» контракт: чтобы второй круг появился, придётся одновременно и
осознанно изменить импортёр, область профиля и рантайм — молчаливого пути нет.

## Что нужно для следующего шага

Когда чтение среза Krita 3.1.0 будет разрешено, порядок такой:

1. Найти в срезе `v3.1.0` исходники Dyna/Bop (поиск по строке `useTwoCirles`
   в `plugins/paintops` и `libs/image/brushengine`) и зафиксировать commit и
   строки.
2. Ответить на вопросы выше по исходнику, а не по памяти.
3. Только после этого менять схему дескриптора (`dyna` → версия 2 с полем
   второго круга), `dyna210_scope`, `brushDyna.ts` и отображение параметров в
   `krita_dyna.py`, расширяя тесты этого файла.

Непроверенное остаётся непроверенным: совпадение мазков с Krita по-прежнему
не измерялось.
