#include "Expression.h"
#include <algorithm>
#include <cmath>
#include <cstdlib>
#include <string>

namespace {
class Scalar : public KSeExpr::ExprVarRef {
public:
    double value = 0;
    Scalar() : ExprVarRef(KSeExpr::ExprType().FP(1).Varying()) {}
    void eval(double* out) override { *out = value; }
    void eval(const char**) override {}
};

class Expression : public KSeExpr::Expression {
public:
    mutable Scalar u, v, w, h;

    explicit Expression(const std::string& script)
        : KSeExpr::Expression(script, KSeExpr::ExprType().FP(3), UseInterpreter) {}

    KSeExpr::ExprVarRef* resolveVar(const std::string& name) const override {
        if (name == "u") return &u;
        if (name == "v") return &v;
        if (name == "w") return &w;
        if (name == "h") return &h;
        return nullptr;
    }
};

double linear(float channel) {
    return channel <= .04045 ? channel / 12.92 : std::pow((channel + .055) / 1.055, 2.4);
}
}

extern "C" {
void* grafetto_alloc(unsigned bytes) { return std::malloc(bytes); }
void grafetto_free(void* value) { std::free(value); }

int grafetto_seexpr_render(const char* script, unsigned length, double x, double y,
                           double dx, double dy, double imageWidth, double imageHeight,
                           unsigned width, unsigned height, unsigned char* pixels) {
    Expression expression(std::string(script, length));
    expression.w.value = imageWidth;
    expression.h.value = imageHeight;
    if (!expression.isValid() || !expression.returnType().isFP(3)) return 0;

    for (unsigned row = 0; row < height; ++row) {
        expression.v.value = (y + row * dy) / imageHeight;
        for (unsigned column = 0; column < width; ++column) {
            expression.u.value = (x + column * dx) / imageWidth;
            const double* rgb = expression.evalFP();
            double gray = .2126 * linear(rgb[0]) + .7152 * linear(rgb[1]) + .0722 * linear(rgb[2]);
            gray = gray <= .0031308 ? 12.92 * gray : 1.055 * std::pow(gray, 1.0 / 2.4) - .055;
            pixels[row * width + column] = std::isfinite(gray) ? std::round(255 * std::clamp(gray, 0.0, 1.0)) : 0;
        }
    }
    return 1;
}
}
