"""KisKritaSensorPack common and individual response selection for decoded properties."""

PRESSURE = '<params id="pressure"/>'
IDENTITY = '0,0;1,1;'


# KisCurveOption::generateSensors order, independent of the order used to read
# legacy common curves from XML.
_SENSOR_ORDER = {
    name: index for index, name in enumerate((
        'pressure', 'pressurein', 'tangentialpressure', 'drawingangle',
        'xtilt', 'ytilt', 'ascension', 'declination', 'rotation', 'fuzzy',
        'fuzzystroke', 'speed', 'fade', 'distance', 'time', 'perspective',
    ))
}


def ordered_sensor_controls(ids, controls):
    return sorted(zip(ids, controls), key=lambda pair: _SENSOR_ORDER.get(pair[0], len(_SENSOR_ORDER)))


def sensor_flag(value):
    """Match QVariant's boolean conversion for decoded curve properties."""
    return value is not None and str(value).lower() not in ('', '0', 'false')


def sensor_nodes(params, option, parse_xml, *, definition=None):
    if definition is None:
        definition = params.get(option + 'Sensor') or ''
    root = parse_xml(definition or PRESSURE)
    if 'sensorslist' in definition:
        children = root.findall('ChildSensor')
        # KisKritaSensorPack rereads a repeated ID into the same sensor.
        # Keep the last occurrence in XML order for the proposed common curve.
        last = {node.get('id'): index for index, node in enumerate(children)}
        if len(last) > len(_SENSOR_ORDER):
            raise ValueError('Krita distinct sensor count limit')
        nodes = [node for index, node in enumerate(children) if last[node.get('id')] == index]
    else:
        nodes = [root]

    # The legacy Custom path applies the curve to all sensors and skips the
    # reset loop, retaining the pressure sensor activated by the constructor.
    legacy_custom = 'curve' not in definition and sensor_flag(params.get('Custom' + option))
    if not nodes or legacy_custom and not any(node.get('id') == 'pressure' for node in nodes):
        nodes.insert(0, parse_xml(PRESSURE))
    return nodes


def effective_curves(params, option, definition, nodes):
    curves = []
    for node in nodes:
        element = node.find('curve')
        curves.append(''.join(element.itertext()) if element is not None else IDENTITY)
    if 'curve' not in definition and sensor_flag(params.get('Custom' + option)):
        curves = [params.get('Curve' + option, IDENTITY)] * len(nodes)
    if sensor_flag(params.get(option + 'UseSameCurve', 'true')):
        common = params.get(option + 'commonCurve', curves[-1])
        return [common or IDENTITY] * len(nodes)
    return [curve or IDENTITY for curve in curves]
