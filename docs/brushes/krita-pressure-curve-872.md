# Кривая давления в Krita и Grafetto

В Krita bd6e8d061d датчик Pressure получает `KisPaintInformation::pressure()`.
Для нетождественной кривой он запрашивает 256 значений типа qreal. Значение
в каждом отсчёте вычисляется в точке i × (1/255). Координата ограничивается
крайними узлами, ответ сплайна ограничивается диапазоном [0,1]. При чтении
таблицы применяется линейная интерполяция с порогом 1e-6 в долях ячейки.
Тождественная кривая пропускает давление непосредственно. Перед этим Krita
применяет глобальную настройку планшета, Grafetto может применять личную
калибровку пера в PointerInput. Для сравнения нужен одинаковый pressure
в пакете мазка. [KisDynamicSensor](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/plugins/paintops/libpaintop/sensors/KisDynamicSensor.cpp),
[KisCubicCurve](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/libs/image/kis_cubic_curve.cpp).

Для упорядоченных нормализованных точек оба решателя задают естественный
кубический сплайн. Krita решает систему для коэффициентов полиномов через
Eigen SparseLU. Grafetto решает трёхдиагональную систему для вторых
производных. В угловом узле вторая производная с каждой стороны равна нулю.
Арифметика решения и вычисления полинома может дать разные последние разряды.
Импортер читает буквальный флаг `is_corner`, пропускает пустые поля между
запятыми и использует порядок операций Qt для проверки тождественности.
Повторяющиеся и слишком близкие абсциссы остаются за пределами импортера.
[KisCubicSpline](https://github.com/KDE/krita/blob/bd6e8d061d2f0388c5b10278786cf0fe62e3135f/libs/image/kis_cubic_curve_spline.h).

Из архивов с SHA-256 из stock-catalog.json прочитаны два KPP:

| Пресет | SHA-256 KPP | Одиночные нелинейные Pressure |
| --- | --- | --- |
| Deevad 25, f) Textured Crease Update | `78cacbdc73e9883136b74436ea6197ff0ee8c8bea051b2ef403ab98f827bf0f2` | Size и Flow, сила 1 |
| Nylnook Paint Simple Watercolor | `b40ba1b2d5cbbd201c6f0a967bc64e8d88bfd207c8579c8a12436cdfb22b11b5` | Size с силой 1, Opacity с силой 0,5 |

Для съёма численного эталона файл oracles/pressure_curve.cpp подключается
к рабочей сборке закреплённой Krita. В конце libs/image/CMakeLists.txt
в отдельной рабочей копии можно добавить следующие две команды, указав
абсолютный путь к файлу:

```cmake
add_executable(pressure_curve /path/to/scripts/brush-import/oracles/pressure_curve.cpp)
target_link_libraries(pressure_curve PRIVATE kritaimage)
```

После сборки цели pressure_curve скрипт
`python3 scripts/brush-import/oracles/compare_pressure_curves.py /path/to/pressure_curve`
печатает CSV четырёх исходных кривых в точках 0, 0,25, 0,5, 0,75, 1, по
обе стороны узлов и во всех 256 отсчётах. Он сравнивает отклик Pressure до
умножения на силу опции. Нативный бинарник, CSV и рисунки в этом изменении
не получены.

Для растрового сравнения Size измеряется по размеру отпечатка и его покрытию,
Opacity — по центральным RGBA и влиянию штатной силы, Flow — по последовательным
наложениям на один пиксель. В обоих выбранных KPP заданы normal и
PaintOpAction=2 (Wash). Для сопоставления нужны одинаковые исходный цвет,
маска, смещение субпикселя, захваченные точки, активный алгоритм Alpha Darken
и цветовой профиль RGBA U8. Численное и растровое отклонения пока не измерены.
