#!/usr/bin/env python3
"""
Build the Human Heart pilot model from BodyParts3D 4.0 (CC BY 4.0).

Source: the browser-ready BodyParts3D 4.0 geometry packaged by
github.com/ashemag/human-atlas (public/models: atlas.json + body-N.bin), itself
converted from the official isa_BP3D_4.0_obj_99.zip and simplified with
meshoptimizer at a 0.2 % relative error limit per structure (see that repo's
public/ATTRIBUTION.md).

This script only selects and repackages geometry. Every part name is the
dataset's own English name; nothing anatomical is written here. Valves are
grouped by the valve their part names state, not by the dataset's concept
table, whose "mitral valve" group wrongly lists two aortic cusps.

Usage: build_heart_glb.py <human-atlas checkout> <output dir>
Writes heart-bp3d4.glb and parts.json (nodes, layers, hotspots) to <output dir>.
"""
import json
import struct
import sys
from collections import OrderedDict
from pathlib import Path

import numpy as np

SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
atlas = json.loads((SRC / "public/models/atlas.json").read_text())
assert atlas["version"] == "BodyParts3D 4.0", atlas["version"]
parts = {p["id"]: p for p in atlas["parts"]}
chunks = [(SRC / "public" / c["url"].lstrip("/")).read_bytes() for c in atlas["chunks"]]

heart_concept = next(c for c in atlas["concepts"] if c["id"] == "FMA7088")  # "heart"
cardiac_veins = next(c for c in atlas["concepts"] if c["id"] == "FMA12846")  # "cardiac vein"
GREAT_VESSELS = [  # segments that meet the heart (the long descending aorta and lower IVC are left out)
    "FJ3413", "FJ3411", "FJ2966", "FJ2924", "FJ3019", "FJ3645", "FJ3441",
    "FJ2925", "FJ2933", "FJ2944", "FJ2950", "FJ2955", "FJ3020", "FJ3040",
]
WALL_OF_VENTRICLE = "FJ2428"  # not in the "heart" concept's element list, but part of the heart
ids = list(OrderedDict.fromkeys(heart_concept["elements"] + [WALL_OF_VENTRICLE] + cardiac_veins["elements"] + GREAT_VESSELS))
ids = [i for i in ids if i in parts]

def category(p):
    n = p["name"].lower()
    if p["id"] in GREAT_VESSELS:
        return "great-vessels"
    if n.startswith("wall of"):
        return "heart-wall"
    if n.startswith("cavity of"):
        return "chambers"
    if "valve" in n:
        return "valves"
    if "papillary" in n:
        return "papillary-muscles"
    if p["system"] == "arterial":
        return "coronary-arteries"
    if p["system"] == "venous":
        return "cardiac-veins"
    raise SystemExit(f"uncategorised part: {p['id']} {p['name']}")

VALVE_OF = {"mitral valve": "Mitral valve", "tricuspid valve": "Tricuspid valve", "aortic valve": "Aortic valve", "pulmonary valve": "Pulmonary valve"}
def valve_group(name):
    for key, label in VALVE_OF.items():
        if name.lower().endswith(key):
            return label
    raise SystemExit(f"valve part names no valve: {name}")

# Display colours, given as sRGB and stored linear (glTF base colours are linear).
# Blood follows the usual teaching convention: deoxygenated blue, oxygenated red.
def srgb(hex_):
    c = [int(hex_[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(round(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92, 4) for x in c) + (1.0,)

SRGB = {
    "heart-wall": "#9E3B33",
    "cavity-right": "#4F6BD0",
    "cavity-left": "#C8403C",
    "valves": "#EADFC8",
    "papillary-muscles": "#8E2F2A",
    "coronary-arteries": "#D3302B",
    "cardiac-veins": "#4A5CC4",
    "blood-deoxy": "#5670CF",
    "blood-oxy": "#CF3B36",
}
COLOURS = {k: srgb(v) for k, v in SRGB.items()}
DEOXY_VESSELS = {"Superior vena cava", "Inferior vena cava", "Pulmonary trunk", "Right pulmonary artery", "Left pulmonary artery"}

def colour_key(name: str, cat: str) -> str:
    if cat == "great-vessels":
        return "blood-deoxy" if name in DEOXY_VESSELS else "blood-oxy"
    if cat == "chambers":
        return "cavity-right" if "right" in name.lower() else "cavity-left"
    return cat

def mesh_arrays(p):
    b = chunks[p["chunk"]]
    pos = np.frombuffer(b, dtype="<f4", count=p["vertexCount"] * 3, offset=p["positions"]).reshape(-1, 3).astype(np.float32)
    nrm = np.frombuffer(b, dtype="<i2", count=p["vertexCount"] * 3, offset=p["normals"]).reshape(-1, 3).astype(np.float32) / 32767.0
    lens = np.linalg.norm(nrm, axis=1, keepdims=True)
    nrm = np.where(lens > 1e-6, nrm / np.maximum(lens, 1e-6), np.array([0, 1, 0], np.float32)).astype(np.float32)
    idx = np.frombuffer(b, dtype="<u4", count=p["indexCount"], offset=p["indices"]).astype(np.uint32)
    assert idx.max() < p["vertexCount"]
    return pos, nrm, idx

# Centre the model on the heart itself, and scale metres to decimetre-ish player units
# (the player's camera near plane and marker offsets assume a scene a few units across).
SCALE = 25.0
heart_ids = [i for i in heart_concept["elements"] + [WALL_OF_VENTRICLE] if i in parts]
lo = np.min([parts[i]["bounds"][0] for i in heart_ids], axis=0)
hi = np.max([parts[i]["bounds"][1] for i in heart_ids], axis=0)
centre = ((lo + hi) / 2).astype(np.float32)
node_points: "dict[str, list]" = {}

# Group meshes into named nodes: one node per distinct dataset name; valves additionally under a valve node.
by_name: "OrderedDict[str, list]" = OrderedDict()
for i in ids:
    by_name.setdefault(parts[i]["name"], []).append(parts[i])

buffer = bytearray()
buffer_views, accessors, meshes, nodes, materials = [], [], [], [], []
mat_index = {}

def add_view(data: bytes, target: int) -> int:
    while len(buffer) % 4:
        buffer.append(0)
    buffer_views.append({"buffer": 0, "byteOffset": len(buffer), "byteLength": len(data), "target": target})
    buffer.extend(data)
    return len(buffer_views) - 1

def material(key: str) -> int:
    if key not in mat_index:
        materials.append({"name": key, "pbrMetallicRoughness": {"baseColorFactor": list(COLOURS[key]), "metallicFactor": 0.0, "roughnessFactor": 0.65}, "doubleSided": True})
        mat_index[key] = len(materials) - 1
    return mat_index[key]

layer_nodes: "dict[str, list[str]]" = {}
valve_children: "OrderedDict[str, list[int]]" = OrderedDict()
top_level: list = []
for name, group in by_name.items():
    cat = category(group[0])
    key = colour_key(name, cat)
    prims = []
    for p in group:
        pos, nrm, idx = mesh_arrays(p)
        pos = ((pos - centre) * SCALE).astype(np.float32)
        node_points.setdefault(name, []).append((pos, idx, cat))
        pv = add_view(pos.tobytes(), 34962)
        accessors.append({"bufferView": pv, "componentType": 5126, "count": len(pos), "type": "VEC3", "min": pos.min(axis=0).tolist(), "max": pos.max(axis=0).tolist()})
        pa = len(accessors) - 1
        nv = add_view(nrm.tobytes(), 34962)
        accessors.append({"bufferView": nv, "componentType": 5126, "count": len(nrm), "type": "VEC3"})
        na = len(accessors) - 1
        if len(pos) < 65536:
            iv = add_view(idx.astype("<u2").tobytes(), 34963)
            accessors.append({"bufferView": iv, "componentType": 5123, "count": len(idx), "type": "SCALAR"})
        else:
            iv = add_view(idx.astype("<u4").tobytes(), 34963)
            accessors.append({"bufferView": iv, "componentType": 5125, "count": len(idx), "type": "SCALAR"})
        prims.append({"attributes": {"POSITION": pa, "NORMAL": na}, "indices": len(accessors) - 1, "material": material(key)})
    meshes.append({"name": name, "primitives": prims})
    nodes.append({"name": name, "mesh": len(meshes) - 1})
    node_index = len(nodes) - 1
    if cat == "valves":
        valve_children.setdefault(valve_group(name), []).append(node_index)
    else:
        top_level.append(node_index)
    layer_nodes.setdefault(cat, []).append(name)

for valve, children in valve_children.items():
    nodes.append({"name": valve, "children": children})
    top_level.append(len(nodes) - 1)
layer_nodes["valves"] = list(valve_children.keys())

nodes.append({"name": "Heart (BodyParts3D 4.0)", "children": top_level})
root = len(nodes) - 1
gltf = {
    "asset": {"version": "2.0", "generator": "samyak-guru build_heart_glb.py", "copyright": "BodyParts3D, (c) The Database Center for Life Science, CC BY 4.0"},
    "scene": 0,
    "scenes": [{"nodes": [root]}],
    "nodes": nodes,
    "meshes": meshes,
    "materials": materials,
    "accessors": accessors,
    "bufferViews": buffer_views,
    "buffers": [{"byteLength": len(buffer)}],
}
while len(buffer) % 4:
    buffer.append(0)
gltf["buffers"][0]["byteLength"] = len(buffer)
js = json.dumps(gltf, separators=(",", ":")).encode()
js += b" " * ((4 - len(js) % 4) % 4)
glb = struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(buffer)) + struct.pack("<II", len(js), 0x4E4F534A) + js + struct.pack("<II", len(buffer), 0x004E4942) + bytes(buffer)
OUT.mkdir(parents=True, exist_ok=True)
(OUT / "heart-bp3d4.glb").write_bytes(glb)

LAYER_LABELS = OrderedDict([
    ("heart-wall", "Heart wall"),
    ("chambers", "Chambers (cavities)"),
    ("valves", "Valves"),
    ("papillary-muscles", "Papillary muscles"),
    ("coronary-arteries", "Coronary arteries"),
    ("cardiac-veins", "Cardiac veins"),
    ("great-vessels", "Great vessels"),
])
summary = {
    "source": {"dataset": "BodyParts3D 4.0", "via": "github.com/ashemag/human-atlas public/models", "atlasVersion": atlas["version"]},
    "centreMetres": centre.tolist(),
    "bytes": len(glb),
    "triangles": int(sum(p["indexCount"] // 3 for p in (parts[i] for i in ids))),
    "sourceMeshes": [{"id": i, "name": parts[i]["name"], "fma": parts[i]["conceptId"]} for i in ids],
    "layers": [{"key": k, "label": v, "nodeNames": layer_nodes.get(k, [])} for k, v in LAYER_LABELS.items() if layer_nodes.get(k)],
}
import hashlib
import re

summary["sha256"] = hashlib.sha256(glb).hexdigest()
summary["scale"] = SCALE
(OUT / "parts.json").write_text(json.dumps(summary, indent=2))
print(f"{len(ids)} source meshes, {len(nodes)} nodes, {summary['triangles']} triangles, {len(glb) / 1e6:.2f} MB")
for layer in summary["layers"]:
    print(f"  {layer['label']}: {len(layer['nodeNames'])}")

# ── Player manifest ─────────────────────────────────────────────────────────
# Labels are the dataset's names. No explanations: teaching text must come from
# an author and pass expert review, so every part says that instead.
# Readable ids for names too long for a 64-character key.
ID_ALIASES = {
    "Trunk of anterior interventricular branch of left coronary artery": "anterior-interventricular-artery",
    "Conus branch of anterior interventricular branch of left coronary artery": "conus-branch-of-anterior-interventricular-artery",
    "Diagonal branch of anterior descending branch of left coronary artery": "diagonal-branch-of-left-anterior-descending-artery",
    "First right anterior branch of anterior interventricular branch of left coronary artery": "first-right-anterior-branch-of-anterior-interventricular-artery",
    "Second right anterior branch of anterior interventricular branch of left coronary artery": "second-right-anterior-branch-of-anterior-interventricular-artery",
    "Third right anterior branch of anterior interventricular branch of left coronary artery": "third-right-anterior-branch-of-anterior-interventricular-artery"
}

def slug(name: str) -> str:
    if name in ID_ALIASES:
        return ID_ALIASES[name]
    s = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    assert len(s) <= 64, f"id too long, add an alias: {name}"
    return s

fma_of = {}
for i in ids:
    fma_of.setdefault(parts[i]["name"], parts[i]["conceptId"])

def node_centre(name: str):
    if name in valve_children:
        pts = np.concatenate([np.concatenate([p for p, _, _ in node_points[nodes[c]["name"]]]) for c in valve_children[name]])
    else:
        pts = np.concatenate([p for p, _, _ in node_points[name]])
    return ((pts.min(axis=0) + pts.max(axis=0)) / 2).round(3).tolist()

DRAFT = json.loads((Path(__file__).resolve().parents[3] / "content/cee-visual-pilot/heart/draft/heart-lesson.draft.json").read_text())

hotspots = []
for layer in summary["layers"]:
    for name in layer["nodeNames"]:
        hid = slug(name)
        if hid not in DRAFT["hotspotExplanations"]:
            raise SystemExit(f"draft has no explanation for {hid}")
        hotspots.append({"id": hid, "label": name, "targetNode": name, "explanation": DRAFT["hotspotExplanations"][hid]})
assert len({h["id"] for h in hotspots}) == len(hotspots), "hotspot ids collide"
unused = set(DRAFT["hotspotExplanations"]) - {h["id"] for h in hotspots}
assert not unused, f"draft explains parts the model doesn't have: {unused}"

R = lambda v: [round(float(x), 3) for x in v]

# ── Geometry-derived pieces: flow routes, the four-chamber cut, camera views ──
def pts_of(name):
    if name in valve_children:
        return np.concatenate([np.concatenate([p for p, _, _ in node_points[nodes[c]["name"]]]) for c in valve_children[name]])
    return np.concatenate([p for p, _, _ in node_points[name]]).astype(float)

def bbox_centre(name):
    P = pts_of(name)
    return (P.min(0) + P.max(0)) / 2

def pca(P):
    c = P.mean(0)
    _, _, vt = np.linalg.svd(P - c, full_matrices=False)
    return c, vt

def centreline(name, k, start_near):
    """Slice centroids along the vessel's main axis, starting at the end nearest `start_near`."""
    X = pts_of(name); c, vt = pca(X); t = (X - c) @ vt[0]
    edges = np.linspace(t.min(), t.max(), k + 1)
    pts = np.array([X[(t >= a) & (t <= b)].mean(0) for a, b in zip(edges[:-1], edges[1:]) if ((t >= a) & (t <= b)).sum() > 3])
    return pts if np.linalg.norm(pts[0] - start_near) <= np.linalg.norm(pts[-1] - start_near) else pts[::-1]

def tracked(name, target, k=6, R_=0.3):
    """From the far tip to the end nearest `target`, keeping to one branch."""
    X = pts_of(name); d = np.linalg.norm(X - target, axis=1)
    tip, base = X[np.argmax(d)], X[np.argmin(d)]
    axis = (base - tip) / np.linalg.norm(base - tip); t = (X - tip) @ axis; L = t.max()
    out, cur = [], tip.copy()
    for a, b in zip(np.linspace(0, L, k + 1)[:-1], np.linspace(0, L, k + 1)[1:]):
        S = X[(t >= a) & (t <= b)]
        if not len(S):
            continue
        pred = cur + axis * ((a + b) / 2 - (cur - tip) @ axis)
        near = S[np.linalg.norm(S - pred, axis=1) < R_]
        if len(near) < 4:
            near = S[np.argsort(np.linalg.norm(S - pred, axis=1))[:8]]
        cur = near.mean(0); out.append(cur)
    return np.array(out)

def arch_line(name, k, start_near):
    X = pts_of(name); c, vt = pca(X); ang = np.arctan2((X - c) @ vt[1], (X - c) @ vt[0])
    order = np.sort(ang); gaps = np.diff(np.concatenate([order, [order[0] + 2 * np.pi]])); g = np.argmax(gaps)
    a = (ang - order[(g + 1) % len(order)]) % (2 * np.pi)
    edges = np.linspace(0, a.max(), k + 1)
    pts = np.array([X[(a >= x) & (a <= y)].mean(0) for x, y in zip(edges[:-1], edges[1:]) if ((a >= x) & (a <= y)).sum() > 3])
    return pts if np.linalg.norm(pts[0] - start_near) <= np.linalg.norm(pts[-1] - start_near) else pts[::-1]

def toward_apex(name, frm, frac=0.55):
    X = pts_of(name); apex = X[np.argmax(np.linalg.norm(X - frm, axis=1))]
    return frm + (apex - frm) * frac

ra, rv, la, lv = (bbox_centre(f"Cavity of {x}") for x in ("right atrium", "right ventricle", "left atrium", "left ventricle"))
tv, pvv, mv, av = (bbox_centre(f"{x} valve") for x in ("Tricuspid", "Pulmonary", "Mitral", "Aortic"))
pt = centreline("Pulmonary trunk", 4, pvv)
right_side = [ra, tv, toward_apex("Cavity of right ventricle", tv), rv, pvv]
deoxy_paths = [
    np.vstack([centreline("Superior vena cava", 5, ra)[::-1], right_side, pt, centreline("Right pulmonary artery", 7, pt[-1])]),
    np.vstack([centreline("Inferior vena cava", 6, ra)[::-1], right_side, pt, centreline("Left pulmonary artery", 6, pt[-1])]),
]
asc = centreline("Ascending aorta", 4, av)
left_side = [la, la + (mv - la) * 0.35, mv, toward_apex("Cavity of left ventricle", mv), lv, av]
oxy_paths = [
    np.vstack([tracked(v, la), left_side, asc, arch_line("Arch of aorta", 8, asc[-1])])
    for v in ("Right superior pulmonary vein", "Right inferior pulmonary vein", "Left superior pulmonary vein", "Left inferior pulmonary vein")
]
flows = [
    {"key": "deoxygenated", "label": DRAFT["flows"]["deoxygenated"], "kind": "deoxygenated", "paths": [[R(p) for p in path] for path in deoxy_paths], "seeThrough": ["heart-wall", "chambers", "great-vessels"]},
    {"key": "oxygenated", "label": DRAFT["flows"]["oxygenated"], "kind": "oxygenated", "paths": [[R(p) for p in path] for path in oxy_paths], "seeThrough": ["heart-wall", "chambers", "great-vessels"]},
]

# The four-chamber cut: the plane through the four cavity centres. Keep the lower half; look from above.
C = np.array([ra, rv, la, lv]); m = C.mean(0)
n = np.linalg.svd(C - m)[2][2]
n = n if n[1] > 0 else -n  # points up
SECTION_CAMERA = {"position": R(m + n * 6.2), "target": R(m)}
sections = [{"key": DRAFT["section"]["key"], "label": DRAFT["section"]["label"], "point": R(m), "normal": R(-n), "camera": SECTION_CAMERA}]

FRONT = {"position": [0.0, 0.6, 7.0], "target": [0.0, 0.0, 0.0]}  # +Z is anterior in BodyParts3D (sternum at +Z)
valve_c = np.mean([bbox_centre(v) for v in valve_children] + [bbox_centre(x) for x in layer_nodes["papillary-muscles"]], axis=0)
CAMERAS = {
    "front": FRONT,
    "section": SECTION_CAMERA,
    "valves": {"position": R(valve_c + np.array([0.0, 2.0, 5.6])), "target": R(valve_c)},
    "back": {"position": [-2.6, 1.6, -6.4], "target": [0.0, 0.3, -0.3]},
    "cycle": {"position": R(valve_c + np.array([0.0, 1.5, 4.3])), "target": R(valve_c)},
}

ATRIA = ["Wall of left atrium", "Wall of right atrium", "Cavity of left atrium", "Cavity of right atrium"]
VENTRICLES = ["Wall of ventricle", "Cavity of left ventricle", "Cavity of right ventricle"] + layer_nodes["papillary-muscles"] + layer_nodes["coronary-arteries"] + layer_nodes["cardiac-veins"]
cycle = {
    "key": DRAFT["cycle"]["key"],
    "title": DRAFT["cycle"]["title"],
    "valves": list(valve_children.keys()),
    "phases": [
        {k: v for k, v in ph.items() if k != "contract"} | {"contract": {"atria": ATRIA, "ventricles": VENTRICLES, None: []}[ph["contract"]]}
        for ph in DRAFT["cycle"]["phases"]
    ],
}

steps = []
for i, st in enumerate(DRAFT["scenes"]["steps"]):
    step = {"atMs": i * 8000, "title": st["title"], "caption": st["caption"], "camera": CAMERAS[st["camera"]]}
    for k in ("visibleLayers", "ghostLayers", "section", "flows", "cycle", "labels"):
        if k in st:
            step[k] = st[k]
    if "visibleLayers" not in step:
        step["visibleLayers"] = [l["key"] for l in summary["layers"]]
    steps.append(step)

manifest = {
    "schemaVersion": "1.0",
    "kind": "MODEL_3D",
    "title": "Human heart",
    "model": {
        "format": "glb",
        "initialCamera": FRONT,
        "layers": [{"key": l["key"], "label": l["label"], "nodeNames": l["nodeNames"], "visibleByDefault": True} for l in summary["layers"]],
        "flows": flows,
        "sections": sections,
        "cycle": cycle,
    },
    "hotspots": hotspots,
    "sequences": [{"key": DRAFT["scenes"]["key"], "title": DRAFT["scenes"]["title"], "steps": steps}],
    "fallback": {"assetVersionId": "6b0e3f1c-5a2d-4e8f-9c71-2d4a8b6e0f02", "kind": "png"},
    "accessibility": {
        "description": (
            "A 3D model of the human heart seen from the front, built from the BodyParts3D 4.0 dataset. "
            "The outside shows the heart wall with the coronary arteries (red) and cardiac veins (blue) on its surface, and the great vessels at the top: "
            "the aorta and pulmonary veins in red, the venae cavae, pulmonary trunk and pulmonary arteries in blue. "
            "Inside are the four chambers (blood in the right atrium and ventricle shown blue, in the left atrium and ventricle red), the four valves and the papillary muscles. "
            "The guided scenes cut the heart open, show the path of blood through each side, and play the cardiac cycle; every scene's text describes what it shows."
        ),
        "reducedMotionSupported": True,
    },
}
MANIFEST_OUT = Path(sys.argv[3]) if len(sys.argv) > 3 else OUT / "manifest.json"
MANIFEST_OUT.write_text(json.dumps(manifest, indent=2) + "\n")
print(f"manifest: {len(hotspots)} parts, {len(manifest['model']['layers'])} layers -> {MANIFEST_OUT}")

# ── 2D fallback: a front view of the outside of the model ───────────────────
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.collections import PolyCollection

OUTSIDE = {"heart-wall", "coronary-arteries", "cardiac-veins", "great-vessels"}
polys, depth, colours = [], [], []
light = np.array([0.35, 0.55, 1.0]); light /= np.linalg.norm(light)
for name, items in node_points.items():
    for pos, idx, cat in items:
        if cat not in OUTSIDE:
            continue
        hx = SRGB[colour_key(name, cat)]
        base = np.array([int(hx[i:i + 2], 16) / 255 for i in (1, 3, 5)])
        tri = pos[idx.reshape(-1, 3)]
        n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        shade = 0.35 + 0.65 * np.abs(n @ light)
        polys.append(tri[:, :, :2]); depth.append(tri[:, :, 2].mean(axis=1)); colours.append(np.clip(base[None, :] * shade[:, None], 0, 1))
polys = np.concatenate(polys); depth = np.concatenate(depth); colours = np.concatenate(colours)
order = np.argsort(depth)
fig = plt.figure(figsize=(8, 8), dpi=125)
ax = fig.add_axes([0, 0, 1, 1]); ax.set_axis_off(); ax.set_aspect("equal")
ax.add_collection(PolyCollection(polys[order], facecolors=colours[order], edgecolors=colours[order], linewidths=0.25, antialiaseds=True))
xy = polys.reshape(-1, 2); pad = 0.25
ax.set_xlim(xy[:, 0].min() - pad, xy[:, 0].max() + pad); ax.set_ylim(xy[:, 1].min() - pad, xy[:, 1].max() + pad)
fig.savefig(OUT / "heart-bp3d4-front.png", transparent=True)
print("fallback:", (OUT / "heart-bp3d4-front.png").stat().st_size, "bytes")
