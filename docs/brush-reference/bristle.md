# Krita Bristle в общем движке Grafetto

Refs #815. Native reference: KDE Krita commit
`bd6e8d061d2f0388c5b10278786cf0fe62e3135f`, `plugins/paintops/hairy`.
Это поддержка механизма, а не обещание совпадения каждого пикселя.

`hairybrush` преобразуется в immutable descriptor@45: фиксированное множество
волосков из первого кадра авторской маски; длина волоска равна её alpha.
Сохраняются scale, density, shear, random, pressure threshold, connected path,
mouse pressure, Size/Opacity/Rotation sensors. Инициализация ограничена256px и
4096 волосками; более крупные/плотные конфигурации явно отклоняются.

DabSystem подаёт исходные точки пера, без обычного размещения отпечатков.
Отдельные волоски соединяют предыдущую и текущую позиции; connected path
сохраняет собственный трансформированный конец каждого волоска. Нажим управляет
контактом, размером и сдвигом, случайность закреплена за жестом/точкой/волоском.
Клонирование gesture state сохраняет продолжение и preview/replay.

Растеризация переиспользует `SketchLineBatch` в общем coverage/composite.
Режим AA без compositing складывает покрытия волосков внутри одного запроса,
остальные поддержанные режимы используют OVER. Групповая opacity применяется
один раз. Новых тайловых GPU поверхностей нет, staging ограничен2048 линиями,
обработка разрезается по4 исходных даба. Shader preparation/context loss/destroy
общие со Sketch; поведение существующих дескрипторов не меняется.

Границы: популяция выбирается детерминированным Grafetto RNG при импорте;
capsule AA и line coverage отличаются от native DDA/Wu и U8 rounding.
Авторская bitmap-маска масштабируется до начального source size, используются
первые pipe-кадр и его alpha. Цветные волоски, ink depletion/soak, aliased
maximum-alpha, timed input и nonnormal compositing не заявлены. Depletion,
aliased maximum-alpha и timer отклоняются явно.

Стандартный пресет: `d) Ink-8 Sumi-e` (218 волосков). Другие стандартные
`Bristles` чаще принадлежат Pixel, название кисти не определяет её движок.
Локальные проверки:5 unit-тестов траекторий/контакта/replay/границ,212 Python
проверок импортера, shared catalogue validation, TypeScript web/server.
Реальный Linux AMD GPU: live второго участника, final, Undo/Redo и холодное
восстановление проверяются перед публикацией каждого изменённого рендера.

### Hair geometry and source pigment

New imports with jitter record the unrounded brush diameter and Size response in
each dab. `native-jitter-v1` shears the initialized hair coordinates, adds two
signed source-pixel offsets, applies Size, signed Bristle Scale and mouse
response, then rotates. It advances the seeded Taus88 stream before the pressure
contact test. A saved random cursor and previous transformed endpoints carry
across requests. Historical descriptors keep their previous jitter calculation.

Krita's Hairy ink option reads four integers with `getInt`. Fractional text
therefore gives zero. Within the authored 0–100 range the first three weights
are truncated after division by 100, while the depletion weight stays integral.
Each trajectory starts with its hair pigment. A foreground mask supplies hair
alpha, an ImageStamp supplies RGB and hair alpha, and soaking replaces RGBA
from the captured layer. With opacity depletion disabled the GPU keeps that
alpha through saturation. Fixed RGB populations retain the selected initial
frame and stretch when resized. The saturation lookup approximates cumulative
HSL adjustment. Qt filtering, native colour-space byte feedback and rendered
stroke equivalence remain unverified.
