// Link against kritaimage in the pinned Krita build. CSV: pressure,response.
#include "kis_cubic_curve.h"

#include <iomanip>
#include <iostream>
#include <limits>
#include <set>

int main(int argc, char **argv)
{
    if (argc != 2) {
        std::cerr << "usage: pressure_curve '0,0;.35,.1;1,1;'\n";
        return 2;
    }
    const KisCubicCurve curve(QString::fromUtf8(argv[1]));
    const auto table = curve.floatTransfer(256);
    std::set<double> pressures {0., .25, .5, .75, 1.};
    for (const auto &point : curve.curvePoints()) {
        for (const double delta : {-1e-6, 0., 1e-6}) {
            const double p = point.x() + delta;
            if (p >= 0. && p <= 1.) pressures.insert(p);
        }
    }
    for (int i = 0; i < table.size(); ++i) pressures.insert(i / 255.);
    for (const double p : pressures) {
        const double value = curve.isIdentity() ? p : KisCubicCurve::interpolateLinear(p, table);
        std::cout << std::setprecision(std::numeric_limits<double>::max_digits10)
                  << p << ',' << value << '\n';
    }
}
