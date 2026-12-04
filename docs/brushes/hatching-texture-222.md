# Hatching: расширенные alpha Texture (#872)

Для обычного корневого Hatching версия 222 добавляет восемь scalar alpha
операций: Darken, Overlay, Linear Dodge/Burn, Color Dodge/Burn и два Photoshop
Hard Mix. Базовый Krita dab cache применяет текстуру к маске до клиппинга
штриховки; Grafetto подготавливает shader с расширенными операциями и сохраняет
тот же порядок. Multiply/Subtract и старые записи используют прежнюю программу.

MockGL проверяет все восемь кодов через публичный BrushPainter и порядок в
shader. Python-проверка KPP отложена; физический GPU, U8-округление и итоговые
штрихи с Krita не сравнивались. Hatching с шумом генератора, таймером, парной
маской, erase и material-текстурой не входит в эту область.
