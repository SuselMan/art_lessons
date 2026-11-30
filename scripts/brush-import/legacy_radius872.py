"""Issue #872: the Krita 2.2 legacy "radius" auto-brush generator attribute.

Krita 2.2 serialized the mask generator size as "radius". The pinned
KisAutoBrushFactory::loadBrush reads that attribute AS the generator
diameter and gives it priority over "diameter" ("backward compatibility --
it was mistakenly named radius for 2.2"):

    generatorEl.hasAttribute("radius")
        ? KisDomUtils::toDouble(generatorEl.attribute("radius", "1.0"))
        : KisDomUtils::toDouble(generatorEl.attribute("diameter", "1.0"));

Leaf module on purpose: krita_import.py and krita_sketch.py both import it,
so it must not import either of them (import cycle).
"""
from brush_numeric import numeric
import math,re


def _generator_double(value, default):
    """Bounded German-locale fallback after the existing C-decimal path.

    Krita's KisDomUtils::toDouble first calls QString::toDouble and only
    then QLocale(German)::toDouble. Preserve the existing successful path;
    accept verified ASCII German decimals/grouping only on its failure.
    """
    if not isinstance(value,str):return default
    text=value.strip()
    if text.lower() in ('nan','inf','+inf','-inf'):
        raise ValueError('Non-finite auto-generator size is unsupported')
    c_decimal=r'[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?'
    if re.fullmatch(c_decimal,text):
        try:result=float(text)
        except ValueError:return default
        if math.isfinite(result):return result
        return default
    german=r'[+-]?(?:(?:[0-9]+|[0-9]{1,3}(?:\.[0-9]{3})+)(?:,[0-9]*)?|,[0-9]+)(?:[eE][+-]?[0-9]+)?'
    if re.fullmatch(german,text) is None:return default
    try:result=float(text.replace('.','').replace(',','.'))
    except ValueError:return default
    return result if math.isfinite(result) else default


def auto_generator_diameter(generator, default=1):
    """Resolve the auto-brush mask generator diameter the way Krita does.

    A present "radius" wins over "diameter"; without "radius" the
    "diameter" attribute is used, otherwise `default`. A present but
    unparsable "radius" or "diameter" is read as 0.0. A missing diameter
    uses `default`. German syntax is bounded by _generator_double;
    non-finite values are explicitly rejected.
    """
    if generator is None:
        return numeric(None, default)
    radius = generator.get('radius')
    if radius is not None:
        return _generator_double(radius, 0)
    diameter=generator.get('diameter')
    return numeric(None,default) if diameter is None else _generator_double(diameter,0)


def definitely_invalid_ascii(value):
    """Bounded Qt-invalid forms; preserve unknown locale/nonfinite cases."""
    if not isinstance(value,str):return False
    text=value.strip(' \t\r\n\v\f')
    return not text or bool(re.fullmatch(r'[A-Za-z]+',text) and text.lower() not in ('nan','inf'))


def legacy_radius_generator(generator):
    """True when the generator carries the legacy 2.2 "radius" attribute."""
    return generator is not None and generator.get('radius') is not None
