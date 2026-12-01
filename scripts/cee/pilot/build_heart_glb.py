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

# Display colours only (no anatomical claim): by layer, warm for arteries, cool for veins as the source's systems say.
COLOURS = {
    "heart-wall": (0.70, 0.33, 0.30, 1.0),
    "chambers": (0.86, 0.55, 0.50, 1.0),
    "valves": (0.93, 0.88, 0.74, 1.0),
    "papillary-muscles": (0.62, 0.25, 0.24, 1.0),
    "coronary-arteries": (0.80, 0.14, 0.16, 1.0),
    "cardiac-veins": (0.25, 0.32, 0.72, 1.0),
    "great-vessels-arterial": (0.78, 0.18, 0.18, 1.0),
    "great-vessels-venous": (0.22, 0.30, 0.68, 1.0),
}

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
    key = cat if cat != "great-vessels" else ("great-vessels-arterial" if group[0]["system"] == "arterial" else "great-vessels-venous")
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
def slug(name: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return s[:64].rstrip("-")

fma_of = {}
for i in ids:
    fma_of.setdefault(parts[i]["name"], parts[i]["conceptId"])

def node_centre(name: str):
    if name in valve_children:
        pts = np.concatenate([np.concatenate([p for p, _, _ in node_points[nodes[c]["name"]]]) for c in valve_children[name]])
    else:
        pts = np.concatenate([p for p, _, _ in node_points[name]])
    return ((pts.min(axis=0) + pts.max(axis=0)) / 2).round(3).tolist()

hotspots = []
for layer in summary["layers"]:
    for name in layer["nodeNames"]:
        fma = fma_of.get(name)
        hotspots.append({
            "id": slug(name),
            "label": name,
            "targetNode": name,
            "explanation": (f"Name from BodyParts3D 4.0 ({fma}). " if fma else "Name from BodyParts3D 4.0. ")
            + "Teaching text has not been written yet; it needs expert review.",
        })
assert len({h["id"] for h in hotspots}) == len(hotspots), "hotspot ids collide"

R = lambda v: [round(float(x), 2) for x in v]
FRONT = {"position": [0.0, 0.6, 7.0], "target": [0.0, 0.0, 0.0]}  # +Z is anterior in BodyParts3D (sternum at +Z)
all_layers = [l["key"] for l in summary["layers"]]
valve_c = np.mean([node_centre(v) for v in valve_children] + [node_centre(n) for n in layer_nodes["papillary-muscles"]], axis=0)
manifest = {
    "schemaVersion": "1.0",
    "kind": "MODEL_3D",
    "title": "Human heart (BodyParts3D 4.0), preview",
    "model": {
        "format": "glb",
        "initialCamera": FRONT,
        "layers": [{"key": l["key"], "label": l["label"], "nodeNames": l["nodeNames"], "visibleByDefault": True} for l in summary["layers"]],
    },
    "hotspots": hotspots,
    "sequences": [{
        "key": "tour",
        "title": "Guided tour",
        "steps": [
            {"atMs": 0, "caption": "Front view of the whole model.", "camera": FRONT, "visibleLayers": all_layers},
            {"atMs": 3500, "caption": "Heart wall hidden: Cavity of right atrium, Cavity of right ventricle, Cavity of left atrium and Cavity of left ventricle.",
             "camera": FRONT, "visibleLayers": ["chambers", "great-vessels"]},
            {"atMs": 7000, "caption": "Walls and cavities hidden: the valves and the papillary muscles.",
             "camera": {"position": R(valve_c + np.array([0.0, 2.0, 5.6])), "target": R(valve_c)}, "visibleLayers": ["valves", "papillary-muscles"]},
            {"atMs": 10500, "caption": "Coronary arteries and cardiac veins on their own.", "camera": FRONT, "visibleLayers": ["coronary-arteries", "cardiac-veins"]},
            {"atMs": 14000, "caption": "Back to the whole model.", "camera": FRONT, "visibleLayers": all_layers},
        ],
    }],
    "fallback": {"assetVersionId": "6b0e3f1c-5a2d-4e8f-9c71-2d4a8b6e0f02", "kind": "png"},
    "accessibility": {
        "description": (
            "A 3D model of the human heart seen from the front, built from the BodyParts3D 4.0 dataset. "
            "The outside shows the heart wall with the coronary arteries and cardiac veins on its surface, and the great vessels at the top. "
            "The cavities of the four chambers, the four valves and the papillary muscles are inside; switch the heart wall layer off to see them. "
            "Every part can also be chosen from the Parts list."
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
        key = cat if cat != "great-vessels" else ("great-vessels-arterial" if by_name[name][0]["system"] == "arterial" else "great-vessels-venous")
        base = np.array(COLOURS[key][:3])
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
