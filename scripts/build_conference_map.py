"""Project the DataV.GeoAtlas national boundaries and conference waypoints for offline use."""

import argparse
import json
import math
from pathlib import Path
import re


ROOT = Path(__file__).resolve().parents[1]
CAPITALS = {
    11: "北京", 12: "天津", 13: "石家庄", 14: "太原", 15: "呼和浩特",
    21: "沈阳", 22: "长春", 23: "哈尔滨", 31: "上海", 32: "南京", 33: "杭州",
    34: "合肥", 35: "福州", 36: "南昌", 37: "济南", 41: "郑州", 42: "武汉",
    43: "长沙", 44: "广州", 45: "南宁", 46: "海口", 50: "重庆", 51: "成都",
    52: "贵阳", 53: "昆明", 54: "拉萨", 61: "西安", 62: "兰州", 63: "西宁",
    64: "银川", 65: "乌鲁木齐", 71: "台北", 81: "香港", 82: "澳门",
}
NATIONAL_CITIES = set("北京 天津 哈尔滨 沈阳 乌鲁木齐 拉萨 西安 上海 武汉 成都 重庆 昆明 广州 深圳 海口 台北 香港 澳门".split())
WAYPOINTS = {
    "嘉兴南湖": (120.77, 30.75), "武汉武昌": (114.30, 30.54), "武汉汉口": (114.29, 30.58),
    "上杭古田": (116.82, 25.22), "遵义": (106.93, 27.73), "瓦窑堡": (109.68, 37.14),
    "洛川": (109.43, 35.76), "延安": (109.49, 36.59), "西柏坡": (113.94, 38.34),
    "深圳": (114.06, 22.54), "珠海": (113.55, 22.27), "厦门": (118.09, 24.48),
    "青岛": (120.38, 36.07), "大连": (121.62, 38.92),
}

# Existing Yanzhou conference atlas and the historical sources cited in README.md.
BEIJING_EVENTS = (
    "七届三中全会", "一届全国人大一次", "中共八大", "八届九中、七千人大会",
    "十一届三中", "十一届六中全会", "中共十二大",
    "十二届三中全会", "中共十三大", "中共十四大", "中共十五大", "中共十六大", "中共十七大",
    "中共十八大", "十八届三中全会", "十八届四中全会", "中共十九大", "十九届四中全会",
    "十九届六中全会", "中共二十大", "二十届三中全会", "二十届四中全会",
)
LOCATIONS = {
    **{event: ("北京", ("北京",)) for event in BEIJING_EVENTS},
    "中共一大": ("上海 → 浙江嘉兴南湖", ("上海", "嘉兴南湖")),
    "中共二大": ("上海", ("上海",)), "中共三大": ("广东广州", ("广州",)),
    "国民党一大": ("广东广州", ("广州",)), "中共四大": ("上海", ("上海",)),
    "中共五大": ("武汉武昌开幕 → 汉口继续召开", ("武汉武昌", "武汉汉口")),
    "八七会议": ("湖北汉口（今武汉）", ("武汉汉口",)), "古田会议": ("福建上杭古田", ("上杭古田",)),
    "遵义会议": ("贵州遵义", ("遵义",)), "瓦窑堡会议": ("陕西子长瓦窑堡", ("瓦窑堡",)),
    "洛川会议": ("陕西洛川", ("洛川",)), "夏《实践论》《矛盾论》": ("陕西延安", ("延安",)),
    "六届六中": ("陕西延安", ("延安",)), "六届七中": ("陕西延安", ("延安",)),
    "中共七大": ("陕西延安", ("延安",)), "七届二中全会": ("河北西柏坡", ("西柏坡",)),
    "第一届全国政协": ("北平（今北京）", ("北京",)),
    "真理标准讨论、中央工作会议": ("全国讨论 · 北京召开中央工作会议", ("北京",)),
    "邓小平南方谈话": ("武昌 → 深圳 → 珠海 → 上海", ("武汉武昌", "深圳", "珠海", "上海")),
}


def polygons(feature):
    geometry = feature["geometry"]
    return [geometry["coordinates"]] if geometry["type"] == "Polygon" else geometry["coordinates"]


def project_fit(raw, samples, frame):
    xs, ys = zip(*(raw(lon, lat) for lon, lat in samples))
    left, top, width, height = frame
    scale = min(width / (max(xs) - min(xs)), height / (max(ys) - min(ys)))
    x0 = left + (width - (max(xs) + min(xs)) * scale) / 2
    y0 = top + (height + (max(ys) + min(ys)) * scale) / 2

    def project(lon, lat):
        x, y = raw(lon, lat)
        return [round(x0 + x * scale, 1), round(y0 - y * scale, 1)]

    return project


def simplify(points, tolerance):
    if len(points) < 4:
        return points
    x0, y0 = points[0]
    x1, y1 = points[-1]
    dx, dy = x1 - x0, y1 - y0
    length2 = dx * dx + dy * dy

    def distance2(point):
        x, y = point[0] - x0, point[1] - y0
        t = max(0, min(1, (x * dx + y * dy) / length2)) if length2 else 0
        return (x - t * dx) ** 2 + (y - t * dy) ** 2

    distance, index = max((distance2(point), index) for index, point in enumerate(points[1:-1], 1))
    if distance <= tolerance * tolerance:
        return [points[0], points[-1]]
    return simplify(points[:index + 1], tolerance)[:-1] + simplify(points[index:], tolerance)


def path_for(parts, project, tolerance):
    paths = []
    for part in parts:
        for ring in part:
            rounded = [tuple(project(*point)) for point in ring]
            points = [point for i, point in enumerate(rounded) if i == 0 or point != rounded[i - 1]]
            if len(set(points)) >= 3:
                reduced = simplify(points, tolerance)
                if len(set(reduced)) >= 3:
                    points = reduced
                paths.append("M" + "L".join(f"{x:g},{y:g}" for x, y in points) + "Z")
    return "".join(paths)


def build(source):
    features = json.loads(source.read_bytes())["features"]
    provinces = [feature for feature in features if isinstance(feature["properties"]["adcode"], int)]
    sea_line = next(feature for feature in features if feature["properties"]["adcode"] == "100000_JD")
    if len(provinces) != len(CAPITALS):
        raise ValueError("Expected the full set of national province-level boundaries")
    parallels = [math.sin(math.radians(phi)) for phi in (25, 47)]
    n = sum(parallels) / 2
    c = 1 - parallels[0] ** 2 + 2 * n * parallels[0]

    def albers(lon, lat):
        angle = n * math.radians(lon - 105)
        radius = math.sqrt(c - 2 * n * math.sin(math.radians(lat))) / n
        return radius * math.sin(angle), -radius * math.cos(angle)

    mainland = [part for feature in provinces for part in polygons(feature) if max(p[1] for p in part[0]) > 17.5]
    project = project_fit(albers, (p for part in mainland for p in part[0]), (35, 22, 930, 728))
    regions, cities, coords = {}, {}, {}
    for feature in provinces:
        props = feature["properties"]
        code = props["adcode"]
        name = re.sub(r"(?:壮族|回族|维吾尔)?(?:自治区|特别行政区|省|市)$", "", props["name"])
        parts = [part for part in polygons(feature) if max(p[1] for p in part[0]) > 17.5]
        regions[str(code)] = {"name": name, "label": project(*props.get("centroid", props["center"])),
                              "path": path_for(parts, project, .65)}
        city = CAPITALS[code // 10000]
        coords[city] = project(*props["center"])
        if city != name:
            cities[city] = {"xy": coords[city], "major": city in NATIONAL_CITIES}
    for city, point in WAYPOINTS.items():
        coords[city] = project(*point)
        if city not in {"武汉武昌", "武汉汉口"}:
            cities[city] = {"xy": coords[city], "major": city in NATIONAL_CITIES}

    southern = [part for feature in provinces for part in polygons(feature)
                if min(p[1] for p in part[0]) < 24 and min(p[0] for p in part[0]) > 100]
    inset_project = project_fit(albers, [(105, 24), (124, 25), (103, 3), (125, 3)], (0, 0, 120, 138))
    national_dashes = [part for part in polygons(sea_line) if max(p[1] for p in part[0]) > 17.5]
    locations = {}
    for event, (place, names) in LOCATIONS.items():
        city = "武汉" if names[0].startswith("武汉") else names[0]
        locations[event] = {"place": place, "city": city, "xy": coords[city]}
        if len(names) > 1:
            locations[event]["route"] = [{"name": name, "xy": coords[name]} for name in names]
    conference_file = ROOT / "web/data/shanhe_conferences.js"
    events = json.loads(conference_file.read_text(encoding="utf-8").split(" = ", 1)[1].strip().removesuffix(";"))
    if {meeting["event"] for meeting in events["stations"]} != locations.keys():
        raise ValueError("Conference waypoints and the generated cards do not match")
    return {"regions": regions, "cities": cities, "locations": locations,
            "sea": path_for(national_dashes, project, .18),
            "inset": {"land": path_for(southern, inset_project, .24),
                      "sea": path_for(polygons(sea_line), inset_project, .10)}}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("geojson", type=Path)
    args = parser.parse_args()
    data = build(args.geojson)
    output = "window.CONFERENCE_ATLAS = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n"
    (ROOT / "web/data/conference_atlas.js").write_text(output, encoding="utf-8")


if __name__ == "__main__":
    main()
