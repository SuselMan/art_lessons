"""Krita FilterOp channel-curve configurations mapped to RGBA8 transfers."""
import re

from curve_transfer import native_transfer

IDENTITY = '0,0;1,1;'


def channel_layout(count):
    if count == 4:
        return (1, 2, 3, 4)
    if count == 6:
        return (0, 1, 2, 3, 4, 7)
    return tuple(range(min(count, 8)))


def _qt_unsigned_short(text):
    try:
        value = int(text)
    except ValueError:
        return 0
    return value if 0 <= value <= 65535 else 0


def _compile_curve(text, relative):
    transfer = native_transfer(text)
    if isinstance(transfer, list):
        return [i * 257 for i in range(256)] if relative else None
    samples = transfer['samples']
    if relative and all(abs(value - .5) < 1e-12 for value in samples):
        return None
    return [int(value * 65535) for value in samples]


def lower_channel_curves(filter_id, config):
    relative = filter_id == 'crosschannel'
    rows = [None] * 8
    drivers = [0] * 8
    count = _qt_unsigned_short(config.get('nTransfers', '0'))
    curves = []
    previous = IDENTITY
    if count:
        for name, value in config.items():
            match = re.search(r'curve(\d+)', name)
            if match:
                previous = value or previous
                curves.insert(_qt_unsigned_short(match[1]), previous)
        if _qt_unsigned_short(config.get('nTransfersWithAlpha', '0')) > count and config.get('alphaCurve'):
            curves.append(config['alphaCurve'])
        if config.get('legacy') == 'brightnesscontrast':
            model = config.get('colorModel')
            if model == 'LABA':
                curves.extend([IDENTITY] * 3)
            else:
                extra = {'CMYKA': 6, 'GRAYA': 0}.get(model, 5)
                curves = [IDENTITY] * extra + curves
    elif filter_id == 'brightnesscontrast' and config.get('curve'):
        rows[7] = _compile_curve(config['curve'], False)

    if len(curves) <= 8:
        layout = channel_layout(len(curves))
        for index, channel in enumerate(layout):
            rows[channel] = _compile_curve(curves[index], relative)
            if relative and rows[channel] is not None:
                driver = int(config.get(f'driver{index}', '0'))
                if not 0 <= driver < len(layout):
                    raise ValueError('Cross Channel driver index outside the saved layout')
                drivers[channel] = layout[driver]
                if drivers[channel] == 0:
                    raise ValueError('Krita Cross Channel cannot read an All Colors driver')

    return dict(version=3, kind='channelCurves', relative=relative, rows=rows, drivers=drivers)
