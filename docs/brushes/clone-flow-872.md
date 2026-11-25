# Clone Flow (#872)

Krita `KisDuplicateOp::paintAt` применяет Size, Opacity и Rotation, но не
создаёт Flow option. Для новых импортов приватный Pixel bridge исключает
скопированные параметры Flow до разбора, сохраняя исходные KPP и их identity.
Это относится и к Clone projection/healing/reset. Существующие дескрипторы
не переписываются. Python-проверки импорта и portable отложены; реальный мазок
не сравнивался.
