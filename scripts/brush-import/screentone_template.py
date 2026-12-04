"""Krita's pixel-ranked Screentone macrocell for nested Halftone generators."""
import math
from functools import cmp_to_key


def qt_round(value):
    return math.floor(value + .5) if value >= 0 else math.ceil(value - .5)


def snap_repetition(horizontal, vertical):
    original = (horizontal, vertical)
    aligned = [tuple(map(qt_round, vector)) for vector in original]
    (ax, ay), (bx, by) = aligned
    if ax * by == ay * bx and ax * bx + ay * by:
        index = 0 if math.dist(horizontal, aligned[0]) > math.dist(vertical, aligned[1]) else 1
        x, y = aligned[index]
        aligned[index] = min(((x, y - 1), (x + 1, y), (x, y + 1), (x - 1, y)),
                             key=lambda point: math.dist(original[index], point))
    return aligned


def _cell_order(columns, rows):
    # The next cell maximizes nearest distance, then total distance, on a torus.
    pending = dict.fromkeys(range(1, columns * rows), (math.inf, 0))
    next_cell = 0
    while pending:
        yield next_cell
        y, x = divmod(next_cell, columns)
        for cell, (nearest, total) in pending.items():
            yy, xx = divmod(cell, columns)
            dx, dy = abs(x - xx), abs(y - yy)
            distance = min(dx, columns - dx) ** 2 + min(dy, rows - dy) ** 2
            pending[cell] = min(nearest, distance), total + distance
        next_cell = max(pending, key=pending.get)
        del pending[next_cell]
    yield next_cell


def _spot(x, y, shape, sine):
    def triangle(v):
        return 1 - 2 * abs(v - math.floor(v + .5))

    def wave(v):
        return math.cos(math.pi * v) ** 2

    tx, ty = triangle(x), triangle(y)
    if shape >= 5:
        phase = x - math.floor(x)
        offsets = (0, wave(x), tx, .5 * min(phase / .9, (1 - phase) / .1), tx * tx)
        return (wave if sine else triangle)(y + offsets[shape - 5])
    if shape == 2:
        return (tx + ty) / 2
    if shape == 3:
        return max(tx, ty)
    if sine:
        weight = .5 if shape == 0 else .4
        return weight * wave(x) + (1 - weight) * wave(y)
    if shape == 0:
        return math.hypot(tx, ty) / math.sqrt(2)
    if shape == 1:
        return math.hypot(.4 * tx, .6 * ty)
    return math.hypot(tx, 1.25 * ty) * .625


def _compare(left, right):
    for a, b in zip(left[:4], right[:4]):
        if abs(a - b) * 1e12 > min(abs(a), abs(b)):
            return -1 if a < b else 1
    return (left[4] > right[4]) - (left[4] < right[4])


def _edge(point, start, direction):
    x, y = point
    sx, sy = start
    dx, dy = direction
    return (x - sx) * dy == (y - sy) * dx and (dy > 0 or dy == 0 and dx > 0)


def make_template(vectors, align_x, align_y, shape, sine, aligned):
    (ux, uy), (vx, vy) = vectors
    horizontal, vertical = math.hypot(ux, uy), math.hypot(vx, vy)
    if not ux * vy - uy * vx:
        return None

    tiles_x = tiles_y = 1
    while tiles_x * horizontal * tiles_y * vertical < 256:
        if tiles_x * horizontal > tiles_y * vertical:
            tiles_y += 1
        else:
            tiles_x += 1
    columns, rows = align_x * tiles_x, align_y * tiles_y
    ux, uy, vx, vy = ux * tiles_x, uy * tiles_x, vx * tiles_y, vy * tiles_y
    origin_x = 1 - min(0, ux, vx, ux + vx)
    origin_y = 1 - min(0, uy, vy, uy + vy)
    width, height = abs(ux) + abs(vx) + 2, abs(uy) + abs(vy) + 2
    if max(width, height) > 256 or columns * rows > 1024:
        return None

    det = ux * vy - uy * vx
    forward = (ux / columns, vx / rows, uy / columns, vy / rows)
    inverse = (vy * columns / det, -vx * columns / det, -uy * rows / det, ux * rows / det)
    a, b, c, d = inverse

    def screen(x, y):
        return a * x + b * y, c * x + d * y

    ax, bx, ay, by = forward

    def corner(x, y):
        return ax * x + bx * y, ay * x + by * y

    directions = ((ux, uy), (vx, vy), (-ux, -uy), (-vx, -vy))
    cells = [[] for _ in range(columns * rows)]
    radial = sine and shape in (0, 4)
    along_x, along_y = horizontal / align_x, vertical / align_y
    for index in range(width * height):
        row, column = divmod(index, width)
        x, y = column - origin_x, row - origin_y
        point = x + .5, y + .5
        sx, sy = screen(*point)
        cx, cy = math.floor(sx), math.floor(sy)
        corners = (corner(cx, cy), corner(cx + 1, cy), corner(cx + 1, cy + 1), corner(cx, cy + 1))
        top, right, bottom, left = [_edge(point, start, direction) for start, direction in zip(corners, directions)]
        cell_x, cell_y = cx + right - left, cy + bottom - top
        if not (0 <= cell_x < columns and 0 <= cell_y < rows):
            continue
        px, py = screen(x, y)
        order = (sy - cell_y) * along_y * along_x + (sx - cell_x) * along_x
        cells[cell_y * columns + cell_x].append((
            _spot(px, py, shape, sine), _spot(sx, sy, shape, sine),
            _spot(sx, sy, shape, sine and not radial),
            _spot(px, py, shape, sine and not radial), order, index))
    nonempty = [sorted(cells[i], key=cmp_to_key(_compare)) for i in _cell_order(columns, rows) if cells[i]]
    count = sum(map(len, nonempty))
    if not count:
        return None
    ranks = {}
    rank = 0
    for level in range(max(map(len, nonempty))):
        for cell in nonempty:
            if level < len(cell):
                ranks[cell[level][-1]] = qt_round(rank * 65535 / max(1, count - 1))
                rank += 1

    values = []
    for index in range(width * height):
        if index in ranks:
            values.append(ranks[index])
            continue
        row, column = divmod(index, width)
        point = column - origin_x + .5, row - origin_y + .5
        sx, sy = screen(*point)
        nx, ny = math.floor(sx / columns), math.floor(sy / rows)
        x = point[0] - nx * ux - ny * vx
        y = point[1] - nx * uy - ny * vy
        target = (math.floor(y) + origin_y) * width + math.floor(x) + origin_x
        if target not in ranks:
            corners = ((0, 0), (ux, uy), (ux + vx, uy + vy), (vx, vy))
            offsets = ((vx, vy), (-ux, -uy), (-vx, -vy), (ux, uy))
            for start, direction, (dx, dy) in zip(corners, directions, offsets):
                if _edge((x, y), start, direction):
                    x, y = x + dx, y + dy
            target = (math.floor(y) + origin_y) * width + math.floor(x) + origin_x
        if target not in ranks:
            return None
        values.append(ranks[target])
    return dict(width=width, height=height, values=values, forward=list(forward),
                cells=[columns, rows], origin=[origin_x, origin_y], aligned=aligned)
