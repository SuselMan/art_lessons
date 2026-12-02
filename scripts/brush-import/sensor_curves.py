"""KisKritaSensorPack common and individual response selection for decoded properties."""

PRESSURE = '<params id="pressure"/>'
IDENTITY = '0,0;1,1;'


def sensor_flag(value):
    """Match QVariant's boolean conversion for decoded curve properties."""
    return value is not None and str(value).lower() not in ('', '0', 'false')


def sensor_nodes(definition, parse_xml):
    root = parse_xml(definition or PRESSURE)
    if 'sensorslist' in definition:
        nodes = root.findall('ChildSensor')
        if len(nodes) > 32:
            raise ValueError('Krita sensor count limit')
        # KisKritaSensorPack rereads a repeated ID into the same sensor.
        # Keep the last occurrence in XML order for the proposed common curve.
        last = {node.get('id'): index for index, node in enumerate(nodes)}
        return [node for index, node in enumerate(nodes) if last[node.get('id')] == index] or [parse_xml(PRESSURE)]
    return [root]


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
