# #872 — датчики наклона Krita

## Вход и вычисление

Проверена ревизия Krita `bd6e8d061d2f0388c5b10278786cf0fe62e3135f`.
Qt передаёт `event->xTilt()/yTilt()` отдельно от преобразованной позиции,
поворота и отражения холста. Оба осевых датчика берут модуль своей оси
в градусах. При 0°, ±30°, ±60° и ±90° значение составляет соответственно
1, 0,5, 0 и −0,5. Для тождественной кривой отрицательное значение участвует
в композиции. Пользовательская кривая читает ограниченную координату из таблицы
256 отсчётов и восстанавливает знак. Размер ограничивает результат после
композиции. Например, при XTilt=90° и Pressure=0,75 сумма даёт 0,25.
[Ввод Qt](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/libs/ui/tool/kis_painting_information_builder.cpp#L124-L143),
[датчики](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/libpaintop/sensors/KisDynamicSensors.h),
[кривая датчика](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/libpaintop/sensors/KisDynamicSensor.cpp),
[композиция](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/libpaintop/KisCurveOption.cpp).

Для declination обе оси делятся на 60 и ограничиваются диапазоном −1…1.
Затем вычисляется нормированный угол
`acos(hypot(x,y)/sqrt(1+min(abs(x),abs(y))²))/(π/2)`.
При (0°,0°) результат равен 1, при (60°,0°) — 0.
[Вычисление elevation](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/libs/image/brushengine/kis_paint_information.cc).

## Импорт и воспроизведение

Публичный `preset()` для KPP и комплектов после работы адаптеров сохраняет
`kritaXTiltDegrees`, `kritaYTiltDegrees` и `kritaDeclination` для декодированных
динамических опций. Обрабатываются корневая кисть и компонент маски с собственным
ID. Сохраняется версия движка, в том числе 192 для Filter, 193 для Color Smudge,
194 для Sketch/Spray, 195 для стационарного ввода, 215 для исторической группы
простых настроек. При динамическом Rate таймер читает тот же закон из очередного
образца. GIH выбирает кадр по собственным правилам. Его селектор и входы
MyPaint имеют собственные форматы. У сохранённых дескрипторов `tiltX/Y`,
`tiltElevation` и контролы revision 215 сохраняют записанную семантику.
[Импорт](../../scripts/brush-import/krita_tilt215.py),
[валидатор](../../packages/shared/src/brushBehavior.ts),
[Stationary](../../packages/shared/src/brushStationary195.ts).

В Pixel HSV одиночный датчик и поддержанная группа датчиков сохраняют силу
опции. Для hue она применяется к подписанному отклонению, для saturation/value
действует формула `(1−s)/2+s*clamp(s*response,0,1)` в интервале хранения 0…1.
При силе 0,5 и отклике 0,5 в кисти получается 0,375, для цветовой операции −0,25.
[Опция Krita](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/libpaintop/KisHSVOption.cpp),
[вычисление Grafetto](../../apps/web/src/engine/src/presets/brushBehavior.ts).

Grafetto получает градусы из `PointerEvent.tiltX/tiltY`, преобразуя в
координаты документа только позицию. Перед записью dab возможны интерполяция
и сглаживание. Replay читает сохранённые компоненты float32. Соответствие
прослежено по коду для одинаковых числовых входов. Равенство событий
конкретного планшета в браузере и Qt, расхождение траекторий при различной
частоте событий и попиксельный результат эталонного мазка не измерялись.
Ограничения самих движков, поддержанных опций, ресурсов и кодировок KPP
продолжают применяться до финализации датчиков.
[Указатель](../../apps/web/src/engine/src/input/PointerInput.ts),
[интерполяция](../../apps/web/src/engine/src/input/kritaStrokeInput.ts),
[формирование dab](../../apps/web/src/engine/src/dabs/DabSystem.ts),
[кодек](../../packages/shared/src/dabCodec.ts).
