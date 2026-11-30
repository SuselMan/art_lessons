"""KisKritaSensorPack common and individual response selection for decoded properties."""

PRESSURE = '<params id="pressure"/>'
IDENTITY = '0,0;1,1;'


def sensor_nodes(definition, parse_xml):
    root = parse_xml(definition or PRESSURE)
    if 'sensorslist' in definition:
        return root.findall('ChildSensor') or [parse_xml(PRESSURE)]
    return [root]


def effective_curves(params, option, definition, nodes):
    curves = []
    for node in nodes:
        element = node.find('curve')
        curves.append(''.join(element.itertext()) if element is not None else IDENTITY)
    if 'curve' not in definition and params.get('Custom' + option, 'false').lower() in ('true', '1'):
        curves = [params.get('Curve' + option, IDENTITY)] * len(nodes)
    if params.get(option + 'UseSameCurve', 'true').lower() in ('true', '1'):
        common = params.get(option + 'commonCurve', curves[-1])
        return [common or IDENTITY] * len(nodes)
    return [curve or IDENTITY for curve in curves]
